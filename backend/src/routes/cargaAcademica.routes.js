const express  = require('express');
const multer   = require('multer');
const XLSX     = require('xlsx');
const crypto   = require('crypto');
const bcrypt   = require('bcryptjs');
const pool     = require('../config/db');
const { verificarToken } = require('../middlewares/auth.middleware');
const { soloRoles }      = require('../middlewares/roles.middleware');
const { optimizarLote }  = require('../services/optimizador.service');
const { registrarMovimiento } = require('../services/auditoria.service');

const router  = express.Router();
const upload  = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.use(verificarToken);

// ─────────────────────────────────────────────────────────────
// Helpers de normalización, horarios y validaciones
// ─────────────────────────────────────────────────────────────
const DIAS_VALIDOS = new Set(['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_JORNADA_MIN = 6 * 60;   // 06:00 AM
const MAX_JORNADA_MIN = 22 * 60;  // 10:00 PM

function normalizarDia(valor) {
  return String(valor || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizarEmail(valor) {
  return String(valor || '').trim().toLowerCase();
}

function normalizarHora(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor === 'number' && valor >= 0 && valor < 1) {
    const totalMin = Math.round(valor * 24 * 60);
    const hh = Math.floor(totalMin / 60) % 24;
    const mm = totalMin % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  const str = String(valor).trim();
  const match = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const hh = parseInt(match[1], 10);
  const mm = parseInt(match[2], 10);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function horaAMinutos(horaStr) {
  const norm = normalizarHora(horaStr);
  if (!norm) return NaN;
  const [hh, mm] = norm.split(':').map(Number);
  return hh * 60 + mm;
}

function rangosSeSolapan(inicioA, finA, inicioB, finB) {
  return inicioA < finB && inicioB < finA;
}

function formatearHora12h(horaStr) {
  const norm = normalizarHora(horaStr);
  if (!norm) return String(horaStr || '');
  const [hh, mm] = norm.split(':').map(Number);
  const periodo = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${periodo}`;
}

function estadoACodigo(estadoDb) {
  const mapa = {
    sin_conflicto: 'SIN_CONFLICTO',
    reasignado: 'REASIGNADA',
    sin_solucion: 'SIN_SOLUCION',
    aprobado: 'APROBADA',
    rechazado: 'RECHAZADA',
    pendiente: 'PENDIENTE',
  };
  return mapa[estadoDb] || String(estadoDb || '').toUpperCase();
}

const SQL_SELECT_RESULTADO = `
  SELECT
    ca.id                               AS carga_id,
    ap.id                               AS asignacion_id,
    ca.lote_id,
    ca.codigo_materia,
    ca.nombre_materia,
    ca.docente_id,
    COALESCE(NULLIF(TRIM(ca.docente_email), ''), NULLIF(TRIM(ca.docente_nombre_original), ''), u.email) AS docente_email,
    COALESCE(
      NULLIF(TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellidos, ''))), ''),
      CASE
        WHEN COALESCE(NULLIF(TRIM(ca.docente_email), ''), NULLIF(TRIM(ca.docente_nombre_original), '')) IS NOT NULL
        THEN 'Pendiente registro: ' || COALESCE(NULLIF(TRIM(ca.docente_email), ''), NULLIF(TRIM(ca.docente_nombre_original), ''))
        ELSE NULL
      END
    )                                   AS docente,
    ca.grupo,
    COALESCE(ca.estudiantes, 0)         AS estudiantes,
    COALESCE(ap.dia_original, ca.dia)   AS dia_original,
    TO_CHAR(COALESCE(ap.hora_inicio_original, ca.hora_inicio), 'HH24:MI') AS hora_inicio_original,
    TO_CHAR(COALESCE(ap.hora_fin_original, ca.hora_fin), 'HH24:MI')       AS hora_fin_original,
    COALESCE(ap.salon_original_id, ca.salon_id)                           AS salon_original_id,
    COALESCE(so.nombre, NULLIF(TRIM(ca.salon_nombre_original), ''))       AS salon_original,
    so.capacidad                        AS salon_original_capacidad,
    COALESCE(hf.salon_id, ap.salon_propuesto_id)                          AS salon_propuesto_id,
    COALESCE(shf.nombre, sp.nombre)     AS salon_propuesto,
    COALESCE(shf.nombre, sp.nombre)     AS salon_final_nombre,
    COALESCE(shf.nombre, sp.nombre)     AS salon_asignado_codigo,
    COALESCE(shf.capacidad, sp.capacidad) AS salon_propuesto_capacidad,
    COALESCE(hf.dia, ap.dia_propuesto)  AS dia_propuesto,
    TO_CHAR(COALESCE(hf.hora_inicio, ap.hora_inicio_propuesta), 'HH24:MI') AS hora_inicio_propuesta,
    TO_CHAR(COALESCE(hf.hora_fin, ap.hora_fin_propuesta), 'HH24:MI')       AS hora_fin_propuesta,
    COALESCE(ap.tuvo_conflicto, FALSE)  AS tuvo_conflicto,
    ap.motivo_cambio,
    COALESCE(ap.tiene_solucion, FALSE)  AS tiene_solucion,
    ap.razon_sin_solucion,
    CASE
      WHEN ca.estado = 'aprobado' OR ap.estado_aprobacion = 'aprobado'
      THEN COALESCE(NULLIF(TRIM(ap.motivo_cambio), ''), 'Aprobada en el horario oficial')
      ELSE COALESCE(NULLIF(TRIM(ap.razon_sin_solucion), ''), NULLIF(TRIM(ap.motivo_cambio), ''))
    END                                 AS motivo,
    COALESCE(ap.estado_aprobacion, 'pendiente') AS estado_aprobacion,
    ca.estado
  FROM carga_academica ca
  LEFT JOIN usuarios u  ON u.id = ca.docente_id
  LEFT JOIN LATERAL (
    SELECT *
    FROM asignaciones_propuestas
    WHERE carga_academica_id = ca.id
    ORDER BY id DESC
    LIMIT 1
  ) ap ON TRUE
  LEFT JOIN salones so  ON so.id = COALESCE(ap.salon_original_id, ca.salon_id)
  LEFT JOIN salones sp  ON sp.id = ap.salon_propuesto_id
  LEFT JOIN LATERAL (
    SELECT *
    FROM horarios_fijos
    WHERE origen_asignacion_id = ap.id AND activo = TRUE
    ORDER BY id DESC
    LIMIT 1
  ) hf ON TRUE
  LEFT JOIN salones shf ON shf.id = hf.salon_id
`;

async function obtenerOCrearMateria(client, { codigo_materia, nombre_materia, grupo }) {
  const nombreLimpio = String(nombre_materia || '').trim();
  const codigoLimpio = String(codigo_materia || '').trim();
  const grupoLimpio  = String(grupo || 'Grupo 01').trim() || 'Grupo 01';

  if (codigoLimpio) {
    const porCodigoGrupo = await client.query(
      `SELECT id FROM materias
       WHERE LOWER(TRIM(codigo)) = LOWER($1) AND LOWER(TRIM(COALESCE(grupo, ''))) = LOWER($2)
       LIMIT 1`,
      [codigoLimpio, grupoLimpio]
    );
    if (porCodigoGrupo.rows[0]) return porCodigoGrupo.rows[0].id;
  }

  const porNombre = await client.query(
    `SELECT id FROM materias
     WHERE LOWER(TRIM(nombre)) = LOWER($1)
     ORDER BY CASE WHEN LOWER(TRIM(COALESCE(grupo, ''))) = LOWER($2) THEN 0 ELSE 1 END, id ASC
     LIMIT 1`,
    [nombreLimpio, grupoLimpio]
  );
  if (porNombre.rows[0]) return porNombre.rows[0].id;

  const codigoFinal = codigoLimpio || `MAT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  try {
    const creada = await client.query(
      'INSERT INTO materias (nombre, codigo, grupo) VALUES ($1, $2, $3) RETURNING id',
      [nombreLimpio, codigoFinal, grupoLimpio]
    );
    return creada.rows[0].id;
  } catch (err) {
    if (err.code === '23505') {
      const existente = await client.query(
        'SELECT id FROM materias WHERE LOWER(TRIM(codigo)) = LOWER($1) LIMIT 1',
        [codigoFinal]
      );
      if (existente.rows[0]) return existente.rows[0].id;
    }
    throw err;
  }
}

function claveMateriaGrupo(codigoMateria, nombreMateria, grupo) {
  const g = String(grupo || '').trim().toLowerCase();
  if (!g) return null;
  const cod = String(codigoMateria || '').trim().toLowerCase()
    || String(nombreMateria || '').trim().toLowerCase();
  if (!cod) return null;
  return `${cod}::${g}`;
}

function etiquetaClase(codigoMateria, nombreMateria, grupo) {
  const base = String(codigoMateria || '').trim() || String(nombreMateria || '').trim() || 'otra clase';
  const g = String(grupo || '').trim();
  return g ? `${base} (Grupo ${g})` : base;
}

function mismoDocente(idA, emailA, idB, emailB) {
  if (idA && idB && Number(idA) === Number(idB)) return true;
  const eA = normalizarEmail(emailA);
  const eB = normalizarEmail(emailB);
  return Boolean(eA && eB && eA === eB);
}

async function verificarUsuarioDocente(db, email) {
  const emailNorm = normalizarEmail(email);
  if (!emailNorm) {
    return { docenteId: null, rol: null, advertenciaRol: null };
  }
  const uRes = await db.query(
    `SELECT u.id, r.nombre AS rol
     FROM usuarios u
     JOIN roles r ON r.id = u.rol_id
     WHERE LOWER(TRIM(u.email)) = LOWER($1)
     LIMIT 1`,
    [emailNorm]
  );
  if (!uRes.rows[0]) {
    return { docenteId: null, rol: null, advertenciaRol: null };
  }
  const { id, rol } = uRes.rows[0];
  const esDocente = String(rol || '').trim().toLowerCase() === 'docente';
  return {
    docenteId: id,
    rol,
    advertenciaRol: esDocente
      ? null
      : `Aviso: el correo ${emailNorm} está registrado con rol "${rol}" (no docente).`,
  };
}

async function obtenerOcupacionesActivas(db, { diaNorm, loteId, excludeItemId, soloFijos = false }) {
  // 1. Horarios fijos activos en la agenda oficial
  const fijosRes = await db.query(
    `SELECT hf.id, hf.salon_id, hf.docente_id,
            LOWER(TRIM(COALESCE(hf.docente_email, u.email, ''))) AS docente_email,
            TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
            TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin,
            COALESCE(m.codigo, '')             AS codigo_materia,
            COALESCE(m.nombre, 'Clase fija')   AS materia_nombre,
            COALESCE(hf.grupo, '')             AS grupo
     FROM horarios_fijos hf
     LEFT JOIN materias m ON m.id = hf.materia_id
     LEFT JOIN usuarios u ON u.id = hf.docente_id
     WHERE hf.activo = TRUE
       AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $1`,
    [diaNorm]
  );

  const ocupaciones = fijosRes.rows.map((r) => ({
    origen: 'fijo',
    salon_id: r.salon_id,
    docente_id: r.docente_id,
    docente_email: r.docente_email || '',
    codigo_materia: r.codigo_materia || '',
    materia_nombre: r.materia_nombre || 'Clase fija',
    grupo: r.grupo || '',
    clave_mg: claveMateriaGrupo(r.codigo_materia, r.materia_nombre, r.grupo),
    hora_inicio: r.hora_inicio,
    hora_fin: r.hora_fin,
    inicio_min: horaAMinutos(r.hora_inicio),
    fin_min: horaAMinutos(r.hora_fin),
    etiqueta: etiquetaClase(r.codigo_materia, r.materia_nombre, r.grupo),
  }));

  // 2. Otros ítems activos del mismo lote (pendientes / sin_conflicto / reasignados)
  if (!soloFijos && loteId && UUID_REGEX.test(String(loteId))) {
    const params = [loteId, diaNorm];
    let filtroExclude = '';
    if (excludeItemId && /^\d+$/.test(String(excludeItemId))) {
      params.push(parseInt(excludeItemId, 10));
      filtroExclude = `AND ca.id != $3`;
    }

    const loteRes = await db.query(
      `SELECT ca.id,
              COALESCE(ap.salon_propuesto_id, CASE WHEN ca.estado != 'sin_solucion' THEN ca.salon_id ELSE NULL END) AS salon_id,
              ca.docente_id,
              LOWER(TRIM(COALESCE(NULLIF(ca.docente_email, ''), NULLIF(ca.docente_nombre_original, ''), u.email, ''))) AS docente_email,
              TO_CHAR(COALESCE(ap.hora_inicio_propuesta, ca.hora_inicio), 'HH24:MI') AS hora_inicio,
              TO_CHAR(COALESCE(ap.hora_fin_propuesta, ca.hora_fin), 'HH24:MI')       AS hora_fin,
              COALESCE(ca.codigo_materia, '')                                        AS codigo_materia,
              ca.nombre_materia                                                      AS materia_nombre,
              COALESCE(ca.grupo, '')                                                 AS grupo
       FROM carga_academica ca
       LEFT JOIN usuarios u ON u.id = ca.docente_id
       LEFT JOIN LATERAL (
         SELECT *
         FROM asignaciones_propuestas
         WHERE carga_academica_id = ca.id
         ORDER BY id DESC
         LIMIT 1
       ) ap ON TRUE
       WHERE ca.lote_id = $1
         AND ca.estado NOT IN ('rechazado', 'aprobado')
         AND COALESCE(ap.estado_aprobacion, 'pendiente') != 'rechazado'
         AND LOWER(TRANSLATE(TRIM(COALESCE(ap.dia_propuesto, ca.dia)), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $2
         ${filtroExclude}`,
      params
    );

    for (const r of loteRes.rows) {
      ocupaciones.push({
        origen: 'lote',
        item_id: r.id,
        salon_id: r.salon_id,
        docente_id: r.docente_id,
        docente_email: r.docente_email || '',
        codigo_materia: r.codigo_materia || '',
        materia_nombre: r.materia_nombre,
        grupo: r.grupo || '',
        clave_mg: claveMateriaGrupo(r.codigo_materia, r.materia_nombre, r.grupo),
        hora_inicio: r.hora_inicio,
        hora_fin: r.hora_fin,
        inicio_min: horaAMinutos(r.hora_inicio),
        fin_min: horaAMinutos(r.hora_fin),
        etiqueta: etiquetaClase(r.codigo_materia, r.materia_nombre, r.grupo),
      });
    }
  }

  return ocupaciones;
}

/**
 * Evaluador centralizado de las 5 reglas de negocio obligatorias:
 *  1) Coherencia temporal (lunes-sabado, 06:00-22:00, fin > inicio)
 *  2) Unicidad de (codigo_materia, grupo) — NUNCA omisible con forzarCapacidad
 *  3) Unicidad horaria del docente (docente_id o docente_email) — NUNCA omisible
 *  4) Unicidad física del salón — NUNCA omisible
 *  5) Capacidad del salón >= estudiantes — solo omisible si forzarCapacidad === true
 */
async function evaluarReglasNegocio(db, {
  diaNorm,
  horaInicio,
  horaFin,
  salonObj,
  docenteId,
  docenteEmail,
  codigoMateria,
  nombreMateria,
  grupo,
  estudiantes = 0,
  loteId = null,
  excludeItemId = null,
  soloFijos = false,
  forzarCapacidad = false,
}) {
  const iniMin = horaAMinutos(horaInicio);
  const finMin = horaAMinutos(horaFin);

  if (
    !DIAS_VALIDOS.has(diaNorm) ||
    Number.isNaN(iniMin) ||
    Number.isNaN(finMin) ||
    finMin <= iniMin ||
    iniMin < MIN_JORNADA_MIN ||
    finMin > MAX_JORNADA_MIN
  ) {
    return {
      ok: false,
      tipoConflicto: 'horario',
      motivo: 'Franja horaria inválida: debe estar entre 06:00 AM y 10:00 PM de lunes a sábado con hora fin mayor a hora inicio.',
      conflictoCapacidadForzada: false,
    };
  }

  const ocupaciones = await obtenerOcupacionesActivas(db, {
    diaNorm,
    loteId,
    excludeItemId,
    soloFijos,
  });

  const solapadas = ocupaciones.filter((o) =>
    rangosSeSolapan(iniMin, finMin, o.inicio_min, o.fin_min)
  );

  // Regla 3: Unicidad de (codigo_materia, grupo) — NUNCA se omite
  const claveMg = claveMateriaGrupo(codigoMateria, nombreMateria, grupo);
  if (claveMg) {
    const conflictoGrupo = solapadas.find((o) => o.clave_mg && o.clave_mg === claveMg);
    if (conflictoGrupo) {
      return {
        ok: false,
        tipoConflicto: 'grupo',
        motivo: `Grupo duplicado: ${conflictoGrupo.etiqueta} ya tiene clase el ${diaNorm} (${formatearHora12h(conflictoGrupo.hora_inicio)} – ${formatearHora12h(conflictoGrupo.hora_fin)}). Cambia el horario o descarta la fila duplicada.`,
        conflictoCapacidadForzada: false,
      };
    }
  }

  // Regla 1: Unicidad horaria del docente — NUNCA se omite
  const conflictoDocente = solapadas.find((o) =>
    mismoDocente(docenteId, docenteEmail, o.docente_id, o.docente_email)
  );
  if (conflictoDocente) {
    return {
      ok: false,
      tipoConflicto: 'docente',
      motivo: `Cruce de docente: ya dicta ${conflictoDocente.etiqueta} el ${diaNorm} (${formatearHora12h(conflictoDocente.hora_inicio)} – ${formatearHora12h(conflictoDocente.hora_fin)}). Cambia el día o la franja horaria.`,
      conflictoCapacidadForzada: false,
    };
  }

  // Regla 2: Unicidad física del salón — NUNCA se omite
  if (!salonObj) {
    return {
      ok: false,
      tipoConflicto: 'salon',
      motivo: 'Sin salón asignado. Selecciona un salón disponible.',
      conflictoCapacidadForzada: false,
    };
  }

  const conflictoSalon = solapadas.find((o) => o.salon_id === salonObj.id);
  if (conflictoSalon) {
    return {
      ok: false,
      tipoConflicto: 'salon',
      motivo: `Choque en ${salonObj.nombre} (${formatearHora12h(conflictoSalon.hora_inicio)} – ${formatearHora12h(conflictoSalon.hora_fin)}) con ${conflictoSalon.etiqueta}.`,
      conflictoCapacidadForzada: false,
    };
  }

  // Regla 5d: Capacidad — único aspecto que forzarCapacidad puede omitir
  const capacidadSalon = Number(salonObj.capacidad) || 0;
  const numEst = Number(estudiantes) || 0;
  const excesoCapacidad = numEst > 0 && numEst > capacidadSalon;

  if (excesoCapacidad && !forzarCapacidad) {
    return {
      ok: false,
      tipoConflicto: 'capacidad',
      motivo: `Capacidad insuficiente: ${numEst} est. en ${salonObj.nombre} (cap. ${capacidadSalon}).`,
      conflictoCapacidadForzada: false,
    };
  }

  return {
    ok: true,
    tipoConflicto: null,
    motivo: null,
    conflictoCapacidadForzada: excesoCapacidad && forzarCapacidad,
  };
}

// Helper: verificar contraseña real del administrador autenticado
async function verificarPasswordAdmin(usuarioId, password) {
  const clave = String(password || '');
  if (!clave.trim()) return false;
  const userRes = await pool.query(
    `SELECT u.password_hash, u.activo, r.nombre AS rol
     FROM usuarios u
     JOIN roles r ON r.id = u.rol_id
     WHERE u.id = $1::int
     LIMIT 1`,
    [usuarioId]
  );
  const admin = userRes.rows[0];
  if (!admin || !admin.activo || admin.rol !== 'administrador' || !admin.password_hash) {
    return false;
  }
  return bcrypt.compare(clave, admin.password_hash);
}

// ─────────────────────────────────────────────────────────────
// POST /api/carga-academica/verificar-password-admin
// Valida en vivo la contraseña del administrador antes de habilitar
// el botón "Confirmar y liberar todos los salones".
// ─────────────────────────────────────────────────────────────
router.post('/verificar-password-admin', soloRoles('administrador'), async (req, res) => {
  try {
    const { password } = req.body || {};
    if (!password || !String(password).trim()) {
      return res.json({ valida: false, error: 'Ingresa tu contraseña de administrador.' });
    }
    const valida = await verificarPasswordAdmin(req.usuario.id, password);
    if (!valida) {
      return res.json({
        valida: false,
        error: 'Contraseña incorrecta. No puedes liberar los salones.',
      });
    }
    return res.json({ valida: true });
  } catch (error) {
    console.error('ERROR VERIFICAR PASSWORD ADMIN:', error);
    return res.status(500).json({ valida: false, error: 'Error al verificar la contraseña.' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/carga-academica/liberar-salones
// Cierre de semestre: exige contraseña válida del administrador,
// finaliza horarios fijos activos y solicitudes/reservas abiertas,
// marca lotes cerrados (si existe la tabla) y deja TODOS los salones
// disponibles sin eliminar infraestructura.
// ─────────────────────────────────────────────────────────────
router.post('/liberar-salones', soloRoles('administrador'), async (req, res) => {
  const { password } = req.body || {};
  try {
    const passwordValida = await verificarPasswordAdmin(req.usuario.id, password);
    if (!passwordValida) {
      return res.status(403).json({
        error: 'Contraseña de administrador incorrecta. No se liberaron los salones.',
      });
    }
  } catch (authErr) {
    console.error('ERROR VALIDAR PASSWORD EN LIBERAR SALONES:', authErr);
    return res.status(500).json({ error: 'Error al validar la contraseña de administrador.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Helper para inspeccionar existencia de tabla / columna de forma segura
    const existeTabla = async (tabla) => {
      const r = await client.query(
        `SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = $1 LIMIT 1`,
        [tabla]
      );
      return r.rows.length > 0;
    };

    const existeColumna = async (tabla, columna) => {
      const r = await client.query(
        `SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2 LIMIT 1`,
        [tabla, columna]
      );
      return r.rows.length > 0;
    };

    // 1. Liberar todas las asignaciones activas en horarios_fijos
    let horariosCerrados = 0;
    if (await existeTabla('horarios_fijos')) {
      if (await existeColumna('horarios_fijos', 'activo')) {
        const hfRes = await client.query(
          'UPDATE horarios_fijos SET activo = FALSE WHERE activo = TRUE'
        );
        horariosCerrados = hfRes.rowCount || 0;
      } else {
        const hfRes = await client.query('DELETE FROM horarios_fijos');
        horariosCerrados = hfRes.rowCount || 0;
      }
    }

    // 2. Finalizar / cancelar reservas temporales o solicitudes abiertas del período anterior
    let solicitudesCerradas = 0;
    if (await existeTabla('solicitudes')) {
      const tieneHoraFin = await existeColumna('solicitudes', 'hora_fin');
      const solRes = tieneHoraFin
        ? await client.query(
            `UPDATE solicitudes
             SET estado = 'finalizada',
                 hora_fin = COALESCE(hora_fin, NOW())
             WHERE LOWER(estado) IN ('pendiente', 'aprobada', 'aprobado')`
          )
        : await client.query(
            `UPDATE solicitudes
             SET estado = 'finalizada'
             WHERE LOWER(estado) IN ('pendiente', 'aprobada', 'aprobado')`
          );
      solicitudesCerradas += solRes.rowCount || 0;
    }

    if (await existeTabla('reservas')) {
      if (await existeColumna('reservas', 'estado')) {
        const resvRes = await client.query(
          `UPDATE reservas
           SET estado = 'finalizada'
           WHERE LOWER(estado) IN ('activa', 'activo', 'pendiente', 'aprobada', 'aprobado')`
        );
        solicitudesCerradas += resvRes.rowCount || 0;
      }
    }

    if (await existeTabla('solicitudes_apertura')) {
      await client.query(
        `UPDATE solicitudes_apertura
         SET estado = 'abierto',
             atendido_en = COALESCE(atendido_en, NOW())
         WHERE estado IN ('pendiente', 'en_camino')`
      );
    }

    // Marcar lotes abiertos como cerrados si existe la tabla lotes_carga
    if ((await existeTabla('lotes_carga')) && (await existeColumna('lotes_carga', 'estado'))) {
      await client.query(
        `UPDATE lotes_carga
         SET estado = 'cerrado'
         WHERE LOWER(COALESCE(estado, '')) != 'cerrado'`
      );
    }

    // 3. Dejar TODOS los salones en estado disponible = TRUE
    const salonesRes = await client.query('UPDATE salones SET disponible = TRUE');
    const salonesLiberados = salonesRes.rowCount || 0;

    await client.query('COMMIT');

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'LIBERAR_SALONES_SEMESTRE',
      descripcion: `Liberó todos los salones por cierre de semestre (${salonesLiberados} salones disponibles, ${horariosCerrados} horarios finalizados, ${solicitudesCerradas} solicitudes cerradas)`,
      detalles: { salones_liberados: salonesLiberados, horarios_cerrados: horariosCerrados, solicitudes_cerradas: solicitudesCerradas },
    });

    res.status(200).json({
      ok: true,
      salones_liberados: salonesLiberados,
      horarios_cerrados: horariosCerrados,
      solicitudes_cerradas: solicitudesCerradas,
      mensaje: 'Todos los salones han sido liberados y están disponibles para el nuevo semestre.',
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR LIBERAR SALONES SEMESTRE:', error);
    res.status(500).json({ error: 'Error al liberar los salones del semestre.' });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/carga-academica/sugerencias-libres
// Devuelve las mejores 6 combinaciones (dia, franja, salon) 100%
// libres de cruces de docente, grupo y salón, priorizando variedad
// entre distintos bloques (BLOQUE I, BLOQUE A, BLOQUE H, etc.).
// ─────────────────────────────────────────────────────────────
router.get('/sugerencias-libres', soloRoles('administrador', 'monitor'), async (req, res) => {
  const loteId = req.query.loteId || req.query.lote_id || null;
  const itemIdRaw = req.query.itemId || req.query.item_id || null;
  const docenteEmailQuery = normalizarEmail(req.query.docenteEmail || req.query.docente_email || '');
  const estudiantesQuery = req.query.estudiantes !== undefined ? parseInt(req.query.estudiantes, 10) : null;
  const duracionHoras = Math.min(
    3,
    Math.max(1, parseInt(req.query.duracionHoras || req.query.duracion_horas, 10) || 2)
  );

  try {
    let docenteId = null;
    let docenteEmail = docenteEmailQuery;
    let codigoMateria = '';
    let nombreMateria = '';
    let grupo = '';
    let estudiantes = Number.isFinite(estudiantesQuery) ? Math.max(0, estudiantesQuery) : 0;
    const excludeItemId = itemIdRaw && /^\d+$/.test(String(itemIdRaw)) ? parseInt(itemIdRaw, 10) : null;

    if (excludeItemId) {
      const itemRes = await pool.query(
        `SELECT docente_id,
                COALESCE(NULLIF(TRIM(docente_email), ''), NULLIF(TRIM(docente_nombre_original), '')) AS docente_email,
                codigo_materia, nombre_materia, grupo, COALESCE(estudiantes, 0) AS estudiantes
         FROM carga_academica
         WHERE id = $1::int`,
        [excludeItemId]
      );
      if (itemRes.rows[0]) {
        const it = itemRes.rows[0];
        docenteId = it.docente_id || null;
        if (!docenteEmail) docenteEmail = normalizarEmail(it.docente_email);
        codigoMateria = it.codigo_materia || '';
        nombreMateria = it.nombre_materia || '';
        grupo = it.grupo || '';
        if (!Number.isFinite(estudiantesQuery)) {
          estudiantes = Number(it.estudiantes) || 0;
        }
      }
    }

    if (docenteEmail && !docenteId) {
      const uRes = await pool.query(
        'SELECT id FROM usuarios WHERE LOWER(TRIM(email)) = LOWER($1) LIMIT 1',
        [docenteEmail]
      );
      docenteId = uRes.rows[0]?.id || null;
    }

    // Consultar salones con capacidad suficiente + toda la ocupación activa semanal en bloque
    const [salonesRes, fijosRes] = await Promise.all([
      pool.query(
        `SELECT id, nombre, UPPER(TRIM(bloque)) AS bloque, COALESCE(piso, 1) AS piso, COALESCE(capacidad, 0) AS capacidad
         FROM salones
         WHERE COALESCE(capacidad, 0) >= $1::int
         ORDER BY (COALESCE(capacidad, 0) - $1::int) ASC, bloque ASC, piso ASC, nombre ASC`,
        [estudiantes]
      ),
      pool.query(
        `SELECT hf.salon_id, hf.docente_id,
                LOWER(TRIM(COALESCE(hf.docente_email, u.email, ''))) AS docente_email,
                LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) AS dia,
                TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
                TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin,
                COALESCE(m.codigo, '') AS codigo_materia,
                COALESCE(m.nombre, '') AS materia_nombre,
                COALESCE(hf.grupo, '') AS grupo
         FROM horarios_fijos hf
         LEFT JOIN usuarios u ON u.id = hf.docente_id
         LEFT JOIN materias m ON m.id = hf.materia_id
         WHERE hf.activo = TRUE`
      ),
    ]);

    const ocupacionesSemana = fijosRes.rows.map((r) => ({
      salon_id: r.salon_id,
      docente_id: r.docente_id,
      docente_email: r.docente_email || '',
      dia: normalizarDia(r.dia),
      inicio_min: horaAMinutos(r.hora_inicio),
      fin_min: horaAMinutos(r.hora_fin),
      clave_mg: claveMateriaGrupo(r.codigo_materia, r.materia_nombre, r.grupo),
    }));

    if (loteId && UUID_REGEX.test(String(loteId))) {
      const params = [loteId];
      let filtroExclude = '';
      if (excludeItemId) {
        params.push(excludeItemId);
        filtroExclude = 'AND ca.id != $2::int';
      }

      const loteRes = await pool.query(
        `SELECT ca.id,
                COALESCE(ap.salon_propuesto_id, CASE WHEN ca.estado != 'sin_solucion' THEN ca.salon_id ELSE NULL END) AS salon_id,
                ca.docente_id,
                LOWER(TRIM(COALESCE(NULLIF(ca.docente_email, ''), NULLIF(ca.docente_nombre_original, ''), u.email, ''))) AS docente_email,
                LOWER(TRANSLATE(TRIM(COALESCE(ap.dia_propuesto, ca.dia)), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) AS dia,
                TO_CHAR(COALESCE(ap.hora_inicio_propuesta, ca.hora_inicio), 'HH24:MI') AS hora_inicio,
                TO_CHAR(COALESCE(ap.hora_fin_propuesta, ca.hora_fin), 'HH24:MI')       AS hora_fin,
                COALESCE(ca.codigo_materia, '') AS codigo_materia,
                ca.nombre_materia               AS materia_nombre,
                COALESCE(ca.grupo, '')          AS grupo
         FROM carga_academica ca
         LEFT JOIN usuarios u ON u.id = ca.docente_id
         LEFT JOIN LATERAL (
           SELECT * FROM asignaciones_propuestas
           WHERE carga_academica_id = ca.id
           ORDER BY id DESC
           LIMIT 1
         ) ap ON TRUE
         WHERE ca.lote_id = $1::uuid
           AND ca.estado NOT IN ('rechazado', 'aprobado')
           AND COALESCE(ap.estado_aprobacion, 'pendiente') != 'rechazado'
           ${filtroExclude}`,
        params
      );

      for (const r of loteRes.rows) {
        ocupacionesSemana.push({
          salon_id: r.salon_id,
          docente_id: r.docente_id,
          docente_email: r.docente_email || '',
          dia: normalizarDia(r.dia),
          inicio_min: horaAMinutos(r.hora_inicio),
          fin_min: horaAMinutos(r.hora_fin),
          clave_mg: claveMateriaGrupo(r.codigo_materia, r.materia_nombre, r.grupo),
        });
      }
    }

    const claveMgActual = claveMateriaGrupo(codigoMateria, nombreMateria, grupo);
    const diasOrden = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
    const horasInicioEstandar = [8, 10, 14, 16, 18];
    const franjas = horasInicioEstandar
      .filter((h) => h + duracionHoras <= 22)
      .map((h) => ({
        inicio: `${String(h).padStart(2, '0')}:00`,
        fin: `${String(h + duracionHoras).padStart(2, '0')}:00`,
        inicioMin: h * 60,
        finMin: (h + duracionHoras) * 60,
      }));

    // Agrupar candidatos libres por bloque para diversificar entre BLOQUE I, BLOQUE A, BLOQUE H, etc.
    const candidatosPorBloque = new Map();

    for (const dia of diasOrden) {
      const ocupDia = ocupacionesSemana.filter((o) => o.dia === dia);

      for (const franja of franjas) {
        const solapadas = ocupDia.filter((o) =>
          rangosSeSolapan(franja.inicioMin, franja.finMin, o.inicio_min, o.fin_min)
        );

        // 1. Verificar que el docente esté 100% libre en esta franja
        const docenteOcupado = solapadas.some((o) =>
          mismoDocente(docenteId, docenteEmail, o.docente_id, o.docente_email)
        );
        if (docenteOcupado) continue;

        // 2. Verificar que el (codigo_materia, grupo) no tenga choque en esta franja
        if (claveMgActual && solapadas.some((o) => o.clave_mg === claveMgActual)) {
          continue;
        }

        // 3. Buscar salones completamente libres (1 mejor salón por bloque en esta franja)
        const salonesOcupadosSet = new Set(solapadas.map((o) => o.salon_id).filter(Boolean));
        const bloquesTomadosEnFranja = new Set();

        for (const s of salonesRes.rows) {
          if (salonesOcupadosSet.has(s.id)) continue;
          const bloqueKey = s.bloque || 'GENERAL';
          if (bloquesTomadosEnFranja.has(bloqueKey)) continue;
          bloquesTomadosEnFranja.add(bloqueKey);

          if (!candidatosPorBloque.has(bloqueKey)) {
            candidatosPorBloque.set(bloqueKey, []);
          }

          const listaBloque = candidatosPorBloque.get(bloqueKey);
          if (listaBloque.length < 6) {
            listaBloque.push({
              dia,
              hora_inicio: `${franja.inicio}:00`,
              hora_fin: `${franja.fin}:00`,
              hora_label_12h: `${formatearHora12h(franja.inicio)} - ${formatearHora12h(franja.fin)}`,
              salon_id: s.id,
              salon_nombre: s.nombre,
              bloque: bloqueKey,
              piso: s.piso,
              capacidad: Number(s.capacidad) || 0,
            });
          }
        }
      }
    }

    // Orden prioritario de bloques: BLOQUE I, BLOQUE A, BLOQUE H y luego el resto
    const prioridadBloques = ['BLOQUE I', 'BLOQUE A', 'BLOQUE H'];
    const bloquesOrdenados = Array.from(candidatosPorBloque.keys()).sort((a, b) => {
      const idxA = prioridadBloques.indexOf(a);
      const idxB = prioridadBloques.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b, 'es', { numeric: true });
    });

    // Selección round-robin por bloque hasta completar las mejores 6 opciones libres
    const sugerencias = [];
    const clavesUsadas = new Set();
    let ronda = 0;

    while (sugerencias.length < 6 && ronda < 6) {
      let agregoEnRonda = false;
      for (const bKey of bloquesOrdenados) {
        if (sugerencias.length >= 6) break;
        const lista = candidatosPorBloque.get(bKey) || [];
        const opcion = lista[ronda];
        if (!opcion) continue;
        const firma = `${opcion.dia}|${opcion.hora_inicio}|${opcion.salon_id}`;
        if (!clavesUsadas.has(firma)) {
          clavesUsadas.add(firma);
          sugerencias.push(opcion);
          agregoEnRonda = true;
        }
      }
      if (!agregoEnRonda) break;
      ronda++;
    }

    res.json(sugerencias);
  } catch (error) {
    console.error('ERROR SUGERENCIAS LIBRES:', error);
    res.status(500).json({
      error: error.message || 'Error al buscar espacios y horarios disponibles.',
      detalle: error.detail || error.message,
    });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/carga-academica/salones-disponibles
// Evalúa cada salón activo cruzando horarios_fijos y otros ítems
// activos del mismo lote_id (excluyendo exclude_item_id).
// ─────────────────────────────────────────────────────────────
router.get('/salones-disponibles', soloRoles('administrador', 'monitor'), async (req, res) => {
  const { dia, hora_inicio, hora_fin, estudiantes, lote_id, exclude_item_id } = req.query;

  const diaNorm = normalizarDia(dia);
  const horaIniNorm = normalizarHora(hora_inicio);
  const horaFinNorm = normalizarHora(hora_fin);

  if (!diaNorm || !DIAS_VALIDOS.has(diaNorm)) {
    return res.status(400).json({ error: 'El parámetro dia es obligatorio y debe ser un día válido (lunes a sabado).' });
  }
  if (!horaIniNorm || !horaFinNorm) {
    return res.status(400).json({ error: 'Los parámetros hora_inicio y hora_fin son obligatorios en formato HH:MM.' });
  }

  const iniMin = horaAMinutos(horaIniNorm);
  const finMin = horaAMinutos(horaFinNorm);
  if (finMin <= iniMin) {
    return res.status(400).json({ error: 'La hora de fin debe ser mayor a la hora de inicio.' });
  }

  const numEstudiantes = Math.max(0, parseInt(estudiantes, 10) || 0);

  try {
    const [salonesRes, ocupaciones] = await Promise.all([
      pool.query(
        `SELECT id, nombre, bloque, COALESCE(piso, 1) AS piso, COALESCE(capacidad, 0) AS capacidad
         FROM salones
         ORDER BY bloque, nombre`
      ),
      obtenerOcupacionesActivas(pool, {
        diaNorm,
        loteId: lote_id,
        excludeItemId: exclude_item_id,
      }),
    ]);

    const evaluados = salonesRes.rows.map((s) => {
      const choques = ocupaciones.filter(
        (o) => o.salon_id === s.id && rangosSeSolapan(iniMin, finMin, o.inicio_min, o.fin_min)
      );
      const disponible = choques.length === 0;
      const capacidad = Number(s.capacidad) || 0;
      const cumpleCapacidad = numEstudiantes <= 0 || capacidad >= numEstudiantes;

      let estadoDetalle;
      if (!disponible) {
        const primero = choques[0];
        const extra = choques.length > 1 ? ` (+${choques.length - 1})` : '';
        estadoDetalle = `Ocupado por ${primero.etiqueta} (${formatearHora12h(primero.hora_inicio)} - ${formatearHora12h(primero.hora_fin)})${extra}`;
      } else if (!cumpleCapacidad) {
        estadoDetalle = `Disponible · Cap. insuficiente (${capacidad}/${numEstudiantes})`;
      } else {
        estadoDetalle = `Disponible (Cap. ${capacidad})`;
      }

      return {
        id: s.id,
        nombre: s.nombre,
        bloque: s.bloque,
        piso: s.piso,
        capacidad,
        disponible,
        cumple_capacidad: cumpleCapacidad,
        estado_detalle: estadoDetalle,
      };
    });

    // Orden: disponibles con capacidad suficiente -> disponibles sin capacidad -> ocupados
    evaluados.sort((a, b) => {
      const rank = (x) => (x.disponible ? (x.cumple_capacidad ? 0 : 1) : 2);
      const diffRank = rank(a) - rank(b);
      if (diffRank !== 0) return diffRank;

      if (a.disponible && a.cumple_capacidad && numEstudiantes > 0) {
        const diffAjuste = (a.capacidad - numEstudiantes) - (b.capacidad - numEstudiantes);
        if (diffAjuste !== 0) return diffAjuste;
      } else if (a.disponible && !a.cumple_capacidad) {
        const diffCap = b.capacidad - a.capacidad;
        if (diffCap !== 0) return diffCap;
      }

      const diffBloque = String(a.bloque || '').localeCompare(String(b.bloque || ''));
      if (diffBloque !== 0) return diffBloque;
      return String(a.nombre || '').localeCompare(String(b.nombre || ''));
    });

    res.json(evaluados);
  } catch (error) {
    console.error('ERROR SALONES DISPONIBLES CARGA:', error);
    res.status(500).json({ error: 'Error al consultar salones disponibles.' });
  }
});

// ─────────────────────────────────────────────────────────────
// PATCH /api/carga-academica/items/:itemId
// Edición manual y revalidación instantánea de una fila del lote.
// ─────────────────────────────────────────────────────────────
router.patch('/items/:itemId', soloRoles('administrador'), async (req, res) => {
  const { itemId } = req.params;
  if (!/^\d+$/.test(String(itemId))) {
    return res.status(400).json({ error: 'Identificador de fila inválido.' });
  }
  const idNum = parseInt(itemId, 10);

  const {
    salon_asignado,
    salon,
    salon_id,
    dia,
    hora_inicio,
    hora_fin,
    docente_email,
    grupo,
    estudiantes,
    forzar_aprobacion = false,
  } = req.body || {};

  const forzarCapacidad = Boolean(forzar_aprobacion);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const actualRes = await client.query(
      `SELECT ca.*,
              ap.id AS asignacion_id,
              ap.salon_original_id AS ap_salon_original_id,
              ap.dia_original      AS ap_dia_original,
              TO_CHAR(ap.hora_inicio_original, 'HH24:MI')  AS ap_hora_inicio_orig,
              TO_CHAR(ap.hora_fin_original, 'HH24:MI')     AS ap_hora_fin_orig,
              ap.salon_propuesto_id,
              ap.dia_propuesto,
              TO_CHAR(ap.hora_inicio_propuesta, 'HH24:MI') AS ap_hora_inicio,
              TO_CHAR(ap.hora_fin_propuesta, 'HH24:MI')    AS ap_hora_fin,
              TO_CHAR(ca.hora_inicio, 'HH24:MI')           AS ca_hora_inicio,
              TO_CHAR(ca.hora_fin, 'HH24:MI')              AS ca_hora_fin,
              ap.estado_aprobacion
       FROM carga_academica ca
       LEFT JOIN LATERAL (
         SELECT * FROM asignaciones_propuestas
         WHERE carga_academica_id = ca.id
         ORDER BY id DESC
         LIMIT 1
       ) ap ON TRUE
       WHERE ca.id = $1`,
      [idNum]
    );

    const actual = actualRes.rows[0];
    if (!actual) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Fila de carga académica no encontrada.' });
    }

    if (actual.estado === 'aprobado' || actual.estado_aprobacion === 'aprobado') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Esta fila ya fue aprobada en el horario oficial y no puede reasignarse desde aquí.' });
    }

    // Resolver campos actualizados
    const nuevoDia = dia !== undefined && dia !== ''
      ? normalizarDia(dia)
      : normalizarDia(actual.dia_propuesto || actual.dia);

    if (!DIAS_VALIDOS.has(nuevoDia)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Día inválido. Usa valores de lunes a sabado.' });
    }

    const nuevaHoraInicio = hora_inicio !== undefined && hora_inicio !== ''
      ? normalizarHora(hora_inicio)
      : normalizarHora(actual.ap_hora_inicio || actual.ca_hora_inicio);

    const nuevaHoraFin = hora_fin !== undefined && hora_fin !== ''
      ? normalizarHora(hora_fin)
      : normalizarHora(actual.ap_hora_fin || actual.ca_hora_fin);

    if (!nuevaHoraInicio || !nuevaHoraFin) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Formato de hora inválido. Usa HH:MM.' });
    }

    const iniMin = horaAMinutos(nuevaHoraInicio);
    const finMin = horaAMinutos(nuevaHoraFin);
    if (finMin <= iniMin) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'La hora de fin debe ser mayor a la hora de inicio.' });
    }
    if (iniMin < MIN_JORNADA_MIN || finMin > MAX_JORNADA_MIN) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'El horario debe estar dentro de la jornada válida (06:00 AM a 10:00 PM).' });
    }

    const nuevoGrupo = grupo !== undefined ? String(grupo).trim() : (actual.grupo || '');
    const nuevosEstudiantes = estudiantes !== undefined && estudiantes !== ''
      ? Math.max(0, parseInt(estudiantes, 10) || 0)
      : (actual.estudiantes || 0);

    // Resolver docente por email y validar rol
    const nuevoDocenteEmail = docente_email !== undefined
      ? normalizarEmail(docente_email)
      : normalizarEmail(actual.docente_email || actual.docente_nombre_original || '');

    const infoDocente = await verificarUsuarioDocente(client, nuevoDocenteEmail);
    const nuevoDocenteId = docente_email !== undefined
      ? infoDocente.docenteId
      : (infoDocente.docenteId || actual.docente_id);
    const advertenciaRol = infoDocente.advertenciaRol;

    // Resolver salón seleccionado
    const salonEntrada = salon_asignado !== undefined
      ? salon_asignado
      : (salon !== undefined ? salon : salon_id);

    let salonObj = null;
    if (salonEntrada !== undefined && salonEntrada !== null && String(salonEntrada).trim() !== '') {
      const salonStr = String(salonEntrada).trim();
      const sRes = /^\d+$/.test(salonStr)
        ? await client.query(
            'SELECT id, nombre, bloque, COALESCE(piso, 1) AS piso, COALESCE(capacidad, 0) AS capacidad FROM salones WHERE id = $1::int',
            [parseInt(salonStr, 10)]
          )
        : await client.query(
            'SELECT id, nombre, bloque, COALESCE(piso, 1) AS piso, COALESCE(capacidad, 0) AS capacidad FROM salones WHERE LOWER(TRIM(nombre)) = LOWER($1) LIMIT 1',
            [salonStr]
          );

      if (!sRes.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `El salón "${salonStr}" no existe en el sistema.` });
      }
      salonObj = sRes.rows[0];
    } else if (salonEntrada === undefined) {
      const idSalonActual = actual.salon_propuesto_id || actual.salon_id;
      if (idSalonActual) {
        const sRes = await client.query(
          'SELECT id, nombre, bloque, COALESCE(piso, 1) AS piso, COALESCE(capacidad, 0) AS capacidad FROM salones WHERE id = $1::int',
          [idSalonActual]
        );
        salonObj = sRes.rows[0] || null;
      }
    }

    // Re-evaluación estricta de las 5 reglas de negocio contra horarios_fijos y el lote
    const evalReglas = await evaluarReglasNegocio(client, {
      diaNorm: nuevoDia,
      horaInicio: nuevaHoraInicio,
      horaFin: nuevaHoraFin,
      salonObj,
      docenteId: nuevoDocenteId,
      docenteEmail: nuevoDocenteEmail,
      codigoMateria: actual.codigo_materia,
      nombreMateria: actual.nombre_materia,
      grupo: nuevoGrupo,
      estudiantes: nuevosEstudiantes,
      loteId: actual.lote_id,
      excludeItemId: idNum,
      soloFijos: false,
      forzarCapacidad,
    });

    const capacidadSalon = salonObj ? (Number(salonObj.capacidad) || 0) : 0;

    const salonOrigId = actual.ap_salon_original_id !== null && actual.ap_salon_original_id !== undefined
      ? actual.ap_salon_original_id
      : actual.salon_id;
    const diaOrig = normalizarDia(actual.ap_dia_original || actual.dia);
    const hIniOrig = actual.ap_hora_inicio_orig || actual.ca_hora_inicio;
    const hFinOrig = actual.ap_hora_fin_orig || actual.ca_hora_fin;

    const cambioRespectoOriginal =
      !salonObj ||
      salonObj.id !== salonOrigId ||
      nuevoDia !== diaOrig ||
      nuevaHoraInicio !== hIniOrig ||
      nuevaHoraFin !== hFinOrig;

    let estadoDb;
    let tuvoConflicto = false;
    let tieneSolucion = true;
    let motivoCambio = null;
    let razonSinSolucion = null;

    if (!evalReglas.ok) {
      estadoDb = 'sin_solucion';
      tuvoConflicto = true;
      tieneSolucion = false;
      razonSinSolucion = advertenciaRol
        ? `${evalReglas.motivo} ${advertenciaRol}`
        : evalReglas.motivo;
    } else {
      tieneSolucion = true;
      razonSinSolucion = null;
      if (cambioRespectoOriginal || evalReglas.conflictoCapacidadForzada) {
        estadoDb = 'reasignado';
        tuvoConflicto = true;
        motivoCambio = evalReglas.conflictoCapacidadForzada
          ? `Reasignado manualmente a ${salonObj.nombre} (capacidad forzada ${nuevosEstudiantes}/${capacidadSalon})`
          : `Reasignado manualmente a ${salonObj.nombre} (${nuevoDia} ${formatearHora12h(nuevaHoraInicio)} – ${formatearHora12h(nuevaHoraFin)})`;
      } else {
        estadoDb = 'sin_conflicto';
        tuvoConflicto = false;
        motivoCambio = `Validado manualmente sin conflictos en ${salonObj.nombre}`;
      }
      if (advertenciaRol) {
        motivoCambio = `${motivoCambio} · ${advertenciaRol}`;
      }
    }

    // Actualizar carga_academica con tipos explícitos (evita error PostgreSQL 42P08)
    const docenteNombreFinal = nuevoDocenteEmail || actual.docente_nombre_original || null;
    const salonNombreFinal = salonObj ? salonObj.nombre : (actual.salon_nombre_original || null);

    await client.query(
      `UPDATE carga_academica
       SET docente_id = $1::int,
           docente_email = $2::varchar,
           docente_nombre_original = $3::varchar,
           grupo = $4::varchar,
           estudiantes = $5::int,
           dia = $6::varchar,
           hora_inicio = $7::time,
           hora_fin = $8::time,
           salon_id = $9::int,
           salon_nombre_original = $10::varchar,
           estado = $11::varchar
       WHERE id = $12::int`,
      [
        nuevoDocenteId ? parseInt(nuevoDocenteId, 10) : null,
        nuevoDocenteEmail || null,
        docenteNombreFinal,
        String(nuevoGrupo || ''),
        parseInt(nuevosEstudiantes, 10) || 0,
        nuevoDia,
        `${nuevaHoraInicio}:00`,
        `${nuevaHoraFin}:00`,
        salonObj ? parseInt(salonObj.id, 10) : null,
        salonNombreFinal,
        estadoDb,
        idNum,
      ]
    );

    // Upsert en asignaciones_propuestas con tipos explícitos
    if (actual.asignacion_id) {
      await client.query(
        `UPDATE asignaciones_propuestas
         SET salon_propuesto_id = $1::int,
             dia_propuesto = $2::varchar,
             hora_inicio_propuesta = $3::time,
             hora_fin_propuesta = $4::time,
             tuvo_conflicto = $5::boolean,
             motivo_cambio = $6::text,
             tiene_solucion = $7::boolean,
             razon_sin_solucion = $8::text,
             estado_aprobacion = 'pendiente'
         WHERE id = $9::int`,
        [
          salonObj ? parseInt(salonObj.id, 10) : null,
          nuevoDia,
          `${nuevaHoraInicio}:00`,
          `${nuevaHoraFin}:00`,
          Boolean(tuvoConflicto),
          motivoCambio,
          Boolean(tieneSolucion),
          razonSinSolucion,
          parseInt(actual.asignacion_id, 10),
        ]
      );
    } else {
      await client.query(
        `INSERT INTO asignaciones_propuestas
           (carga_academica_id, salon_original_id, dia_original, hora_inicio_original, hora_fin_original,
            salon_propuesto_id, dia_propuesto, hora_inicio_propuesta, hora_fin_propuesta,
            tuvo_conflicto, motivo_cambio, tiene_solucion, razon_sin_solucion, estado_aprobacion)
         VALUES ($1::int,$2::int,$3::varchar,$4::time,$5::time,$6::int,$7::varchar,$8::time,$9::time,$10::boolean,$11::text,$12::boolean,$13::text,'pendiente')`,
        [
          idNum,
          salonOrigId ? parseInt(salonOrigId, 10) : null,
          diaOrig,
          `${hIniOrig}:00`,
          `${hFinOrig}:00`,
          salonObj ? parseInt(salonObj.id, 10) : null,
          nuevoDia,
          `${nuevaHoraInicio}:00`,
          `${nuevaHoraFin}:00`,
          Boolean(tuvoConflicto),
          motivoCambio,
          Boolean(tieneSolucion),
          razonSinSolucion,
        ]
      );
    }

    const actualizadoRes = await client.query(`${SQL_SELECT_RESULTADO} WHERE ca.id = $1::int`, [idNum]);
    await client.query('COMMIT');

    const item = actualizadoRes.rows[0];
    const motivoFinal = razonSinSolucion || motivoCambio;

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'CAMBIO_HORARIO_SALON',
      descripcion: `Reasignó ${actual.codigo_materia ? `${actual.codigo_materia} · ` : ''}${actual.nombre_materia} (Grupo ${nuevoGrupo || '1'}) a Salón ${salonObj ? salonObj.nombre : 'Sin salón'} (${nuevoDia} ${formatearHora12h(nuevaHoraInicio)} - ${formatearHora12h(nuevaHoraFin)})`,
      detalles: {
        carga_id: idNum,
        materia: actual.nombre_materia,
        salon_nuevo: salonObj?.nombre || null,
        dia: nuevoDia,
        hora_inicio: nuevaHoraInicio,
        hora_fin: nuevaHoraFin,
        estado: estadoDb,
      },
    });

    res.json({
      mensaje: tieneSolucion
        ? 'Fila revalidada correctamente. Lista para aprobar.'
        : 'La fila aún presenta un conflicto. Revisa el diagnóstico indicado.',
      estado: estadoDb,
      estado_codigo: estadoACodigo(estadoDb),
      tiene_solucion: tieneSolucion,
      tipo_conflicto: evalReglas.tipoConflicto,
      advertencia_rol: advertenciaRol,
      motivo: motivoFinal,
      item,
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('ERROR EDITAR ITEM CARGA:', error);
    res.status(500).json({
      error: error.message || 'Error al revalidar y actualizar la fila.',
      detalle: error.detail || error.message,
    });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────────────────────
// DELETE /api/carga-academica/items/:itemId
// Descarta una fila duplicada o errónea del lote.
// ─────────────────────────────────────────────────────────────
router.delete('/items/:itemId', soloRoles('administrador'), async (req, res) => {
  const { itemId } = req.params;
  if (!/^\d+$/.test(String(itemId))) {
    return res.status(400).json({ error: 'Identificador de fila inválido.' });
  }
  const idNum = parseInt(itemId, 10);

  try {
    const existe = await pool.query(
      'SELECT id, estado, codigo_materia, nombre_materia, grupo FROM carga_academica WHERE id = $1',
      [idNum]
    );
    if (!existe.rows[0]) {
      return res.status(404).json({ error: 'Fila no encontrada en el lote.' });
    }
    if (existe.rows[0].estado === 'aprobado') {
      return res.status(409).json({ error: 'No se puede descartar una fila que ya fue aprobada en el horario oficial.' });
    }

    await pool.query('DELETE FROM carga_academica WHERE id = $1', [idNum]);

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'DESCARTAR_CLASE_LOTE',
      descripcion: `Descartó del lote la clase ${existe.rows[0].codigo_materia ? `${existe.rows[0].codigo_materia} · ` : ''}${existe.rows[0].nombre_materia || ''} (Grupo ${existe.rows[0].grupo || '1'})`,
      detalles: { carga_id: idNum },
    });

    res.json({ mensaje: 'Fila descartada del lote correctamente.', carga_id: idNum });
  } catch (error) {
    console.error('ERROR DESCARTAR ITEM CARGA:', error);
    res.status(500).json({ error: 'Error al descartar la fila del lote.' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/carga-academica/importar
// Sube el Excel de carga académica. Solo lo GUARDA en bruto,
// no procesa conflictos todavía (eso es un paso aparte, explícito).
// Columnas esperadas (no todas obligatorias):
//   codigo_materia | nombre_materia | docente_email | grupo |
//   estudiantes | dia | hora_inicio | hora_fin | salon
// ─────────────────────────────────────────────────────────────
router.post('/importar', soloRoles('administrador'), upload.single('archivo'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No se recibió ningún archivo.' });
  }

  const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
  const hoja     = workbook.Sheets[workbook.SheetNames[0]];
  const filas    = XLSX.utils.sheet_to_json(hoja, { defval: '' });

  if (filas.length === 0) {
    return res.status(400).json({ error: 'El archivo está vacío.' });
  }

  const loteId = crypto.randomUUID();
  const errores = [];
  let insertadas = 0;

  for (const [index, fila] of filas.entries()) {
    const numeroFila = index + 2;
    try {
      const nombreMateria = String(fila.nombre_materia || '').trim();
      const dia           = normalizarDia(fila.dia);
      const horaInicio    = normalizarHora(fila.hora_inicio);
      const horaFin       = normalizarHora(fila.hora_fin);

      if (!nombreMateria || !dia || !horaInicio || !horaFin) {
        errores.push({ fila: numeroFila, error: 'Faltan campos obligatorios (materia, día u horario válido).' });
        continue;
      }

      // Intentar resolver el docente por email si viene en el Excel
      let docenteId = null;
      const docenteEmail = normalizarEmail(fila.docente_email);
      if (docenteEmail) {
        const u = await pool.query('SELECT id FROM usuarios WHERE LOWER(TRIM(email)) = LOWER($1)', [docenteEmail]);
        docenteId = u.rows[0]?.id || null;
      }

      // Intentar resolver el salón por nombre si viene en el Excel
      let salonId = null;
      const salonNombre = String(fila.salon || '').trim();
      if (salonNombre) {
        const s = await pool.query('SELECT id FROM salones WHERE LOWER(TRIM(nombre)) = LOWER($1)', [salonNombre]);
        salonId = s.rows[0]?.id || null;
      }

      await pool.query(
        `INSERT INTO carga_academica
           (lote_id, codigo_materia, nombre_materia, docente_id, docente_email, docente_nombre_original,
            grupo, estudiantes, dia, hora_inicio, hora_fin, salon_id, salon_nombre_original)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          loteId,
          String(fila.codigo_materia || '').trim(),
          nombreMateria,
          docenteId,
          docenteEmail || null,
          String(fila.docente_email || '').trim(),
          String(fila.grupo || '').trim(),
          parseInt(fila.estudiantes, 10) || 0,
          dia,
          horaInicio,
          horaFin,
          salonId,
          salonNombre,
        ]
      );
      insertadas++;
    } catch (error) {
      errores.push({ fila: numeroFila, error: error.message });
    }
  }

  await registrarMovimiento({
    usuario_id: req.usuario?.id,
    usuario_rol: req.usuario?.rol || 'administrador',
    tipo_accion: 'IMPORTAR_CARGA_ACADEMICA',
    descripcion: `Importó archivo de carga académica "${req.file.originalname || 'Excel'}" (${insertadas} de ${filas.length} filas cargadas)`,
    detalles: { lote_id: loteId, archivo: req.file.originalname, total_filas: filas.length, insertadas },
  });

  res.json({
    mensaje: 'Carga académica importada. Aún no procesada.',
    lote_id: loteId,
    total_filas: filas.length,
    insertadas,
    errores,
  });
});

// ─────────────────────────────────────────────────────────────
// PATCH /api/carga-academica/asignaciones/:id/aprobar
// Solo aquí se escribe en horarios_fijos — la agenda real.
// Acepta tanto asignacion_id (ap.id) como carga_academica_id.
// ─────────────────────────────────────────────────────────────
router.patch('/asignaciones/:id/aprobar', soloRoles('administrador'), async (req, res) => {
  const { id } = req.params;
  if (!/^\d+$/.test(String(id))) {
    return res.status(400).json({ error: 'Identificador de asignación inválido.' });
  }
  const idNum = parseInt(id, 10);
  const aprobadoPor = req.usuario.id;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let propuesta = await client.query(
      `SELECT ap.*, ca.docente_id,
              COALESCE(NULLIF(TRIM(ca.docente_email), ''), NULLIF(TRIM(ca.docente_nombre_original), '')) AS docente_email,
              ca.codigo_materia, ca.nombre_materia, ca.grupo, COALESCE(ca.estudiantes, 0) AS estudiantes,
              ca.lote_id, ca.estado AS estado_carga,
              TO_CHAR(ap.hora_inicio_propuesta, 'HH24:MI') AS h_ini_prop,
              TO_CHAR(ap.hora_fin_propuesta, 'HH24:MI')    AS h_fin_prop
       FROM asignaciones_propuestas ap
       JOIN carga_academica ca ON ca.id = ap.carga_academica_id
       WHERE ap.id = $1 AND ap.estado_aprobacion = 'pendiente'`,
      [idNum]
    );

    if (!propuesta.rows[0]) {
      propuesta = await client.query(
        `SELECT ap.*, ca.docente_id,
                COALESCE(NULLIF(TRIM(ca.docente_email), ''), NULLIF(TRIM(ca.docente_nombre_original), '')) AS docente_email,
                ca.codigo_materia, ca.nombre_materia, ca.grupo, COALESCE(ca.estudiantes, 0) AS estudiantes,
                ca.lote_id, ca.estado AS estado_carga,
                TO_CHAR(ap.hora_inicio_propuesta, 'HH24:MI') AS h_ini_prop,
                TO_CHAR(ap.hora_fin_propuesta, 'HH24:MI')    AS h_fin_prop
         FROM asignaciones_propuestas ap
         JOIN carga_academica ca ON ca.id = ap.carga_academica_id
         WHERE ap.carga_academica_id = $1 AND ap.estado_aprobacion = 'pendiente'
         ORDER BY ap.id DESC
         LIMIT 1`,
        [idNum]
      );
    }

    if (!propuesta.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Asignación no encontrada o ya procesada.' });
    }
    const p = propuesta.rows[0];

    if (!p.salon_propuesto_id || !p.tiene_solucion || p.estado_carga === 'sin_solucion') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Esta clase está en SIN_SOLUCION; resuélvela manualmente y revalida antes de aprobar.' });
    }

    const salonRes = await client.query(
      'SELECT id, nombre, capacidad FROM salones WHERE id = $1::int',
      [p.salon_propuesto_id]
    );
    const salonObj = salonRes.rows[0] || null;
    const capacidadForzadaPrevia = /capacidad forzada/i.test(String(p.motivo_cambio || ''));

    // Validar estrictamente las 5 reglas contra horarios_fijos activos
    const validacion = await evaluarReglasNegocio(client, {
      diaNorm: normalizarDia(p.dia_propuesto),
      horaInicio: p.h_ini_prop,
      horaFin: p.h_fin_prop,
      salonObj,
      docenteId: p.docente_id,
      docenteEmail: p.docente_email,
      codigoMateria: p.codigo_materia,
      nombreMateria: p.nombre_materia,
      grupo: p.grupo,
      estudiantes: p.estudiantes,
      loteId: p.lote_id,
      excludeItemId: p.carga_academica_id,
      soloFijos: true,
      forzarCapacidad: capacidadForzadaPrevia,
    });

    if (!validacion.ok) {
      await client.query(
        `UPDATE asignaciones_propuestas
         SET tiene_solucion = FALSE, tuvo_conflicto = TRUE, razon_sin_solucion = $1
         WHERE id = $2`,
        [validacion.motivo, p.id]
      );
      await client.query(
        "UPDATE carga_academica SET estado = 'sin_solucion' WHERE id = $1",
        [p.carga_academica_id]
      );
      await client.query('COMMIT');
      return res.status(409).json({ error: validacion.motivo, tipo_conflicto: validacion.tipoConflicto });
    }

    const materiaId = await obtenerOCrearMateria(client, {
      codigo_materia: p.codigo_materia,
      nombre_materia: p.nombre_materia,
      grupo: p.grupo,
    });

    let docenteIdFinal = p.docente_id || null;
    if (!docenteIdFinal && p.docente_email) {
      const uMatch = await client.query(
        'SELECT id FROM usuarios WHERE LOWER(TRIM(email)) = LOWER(TRIM($1)) LIMIT 1',
        [p.docente_email]
      );
      docenteIdFinal = uMatch.rows[0]?.id || null;
    }

    await client.query(
      `INSERT INTO horarios_fijos
         (materia_id, docente_id, docente_email, salon_id, grupo, dia, hora_inicio, hora_fin, origen_asignacion_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        materiaId,
        docenteIdFinal,
        p.docente_email || null,
        p.salon_propuesto_id,
        p.grupo || '',
        normalizarDia(p.dia_propuesto),
        p.hora_inicio_propuesta,
        p.hora_fin_propuesta,
        p.id,
      ]
    );

    if (docenteIdFinal && materiaId) {
      await client.query(
        `INSERT INTO docente_materias (usuario_id, materia_id)
         VALUES ($1::int, $2::int)
         ON CONFLICT (usuario_id, materia_id) DO NOTHING`,
        [docenteIdFinal, materiaId]
      );
    }

    // Marcar el salón como ocupado en la misma transacción
    await client.query(
      'UPDATE salones SET disponible = FALSE WHERE id = $1::int',
      [p.salon_propuesto_id]
    );

    const motivoAprobado =
      p.estado_carga === 'reasignado' || p.tuvo_conflicto
        ? 'Aprobada tras reasignación automática'
        : 'Aprobada en el horario oficial';

    await client.query(
      `UPDATE asignaciones_propuestas
       SET estado_aprobacion = 'aprobado',
           aprobado_por = $1::int,
           aprobado_en = NOW(),
           razon_sin_solucion = NULL,
           motivo_cambio = $2::text
       WHERE id = $3::int`,
      [aprobadoPor, motivoAprobado, p.id]
    );
    await client.query(
      "UPDATE carga_academica SET estado = 'aprobado' WHERE id = $1::int",
      [p.carga_academica_id]
    );

    // Auditoría (tolerante a salon_original_id NULL)
    await client.query(
      `INSERT INTO auditoria_asignaciones
         (asignacion_id, materia, salon_anterior, salon_nuevo, dia_anterior, dia_nuevo,
          hora_anterior, hora_nueva, motivo, usuario_aprobo)
       VALUES (
         $1, $2,
         (SELECT nombre FROM salones WHERE id = $9),
         (SELECT nombre FROM salones WHERE id = $10),
         $3, $4, $5, $6, $7, $8
       )`,
      [
        p.id,
        p.nombre_materia,
        p.dia_original,
        p.dia_propuesto,
        p.hora_inicio_original,
        p.hora_inicio_propuesta,
        p.motivo_cambio || 'Aprobación individual',
        aprobadoPor,
        p.salon_original_id,
        p.salon_propuesto_id,
      ]
    );

    await client.query('COMMIT');

    await registrarMovimiento({
      usuario_id: aprobadoPor,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'APROBAR_ASIGNACION',
      descripcion: `Aprobó asignación oficial de ${p.codigo_materia ? `${p.codigo_materia} · ` : ''}${p.nombre_materia} (Grupo ${p.grupo || '1'}) en Salón ${salonObj?.nombre || p.salon_propuesto_id} (${normalizarDia(p.dia_propuesto)} ${formatearHora12h(p.h_ini_prop)} - ${formatearHora12h(p.h_fin_prop)})`,
      detalles: { asignacion_id: p.id, materia: p.nombre_materia, salon: salonObj?.nombre, dia: p.dia_propuesto },
    });

    res.json({ mensaje: 'Asignación aprobada y agregada a la agenda definitiva.' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR APROBAR ASIGNACIÓN:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Ya existe un horario oficial idéntico en ese salón y franja horaria.' });
    }
    res.status(500).json({ error: 'Error al aprobar la asignación.' });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────────────────────
// PATCH /api/carga-academica/asignaciones/:id/rechazar
// ─────────────────────────────────────────────────────────────
router.patch('/asignaciones/:id/rechazar', soloRoles('administrador'), async (req, res) => {
  const { id } = req.params;
  if (!/^\d+$/.test(String(id))) {
    return res.status(400).json({ error: 'Identificador inválido.' });
  }
  const idNum = parseInt(id, 10);

  try {
    let r = await pool.query(
      `UPDATE asignaciones_propuestas SET estado_aprobacion = 'rechazado'
       WHERE id = $1 AND estado_aprobacion = 'pendiente' RETURNING carga_academica_id`,
      [idNum]
    );
    if (!r.rows[0]) {
      r = await pool.query(
        `UPDATE asignaciones_propuestas SET estado_aprobacion = 'rechazado'
         WHERE carga_academica_id = $1 AND estado_aprobacion = 'pendiente' RETURNING carga_academica_id`,
        [idNum]
      );
    }
    if (!r.rows[0]) {
      return res.status(404).json({ error: 'Asignación no encontrada o ya procesada.' });
    }
    await pool.query(
      "UPDATE carga_academica SET estado = 'rechazado' WHERE id = $1",
      [r.rows[0].carga_academica_id]
    );

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'RECHAZAR_ASIGNACION',
      descripcion: `Rechazó asignación propuesta #${idNum} del lote para resolución manual`,
      detalles: { asignacion_id: idNum, carga_academica_id: r.rows[0].carga_academica_id },
    });

    res.json({ mensaje: 'Asignación rechazada. Puede resolverse manualmente.' });
  } catch (error) {
    res.status(500).json({ error: 'Error al rechazar la asignación.' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/carga-academica/:loteId/procesar
// Envía el lote al motor de optimización y guarda las propuestas.
// No modifica horarios_fijos todavía — eso solo pasa al aprobar.
// ─────────────────────────────────────────────────────────────
router.post('/:loteId/procesar', soloRoles('administrador'), async (req, res) => {
  const { loteId } = req.params;

  try {
    const clases = await pool.query(
      "SELECT * FROM carga_academica WHERE lote_id = $1 AND estado != 'aprobado'",
      [loteId]
    );
    if (clases.rows.length === 0) {
      return res.status(404).json({ error: 'No existe carga académica pendiente para ese lote.' });
    }

    const salones = await pool.query('SELECT id, nombre, bloque, COALESCE(piso, 1) AS piso, capacidad FROM salones');

    const comprometidos = await pool.query(
      `SELECT hf.salon_id,
              hf.docente_id,
              LOWER(TRIM(COALESCE(hf.docente_email, u.email, ''))) AS docente_email,
              COALESCE(m.codigo, '') AS codigo_materia,
              COALESCE(m.nombre, '') AS materia,
              COALESCE(hf.grupo, '') AS grupo,
              hf.dia,
              TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
              TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin
       FROM horarios_fijos hf
       LEFT JOIN usuarios u ON u.id = hf.docente_id
       LEFT JOIN materias m ON m.id = hf.materia_id
       WHERE hf.activo = TRUE`
    );

    const resultado = await optimizarLote({
      loteId,
      clases: clases.rows,
      salones: salones.rows,
      horariosComprometidos: comprometidos.rows,
    });

    // Limpiar propuestas pendientes previas del lote antes de guardar las nuevas
    const idsProcesados = clases.rows.map((c) => c.id);
    await pool.query(
      `DELETE FROM asignaciones_propuestas
       WHERE carga_academica_id = ANY($1::int[]) AND estado_aprobacion = 'pendiente'`,
      [idsProcesados]
    );

    // Guardar cada resultado como asignación propuesta + actualizar estado en carga_academica
    for (const r of resultado.resultados) {
      await pool.query(
        `INSERT INTO asignaciones_propuestas
           (carga_academica_id, salon_original_id, dia_original, hora_inicio_original, hora_fin_original,
            salon_propuesto_id, dia_propuesto, hora_inicio_propuesta, hora_fin_propuesta,
            tuvo_conflicto, motivo_cambio, tiene_solucion, razon_sin_solucion)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          r.carga_id,
          r.salon_original_id, r.dia_original, r.hora_inicio_original, r.hora_fin_original,
          r.salon_propuesto_id || null, r.dia_propuesto || null,
          r.hora_inicio_propuesta || null, r.hora_fin_propuesta || null,
          r.tuvo_conflicto, r.motivo_cambio || null,
          r.estado !== 'sin_solucion', r.razon_sin_solucion || null,
        ]
      );

      await pool.query(
        'UPDATE carga_academica SET estado = $1 WHERE id = $2',
        [r.estado, r.carga_id]
      );
    }

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'PROCESAR_OPTIMIZACION',
      descripcion: `Ejecutó el motor de optimización de espacios sobre ${clases.rows.length} clases (sin conflicto: ${resultado.resumen?.sin_conflicto ?? 0}, reasignadas: ${resultado.resumen?.reasignadas ?? 0}, sin solución: ${resultado.resumen?.sin_solucion ?? 0})`,
      detalles: { lote_id: loteId, resumen: resultado.resumen },
    });

    res.json({
      mensaje: 'Lote procesado por el motor de asignación.',
      resumen: resultado.resumen,
    });
  } catch (error) {
    console.error('ERROR PROCESAR LOTE:', error);
    res.status(500).json({ error: error.message || 'Error al procesar el lote.' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/carga-academica/:loteId/resultado
// Tabla completa para que el admin revise antes de aprobar.
// ─────────────────────────────────────────────────────────────
router.get('/:loteId/resultado', soloRoles('administrador', 'monitor'), async (req, res) => {
  const { loteId } = req.params;
  try {
    const resultado = await pool.query(
      `${SQL_SELECT_RESULTADO}
       WHERE ca.lote_id = $1
       ORDER BY
         CASE ca.estado
           WHEN 'sin_solucion' THEN 1
           WHEN 'rechazado' THEN 2
           WHEN 'reasignado' THEN 3
           WHEN 'sin_conflicto' THEN 4
           WHEN 'aprobado' THEN 5
           ELSE 6
         END,
         ca.dia,
         ca.hora_inicio,
         ca.id`,
      [loteId]
    );
    res.json(resultado.rows);
  } catch (error) {
    console.error('ERROR RESULTADO LOTE:', error);
    res.status(500).json({ error: 'Error al obtener el resultado del lote.' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/carga-academica/:loteId/aprobar-todo
// Aprueba de una sola vez TODAS las asignaciones pendientes del
// lote (tanto las "sin_conflicto" como las "reasignadas") y las
// escribe en horarios_fijos, que es la agenda oficial.
//
// Las materias marcadas "sin_solucion" se ignoran — esas requieren
// revisión manual del admin, nunca se aprueban automáticamente.
// ─────────────────────────────────────────────────────────────
router.post('/:loteId/aprobar-todo', soloRoles('administrador'), async (req, res) => {
  const { loteId } = req.params;
  const aprobadoPor = req.usuario.id;

  // Blindaje de tolerancia cero: verificar ANTES de iniciar la transacción si quedan
  // filas en estado 'sin_solucion' o 'pendiente' en el lote.
  try {
    const checkPendientes = await pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE estado = 'sin_solucion')::int AS sin_solucion,
              COUNT(*) FILTER (WHERE estado = 'pendiente')::int AS pendientes
       FROM carga_academica
       WHERE lote_id = $1 AND estado IN ('sin_solucion', 'pendiente')`,
      [loteId]
    );

    const totalBloqueantes = checkPendientes.rows[0]?.total || 0;
    if (totalBloqueantes > 0) {
      return res.status(409).json({
        error: `No se puede aprobar el lote: aún existen ${totalBloqueantes} asignaciones con inconvenientes sin resolver.`,
        bloqueantes: totalBloqueantes,
        sin_solucion: checkPendientes.rows[0]?.sin_solucion || 0,
        pendientes: checkPendientes.rows[0]?.pendientes || 0,
      });
    }
  } catch (checkErr) {
    console.error('ERROR VERIFICAR BLOQUEANTES LOTE:', checkErr);
    return res.status(500).json({ error: 'Error al verificar el estado del lote antes de aprobar.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const pendientes = await client.query(
      `SELECT ap.*, ca.docente_id,
              COALESCE(NULLIF(TRIM(ca.docente_email), ''), NULLIF(TRIM(ca.docente_nombre_original), '')) AS docente_email,
              ca.codigo_materia, ca.nombre_materia, ca.grupo, COALESCE(ca.estudiantes, 0) AS estudiantes,
              ca.lote_id, ca.estado AS estado_carga,
              TO_CHAR(ap.hora_inicio_propuesta, 'HH24:MI') AS h_ini_prop,
              TO_CHAR(ap.hora_fin_propuesta, 'HH24:MI')    AS h_fin_prop,
              s.nombre AS salon_nombre, COALESCE(s.capacidad, 0) AS salon_capacidad
       FROM asignaciones_propuestas ap
       JOIN carga_academica ca ON ca.id = ap.carga_academica_id
       LEFT JOIN salones s ON s.id = ap.salon_propuesto_id
       WHERE ca.lote_id = $1
         AND ca.estado IN ('sin_conflicto', 'reasignado')
         AND ap.estado_aprobacion = 'pendiente'
         AND ap.tiene_solucion = TRUE
         AND ap.salon_propuesto_id IS NOT NULL
       ORDER BY ca.id ASC`,
      [loteId]
    );

    if (pendientes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'No hay asignaciones pendientes por aprobar en este lote.' });
    }

    let aprobadas = 0;
    const conflictos = [];
    // Registro en memoria de filas ya aprobadas en esta misma transacción (doble barrera)
    const aprobadasEnMemoria = [];

    for (const p of pendientes.rows) {
      const salonObj = p.salon_propuesto_id
        ? { id: p.salon_propuesto_id, nombre: p.salon_nombre, capacidad: p.salon_capacidad }
        : null;
      const capacidadForzadaPrevia = /capacidad forzada/i.test(String(p.motivo_cambio || ''));
      const diaNorm = normalizarDia(p.dia_propuesto);
      const iniMin = horaAMinutos(p.h_ini_prop);
      const finMin = horaAMinutos(p.h_fin_prop);
      const claveMg = claveMateriaGrupo(p.codigo_materia, p.nombre_materia, p.grupo);

      // 1) Doble verificación en memoria contra lo ya aprobado dentro de este mismo bucle
      let conflictoMemoria = null;
      for (const prev of aprobadasEnMemoria) {
        if (prev.dia !== diaNorm || !rangosSeSolapan(iniMin, finMin, prev.inicio_min, prev.fin_min)) {
          continue;
        }
        if (claveMg && prev.clave_mg && prev.clave_mg === claveMg) {
          conflictoMemoria = {
            tipoConflicto: 'grupo',
            motivo: `Grupo duplicado: ${prev.etiqueta} ya fue aprobado en el lote el ${diaNorm} (${formatearHora12h(prev.hora_inicio)} – ${formatearHora12h(prev.hora_fin)}).`,
          };
          break;
        }
        if (mismoDocente(p.docente_id, p.docente_email, prev.docente_id, prev.docente_email)) {
          conflictoMemoria = {
            tipoConflicto: 'docente',
            motivo: `Cruce de docente: ya tiene ${prev.etiqueta} el ${diaNorm} (${formatearHora12h(prev.hora_inicio)} – ${formatearHora12h(prev.hora_fin)}). Cambia el día o la franja horaria.`,
          };
          break;
        }
        if (salonObj && prev.salon_id === salonObj.id) {
          conflictoMemoria = {
            tipoConflicto: 'salon',
            motivo: `Choque en ${salonObj.nombre} (${formatearHora12h(prev.hora_inicio)} – ${formatearHora12h(prev.hora_fin)}) con ${prev.etiqueta}.`,
          };
          break;
        }
      }

      // 2) Validación SQL contra horarios_fijos activos (incluyendo recién insertados en esta transacción)
      const validacion = conflictoMemoria
        ? { ok: false, ...conflictoMemoria }
        : await evaluarReglasNegocio(client, {
            diaNorm,
            horaInicio: p.h_ini_prop,
            horaFin: p.h_fin_prop,
            salonObj,
            docenteId: p.docente_id,
            docenteEmail: p.docente_email,
            codigoMateria: p.codigo_materia,
            nombreMateria: p.nombre_materia,
            grupo: p.grupo,
            estudiantes: p.estudiantes,
            loteId: p.lote_id,
            excludeItemId: p.carga_academica_id,
            soloFijos: true,
            forzarCapacidad: capacidadForzadaPrevia,
          });

      if (!validacion.ok) {
        await client.query(
          `UPDATE asignaciones_propuestas
           SET tiene_solucion = FALSE, tuvo_conflicto = TRUE, razon_sin_solucion = $1::text
           WHERE id = $2::int`,
          [validacion.motivo, p.id]
        );
        await client.query(
          "UPDATE carga_academica SET estado = 'sin_solucion' WHERE id = $1::int",
          [p.carga_academica_id]
        );
        conflictos.push({
          carga_id: p.carga_academica_id,
          materia: p.nombre_materia,
          tipo_conflicto: validacion.tipoConflicto,
          motivo: validacion.motivo,
        });
        continue;
      }

      const materiaId = await obtenerOCrearMateria(client, {
        codigo_materia: p.codigo_materia,
        nombre_materia: p.nombre_materia,
        grupo: p.grupo,
      });

      let docenteIdFinal = p.docente_id || null;
      if (!docenteIdFinal && p.docente_email) {
        const uMatch = await client.query(
          'SELECT id FROM usuarios WHERE LOWER(TRIM(email)) = LOWER(TRIM($1)) LIMIT 1',
          [p.docente_email]
        );
        docenteIdFinal = uMatch.rows[0]?.id || null;
      }

      await client.query(
        `INSERT INTO horarios_fijos
           (materia_id, docente_id, docente_email, salon_id, grupo, dia, hora_inicio, hora_fin, origen_asignacion_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          materiaId,
          docenteIdFinal,
          p.docente_email || null,
          p.salon_propuesto_id,
          p.grupo || '',
          diaNorm,
          p.hora_inicio_propuesta,
          p.hora_fin_propuesta,
          p.id,
        ]
      );

      if (docenteIdFinal && materiaId) {
        await client.query(
          `INSERT INTO docente_materias (usuario_id, materia_id)
           VALUES ($1::int, $2::int)
           ON CONFLICT (usuario_id, materia_id) DO NOTHING`,
          [docenteIdFinal, materiaId]
        );
      }

      // Marcar el salón como ocupado en la misma transacción
      await client.query(
        'UPDATE salones SET disponible = FALSE WHERE id = $1::int',
        [p.salon_propuesto_id]
      );

      const motivoAprobado =
        p.estado_carga === 'reasignado' || p.tuvo_conflicto
          ? 'Aprobada tras reasignación automática'
          : 'Aprobada en el horario oficial';

      await client.query(
        `UPDATE asignaciones_propuestas
         SET estado_aprobacion = 'aprobado',
             aprobado_por = $1::int,
             aprobado_en = NOW(),
             razon_sin_solucion = NULL,
             motivo_cambio = $2::text
         WHERE id = $3::int`,
        [aprobadoPor, motivoAprobado, p.id]
      );
      await client.query(
        "UPDATE carga_academica SET estado = 'aprobado' WHERE id = $1::int",
        [p.carga_academica_id]
      );

      // Registrar en memoria para proteger las siguientes iteraciones del mismo lote
      aprobadasEnMemoria.push({
        salon_id: p.salon_propuesto_id,
        docente_id: p.docente_id || null,
        docente_email: normalizarEmail(p.docente_email),
        clave_mg: claveMg,
        dia: diaNorm,
        inicio_min: iniMin,
        fin_min: finMin,
        hora_inicio: p.h_ini_prop,
        hora_fin: p.h_fin_prop,
        etiqueta: etiquetaClase(p.codigo_materia, p.nombre_materia, p.grupo),
      });

      // Auditoría de cada una (tolerante a salon_original_id NULL)
      await client.query(
        `INSERT INTO auditoria_asignaciones
           (asignacion_id, materia, salon_anterior, salon_nuevo, dia_anterior, dia_nuevo,
            hora_anterior, hora_nueva, motivo, usuario_aprobo)
         VALUES (
           $1, $2,
           (SELECT nombre FROM salones WHERE id = $9),
           (SELECT nombre FROM salones WHERE id = $10),
           $3, $4, $5, $6, $7, $8
         )`,
        [
          p.id,
          p.nombre_materia,
          p.dia_original,
          p.dia_propuesto,
          p.hora_inicio_original,
          p.hora_inicio_propuesta,
          p.motivo_cambio || 'Aprobación masiva del lote',
          aprobadoPor,
          p.salon_original_id,
          p.salon_propuesto_id,
        ]
      );

      aprobadas++;
    }

    if (conflictos.length > 0) {
      // Tolerancia cero: revertir cualquier inserción parcial en horarios_fijos
      await client.query('ROLLBACK');

      // Persistir los diagnósticos detectados para que el administrador los resuelva
      for (const c of conflictos) {
        await pool.query(
          `UPDATE asignaciones_propuestas
           SET tiene_solucion = FALSE, tuvo_conflicto = TRUE, razon_sin_solucion = $1::text
           WHERE carga_academica_id = $2::int AND estado_aprobacion = 'pendiente'`,
          [c.motivo, c.carga_id]
        );
        await pool.query(
          "UPDATE carga_academica SET estado = 'sin_solucion' WHERE id = $1::int",
          [c.carga_id]
        );
      }

      return res.status(409).json({
        error: `No se puede aprobar el lote: aún existen ${conflictos.length} asignaciones con inconvenientes sin resolver.`,
        aprobadas: 0,
        conflictos,
      });
    }

    await client.query('COMMIT');

    await registrarMovimiento({
      usuario_id: aprobadoPor,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'APROBAR_LOTE_COMPLETO',
      descripcion: `Aprobó lote completo de carga académica: ${aprobadas} asignaciones agregadas al horario oficial y salones actualizados`,
      detalles: { lote_id: loteId, aprobadas },
    });

    res.json({
      mensaje: `${aprobadas} asignaciones aprobadas y agregadas al horario oficial.`,
      aprobadas,
      conflictos: [],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR APROBAR TODO EL LOTE:', error);
    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Se detectó un cruce con un horario ya aprobado. Revisa y resuelve manualmente las filas con conflicto.',
      });
    }
    res.status(500).json({ error: 'Error al aprobar el lote completo.' });
  } finally {
    client.release();
  }
});

module.exports = router;
