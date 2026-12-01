const express = require('express');
const pool    = require('../config/db');
const { verificarToken } = require('../middlewares/auth.middleware');
const { soloRoles }      = require('../middlewares/roles.middleware');
const { enviarNotificacion } = require('../config/firebase');
const { registrarMovimiento } = require('../services/auditoria.service');
const {
  calcularExpiracionSolicitud,
  expirarSolicitudesVencidas,
} = require('../services/solicitudesExpiracion.service');

const router = express.Router();
router.use(verificarToken);

const DIAS_VALIDOS = new Set(['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']);

const ETIQUETAS_DIA = {
  lunes: 'Lunes',
  martes: 'Martes',
  miercoles: 'Miércoles',
  jueves: 'Jueves',
  viernes: 'Viernes',
  sabado: 'Sábado',
};

function normalizarDia(dia) {
  return String(dia || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizarHora(hora) {
  const m = String(hora || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function horaAMinutos(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

function formatearHora12h(hora) {
  const norm = normalizarHora(hora);
  if (!norm) return String(hora || '');
  const [hh, mm] = norm.split(':').map(Number);
  const periodo = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${periodo}`;
}

// Asegurar columnas de día y horario solicitado en `solicitudes`
// y tabla `solicitudes_apertura` para avisos de apertura al monitor.
async function inicializarColumnasSolicitudes() {
  try {
    await pool.query(`
      ALTER TABLE solicitudes
        ADD COLUMN IF NOT EXISTS dia_solicitado VARCHAR(20),
        ADD COLUMN IF NOT EXISTS hora_inicio_solicitada TIME,
        ADD COLUMN IF NOT EXISTS hora_fin_solicitada TIME,
        ADD COLUMN IF NOT EXISTS expira_en TIMESTAMPTZ;
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS solicitudes_apertura (
        id SERIAL PRIMARY KEY,
        horario_fijo_id INTEGER REFERENCES horarios_fijos(id) ON DELETE SET NULL,
        docente_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        salon_id INTEGER NOT NULL REFERENCES salones(id) ON DELETE CASCADE,
        materia_id INTEGER REFERENCES materias(id) ON DELETE SET NULL,
        estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
        mensaje TEXT,
        atendido_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        creado_en TIMESTAMP DEFAULT NOW(),
        atendido_en TIMESTAMP
      );
    `);
  } catch (err) {
    console.error('Error inicializando tablas de solicitudes:', err.message);
  }
}
inicializarColumnasSolicitudes();

// ─── Función auxiliar: notificar específicamente a los monitores ───
async function notificarMonitoresApertura(mensaje, aperturaId) {
  try {
    const monitores = await pool.query(
      `SELECT u.id, u.fcm_token
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE r.nombre = 'monitor' AND u.activo = TRUE`
    );

    for (const mon of monitores.rows) {
      try {
        await pool.query(
          `INSERT INTO notificaciones (usuario_id, solicitud_id, tipo, mensaje)
           VALUES ($1::int, NULL, 'solicitud_apertura', $2::text)`,
          [mon.id, mensaje]
        );
      } catch (notifErr) {
        console.warn('Advertencia guardando notificación de apertura:', notifErr.message);
      }

      if (mon.fcm_token) {
        try {
          await enviarNotificacion(
            mon.fcm_token,
            'Solicitud de apertura de salón',
            mensaje,
            { apertura_id: String(aperturaId), tipo: 'solicitud_apertura' }
          );
        } catch (fcmErr) {
          console.warn('Advertencia push FCM apertura:', fcmErr.message);
        }
      }
    }
  } catch (err) {
    console.error('Error notificando monitores:', err.message);
  }
}

// ─── Helper central: validar disponibilidad real en día + franja + salón + docente ───
async function evaluarDisponibilidadFranja(
  dbClient,
  { docenteId, docenteEmail, salonId = null, diaNorm, horaIniNorm, horaFinNorm, excludeSolicitudId = null }
) {
  const horaIniSql = `${horaIniNorm}:00`;
  const horaFinSql = `${horaFinNorm}:00`;
  const diaLabel = ETIQUETAS_DIA[diaNorm] || diaNorm;

  // 1. Verificar si el docente ya tiene clase fija en esa franja
  const cruceDocenteFijo = await dbClient.query(
    `SELECT hf.id,
            TO_CHAR(hf.hora_inicio, 'HH24:MI') AS h_ini,
            TO_CHAR(hf.hora_fin, 'HH24:MI') AS h_fin,
            COALESCE(m.nombre, 'Otra clase') AS materia,
            COALESCE(s.nombre, '') AS salon
     FROM horarios_fijos hf
     LEFT JOIN materias m ON m.id = hf.materia_id
     LEFT JOIN salones s ON s.id = hf.salon_id
     WHERE hf.activo = TRUE
       AND (hf.docente_id = $1::int OR (hf.docente_email IS NOT NULL AND LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2))))
       AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $3::text
       AND hf.hora_inicio < $5::time
       AND hf.hora_fin > $4::time
     LIMIT 1`,
    [docenteId, docenteEmail || '', diaNorm, horaIniSql, horaFinSql]
  );

  let docenteDisponible = true;
  let motivoDocente = null;

  if (cruceDocenteFijo.rows[0]) {
    const c = cruceDocenteFijo.rows[0];
    docenteDisponible = false;
    motivoDocente = `Ya tienes programada "${c.materia}" el ${diaLabel} de ${formatearHora12h(c.h_ini)} a ${formatearHora12h(c.h_fin)} en el salón ${c.salon}.`;
  } else {
    // 2. Verificar si el docente ya tiene otra solicitud pendiente o aprobada en esa misma franja
    const cruceDocenteSol = await dbClient.query(
      `SELECT s.id,
              TO_CHAR(s.hora_inicio_solicitada, 'HH24:MI') AS h_ini,
              TO_CHAR(s.hora_fin_solicitada, 'HH24:MI') AS h_fin,
              sa.nombre AS salon,
              m.nombre AS materia,
              s.estado
       FROM solicitudes s
       JOIN salones sa ON sa.id = s.salon_id
       JOIN materias m ON m.id = s.materia_id
       WHERE s.docente_id = $1::int
         AND s.estado IN ('pendiente', 'aprobada')
         AND (s.estado != 'aprobada' OR s.expira_en IS NULL OR s.expira_en > NOW())
         AND ($5::int IS NULL OR s.id != $5::int)
         AND s.dia_solicitado IS NOT NULL
         AND LOWER(TRANSLATE(TRIM(s.dia_solicitado), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $2::text
         AND s.hora_inicio_solicitada < $4::time
         AND s.hora_fin_solicitada > $3::time
       LIMIT 1`,
      [docenteId, diaNorm, horaIniSql, horaFinSql, excludeSolicitudId]
    );
    if (cruceDocenteSol.rows[0]) {
      const c = cruceDocenteSol.rows[0];
      docenteDisponible = false;
      motivoDocente = `Ya tienes una solicitud ${c.estado} para "${c.materia}" en el salón ${c.salon} el ${diaLabel} de ${formatearHora12h(c.h_ini)} a ${formatearHora12h(c.h_fin)}.`;
    }
  }

  // 3. Consultar todos los salones y todas las ocupaciones en esa franja
  const [salonesRes, ocupFijosRes, ocupSolicitudesRes] = await Promise.all([
    dbClient.query(
      `SELECT id, nombre, bloque, COALESCE(piso, 1) AS piso, COALESCE(capacidad, 0) AS capacidad, disponible
       FROM salones
       ORDER BY bloque, nombre`
    ),
    dbClient.query(
      `SELECT hf.salon_id,
              TO_CHAR(hf.hora_inicio, 'HH24:MI') AS h_ini,
              TO_CHAR(hf.hora_fin, 'HH24:MI') AS h_fin,
              COALESCE(m.nombre, 'Clase programada') AS materia
       FROM horarios_fijos hf
       LEFT JOIN materias m ON m.id = hf.materia_id
       WHERE hf.activo = TRUE
         AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $1::text
         AND hf.hora_inicio < $3::time
         AND hf.hora_fin > $2::time`,
      [diaNorm, horaIniSql, horaFinSql]
    ),
    dbClient.query(
      `SELECT s.salon_id,
              s.estado,
              TO_CHAR(s.hora_inicio_solicitada, 'HH24:MI') AS h_ini,
              TO_CHAR(s.hora_fin_solicitada, 'HH24:MI') AS h_fin,
              COALESCE(m.nombre, 'Solicitud') AS materia
       FROM solicitudes s
       LEFT JOIN materias m ON m.id = s.materia_id
       WHERE s.estado IN ('pendiente', 'aprobada')
         AND (s.estado != 'aprobada' OR s.expira_en IS NULL OR s.expira_en > NOW())
         AND ($4::int IS NULL OR s.id != $4::int)
         AND s.dia_solicitado IS NOT NULL
         AND LOWER(TRANSLATE(TRIM(s.dia_solicitado), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $1::text
         AND s.hora_inicio_solicitada < $3::time
         AND s.hora_fin_solicitada > $2::time`,
      [diaNorm, horaIniSql, horaFinSql, excludeSolicitudId]
    ),
  ]);

  const fijosPorSalon = new Map();
  for (const r of ocupFijosRes.rows) {
    if (!fijosPorSalon.has(r.salon_id)) fijosPorSalon.set(r.salon_id, r);
  }

  const solicitudesPorSalon = new Map();
  for (const r of ocupSolicitudesRes.rows) {
    if (!solicitudesPorSalon.has(r.salon_id)) solicitudesPorSalon.set(r.salon_id, r);
  }

  const salonesEvaluados = salonesRes.rows.map((s) => {
    const choqueFijo = fijosPorSalon.get(s.id);
    const choqueSol = solicitudesPorSalon.get(s.id);

    if (choqueFijo) {
      return {
        ...s,
        disponible_franja: false,
        motivo: `Ocupado el ${diaLabel} de ${formatearHora12h(choqueFijo.h_ini)} a ${formatearHora12h(choqueFijo.h_fin)} (${choqueFijo.materia})`,
      };
    }
    if (choqueSol) {
      return {
        ...s,
        disponible_franja: false,
        motivo: `Reservado por solicitud ${choqueSol.estado} el ${diaLabel} de ${formatearHora12h(choqueSol.h_ini)} a ${formatearHora12h(choqueSol.h_fin)} (${choqueSol.materia})`,
      };
    }
    return {
      ...s,
      disponible_franja: true,
      motivo: `Disponible el ${diaLabel} de ${formatearHora12h(horaIniNorm)} a ${formatearHora12h(horaFinNorm)}`,
    };
  });

  let salonDisponible = null;
  let motivoSalon = null;
  if (salonId !== null && salonId !== undefined && salonId !== '') {
    const salonObj = salonesEvaluados.find((s) => s.id === Number(salonId));
    if (!salonObj) {
      salonDisponible = false;
      motivoSalon = 'El salón seleccionado no existe.';
    } else {
      salonDisponible = salonObj.disponible_franja;
      motivoSalon = salonObj.motivo;
    }
  }

  const puedeSolicitar = Boolean(docenteDisponible && salonDisponible === true);

  return {
    dia: diaNorm,
    hora_inicio: horaIniNorm,
    hora_fin: horaFinNorm,
    docente_disponible: docenteDisponible,
    motivo_docente: motivoDocente,
    salon_disponible: salonDisponible,
    motivo_salon: motivoSalon,
    puede_solicitar: puedeSolicitar,
    salones: salonesEvaluados,
  };
}

// ─── Función auxiliar: notificar a admins y monitores ────────
async function notificarAdminsYMonitores(tipo, mensaje, solicitud_id) {
  try {
    const destinatarios = await pool.query(
      `SELECT u.id, u.fcm_token FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE r.nombre IN ('administrador','monitor') AND u.activo = TRUE AND u.fcm_token IS NOT NULL`
    );

    for (const dest of destinatarios.rows) {
      await pool.query(
        `INSERT INTO notificaciones (usuario_id, solicitud_id, tipo, mensaje)
         VALUES ($1, $2, $3, $4)`,
        [dest.id, solicitud_id, tipo, mensaje]
      );
      await enviarNotificacion(dest.fcm_token, tipo, mensaje, { solicitud_id: String(solicitud_id) });
    }
  } catch (err) {
    console.error('Error notificando:', err.message);
  }
}

// ─────────────────────────────────────────────────────────────
// GET /api/solicitudes/disponibilidad
// Valida en tiempo real la disponibilidad de salones y del docente
// para el día y rango horario seleccionado.
// ─────────────────────────────────────────────────────────────
router.get('/disponibilidad', async (req, res) => {
  const { dia, hora_inicio, hora_fin, salon_id } = req.query;
  const diaNorm = normalizarDia(dia);
  const horaIniNorm = normalizarHora(hora_inicio);
  const horaFinNorm = normalizarHora(hora_fin);

  if (!DIAS_VALIDOS.has(diaNorm)) {
    return res.status(400).json({ error: 'Selecciona un día válido (Lunes a Sábado).' });
  }
  if (!horaIniNorm || !horaFinNorm) {
    return res.status(400).json({ error: 'Selecciona una hora de inicio y fin válidas.' });
  }

  const iniMin = horaAMinutos(horaIniNorm);
  const finMin = horaAMinutos(horaFinNorm);
  if (finMin <= iniMin) {
    return res.status(400).json({ error: 'La hora de fin debe ser posterior a la hora de inicio.' });
  }
  if (iniMin < 360 || finMin > 1320) {
    return res.status(400).json({ error: 'El horario debe estar dentro de la jornada válida (06:00 AM a 10:00 PM).' });
  }

  try {
    await expirarSolicitudesVencidas();
    const evaluacion = await evaluarDisponibilidadFranja(pool, {
      docenteId: req.usuario.id,
      docenteEmail: req.usuario.email,
      salonId: salon_id ? parseInt(salon_id, 10) : null,
      diaNorm,
      horaIniNorm,
      horaFinNorm,
    });
    res.json(evaluacion);
  } catch (error) {
    console.error('ERROR VALIDAR DISPONIBILIDAD SOLICITUD:', error);
    res.status(500).json({ error: 'Error al validar la disponibilidad del salón.' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/solicitudes/apertura
// El docente solicita a un monitor la apertura de su salón asignado.
// ─────────────────────────────────────────────────────────────
router.post('/apertura', soloRoles('docente'), async (req, res) => {
  const { horario_fijo_id = null, salon_id, materia_id = null } = req.body;
  const docenteId = req.usuario.id;

  const salonIdNum = parseInt(salon_id, 10);
  const horarioIdNum = horario_fijo_id ? parseInt(horario_fijo_id, 10) : null;
  const materiaIdNum = materia_id ? parseInt(materia_id, 10) : null;

  if (Number.isNaN(salonIdNum)) {
    return res.status(400).json({ error: 'salon_id es obligatorio.' });
  }

  try {
    const [docenteRes, salonRes, materiaRes] = await Promise.all([
      pool.query('SELECT id, nombre, apellidos, email, activo FROM usuarios WHERE id = $1::int', [docenteId]),
      pool.query('SELECT id, nombre, bloque, COALESCE(piso, 1) AS piso FROM salones WHERE id = $1::int', [salonIdNum]),
      materiaIdNum
        ? pool.query('SELECT id, nombre, codigo FROM materias WHERE id = $1::int', [materiaIdNum])
        : Promise.resolve({ rows: [] }),
    ]);

    const docente = docenteRes.rows[0];
    if (!docente || docente.activo === false) {
      return res.status(403).json({ error: 'Tu cuenta está inactiva y no puedes solicitar aperturas.' });
    }
    const salon = salonRes.rows[0];
    if (!salon) {
      return res.status(404).json({ error: 'Salón no encontrado.' });
    }
    const materia = materiaRes.rows[0] || null;

    // Evitar duplicados activos para el mismo salón y docente
    const duplicada = await pool.query(
      `SELECT id, estado
       FROM solicitudes_apertura
       WHERE docente_id = $1::int
         AND salon_id = $2::int
         AND estado IN ('pendiente', 'en_camino')
         AND creado_en >= NOW() - INTERVAL '3 hours'
       ORDER BY creado_en DESC
       LIMIT 1`,
      [docenteId, salonIdNum]
    );
    if (duplicada.rows[0]) {
      return res.status(409).json({
        error: `Ya tienes una solicitud de apertura (${duplicada.rows[0].estado === 'en_camino' ? 'monitor en camino' : 'pendiente'}) para el salón ${salon.nombre}.`,
      });
    }

    const nombreDocente = `${docente.nombre || ''} ${docente.apellidos || ''}`.trim() || docente.email;
    const mensaje = `El docente ${nombreDocente} solicita la apertura del salón ${salon.nombre} (${salon.bloque || 'Bloque'} · Piso ${salon.piso})${materia ? ` para ${materia.nombre}` : ''}.`;

    const ins = await pool.query(
      `INSERT INTO solicitudes_apertura
         (horario_fijo_id, docente_id, salon_id, materia_id, estado, mensaje)
       VALUES ($1::int, $2::int, $3::int, $4::int, 'pendiente', $5::text)
       RETURNING *`,
      [horarioIdNum, docenteId, salonIdNum, materiaIdNum, mensaje]
    );

    await notificarMonitoresApertura(mensaje, ins.rows[0].id);

    await registrarMovimiento({
      usuario_id: docenteId,
      usuario_nombre: nombreDocente,
      usuario_rol: 'docente',
      tipo_accion: 'SOLICITUD_APERTURA',
      descripcion: mensaje,
      detalles: {
        apertura_id: ins.rows[0].id,
        salon_id: salonIdNum,
        salon: salon.nombre,
        bloque: salon.bloque,
        materia: materia?.nombre || '',
      },
    });

    res.status(201).json({
      mensaje: `Solicitud de apertura enviada al monitor para el salón ${salon.nombre} (${salon.bloque || 'Bloque'}).`,
      apertura: ins.rows[0],
    });
  } catch (error) {
    console.error('ERROR POST SOLICITUD APERTURA:', error);
    res.status(500).json({ error: 'Error al enviar la solicitud de apertura al monitor.' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/solicitudes/aperturas
// Monitor/Admin: todas las aperturas activas y recientes del día.
// Docente: sus solicitudes de apertura del día.
// ─────────────────────────────────────────────────────────────
router.get('/aperturas', async (req, res) => {
  const { rol, id } = req.usuario;
  try {
    const baseSelect = `
      SELECT sa.id,
             sa.horario_fijo_id,
             sa.docente_id,
             sa.salon_id,
             sa.materia_id,
             sa.estado,
             sa.mensaje,
             sa.creado_en,
             sa.atendido_en,
             TRIM(CONCAT(u.nombre, ' ', COALESCE(u.apellidos, ''))) AS docente,
             u.email AS docente_email,
             s.nombre AS salon,
             s.bloque,
             COALESCE(s.piso, 1) AS piso,
             COALESCE(m.nombre, '') AS materia,
             COALESCE(m.codigo, '') AS codigo_materia,
             TRIM(CONCAT(COALESCE(mon.nombre, ''), ' ', COALESCE(mon.apellidos, ''))) AS atendido_por_nombre
      FROM solicitudes_apertura sa
      JOIN usuarios u ON u.id = sa.docente_id
      JOIN salones s ON s.id = sa.salon_id
      LEFT JOIN materias m ON m.id = sa.materia_id
      LEFT JOIN usuarios mon ON mon.id = sa.atendido_por
    `;

    const query =
      rol === 'docente'
        ? `${baseSelect}
           WHERE sa.docente_id = $1::int
             AND sa.creado_en >= NOW() - INTERVAL '18 hours'
           ORDER BY sa.creado_en DESC`
        : `${baseSelect}
           WHERE sa.estado IN ('pendiente', 'en_camino')
              OR sa.creado_en >= NOW() - INTERVAL '24 hours'
           ORDER BY
             CASE sa.estado
               WHEN 'pendiente' THEN 1
               WHEN 'en_camino' THEN 2
               ELSE 3
             END,
             sa.creado_en DESC`;

    const params = rol === 'docente' ? [id] : [];
    const resultado = await pool.query(query, params);
    res.json(resultado.rows);
  } catch (error) {
    console.error('ERROR GET APERTURAS:', error);
    res.status(500).json({ error: 'Error al consultar solicitudes de apertura.' });
  }
});

// ─────────────────────────────────────────────────────────────
// PATCH /api/solicitudes/aperturas/:id/estado
// Monitor o Admin marca una apertura como 'en_camino' o 'abierto'.
// ─────────────────────────────────────────────────────────────
router.patch('/aperturas/:id/estado', soloRoles('monitor', 'administrador'), async (req, res) => {
  const aperturaId = parseInt(req.params.id, 10);
  const nuevoEstado = String(req.body.estado || '').trim().toLowerCase();

  if (Number.isNaN(aperturaId) || !['en_camino', 'abierto'].includes(nuevoEstado)) {
    return res.status(400).json({ error: 'Estado inválido. Usa "en_camino" o "abierto".' });
  }

  try {
    const upd = await pool.query(
      `UPDATE solicitudes_apertura
       SET estado = $1::varchar,
           atendido_por = $2::int,
           atendido_en = NOW()
       WHERE id = $3::int
       RETURNING *`,
      [nuevoEstado, req.usuario.id, aperturaId]
    );

    if (!upd.rows[0]) {
      return res.status(404).json({ error: 'Solicitud de apertura no encontrada.' });
    }

    const ap = upd.rows[0];
    const [salonRes, monRes, docRes, matRes] = await Promise.all([
      pool.query('SELECT nombre, bloque, COALESCE(piso, 1) AS piso FROM salones WHERE id = $1::int', [ap.salon_id]),
      pool.query('SELECT nombre, apellidos FROM usuarios WHERE id = $1::int', [req.usuario.id]),
      pool.query('SELECT nombre, apellidos, fcm_token FROM usuarios WHERE id = $1::int', [ap.docente_id]),
      ap.materia_id
        ? pool.query('SELECT nombre FROM materias WHERE id = $1::int', [ap.materia_id])
        : Promise.resolve({ rows: [] }),
    ]);

    const salonNombre = salonRes.rows[0]?.nombre || 'el salón';
    const salonBloque = salonRes.rows[0]?.bloque || 'Bloque';
    const salonPiso = salonRes.rows[0]?.piso || 1;
    const monitorNombre = `${monRes.rows[0]?.nombre || 'Monitor'} ${monRes.rows[0]?.apellidos || ''}`.trim();
    const docenteNombre = `${docRes.rows[0]?.nombre || 'Docente'} ${docRes.rows[0]?.apellidos || ''}`.trim();
    const materiaNombre = matRes.rows[0]?.nombre || '';
    const mensajeDoc =
      nuevoEstado === 'en_camino'
        ? `${monitorNombre} va en camino a abrir el salón ${salonNombre}.`
        : `${monitorNombre} confirmó la apertura del salón ${salonNombre}.`;

    await registrarMovimiento({
      usuario_id: req.usuario.id,
      usuario_nombre: monitorNombre,
      usuario_rol: req.usuario.rol,
      tipo_accion: nuevoEstado === 'en_camino' ? 'APERTURA_EN_CAMINO' : 'APERTURA_SALON',
      descripcion:
        nuevoEstado === 'en_camino'
          ? `Se dirige a abrir el salón ${salonNombre} (${salonBloque} · Piso ${salonPiso}) solicitado por ${docenteNombre}${materiaNombre ? ` — ${materiaNombre}` : ''}`
          : `Confirmó la apertura del salón ${salonNombre} (${salonBloque} · Piso ${salonPiso}) para ${docenteNombre}${materiaNombre ? ` — ${materiaNombre}` : ''}`,
      detalles: {
        apertura_id: ap.id,
        salon_id: ap.salon_id,
        salon: salonNombre,
        bloque: salonBloque,
        docente_id: ap.docente_id,
        docente: docenteNombre,
        materia: materiaNombre,
        estado: nuevoEstado,
      },
    });

    try {
      await pool.query(
        `INSERT INTO notificaciones (usuario_id, solicitud_id, tipo, mensaje)
         VALUES ($1::int, NULL, 'apertura_actualizada', $2::text)`,
        [ap.docente_id, mensajeDoc]
      );
    } catch (notifErr) {
      console.warn('Advertencia notificación docente apertura:', notifErr.message);
    }

    if (docRes.rows[0]?.fcm_token) {
      try {
        await enviarNotificacion(docRes.rows[0].fcm_token, 'Apertura de salón', mensajeDoc, {
          apertura_id: String(ap.id),
        });
      } catch (fcmErr) {
        console.warn('Advertencia FCM docente apertura:', fcmErr.message);
      }
    }

    res.json({ mensaje: mensajeDoc, apertura: ap });
  } catch (error) {
    console.error('ERROR PATCH APERTURA:', error);
    res.status(500).json({ error: 'Error al actualizar el estado de la apertura.' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/solicitudes
// Admin/Monitor: todas las solicitudes
// Docente: solo sus solicitudes
// ─────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  const { rol, id } = req.usuario;
  try {
    await expirarSolicitudesVencidas();
    const selectCols = `
      SELECT s.id,
             s.docente_id,
             s.salon_id,
             s.materia_id,
             s.estado,
             s.hora_solicitud,
             s.hora_inicio,
             s.hora_fin,
             s.expira_en,
             s.aprobado_por,
             s.dia_solicitado,
             TO_CHAR(s.hora_inicio_solicitada, 'HH24:MI') AS hora_inicio_solicitada,
             TO_CHAR(s.hora_fin_solicitada, 'HH24:MI')    AS hora_fin_solicitada,
             u.nombre AS docente,
             sa.nombre AS salon,
             sa.bloque,
             m.nombre AS materia
      FROM solicitudes s
      JOIN usuarios u ON u.id = s.docente_id
      JOIN salones sa ON sa.id = s.salon_id
      JOIN materias m ON m.id = s.materia_id
    `;

    const query =
      rol === 'docente'
        ? `${selectCols} WHERE s.docente_id = $1 ORDER BY s.hora_solicitud DESC`
        : `${selectCols} ORDER BY s.hora_solicitud DESC`;
    const params = rol === 'docente' ? [id] : [];

    const resultado = await pool.query(query, params);
    res.json(resultado.rows);
  } catch (error) {
    console.error('ERROR GET SOLICITUDES:', error);
    res.status(500).json({ error: 'Error al obtener solicitudes.' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/solicitudes
// Docente solicita un salón con día y franja horaria validados.
// Regla de oro: solo permite crear si el salón Y el docente están
// 100% disponibles en el día y hora solicitados.
// ─────────────────────────────────────────────────────────────
router.post('/', soloRoles('docente'), async (req, res) => {
  const { salon_id, materia_id, dia, hora_inicio, hora_fin } = req.body;
  const docente_id = req.usuario.id;
  const docente_email = req.usuario.email;

  if (!salon_id || !materia_id || !dia || !hora_inicio || !hora_fin) {
    return res.status(400).json({
      error: 'Materia, día, hora de inicio, hora de fin y salón son obligatorios.',
    });
  }

  const diaNorm = normalizarDia(dia);
  const horaIniNorm = normalizarHora(hora_inicio);
  const horaFinNorm = normalizarHora(hora_fin);
  const salonIdNum = parseInt(salon_id, 10);
  const materiaIdNum = parseInt(materia_id, 10);

  if (!DIAS_VALIDOS.has(diaNorm)) {
    return res.status(400).json({ error: 'Selecciona un día válido (Lunes a Sábado).' });
  }
  if (!horaIniNorm || !horaFinNorm) {
    return res.status(400).json({ error: 'Formato de hora inválido.' });
  }
  const iniMin = horaAMinutos(horaIniNorm);
  const finMin = horaAMinutos(horaFinNorm);
  if (finMin <= iniMin) {
    return res.status(400).json({ error: 'La hora de fin debe ser posterior a la hora de inicio.' });
  }
  if (iniMin < 360 || finMin > 1320) {
    return res.status(400).json({ error: 'El horario debe estar dentro de la jornada válida (06:00 AM a 10:00 PM).' });
  }
  if (Number.isNaN(salonIdNum) || Number.isNaN(materiaIdNum)) {
    return res.status(400).json({ error: 'Identificadores de salón o materia inválidos.' });
  }

  await expirarSolicitudesVencidas();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Verificar que el docente esté activo
    const docenteRes = await client.query(
      'SELECT id, nombre, email, activo FROM usuarios WHERE id = $1::int',
      [docente_id]
    );
    if (!docenteRes.rows[0] || docenteRes.rows[0].activo === false) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Tu cuenta de docente está inactiva y no puedes solicitar salones.' });
    }

    // Verificar que la materia esté asignada al docente (docente_materias o horarios_fijos activos)
    const tieneMateria = await client.query(
      `SELECT 1
       FROM docente_materias
       WHERE usuario_id = $1::int AND materia_id = $2::int
       UNION
       SELECT 1
       FROM horarios_fijos
       WHERE activo = TRUE
         AND materia_id = $2::int
         AND (docente_id = $1::int OR LOWER(TRIM(docente_email)) = LOWER(TRIM($3)))
       LIMIT 1`,
      [docente_id, materiaIdNum, docente_email || '']
    );
    if (!tieneMateria.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Esa materia no está asignada a tu perfil.' });
    }

    // REGLA DE ORO: validar disponibilidad exacta de salón + día + hora + docente
    const evalDisp = await evaluarDisponibilidadFranja(client, {
      docenteId: docente_id,
      docenteEmail: docente_email,
      salonId: salonIdNum,
      diaNorm,
      horaIniNorm,
      horaFinNorm,
    });

    if (!evalDisp.docente_disponible) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: evalDisp.motivo_docente || 'Ya tienes otra actividad programada en esa franja horaria.',
      });
    }

    if (!evalDisp.salon_disponible) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: evalDisp.motivo_salon || 'El salón no está disponible en el día y horario seleccionados.',
      });
    }

    const salonRes = await client.query('SELECT id, nombre, bloque FROM salones WHERE id = $1::int', [salonIdNum]);
    const salon = salonRes.rows[0];

    // Crear la solicitud con día y franja horaria
    const nueva = await client.query(
      `INSERT INTO solicitudes
         (docente_id, salon_id, materia_id, dia_solicitado, hora_inicio_solicitada, hora_fin_solicitada)
       VALUES ($1::int, $2::int, $3::int, $4::varchar, $5::time, $6::time)
       RETURNING *`,
      [docente_id, salonIdNum, materiaIdNum, diaNorm, `${horaIniNorm}:00`, `${horaFinNorm}:00`]
    );

    await client.query('COMMIT');

    // Notificar a admins y monitores
    const diaLabel = ETIQUETAS_DIA[diaNorm] || diaNorm;
    const matInfoRes = await pool.query('SELECT nombre FROM materias WHERE id = $1::int', [materiaIdNum]);
    const matNombreSol = matInfoRes.rows[0]?.nombre || 'Asignatura';
    const mensaje = `${docenteRes.rows[0].nombre} solicitó el salón ${salon.nombre} (${salon.bloque}) para ${matNombreSol} el ${diaLabel} de ${formatearHora12h(horaIniNorm)} a ${formatearHora12h(horaFinNorm)}`;
    await notificarAdminsYMonitores('nueva_solicitud', mensaje, nueva.rows[0].id);

    await registrarMovimiento({
      usuario_id: docente_id,
      usuario_rol: 'docente',
      tipo_accion: 'SOLICITUD_SALON',
      descripcion: mensaje,
      detalles: {
        solicitud_id: nueva.rows[0].id,
        salon_id: salonIdNum,
        salon: salon.nombre,
        materia: matNombreSol,
        dia: diaNorm,
        hora_inicio: horaIniNorm,
        hora_fin: horaFinNorm,
      },
    });

    res.status(201).json({
      mensaje: `Solicitud enviada para el salón ${salon.nombre} (${diaLabel} ${formatearHora12h(horaIniNorm)} - ${formatearHora12h(horaFinNorm)}). Espera aprobación.`,
      solicitud: nueva.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR POST SOLICITUD:', error);
    res.status(500).json({ error: 'Error al crear la solicitud.' });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────────────────────
// PATCH /api/solicitudes/:id/aprobar
// Admin o Monitor aprueban la solicitud
// ─────────────────────────────────────────────────────────────
router.patch('/:id/aprobar', soloRoles('administrador', 'monitor'), async (req, res) => {
  const { id } = req.params;
  const aprobado_por = req.usuario.id;

  await expirarSolicitudesVencidas();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const solicitud = await client.query(
      `SELECT s.*,
              TO_CHAR(s.hora_inicio_solicitada, 'HH24:MI') AS h_ini_sol,
              TO_CHAR(s.hora_fin_solicitada, 'HH24:MI') AS h_fin_sol,
              u.email AS docente_email
       FROM solicitudes s
       JOIN usuarios u ON u.id = s.docente_id
       WHERE s.id = $1::int AND s.estado = 'pendiente'`,
      [id]
    );
    if (!solicitud.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Solicitud no encontrada o ya procesada.' });
    }

    const s = solicitud.rows[0];

    // Revalidar franja si la solicitud tiene día y horario
    if (s.dia_solicitado && s.h_ini_sol && s.h_fin_sol) {
      const check = await evaluarDisponibilidadFranja(client, {
        docenteId: s.docente_id,
        docenteEmail: s.docente_email,
        salonId: s.salon_id,
        diaNorm: normalizarDia(s.dia_solicitado),
        horaIniNorm: s.h_ini_sol,
        horaFinNorm: s.h_fin_sol,
        excludeSolicitudId: s.id,
      });
      if (!check.salon_disponible) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: `No se puede aprobar: ${check.motivo_salon}`,
        });
      }
      if (!check.docente_disponible) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: `No se puede aprobar: ${check.motivo_docente}`,
        });
      }
    }

    // Calcular fecha/hora exacta de expiración según el día y hora fin solicitados
    const expiraEn =
      s.dia_solicitado && s.h_fin_sol
        ? calcularExpiracionSolicitud(normalizarDia(s.dia_solicitado), s.h_fin_sol, new Date())
        : null;

    // Actualizar solicitud
    await client.query(
      `UPDATE solicitudes
       SET estado = 'aprobada',
           hora_inicio = NOW(),
           aprobado_por = $1::int,
           expira_en = $3::timestamptz
       WHERE id = $2::int`,
      [aprobado_por, id, expiraEn ? expiraEn.toISOString() : null]
    );
    // Marcar salón como ocupado
    await client.query('UPDATE salones SET disponible = FALSE WHERE id = $1::int', [s.salon_id]);

    await client.query('COMMIT');

    // Notificar al docente y registrar en auditoría/historial del actor
    const [docenteRes, salonRes, matRes, actorRes] = await Promise.all([
      pool.query('SELECT nombre, apellidos, fcm_token FROM usuarios WHERE id = $1::int', [s.docente_id]),
      pool.query('SELECT nombre, bloque FROM salones WHERE id = $1::int', [s.salon_id]),
      pool.query('SELECT nombre FROM materias WHERE id = $1::int', [s.materia_id]),
      pool.query('SELECT nombre, apellidos FROM usuarios WHERE id = $1::int', [aprobado_por]),
    ]);
    const docenteNombre = `${docenteRes.rows[0]?.nombre || 'Docente'} ${docenteRes.rows[0]?.apellidos || ''}`.trim();
    const actorNombre = `${actorRes.rows[0]?.nombre || req.usuario.rol} ${actorRes.rows[0]?.apellidos || ''}`.trim();
    const salonNombre = salonRes.rows[0]?.nombre || 'Salón';
    const salonBloque = salonRes.rows[0]?.bloque || 'Bloque';
    const materiaNombre = matRes.rows[0]?.nombre || 'Materia';
    const franjaTxt =
      s.dia_solicitado && s.h_ini_sol && s.h_fin_sol
        ? ` (${ETIQUETAS_DIA[normalizarDia(s.dia_solicitado)] || s.dia_solicitado} ${formatearHora12h(s.h_ini_sol)} - ${formatearHora12h(s.h_fin_sol)})`
        : '';

    const mensaje = `Tu solicitud para ${salonNombre} fue aprobada`;

    await pool.query(
      `INSERT INTO notificaciones (usuario_id, solicitud_id, tipo, mensaje) VALUES ($1,$2,$3,$4)`,
      [s.docente_id, id, 'solicitud_aprobada', mensaje]
    );
    if (docenteRes.rows[0]?.fcm_token) {
      await enviarNotificacion(docenteRes.rows[0].fcm_token, 'Solicitud aprobada', mensaje, { solicitud_id: String(id) });
    }

    await registrarMovimiento({
      usuario_id: aprobado_por,
      usuario_nombre: actorNombre,
      usuario_rol: req.usuario.rol,
      tipo_accion: 'APROBAR_SOLICITUD_SALON',
      descripcion: `Aprobó el espacio Salón ${salonNombre} (${salonBloque}) para ${docenteNombre} — ${materiaNombre}${franjaTxt}`,
      detalles: {
        solicitud_id: s.id,
        salon_id: s.salon_id,
        salon: salonNombre,
        docente_id: s.docente_id,
        docente: docenteNombre,
        materia: materiaNombre,
      },
    });

    res.json({ mensaje: 'Solicitud aprobada. Salón marcado como ocupado.' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR APROBAR SOLICITUD:', error);
    res.status(500).json({ error: 'Error al aprobar la solicitud.' });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────────────────────
// PATCH /api/solicitudes/:id/rechazar
// Admin o Monitor rechazan la solicitud
// ─────────────────────────────────────────────────────────────
router.patch('/:id/rechazar', soloRoles('administrador', 'monitor'), async (req, res) => {
  const { id } = req.params;

  try {
    const solicitud = await pool.query(
      `UPDATE solicitudes
       SET estado = 'rechazada'
       WHERE id = $1::int AND estado = 'pendiente'
       RETURNING *,
                 TO_CHAR(hora_inicio_solicitada, 'HH24:MI') AS h_ini_sol,
                 TO_CHAR(hora_fin_solicitada, 'HH24:MI') AS h_fin_sol`,
      [id]
    );
    if (!solicitud.rows[0]) {
      return res.status(404).json({ error: 'Solicitud no encontrada o ya procesada.' });
    }

    const s = solicitud.rows[0];
    const [docenteRes, salonRes, matRes, actorRes] = await Promise.all([
      pool.query('SELECT nombre, apellidos, fcm_token FROM usuarios WHERE id = $1::int', [s.docente_id]),
      pool.query('SELECT nombre, bloque FROM salones WHERE id = $1::int', [s.salon_id]),
      pool.query('SELECT nombre FROM materias WHERE id = $1::int', [s.materia_id]),
      pool.query('SELECT nombre, apellidos FROM usuarios WHERE id = $1::int', [req.usuario.id]),
    ]);
    const docenteNombre = `${docenteRes.rows[0]?.nombre || 'Docente'} ${docenteRes.rows[0]?.apellidos || ''}`.trim();
    const actorNombre = `${actorRes.rows[0]?.nombre || req.usuario.rol} ${actorRes.rows[0]?.apellidos || ''}`.trim();
    const salonNombre = salonRes.rows[0]?.nombre || 'Salón';
    const salonBloque = salonRes.rows[0]?.bloque || 'Bloque';
    const materiaNombre = matRes.rows[0]?.nombre || 'Materia';
    const franjaTxt =
      s.dia_solicitado && s.h_ini_sol && s.h_fin_sol
        ? ` (${ETIQUETAS_DIA[normalizarDia(s.dia_solicitado)] || s.dia_solicitado} ${formatearHora12h(s.h_ini_sol)} - ${formatearHora12h(s.h_fin_sol)})`
        : '';

    const mensaje = `Tu solicitud para ${salonNombre} fue rechazada`;

    await pool.query(
      `INSERT INTO notificaciones (usuario_id, solicitud_id, tipo, mensaje) VALUES ($1,$2,$3,$4)`,
      [s.docente_id, id, 'solicitud_rechazada', mensaje]
    );
    if (docenteRes.rows[0]?.fcm_token) {
      await enviarNotificacion(docenteRes.rows[0].fcm_token, 'Solicitud rechazada', mensaje);
    }

    await registrarMovimiento({
      usuario_id: req.usuario.id,
      usuario_nombre: actorNombre,
      usuario_rol: req.usuario.rol,
      tipo_accion: 'RECHAZAR_SOLICITUD_SALON',
      descripcion: `Rechazó el espacio Salón ${salonNombre} (${salonBloque}) solicitado por ${docenteNombre} — ${materiaNombre}${franjaTxt}`,
      detalles: {
        solicitud_id: s.id,
        salon_id: s.salon_id,
        salon: salonNombre,
        docente_id: s.docente_id,
        docente: docenteNombre,
        materia: materiaNombre,
      },
    });

    res.json({ mensaje: 'Solicitud rechazada.' });
  } catch (error) {
    res.status(500).json({ error: 'Error al rechazar la solicitud.' });
  }
});

// ─────────────────────────────────────────────────────────────
// PATCH /api/solicitudes/:id/finalizar
// Docente libera el salón cuando termina de usarlo
// ─────────────────────────────────────────────────────────────
router.patch('/:id/finalizar', soloRoles('docente'), async (req, res) => {
  const { id } = req.params;
  const docente_id = req.usuario.id;

  await expirarSolicitudesVencidas();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const solicitud = await client.query(
      "SELECT * FROM solicitudes WHERE id = $1::int AND docente_id = $2::int AND estado = 'aprobada'",
      [id, docente_id]
    );
    if (!solicitud.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Solicitud no encontrada o no está activa.' });
    }

    const s = solicitud.rows[0];

    // Marcar como finalizada y registrar hora_fin
    await client.query(
      "UPDATE solicitudes SET estado = 'finalizada', hora_fin = NOW() WHERE id = $1::int",
      [id]
    );

    // Liberar el salón únicamente si no tiene otros horarios fijos activos ni otras solicitudes aprobadas
    const ocupacionesRestantes = await client.query(
      `SELECT
         (SELECT COUNT(*)::int FROM horarios_fijos WHERE salon_id = $1::int AND activo = TRUE) +
         (SELECT COUNT(*)::int FROM solicitudes WHERE salon_id = $1::int AND estado = 'aprobada') AS total`,
      [s.salon_id]
    );
    if ((ocupacionesRestantes.rows[0]?.total || 0) === 0) {
      await client.query('UPDATE salones SET disponible = TRUE WHERE id = $1::int', [s.salon_id]);
    }

    // Crear registro en historial
    await client.query(
      `INSERT INTO historial (solicitud_id, docente_id, salon_id, materia_id, hora_inicio, hora_fin)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [id, s.docente_id, s.salon_id, s.materia_id, s.hora_inicio]
    );

    await client.query('COMMIT');

    const salon   = await pool.query('SELECT nombre, bloque FROM salones WHERE id = $1::int', [s.salon_id]);
    const docente = await pool.query('SELECT nombre FROM usuarios WHERE id = $1::int', [docente_id]);
    const mensaje = `${docente.rows[0].nombre} liberó el ${salon.rows[0].nombre} (${salon.rows[0].bloque})`;
    await notificarAdminsYMonitores('salon_liberado', mensaje, id);

    await registrarMovimiento({
      usuario_id: docente_id,
      usuario_rol: 'docente',
      tipo_accion: 'LIBERAR_SALON_SOLICITUD',
      descripcion: `Docente liberó el salón ${salon.rows[0].nombre} (${salon.rows[0].bloque}) tras finalizar uso`,
      detalles: { solicitud_id: id, salon_id: s.salon_id, salon: salon.rows[0].nombre },
    });

    res.json({ mensaje: 'Salón liberado.' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error);
    res.status(500).json({ error: 'Error al finalizar la solicitud.' });
  } finally {
    client.release();
  }
});

module.exports = router;
