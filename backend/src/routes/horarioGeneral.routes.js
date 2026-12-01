const express = require('express');
const pool    = require('../config/db');
const { verificarToken } = require('../middlewares/auth.middleware');
const { soloRoles }      = require('../middlewares/roles.middleware');
const { expirarSolicitudesVencidas } = require('../services/solicitudesExpiracion.service');

const router = express.Router();
router.use(verificarToken);

// ─────────────────────────────────────────────────────────────
// GET /api/horario-general/general
// Toda la agenda oficial ya aprobada (horarios fijos + solicitudes
// aprobadas activas) — para admin y monitor.
// Filtros opcionales: ?dia=lunes  ?salon_id=7  ?docente_id=3  ?docente_email=correo@...
// ─────────────────────────────────────────────────────────────
router.get('/general', soloRoles('administrador', 'monitor'), async (req, res) => {
  const { dia, salon_id, docente_id, docente_email } = req.query;

  const condiciones = ['1 = 1'];
  const params = [];
  let contador = 1;

  if (dia) {
    condiciones.push(`dia = LOWER(TRANSLATE(TRIM($${contador++}), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'))`);
    params.push(dia);
  }
  if (salon_id) {
    condiciones.push(`salon_id = $${contador++}::int`);
    params.push(salon_id);
  }
  if (docente_id) {
    condiciones.push(`docente_id = $${contador++}::int`);
    params.push(docente_id);
  }
  if (docente_email && String(docente_email).trim() !== '') {
    const patron = `%${String(docente_email).trim().toLowerCase()}%`;
    const idx = contador++;
    condiciones.push(
      `(LOWER(COALESCE(docente_email, '')) LIKE $${idx}
        OR LOWER(COALESCE(docente, '')) LIKE $${idx})`
    );
    params.push(patron);
  }

  try {
    await expirarSolicitudesVencidas();

    const resultado = await pool.query(
      `WITH agenda_completa AS (
         SELECT
           hf.id,
           CONCAT('hf-', hf.id) AS clave,
           'horario_fijo'::varchar AS origen,
           LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) AS dia,
           TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
           TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin,
           hf.hora_inicio AS hora_orden,
           hf.grupo,
           m.nombre  AS materia,
           COALESCE(m.codigo, '') AS codigo_materia,
           COALESCE(
             NULLIF(TRIM(CONCAT(u.nombre, ' ', COALESCE(u.apellidos, ''))), ''),
             hf.docente_email,
             'Docente sin registro'
           ) AS docente,
           u.id      AS docente_id,
           COALESCE(u.email, hf.docente_email, '') AS docente_email,
           s.nombre  AS salon,
           s.bloque,
           s.piso,
           s.id      AS salon_id
         FROM horarios_fijos hf
         LEFT JOIN materias m ON m.id = hf.materia_id
         LEFT JOIN usuarios u ON u.id = hf.docente_id
         JOIN salones s       ON s.id = hf.salon_id
         WHERE hf.activo = TRUE

         UNION ALL

         SELECT
           sol.id,
           CONCAT('sol-', sol.id) AS clave,
           'solicitud'::varchar AS origen,
           LOWER(TRANSLATE(TRIM(sol.dia_solicitado), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) AS dia,
           TO_CHAR(sol.hora_inicio_solicitada, 'HH24:MI') AS hora_inicio,
           TO_CHAR(sol.hora_fin_solicitada, 'HH24:MI')    AS hora_fin,
           sol.hora_inicio_solicitada AS hora_orden,
           COALESCE(m.grupo, '') AS grupo,
           COALESCE(m.nombre, 'Sin materia') AS materia,
           COALESCE(m.codigo, '') AS codigo_materia,
           COALESCE(
             NULLIF(TRIM(CONCAT(u.nombre, ' ', COALESCE(u.apellidos, ''))), ''),
             u.email,
             'Docente'
           ) AS docente,
           u.id      AS docente_id,
           COALESCE(u.email, '') AS docente_email,
           s.nombre  AS salon,
           s.bloque,
           s.piso,
           s.id      AS salon_id
         FROM solicitudes sol
         LEFT JOIN materias m ON m.id = sol.materia_id
         JOIN usuarios u      ON u.id = sol.docente_id
         JOIN salones s       ON s.id = sol.salon_id
         WHERE sol.estado = 'aprobada'
           AND sol.dia_solicitado IS NOT NULL
           AND sol.hora_inicio_solicitada IS NOT NULL
           AND sol.hora_fin_solicitada IS NOT NULL
           AND (sol.expira_en IS NULL OR sol.expira_en > NOW())
       )
       SELECT
         id, clave, origen, dia, hora_inicio, hora_fin, grupo,
         materia, codigo_materia, docente, docente_id, docente_email,
         salon, bloque, piso, salon_id
       FROM agenda_completa
       WHERE ${condiciones.join(' AND ')}
       ORDER BY
         CASE dia
           WHEN 'lunes' THEN 1 WHEN 'martes' THEN 2 WHEN 'miercoles' THEN 3
           WHEN 'jueves' THEN 4 WHEN 'viernes' THEN 5 WHEN 'sabado' THEN 6
           ELSE 7
         END, hora_orden, salon`,
      params
    );
    res.json(resultado.rows);
  } catch (error) {
    console.error('ERROR HORARIO GENERAL:', error);
    res.status(500).json({ error: 'Error al obtener el horario general.' });
  }
});

module.exports = router;
