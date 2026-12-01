const express = require('express');
const pool    = require('../config/db');
const { verificarToken } = require('../middlewares/auth.middleware');
const { soloRoles }      = require('../middlewares/roles.middleware');
const { registrarMovimiento } = require('../services/auditoria.service');
const { expirarSolicitudesVencidas } = require('../services/solicitudesExpiracion.service');
const {
  normalizarIdentificadorBloque,
  buscarBloqueDuplicado,
} = require('../utils/bloqueNormalizer');

const router = express.Router();
router.use(verificarToken); // todas las rutas requieren login

const SQL_SALONES_CON_ASIGNACIONES = `
  WITH todas_asignaciones AS (
    SELECT
      hf.salon_id,
      CONCAT('hf-', hf.id) AS horario_id,
      'horario_fijo'::text AS origen,
      COALESCE(m.codigo, '') AS materia_codigo,
      COALESCE(m.nombre, 'Sin materia') AS materia_nombre,
      COALESCE(hf.grupo, '') AS grupo,
      hf.dia,
      TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
      TO_CHAR(hf.hora_fin, 'HH24:MI') AS hora_fin,
      hf.hora_inicio AS hora_orden,
      COALESCE(
        NULLIF(TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellidos, ''))), ''),
        NULLIF(TRIM(hf.docente_email), ''),
        'Pendiente de registro'
      ) AS docente_nombre,
      COALESCE(NULLIF(TRIM(hf.docente_email), ''), u.email, '') AS docente_email
    FROM horarios_fijos hf
    LEFT JOIN materias m ON m.id = hf.materia_id
    LEFT JOIN usuarios u ON u.id = hf.docente_id
    WHERE hf.activo = TRUE

    UNION ALL

    SELECT
      sol.salon_id,
      CONCAT('sol-', sol.id) AS horario_id,
      'solicitud'::text AS origen,
      COALESCE(m.codigo, '') AS materia_codigo,
      COALESCE(m.nombre, 'Solicitud aprobada') AS materia_nombre,
      COALESCE(m.grupo, '') AS grupo,
      sol.dia_solicitado AS dia,
      TO_CHAR(sol.hora_inicio_solicitada, 'HH24:MI') AS hora_inicio,
      TO_CHAR(sol.hora_fin_solicitada, 'HH24:MI') AS hora_fin,
      sol.hora_inicio_solicitada AS hora_orden,
      COALESCE(
        NULLIF(TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellidos, ''))), ''),
        u.email,
        'Docente'
      ) AS docente_nombre,
      COALESCE(u.email, '') AS docente_email
    FROM solicitudes sol
    LEFT JOIN materias m ON m.id = sol.materia_id
    LEFT JOIN usuarios u ON u.id = sol.docente_id
    WHERE sol.estado = 'aprobada'
      AND sol.dia_solicitado IS NOT NULL
      AND sol.hora_inicio_solicitada IS NOT NULL
      AND sol.hora_fin_solicitada IS NOT NULL
      AND (sol.expira_en IS NULL OR sol.expira_en > NOW())
  ),
  asignaciones_por_salon AS (
    SELECT
      ta.salon_id,
      COUNT(*)::int AS total_clases_asignadas,
      JSON_AGG(
        JSON_BUILD_OBJECT(
          'horario_id',     ta.horario_id,
          'origen',         ta.origen,
          'materia_codigo', ta.materia_codigo,
          'materia_nombre', ta.materia_nombre,
          'grupo',          ta.grupo,
          'dia',            ta.dia,
          'hora_inicio',    ta.hora_inicio,
          'hora_fin',       ta.hora_fin,
          'docente_nombre', ta.docente_nombre,
          'docente_email',  ta.docente_email
        )
        ORDER BY
          CASE LOWER(TRANSLATE(TRIM(ta.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'))
            WHEN 'lunes' THEN 1 WHEN 'martes' THEN 2 WHEN 'miercoles' THEN 3
            WHEN 'jueves' THEN 4 WHEN 'viernes' THEN 5 WHEN 'sabado' THEN 6
            ELSE 7
          END,
          ta.hora_orden
      ) AS asignaciones
    FROM todas_asignaciones ta
    GROUP BY ta.salon_id
  ),
  salones_estado AS (
    SELECT
      s.id,
      s.nombre,
      s.bloque,
      s.capacidad,
      COALESCE(s.piso, 1) AS piso,
      s.bloque_id,
      COALESCE(a.total_clases_asignadas, 0)::int AS total_clases_asignadas,
      (COALESCE(s.disponible, TRUE) AND COALESCE(a.total_clases_asignadas, 0) = 0) AS disponible,
      COALESCE(a.asignaciones, '[]'::json) AS asignaciones
    FROM salones s
    LEFT JOIN asignaciones_por_salon a ON a.salon_id = s.id
  )
  SELECT *
  FROM salones_estado
`;

