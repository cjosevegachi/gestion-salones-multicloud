const express = require('express');
const pool    = require('../config/db');
const { verificarToken } = require('../middlewares/auth.middleware');
const { expirarSolicitudesVencidas } = require('../services/solicitudesExpiracion.service');

const router = express.Router();
router.use(verificarToken);

// ─────────────────────────────────────────────────────────────
// GET /api/horarios-fijos/mios
// El docente consulta su horario semanal ya aprobado (lunes-sábado):
// combina sus horarios fijos oficiales + sus solicitudes de salón
// aprobadas activas (hasta que sean liberadas o finalice su horario).
// ─────────────────────────────────────────────────────────────
router.get('/mios', async (req, res) => {
  try {
    await expirarSolicitudesVencidas();

    const resultado = await pool.query(
      `WITH agenda_docente AS (
         SELECT
           hf.id,
           CONCAT('hf-', hf.id) AS clave,
           'horario_fijo'::varchar AS origen,
           hf.id AS horario_fijo_id,
           NULL::int AS solicitud_id,
           NULL::timestamptz AS expira_en,
           hf.materia_id,
           hf.salon_id,
           COALESCE(m.codigo, '') AS codigo_materia,
           COALESCE(m.nombre, 'Sin materia') AS materia,
           s.nombre AS salon,
           s.bloque,
           COALESCE(s.piso, 1) AS piso,
           hf.grupo,
           LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) AS dia,
           TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
           TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin,
           hf.hora_inicio AS hora_orden
         FROM horarios_fijos hf
         JOIN salones s ON s.id = hf.salon_id
         LEFT JOIN materias m ON m.id = hf.materia_id
         WHERE (hf.docente_id = $1::int OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2)))
           AND hf.activo = TRUE

         UNION ALL

         SELECT
           sol.id,
           CONCAT('sol-', sol.id) AS clave,
           'solicitud'::varchar AS origen,
           NULL::int AS horario_fijo_id,
           sol.id AS solicitud_id,
           sol.expira_en,
           sol.materia_id,
           sol.salon_id,
           COALESCE(m.codigo, '') AS codigo_materia,
           COALESCE(m.nombre, 'Sin materia') AS materia,
           s.nombre AS salon,
           s.bloque,
           COALESCE(s.piso, 1) AS piso,
           COALESCE(m.grupo, '') AS grupo,
           LOWER(TRANSLATE(TRIM(sol.dia_solicitado), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) AS dia,
           TO_CHAR(sol.hora_inicio_solicitada, 'HH24:MI') AS hora_inicio,
           TO_CHAR(sol.hora_fin_solicitada, 'HH24:MI')    AS hora_fin,
           sol.hora_inicio_solicitada AS hora_orden
         FROM solicitudes sol
         JOIN salones s ON s.id = sol.salon_id
         LEFT JOIN materias m ON m.id = sol.materia_id
         WHERE sol.docente_id = $1::int
           AND sol.estado = 'aprobada'
           AND sol.dia_solicitado IS NOT NULL
           AND sol.hora_inicio_solicitada IS NOT NULL
           AND sol.hora_fin_solicitada IS NOT NULL
           AND (sol.expira_en IS NULL OR sol.expira_en > NOW())
       )
       SELECT
         id, clave, origen, horario_fijo_id, solicitud_id, expira_en,
         materia_id, salon_id, codigo_materia, materia, salon, bloque, piso, grupo,
         dia, hora_inicio, hora_fin
       FROM agenda_docente
       ORDER BY
         CASE dia
           WHEN 'lunes' THEN 1
           WHEN 'martes' THEN 2
           WHEN 'miercoles' THEN 3
           WHEN 'jueves' THEN 4
           WHEN 'viernes' THEN 5
           WHEN 'sabado' THEN 6
           ELSE 7
         END,
         hora_orden`,
      [req.usuario.id, req.usuario.email]
    );
    res.json(resultado.rows);
  } catch (error) {
    console.error('ERROR GET /api/horarios-fijos/mios:', error);
    res.status(500).json({ error: 'Error al obtener el horario.' });
  }
});

module.exports = router;
