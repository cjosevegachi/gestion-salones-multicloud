const express = require('express');
const pool    = require('../config/db');
const { verificarToken } = require('../middlewares/auth.middleware');
const { soloRoles }      = require('../middlewares/roles.middleware');

const router = express.Router();
router.use(verificarToken);

const ETIQUETAS_DIA = {
  lunes: 'Lunes',
  martes: 'Martes',
  miercoles: 'Miércoles',
  jueves: 'Jueves',
  viernes: 'Viernes',
  sabado: 'Sábado',
};

function formatearHora12h(hora) {
  if (!hora) return '';
  const m = String(hora).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(hora);
  const hh = parseInt(m[1], 10);
  const mm = m[2];
  const periodo = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(h12).padStart(2, '0')}:${mm} ${periodo}`;
}

function obtenerHoyColombia() {
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(ahora);

  const mapaDias = {
    Sun: 'domingo',
    Mon: 'lunes',
    Tue: 'martes',
    Wed: 'miercoles',
    Thu: 'jueves',
    Fri: 'viernes',
    Sat: 'sabado',
  };

  const get = (t) => partes.find((p) => p.type === t)?.value || '';
  let hh = get('hour') || '08';
  if (hh === '24') hh = '00';
  return {
    fechaStr: `${get('year')}-${get('month')}-${get('day')}`,
    dia: mapaDias[get('weekday')] || 'lunes',
    hora: `${hh.padStart(2, '0')}:${(get('minute') || '00').padStart(2, '0')}`,
  };
}

// ─────────────────────────────────────────────────────────────
// GET /api/historial/mio
// Historial personal exclusivo del Docente:
//  - Solicitudes de apertura de salón (pendiente, en camino, abierto)
//  - Inicios de asignaturas del día
//  - Solicitudes de espacios de salón (enviadas, aprobadas, rechazadas, finalizadas)
// ─────────────────────────────────────────────────────────────
router.get('/mio', soloRoles('docente'), async (req, res) => {
  const docenteId = req.usuario.id;
  const docenteEmail = req.usuario.email || '';
  const { desde, hasta } = req.query;

  try {
    const hoy = obtenerHoyColombia();

    const [aperturasRes, solicitudesRes, clasesIniciadasHoyRes] = await Promise.all([
      pool.query(
        `SELECT sa.id,
                sa.horario_fijo_id,
                sa.estado,
                sa.creado_en,
                sa.atendido_en,
                s.nombre AS salon,
                s.bloque,
                COALESCE(s.piso, 1) AS piso,
                COALESCE(m.codigo, '') AS codigo_materia,
                COALESCE(m.nombre, 'Asignatura') AS materia,
                TRIM(CONCAT(COALESCE(mon.nombre, ''), ' ', COALESCE(mon.apellidos, ''))) AS monitor_nombre
         FROM solicitudes_apertura sa
         JOIN salones s ON s.id = sa.salon_id
         LEFT JOIN materias m ON m.id = sa.materia_id
         LEFT JOIN usuarios mon ON mon.id = sa.atendido_por
         WHERE sa.docente_id = $1::int
         ORDER BY COALESCE(sa.atendido_en, sa.creado_en) DESC`,
        [docenteId]
      ).catch(() => ({ rows: [] })),
      pool.query(
        `SELECT sol.id,
                sol.estado,
                sol.hora_solicitud,
                sol.hora_inicio,
                sol.hora_fin,
                sol.dia_solicitado,
                TO_CHAR(sol.hora_inicio_solicitada, 'HH24:MI') AS h_ini_sol,
                TO_CHAR(sol.hora_fin_solicitada, 'HH24:MI')    AS h_fin_sol,
                s.nombre AS salon,
                s.bloque,
                COALESCE(s.piso, 1) AS piso,
                COALESCE(m.codigo, '') AS codigo_materia,
                COALESCE(m.nombre, 'Asignatura') AS materia,
                TRIM(CONCAT(COALESCE(apr.nombre, ''), ' ', COALESCE(apr.apellidos, ''))) AS aprobado_por_nombre
         FROM solicitudes sol
         JOIN salones s ON s.id = sol.salon_id
         LEFT JOIN materias m ON m.id = sol.materia_id
         LEFT JOIN usuarios apr ON apr.id = sol.aprobado_por
         WHERE sol.docente_id = $1::int
         ORDER BY COALESCE(sol.hora_fin, sol.hora_inicio, sol.hora_solicitud) DESC`,
        [docenteId]
      ),
      pool.query(
        `SELECT hf.id,
                TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
                TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin,
                COALESCE(hf.grupo, '') AS grupo,
                s.nombre AS salon,
                s.bloque,
                COALESCE(s.piso, 1) AS piso,
                COALESCE(m.codigo, '') AS codigo_materia,
                COALESCE(m.nombre, 'Asignatura') AS materia
         FROM horarios_fijos hf
         JOIN salones s ON s.id = hf.salon_id
         LEFT JOIN materias m ON m.id = hf.materia_id
         WHERE hf.activo = TRUE
           AND (hf.docente_id = $1::int OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2)))
           AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $3::text
           AND hf.hora_inicio <= $4::time
         ORDER BY hf.hora_inicio DESC`,
        [docenteId, docenteEmail, hoy.dia, `${hoy.hora}:00`]
      ),
    ]);

    const eventos = [];
    const horariosConAperturaHoy = new Set();

    // 1. Eventos de apertura de salón (y confirmación de inicio de asignatura)
    for (const a of aperturasRes.rows) {
      const fechaEvento = a.atendido_en || a.creado_en;
      const matTxt = `${a.codigo_materia ? `${a.codigo_materia} · ` : ''}${a.materia}`;
      const lugarTxt = `Salón ${a.salon} (${a.bloque || 'Bloque'} · Piso ${a.piso})`;

      if (a.horario_fijo_id && fechaEvento) {
        const fIso = new Date(fechaEvento).toISOString().slice(0, 10);
        if (fIso === hoy.fechaStr) {
          horariosConAperturaHoy.add(Number(a.horario_fijo_id));
        }
      }

      let tipo_accion = 'SOLICITUD_APERTURA';
      let descripcion = `Solicitaste apertura del ${lugarTxt} para ${matTxt}.`;
      let responsable = 'En espera de monitor';

      if (a.estado === 'en_camino') {
        tipo_accion = 'APERTURA_EN_CAMINO';
        responsable = a.monitor_nombre || 'Monitor';
        descripcion = `${responsable} va en camino a abrir el ${lugarTxt} para iniciar ${matTxt}.`;
      } else if (a.estado === 'abierto') {
        tipo_accion = 'INICIO_ASIGNATURA_APERTURA';
        responsable = a.monitor_nombre || 'Monitor';
        descripcion = `${lugarTxt} abierto por ${responsable} — Inicio de asignatura ${matTxt}.`;
      }

      eventos.push({
        id: `ap-${a.id}`,
        fecha: fechaEvento,
        categoria: 'aperturas',
        tipo_accion,
        salon: a.salon,
        bloque: a.bloque || 'Bloque',
        materia: matTxt,
        responsable,
        descripcion,
      });
    }

    // 2. Clases iniciadas hoy según el horario oficial del docente
    for (const c of clasesIniciadasHoyRes.rows) {
      if (horariosConAperturaHoy.has(Number(c.id))) continue;
      const matTxt = `${c.codigo_materia ? `${c.codigo_materia} · ` : ''}${c.materia}`;
      const lugarTxt = `Salón ${c.salon} (${c.bloque || 'Bloque'} · Piso ${c.piso})`;
      const fechaClase = new Date(`${hoy.fechaStr}T${c.hora_inicio}:00-05:00`);
      const yaTermino = c.hora_fin <= hoy.hora;

      eventos.push({
        id: `cls-${c.id}-${hoy.fechaStr}`,
        fecha: fechaClase.toISOString(),
        categoria: 'aperturas',
        tipo_accion: 'INICIO_ASIGNATURA',
        salon: c.salon,
        bloque: c.bloque || 'Bloque',
        materia: matTxt,
        responsable: yaTermino ? 'Finalizada hoy' : 'En curso hoy',
        descripcion: `Inicio de asignatura ${matTxt}${c.grupo ? ` (Grupo ${c.grupo})` : ''} en ${lugarTxt} — Horario ${formatearHora12h(c.hora_inicio)} a ${formatearHora12h(c.hora_fin)}.`,
      });
    }

    // 3. Solicitudes de espacios de salón (aprobadas, rechazadas, pendientes, finalizadas)
    for (const s of solicitudesRes.rows) {
      const matTxt = `${s.codigo_materia ? `${s.codigo_materia} · ` : ''}${s.materia}`;
      const lugarTxt = `Salón ${s.salon} (${s.bloque || 'Bloque'})`;
      const diaLabel = s.dia_solicitado
        ? (ETIQUETAS_DIA[String(s.dia_solicitado).toLowerCase()] || s.dia_solicitado)
        : '';
      const franjaTxt =
        diaLabel && s.h_ini_sol && s.h_fin_sol
          ? ` para el ${diaLabel} de ${formatearHora12h(s.h_ini_sol)} a ${formatearHora12h(s.h_fin_sol)}`
          : '';

      let tipo_accion = 'SOLICITUD_SALON_ENVIADA';
      let categoria = 'pendientes';
      let responsable = 'En revisión';
      let descripcion = `Solicitaste el ${lugarTxt} para ${matTxt}${franjaTxt}.`;
      let fechaEvento = s.hora_solicitud;

      if (s.estado === 'aprobada') {
        tipo_accion = 'SOLICITUD_SALON_APROBADA';
        categoria = 'aprobaciones';
        responsable = s.aprobado_por_nombre || 'Monitor / Admin';
        descripcion = `Solicitud aprobada por ${responsable}: ${lugarTxt} para ${matTxt}${franjaTxt}.`;
        fechaEvento = s.hora_inicio || s.hora_solicitud;
      } else if (s.estado === 'rechazada') {
        tipo_accion = 'SOLICITUD_SALON_RECHAZADA';
        categoria = 'rechazos';
        responsable = 'Monitor / Admin';
        descripcion = `Solicitud rechazada: ${lugarTxt} para ${matTxt}${franjaTxt}.`;
        fechaEvento = s.hora_solicitud;
      } else if (s.estado === 'finalizada') {
        tipo_accion = 'SOLICITUD_SALON_FINALIZADA';
        categoria = 'aprobaciones';
        responsable = s.aprobado_por_nombre || 'Finalizada';
        descripcion = `Espacio liberado tras uso aprobado: ${lugarTxt} — ${matTxt}${franjaTxt}.`;
        fechaEvento = s.hora_fin || s.hora_inicio || s.hora_solicitud;
      }

      eventos.push({
        id: `sol-${s.id}`,
        fecha: fechaEvento,
        categoria,
        tipo_accion,
        salon: s.salon,
        bloque: s.bloque || 'Bloque',
        materia: matTxt,
        responsable,
        descripcion,
      });
    }

    // Filtrar por rango de fechas si se proporcionó
    const desdeMs = desde ? new Date(`${desde}T00:00:00-05:00`).getTime() : null;
    const hastaMs = hasta ? new Date(`${hasta}T23:59:59-05:00`).getTime() : null;

    const filtrados = eventos
      .filter((ev) => {
        const ms = new Date(ev.fecha).getTime();
        if (Number.isNaN(ms)) return true;
        if (desdeMs !== null && ms < desdeMs) return false;
        if (hastaMs !== null && ms > hastaMs) return false;
        return true;
      })
      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

    res.json(filtrados);
  } catch (error) {
    console.error('ERROR GET /api/historial/mio:', error);
    res.status(500).json({ error: 'Error al obtener tu historial docente.' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/historial
// Historial general (admin y monitor)
// Filtros opcionales por query string:
//   ?docente_id=5
//   ?salon_id=2
//   ?desde=2024-01-01&hasta=2024-12-31
// ─────────────────────────────────────────────────────────────
router.get('/', soloRoles('administrador', 'monitor'), async (req, res) => {
  const { docente_id, salon_id, desde, hasta } = req.query;
  const esMonitor = req.usuario.rol === 'monitor';

  // Construcción dinámica del WHERE
  const condiciones = [];
  const params      = [];
  let   contador    = 1;

  // El monitor solo puede ver uso de salones cuyas solicitudes él aprobó
  if (esMonitor) {
    condiciones.push(`sol.aprobado_por = $${contador++}::int`);
    params.push(req.usuario.id);
  }
  if (docente_id) {
    condiciones.push(`h.docente_id = $${contador++}`);
    params.push(docente_id);
  }
  if (salon_id) {
    condiciones.push(`h.salon_id = $${contador++}`);
    params.push(salon_id);
  }
  if (desde) {
    condiciones.push(`h.hora_inicio >= $${contador++}`);
    params.push(desde);
  }
  if (hasta) {
    condiciones.push(`h.hora_inicio <= $${contador++}`);
    params.push(hasta + ' 23:59:59');
  }

  const where = condiciones.length > 0 ? 'WHERE ' + condiciones.join(' AND ') : '';

  try {
    const resultado = await pool.query(
      `SELECT h.id,
              u.nombre  AS docente,
              u.email   AS docente_email,
              s.nombre  AS salon,
              s.bloque,
              m.nombre  AS materia,
              h.hora_inicio,
              h.hora_fin,
              ROUND(EXTRACT(EPOCH FROM (h.hora_fin - h.hora_inicio))/60) AS duracion_minutos,
              h.registrado_en
       FROM historial h
       LEFT JOIN solicitudes sol ON sol.id = h.solicitud_id
       JOIN usuarios u ON u.id = h.docente_id
       JOIN salones  s ON s.id = h.salon_id
       JOIN materias m ON m.id = h.materia_id
       ${where}
       ORDER BY h.hora_inicio DESC`,
      params
    );
    res.json(resultado.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener el historial.' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/historial/sistema
// Admin: auditoría general completa del sistema.
// Monitor: ÚNICAMENTE sus propias acciones (aperturas, aprobaciones y rechazos).
// ─────────────────────────────────────────────────────────────
router.get('/sistema', soloRoles('administrador', 'monitor'), async (req, res) => {
  const { tipo_accion, desde, hasta } = req.query;
  const esMonitor = req.usuario.rol === 'monitor';

  const condiciones = [];
  const params      = [];
  let   contador    = 1;

  if (esMonitor) {
    condiciones.push(`usuario_id = $${contador++}::int`);
    params.push(req.usuario.id);
    condiciones.push(`LOWER(COALESCE(usuario_rol, '')) = 'monitor'`);
  }
  if (tipo_accion) {
    condiciones.push(`tipo_accion = $${contador++}`);
    params.push(tipo_accion);
  }
  if (desde) {
    condiciones.push(`fecha >= $${contador++}`);
    params.push(desde);
  }
  if (hasta) {
    condiciones.push(`fecha <= $${contador++}`);
    params.push(hasta + ' 23:59:59');
  }

  const where = condiciones.length > 0 ? 'WHERE ' + condiciones.join(' AND ') : '';

  try {
    const resultado = await pool.query(
      `SELECT * FROM auditoria_sistema ${where} ORDER BY fecha DESC`,
      params
    );
    res.json(resultado.rows);
  } catch (error) {
    console.error('Error auditoría sistema:', error);
    res.status(500).json({ error: 'Error al obtener movimientos del sistema.' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/historial/docente/:id
// Historial de un docente específico
// ─────────────────────────────────────────────────────────────
router.get('/docente/:id', soloRoles('administrador', 'monitor'), async (req, res) => {
  const { id } = req.params;
  try {
    const resultado = await pool.query(
      `SELECT h.id, s.nombre AS salon, s.bloque, m.nombre AS materia,
              h.hora_inicio, h.hora_fin,
              ROUND(EXTRACT(EPOCH FROM (h.hora_fin - h.hora_inicio))/60) AS duracion_minutos
       FROM historial h
       JOIN salones  s ON s.id = h.salon_id
       JOIN materias m ON m.id = h.materia_id
       WHERE h.docente_id = $1
       ORDER BY h.hora_inicio DESC`,
      [id]
    );
    res.json(resultado.rows);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener historial del docente.' });
  }
});

module.exports = router;