// ─────────────────────────────────────────────────────────────
// GET /api/salones
// Lista todos los salones con estado real de ocupación y detalle
// de horarios fijos activos. Soporta ?disponible=true|false.
// ─────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    await expirarSolicitudesVencidas();
    const { disponible } = req.query;
    const whereClauses = [];
    const params = [];

    if (disponible === 'true' || disponible === 'false') {
      params.push(disponible === 'true');
      whereClauses.push(`disponible = $${params.length}::boolean`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const resultado = await pool.query(
      `${SQL_SALONES_CON_ASIGNACIONES} ${whereSql} ORDER BY bloque, piso, nombre`,
      params
    );
    res.json(resultado.rows);
  } catch (error) {
    console.error('ERROR GET /api/salones:', error);
    res.status(500).json({ error: 'Error al obtener salones.' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/salones/disponibles
// Solo los salones realmente libres (sin horarios activos ni reserva)
// ─────────────────────────────────────────────────────────────
router.get('/disponibles', async (req, res) => {
  try {
    await expirarSolicitudesVencidas();
    const resultado = await pool.query(
      `${SQL_SALONES_CON_ASIGNACIONES} WHERE disponible = TRUE ORDER BY bloque, piso, nombre`
    );
    res.json(resultado.rows);
  } catch (error) {
    console.error('ERROR GET /api/salones/disponibles:', error);
    res.status(500).json({ error: 'Error al obtener salones disponibles.' });
  }
});

function obtenerDiaYHoraColombia() {
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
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

  const weekday = partes.find((p) => p.type === 'weekday')?.value || 'Mon';
  let hour = partes.find((p) => p.type === 'hour')?.value || '08';
  const minute = partes.find((p) => p.type === 'minute')?.value || '00';
  if (hour === '24') hour = '00';

  return {
    dia: mapaDias[weekday] || 'lunes',
    hora: `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`,
  };
}

function nombreLegibleDesdeEmail(email) {
  const correo = String(email || '').trim().toLowerCase();
  const local = correo.split('@')[0] || '';
  if (!local) return 'Docente sin registro';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

// ─────────────────────────────────────────────────────────────
// GET /api/salones/en-uso-ahora
// Devuelve los salones que están siendo ocupados JUSTO en el día
// y hora actual (horarios_fijos activos + solicitudes aprobadas).
// Soporta ?dia=martes&hora=12:50 (opcional, usa hora local Colombia).
// ─────────────────────────────────────────────────────────────
router.get('/en-uso-ahora', async (req, res) => {
  try {
    await expirarSolicitudesVencidas();
    const def = obtenerDiaYHoraColombia();
    const diaRaw = String(req.query.dia || def.dia)
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    const horaParam = String(req.query.hora || '').trim().toLowerCase();
    const esTodoElDia = horaParam === 'todos' || horaParam === 'todo_el_dia';

    const horaMatch = String(esTodoElDia ? def.hora : (req.query.hora || def.hora))
      .trim()
      .match(/^(\d{1,2}):(\d{2})/);
    const horaNorm = horaMatch
      ? `${String(parseInt(horaMatch[1], 10)).padStart(2, '0')}:${horaMatch[2]}`
      : def.hora;
    const horaSql = `${horaNorm}:00`;

    const [fijosRes, solicitudesRes, todosSalonesRes, proximasHoyRes] = await Promise.all([
      pool.query(
        `SELECT
           s.id AS salon_id,
           s.nombre AS salon,
           s.bloque,
           COALESCE(s.piso, 1) AS piso,
           COALESCE(s.capacidad, 0) AS capacidad,
           'horario_fijo' AS origen,
           hf.id AS registro_id,
           TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
           TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin,
           COALESCE(m.codigo, '') AS materia_codigo,
           COALESCE(m.nombre, 'Sin materia') AS materia,
           COALESCE(hf.grupo, '') AS grupo,
           u.id AS docente_id,
           u.nombre AS usuario_nombre,
           u.apellidos AS usuario_apellidos,
           COALESCE(u.email, hf.docente_email, '') AS docente_email
         FROM horarios_fijos hf
         JOIN salones s ON s.id = hf.salon_id
         LEFT JOIN materias m ON m.id = hf.materia_id
         LEFT JOIN usuarios u
           ON u.id = hf.docente_id
           OR (hf.docente_id IS NULL AND hf.docente_email IS NOT NULL AND LOWER(TRIM(u.email)) = LOWER(TRIM(hf.docente_email)))
         WHERE hf.activo = TRUE
           AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $1::text
           AND ($3::boolean = TRUE OR (hf.hora_inicio <= $2::time AND hf.hora_fin > $2::time))
         ORDER BY s.bloque, COALESCE(s.piso, 1), s.nombre, hf.hora_inicio`,
        [diaRaw, horaSql, esTodoElDia]
      ),
      pool.query(
        `SELECT
           s.id AS salon_id,
           s.nombre AS salon,
           s.bloque,
           COALESCE(s.piso, 1) AS piso,
           COALESCE(s.capacidad, 0) AS capacidad,
           'solicitud' AS origen,
           sol.id AS registro_id,
           COALESCE(TO_CHAR(sol.hora_inicio_solicitada, 'HH24:MI'), TO_CHAR(sol.hora_inicio, 'HH24:MI')) AS hora_inicio,
           COALESCE(TO_CHAR(sol.hora_fin_solicitada, 'HH24:MI'), '') AS hora_fin,
           COALESCE(m.codigo, '') AS materia_codigo,
           COALESCE(m.nombre, 'Sin materia') AS materia,
           COALESCE(m.grupo, '') AS grupo,
           u.id AS docente_id,
           u.nombre AS usuario_nombre,
           u.apellidos AS usuario_apellidos,
           COALESCE(u.email, '') AS docente_email
         FROM solicitudes sol
         JOIN salones s ON s.id = sol.salon_id
         JOIN usuarios u ON u.id = sol.docente_id
         LEFT JOIN materias m ON m.id = sol.materia_id
         WHERE sol.estado = 'aprobada'
           AND (sol.expira_en IS NULL OR sol.expira_en > NOW())
           AND (
             (
               sol.dia_solicitado IS NOT NULL
               AND LOWER(TRANSLATE(TRIM(sol.dia_solicitado), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $1::text
               AND ($3::boolean = TRUE OR (sol.hora_inicio_solicitada <= $2::time AND sol.hora_fin_solicitada > $2::time))
             )
             OR sol.dia_solicitado IS NULL
           )
         ORDER BY s.bloque, COALESCE(s.piso, 1), s.nombre, sol.hora_inicio_solicitada`,
        [diaRaw, horaSql, esTodoElDia]
      ),
      pool.query(
        `SELECT id AS salon_id, nombre AS salon, bloque, COALESCE(piso, 1) AS piso, COALESCE(capacidad, 0) AS capacidad
         FROM salones
         ORDER BY bloque, COALESCE(piso, 1), nombre`
      ),
      pool.query(
        `WITH proximas_hoy AS (
           SELECT
             hf.salon_id,
             TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
             TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin,
             hf.hora_inicio AS hora_orden,
             COALESCE(m.codigo, '') AS materia_codigo,
             COALESCE(m.nombre, 'Sin materia') AS materia,
             COALESCE(hf.grupo, '') AS grupo,
             u.id AS docente_id,
             u.nombre AS usuario_nombre,
             u.apellidos AS usuario_apellidos,
             COALESCE(u.email, hf.docente_email, '') AS docente_email
           FROM horarios_fijos hf
           LEFT JOIN materias m ON m.id = hf.materia_id
           LEFT JOIN usuarios u
             ON u.id = hf.docente_id
             OR (hf.docente_id IS NULL AND hf.docente_email IS NOT NULL AND LOWER(TRIM(u.email)) = LOWER(TRIM(hf.docente_email)))
           WHERE hf.activo = TRUE
             AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $1::text
             AND hf.hora_inicio > $2::time

           UNION ALL

           SELECT
             sol.salon_id,
             TO_CHAR(sol.hora_inicio_solicitada, 'HH24:MI') AS hora_inicio,
             TO_CHAR(sol.hora_fin_solicitada, 'HH24:MI')    AS hora_fin,
             sol.hora_inicio_solicitada AS hora_orden,
             COALESCE(m.codigo, '') AS materia_codigo,
             COALESCE(m.nombre, 'Sin materia') AS materia,
             COALESCE(m.grupo, '') AS grupo,
             u.id AS docente_id,
             u.nombre AS usuario_nombre,
             u.apellidos AS usuario_apellidos,
             COALESCE(u.email, '') AS docente_email
           FROM solicitudes sol
           LEFT JOIN materias m ON m.id = sol.materia_id
           JOIN usuarios u ON u.id = sol.docente_id
           WHERE sol.estado = 'aprobada'
             AND (sol.expira_en IS NULL OR sol.expira_en > NOW())
             AND sol.dia_solicitado IS NOT NULL
             AND LOWER(TRANSLATE(TRIM(sol.dia_solicitado), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $1::text
             AND sol.hora_inicio_solicitada > $2::time
         )
         SELECT
           salon_id, hora_inicio, hora_fin, materia_codigo, materia, grupo,
           docente_id, usuario_nombre, usuario_apellidos, docente_email
         FROM proximas_hoy
         ORDER BY hora_orden ASC`,
        [diaRaw, horaSql]
      ),
    ]);

    // Combinar y deduplicar (por salon_id en consulta de hora puntual, o por sesión en todo el día)
    const porSalon = new Map();
    const salonesOcupadosSet = new Set();
    for (const row of [...fijosRes.rows, ...solicitudesRes.rows]) {
      const registrado = Boolean(row.docente_id);
      const emailNorm = String(row.docente_email || '').trim().toLowerCase();
      const docenteNombre = registrado
        ? `${row.usuario_nombre || ''} ${row.usuario_apellidos || ''}`.trim() || emailNorm
        : nombreLegibleDesdeEmail(emailNorm);

      const claveRegistro = esTodoElDia
        ? `${row.salon_id}-${row.origen}-${row.registro_id}`
        : String(row.salon_id);

      salonesOcupadosSet.add(row.salon_id);

      if (!porSalon.has(claveRegistro)) {
        porSalon.set(claveRegistro, {
          salon_id: row.salon_id,
          salon: row.salon,
          bloque: row.bloque || 'Sin bloque',
          piso: Number(row.piso) || 1,
          capacidad: Number(row.capacidad) || 0,
          origen: row.origen,
          registro_id: row.registro_id,
          hora_inicio: row.hora_inicio,
          hora_fin: row.hora_fin,
          materia_codigo: row.materia_codigo,
          materia: row.materia,
          grupo: row.grupo,
          docente_id: row.docente_id || null,
          docente_nombre: docenteNombre,
          docente_email: emailNorm,
          docente_registrado: registrado,
        });
      }
    }

    const proximasPorSalon = new Map();
    for (const p of proximasHoyRes.rows) {
      const registrado = Boolean(p.docente_id);
      const emailNorm = String(p.docente_email || '').trim().toLowerCase();
      const docenteNombre = registrado
        ? `${p.usuario_nombre || ''} ${p.usuario_apellidos || ''}`.trim() || emailNorm
        : nombreLegibleDesdeEmail(emailNorm);
      const item = {
        hora_inicio: p.hora_inicio,
        hora_fin: p.hora_fin,
        materia_codigo: p.materia_codigo,
        materia: p.materia,
        grupo: p.grupo,
        docente_nombre: docenteNombre,
        docente_email: emailNorm,
        docente_registrado: registrado,
      };
      if (!proximasPorSalon.has(p.salon_id)) {
        proximasPorSalon.set(p.salon_id, [item]);
      } else {
        proximasPorSalon.get(p.salon_id).push(item);
      }
    }

    const ordenarSalon = (a, b) => {
      const cmpB = String(a.bloque).localeCompare(String(b.bloque), 'es', { numeric: true });
      if (cmpB !== 0) return cmpB;
      if (a.piso !== b.piso) return a.piso - b.piso;
      const cmpS = String(a.salon).localeCompare(String(b.salon), 'es', { numeric: true });
      if (cmpS !== 0) return cmpS;
      return String(a.hora_inicio || '').localeCompare(String(b.hora_inicio || ''));
    };

    const salones = Array.from(porSalon.values()).sort(ordenarSalon);

    const salonesDisponibles = todosSalonesRes.rows
      .filter((s) => !salonesOcupadosSet.has(s.salon_id))
      .map((s) => {
        const restantes = proximasPorSalon.get(s.salon_id) || [];
        return {
          salon_id: s.salon_id,
          salon: s.salon,
          bloque: s.bloque || 'Sin bloque',
          piso: Number(s.piso) || 1,
          capacidad: Number(s.capacidad) || 0,
          proxima_clase_hoy: restantes[0] || null,
          clases_restantes_hoy: restantes,
        };
      })
      .sort(ordenarSalon);

    res.json({
      dia: diaRaw,
      hora_consulta: esTodoElDia ? 'todos' : horaNorm,
      todo_el_dia: esTodoElDia,
      total_salones: todosSalonesRes.rows.length,
      total_en_uso: salones.length,
      total_disponibles_ahora: salonesDisponibles.length,
      salones,
      salones_disponibles: salonesDisponibles,
    });
  } catch (error) {
    console.error('ERROR GET /api/salones/en-uso-ahora:', error);
    res.status(500).json({ error: 'Error al consultar salones en uso actual.' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/salones/generar-bloque
// Crea un bloque (si no existe) y genera automáticamente todos
// sus salones (piso 1..N, salón 1..M) en estado disponible.
// Cuerpo: { nombre_bloque, num_pisos, salones_por_piso, capacidad_default }
// ─────────────────────────────────────────────────────────────
router.post('/generar-bloque', soloRoles('administrador'), async (req, res) => {
  const {
    nombre_bloque,
    nombre,
    num_pisos = 4,
    salones_por_piso = 4,
    capacidad_default = 30,
  } = req.body || {};

  const { sufijo, nombreCanonico } = normalizarIdentificadorBloque(nombre_bloque ?? nombre);
  if (!sufijo || !nombreCanonico) {
    return res.status(400).json({ error: 'Debe indicar un identificador válido para el bloque.' });
  }

  const numPisos = parseInt(num_pisos, 10);
  const salonesPorPiso = parseInt(salones_por_piso, 10);
  const capacidadDefault = parseInt(capacidad_default, 10) || 30;

  if (!Number.isInteger(numPisos) || numPisos < 1 || numPisos > 10) {
    return res.status(400).json({ error: 'El número de pisos debe estar entre 1 y 10.' });
  }
  if (!Number.isInteger(salonesPorPiso) || salonesPorPiso < 1 || salonesPorPiso > 20) {
    return res.status(400).json({ error: 'La cantidad de salones por piso debe estar entre 1 y 20.' });
  }
  if (!Number.isInteger(capacidadDefault) || capacidadDefault < 1 || capacidadDefault > 500) {
    return res.status(400).json({ error: 'La capacidad por defecto debe ser un número positivo válido.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Validación estricta anti-duplicados en tablas bloques y salones
    const duplicado = await buscarBloqueDuplicado(client, { sufijo, nombreCanonico });
    if (duplicado) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: `El ${nombreCanonico} ya existe en el sistema. No se permite crear bloques duplicados.`,
      });
    }

    // 2. Insertar el bloque estandarizado en mayúsculas ("BLOQUE H")
    const insertBloque = await client.query(
      'INSERT INTO bloques (nombre) VALUES ($1) RETURNING *',
      [nombreCanonico]
    );
    const bloqueObj = insertBloque.rows[0];
    const bloqueCreado = true;

    // 3. Generar salones en bucle doble (piso 1..numPisos, numero 1..salonesPorPiso)
    const salonesCreados = [];
    let totalOmitidos = 0;

    for (let piso = 1; piso <= numPisos; piso++) {
      for (let numero = 1; numero <= salonesPorPiso; numero++) {
        const codigoSalon = `${piso}${String(numero).padStart(2, '0')}${sufijo}`;

        const existe = await client.query(
          'SELECT id FROM salones WHERE LOWER(TRIM(nombre)) = LOWER($1) LIMIT 1',
          [codigoSalon]
        );
        if (existe.rows.length > 0) {
          totalOmitidos++;
          continue;
        }

        const insertSalon = await client.query(
          `INSERT INTO salones (nombre, bloque, piso, capacidad, disponible, bloque_id)
           VALUES ($1, $2, $3, $4, TRUE, $5)
           RETURNING *`,
          [codigoSalon, bloqueObj.nombre, piso, capacidadDefault, bloqueObj.id]
        );
        salonesCreados.push(insertSalon.rows[0]);
      }
    }

    await client.query('COMMIT');

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'GENERAR_BLOQUE_SALONES',
      descripcion: `Generó ${salonesCreados.length} salones en ${bloqueObj.nombre} (${numPisosInt} pisos)`,
      detalles: { bloque: bloqueObj.nombre, total_creados: salonesCreados.length, pisos: numPisosInt },
    });

    res.status(201).json({
      mensaje:
        salonesCreados.length > 0
          ? `${bloqueObj.nombre}: se crearon ${salonesCreados.length} salones disponibles` +
            (totalOmitidos > 0 ? ` (${totalOmitidos} ya existían).` : '.')
          : `${bloqueObj.nombre}: los ${totalOmitidos} salones indicados ya existían.`,
      bloque: bloqueObj,
      bloque_creado: bloqueCreado,
      sufijo,
      total_creados: salonesCreados.length,
      total_omitidos: totalOmitidos,
      salones: salonesCreados,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      return res.status(409).json({
        error: `El ${nombreCanonico} ya existe en el sistema. No se permite crear bloques duplicados.`,
      });
    }
    console.error('ERROR GENERAR BLOQUE Y SALONES:', error);
    res.status(500).json({ error: 'Error al generar el bloque y sus salones.' });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/salones
// Crear salón individual (solo admin)
// Cuerpo: { nombre, bloque, piso, capacidad }
// ─────────────────────────────────────────────────────────────
router.post('/', soloRoles('administrador'), async (req, res) => {
  const { nombre, bloque, piso, capacidad } = req.body;

  if (!nombre || !bloque) {
    return res.status(400).json({ error: 'Nombre y bloque son obligatorios.' });
  }

  const pisoNum = Math.max(1, parseInt(piso, 10) || 1);
  const capacidadNum = Math.max(1, parseInt(capacidad, 10) || 30);
  const { nombreCanonico: bloqueCanonico } = normalizarIdentificadorBloque(bloque);
  const bloqueFinal = bloqueCanonico || String(bloque).trim().toUpperCase();

  try {
    const bloqueRes = await pool.query(
      'SELECT id FROM bloques WHERE LOWER(TRIM(nombre)) = LOWER($1) LIMIT 1',
      [bloqueFinal]
    );
    const bloqueId = bloqueRes.rows[0]?.id || null;

    const resultado = await pool.query(
      `INSERT INTO salones (nombre, bloque, piso, capacidad, disponible, bloque_id)
       VALUES ($1, $2, $3, $4, TRUE, $5)
       RETURNING *`,
      [String(nombre).trim(), bloqueFinal, pisoNum, capacidadNum, bloqueId]
    );

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'CREAR_SALON',
      descripcion: `Creó el salón ${String(nombre).trim()} en ${bloqueFinal} (Piso ${pisoNum}, Cap. ${capacidadNum})`,
      detalles: { salon_id: resultado.rows[0]?.id, nombre: String(nombre).trim(), bloque: bloqueFinal, piso: pisoNum, capacidad: capacidadNum },
    });

    res.status(201).json(resultado.rows[0]);
  } catch (error) {
    console.error('ERROR CREAR SALÓN:', error);
    res.status(500).json({ error: 'Error al crear el salón.' });
  }
});

// ─────────────────────────────────────────────────────────────
// PUT /api/salones/:id
// Actualizar datos de un salón (solo admin)
// ─────────────────────────────────────────────────────────────
router.put('/:id', soloRoles('administrador'), async (req, res) => {
  const { id } = req.params;
  const { nombre, bloque, piso, capacidad } = req.body;

  try {
    const upd = await pool.query(
      `UPDATE salones SET nombre    = COALESCE($1, nombre),
                          bloque    = COALESCE($2, bloque),
                          piso      = COALESCE($3, piso),
                          capacidad = COALESCE($4, capacidad)
       WHERE id = $5
       RETURNING *`,
      [nombre, bloque, piso ? parseInt(piso, 10) : null, capacidad, id]
    );
    if (upd.rows[0]) {
      const s = upd.rows[0];
      await registrarMovimiento({
        usuario_id: req.usuario?.id,
        usuario_rol: req.usuario?.rol || 'administrador',
        tipo_accion: 'ACTUALIZAR_SALON',
        descripcion: `Actualizó el salón ${s.nombre} (${s.bloque} · Piso ${s.piso || 1} · Cap. ${s.capacidad || 0})`,
        detalles: { salon_id: id, nombre: s.nombre, bloque: s.bloque, piso: s.piso, capacidad: s.capacidad },
      });
    }
    res.json({ mensaje: 'Salón actualizado.' });
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar el salón.' });
  }
});

// ─────────────────────────────────────────────────────────────
// DELETE /api/salones/:id
// Eliminar salón (solo admin)
// ─────────────────────────────────────────────────────────────
router.delete('/:id', soloRoles('administrador'), async (req, res) => {
  const { id } = req.params;
  try {
    const resultado = await pool.query('DELETE FROM salones WHERE id = $1 RETURNING id, nombre, bloque', [id]);

    if (resultado.rows.length === 0) {
      return res.status(404).json({ error: 'Salón no encontrado.' });
    }

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'ELIMINAR_SALON',
      descripcion: `Eliminó el salón ${resultado.rows[0].nombre} (${resultado.rows[0].bloque || 'Bloque'})`,
      detalles: { salon_id: id, nombre: resultado.rows[0].nombre, bloque: resultado.rows[0].bloque },
    });

    res.json({ mensaje: 'Salón eliminado.' });
  } catch (error) {
    console.error('ERROR ELIMINAR SALÓN:', error);

    // Si tiene registros relacionados (solicitudes, historial, horarios_fijos, carga_academica)
    if (error.code === '23503') {
      return res.status(409).json({
        error: 'No se puede eliminar: el salón tiene solicitudes, historial u horarios asociados.'
      });
    }

    res.status(500).json({ error: 'Error al eliminar el salón.' });
  }
});

module.exports = router;
