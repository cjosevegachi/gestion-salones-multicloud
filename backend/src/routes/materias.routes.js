const express = require('express')
const pool    = require('../config/db')
const { verificarToken } = require('../middlewares/auth.middleware')
const { soloRoles }      = require('../middlewares/roles.middleware')
const { registrarMovimiento } = require('../services/auditoria.service')

const router = express.Router()
router.use(verificarToken)

// Asegurar la existencia de la columna 'grupo' y el índice único compuesto por (codigo, grupo)
async function inicializarTablaMaterias() {
  try {
    await pool.query(`
      ALTER TABLE materias ADD COLUMN IF NOT EXISTS grupo VARCHAR(50) DEFAULT 'Grupo 01';
    `)

    await pool.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'materias_codigo_key'
        ) THEN
          ALTER TABLE materias DROP CONSTRAINT materias_codigo_key;
        END IF;
      END $$;
    `)

    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_materias_codigo_grupo_unique 
      ON materias (LOWER(TRIM(codigo)), LOWER(TRIM(grupo)));
    `)
  } catch (err) {
    console.error('Error al inicializar tabla materias:', err.message)
  }
}
inicializarTablaMaterias()

function nombreLegibleDesdeEmail(email) {
  const correo = String(email || '').trim().toLowerCase()
  const local = correo.split('@')[0] || ''
  if (!local) return 'Docente sin registro'
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ')
}

// GET /api/materias — todas las materias (todos los roles)
router.get('/', async (req, res) => {
  try {
    const resultado = await pool.query(
      'SELECT * FROM materias ORDER BY nombre, codigo, grupo'
    )
    res.json(resultado.rows)
  } catch (error) {
    console.error('Error al obtener materias:', error)
    res.status(500).json({ error: 'Error al obtener materias.' })
  }
})

// GET /api/materias/:id/detalle — docentes que brindan la materia y sus horarios
router.get('/:id/detalle', async (req, res) => {
  const idNum = parseInt(req.params.id, 10)
  if (Number.isNaN(idNum)) {
    return res.status(400).json({ error: 'Identificador de materia inválido.' })
  }

  try {
    const matRes = await pool.query('SELECT * FROM materias WHERE id = $1::int', [idNum])
    const materia = matRes.rows[0]
    if (!materia) {
      return res.status(404).json({ error: 'Materia no encontrada.' })
    }

    const [horariosRes, docentesCatalogoRes] = await Promise.all([
      pool.query(
        `SELECT
           hf.id,
           LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) AS dia,
           TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
           TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin,
           COALESCE(hf.grupo, '') AS grupo,
           s.id AS salon_id,
           s.nombre AS salon,
           s.bloque,
           COALESCE(s.piso, 1) AS piso,
           COALESCE(s.capacidad, 0) AS capacidad,
           u.id AS docente_id,
           u.nombre AS usuario_nombre,
           u.apellidos AS usuario_apellidos,
           u.activo AS usuario_activo,
           COALESCE(u.email, hf.docente_email, '') AS docente_email
         FROM horarios_fijos hf
         JOIN salones s ON s.id = hf.salon_id
         LEFT JOIN usuarios u
           ON u.id = hf.docente_id
           OR (hf.docente_id IS NULL AND hf.docente_email IS NOT NULL AND LOWER(TRIM(u.email)) = LOWER(TRIM(hf.docente_email)))
         WHERE hf.activo = TRUE
           AND hf.materia_id = $1::int
         ORDER BY
           CASE LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'))
             WHEN 'lunes' THEN 1
             WHEN 'martes' THEN 2
             WHEN 'miercoles' THEN 3
             WHEN 'jueves' THEN 4
             WHEN 'viernes' THEN 5
             WHEN 'sabado' THEN 6
             ELSE 7
           END,
           hf.hora_inicio,
           s.nombre`,
        [idNum]
      ),
      pool.query(
        `SELECT u.id, u.nombre, u.apellidos, u.email, u.activo
         FROM docente_materias dm
         JOIN usuarios u ON u.id = dm.usuario_id
         WHERE dm.materia_id = $1::int
         ORDER BY u.nombre`,
        [idNum]
      ),
    ])

    const docentesMap = new Map()

    // 1. Docentes vinculados en catálogo docente_materias
    for (const u of docentesCatalogoRes.rows) {
      const emailNorm = String(u.email || '').trim().toLowerCase()
      const clave = emailNorm || `id:${u.id}`
      docentesMap.set(clave, {
        id: u.id,
        nombre: `${u.nombre || ''} ${u.apellidos || ''}`.trim() || emailNorm,
        email: emailNorm,
        registrado: true,
        activo: u.activo,
        bloques: 0,
      })
    }

    // 2. Horarios y docentes desde horarios_fijos activos
    const horarios = horariosRes.rows.map((h) => {
      const emailNorm = String(h.docente_email || '').trim().toLowerCase()
      const registrado = Boolean(h.docente_id)
      const nombreDocente = registrado
        ? `${h.usuario_nombre || ''} ${h.usuario_apellidos || ''}`.trim() || emailNorm
        : nombreLegibleDesdeEmail(emailNorm)

      if (emailNorm || h.docente_id) {
        const clave = emailNorm || `id:${h.docente_id}`
        if (!docentesMap.has(clave)) {
          docentesMap.set(clave, {
            id: h.docente_id || null,
            nombre: nombreDocente,
            email: emailNorm,
            registrado,
            activo: registrado ? h.usuario_activo : null,
            bloques: 1,
          })
        } else {
          docentesMap.get(clave).bloques += 1
        }
      }

      return {
        id: h.id,
        dia: h.dia,
        hora_inicio: h.hora_inicio,
        hora_fin: h.hora_fin,
        grupo: h.grupo,
        salon_id: h.salon_id,
        salon: h.salon,
        bloque: h.bloque,
        piso: h.piso,
        capacidad: h.capacidad,
        docente_id: h.docente_id || null,
        docente_nombre: nombreDocente,
        docente_email: emailNorm,
        docente_registrado: registrado,
      }
    })

    res.json({
      ...materia,
      docentes: Array.from(docentesMap.values()),
      horarios,
    })
  } catch (error) {
    console.error('Error al obtener detalle de materia:', error)
    res.status(500).json({ error: 'Error al obtener la información de la materia.' })
  }
})

// POST /api/materias — crear materia (solo admin)
router.post('/', soloRoles('administrador'), async (req, res) => {
  const { nombre, codigo, grupo } = req.body

  if (!nombre || !codigo) {
    return res.status(400).json({ error: 'Nombre y código son obligatorios.' })
  }

  const grupoLimpio = String(grupo || 'Grupo 01').trim()
  const codigoLimpio = String(codigo).trim()
  const nombreLimpio = String(nombre).trim()

  try {
    // Validar si ya existe la materia con ese mismo código y grupo
    const existente = await pool.query(
      'SELECT id FROM materias WHERE LOWER(TRIM(codigo)) = LOWER($1) AND LOWER(TRIM(grupo)) = LOWER($2)',
      [codigoLimpio, grupoLimpio]
    )

    if (existente.rows.length > 0) {
      return res.status(409).json({
        error: `El ${grupoLimpio} ya se encuentra asignado a la materia con código "${codigoLimpio}".`
      })
    }

    const resultado = await pool.query(
      'INSERT INTO materias (nombre, codigo, grupo) VALUES ($1, $2, $3) RETURNING *',
      [nombreLimpio, codigoLimpio, grupoLimpio]
    )

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'CREAR_MATERIA',
      descripcion: `Creó la materia ${codigoLimpio} · ${nombreLimpio} (${grupoLimpio})`,
      detalles: { materia_id: resultado.rows[0]?.id, codigo: codigoLimpio, nombre: nombreLimpio, grupo: grupoLimpio },
    })

    res.status(201).json(resultado.rows[0])
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        error: `El ${grupoLimpio} ya se encuentra asignado a la materia con código "${codigoLimpio}".`
      })
    }
    console.error('Error al crear materia:', error)
    res.status(500).json({ error: 'Error al crear la materia.' })
  }
})

// PUT /api/materias/:id — actualizar materia (solo admin)
router.put('/:id', soloRoles('administrador'), async (req, res) => {
  const { id } = req.params;
  const { nombre, codigo, grupo } = req.body;

  try {
    const materiaExistente = await pool.query('SELECT * FROM materias WHERE id = $1::int', [id]);
    if (materiaExistente.rows.length === 0) {
      return res.status(404).json({ error: 'Materia no encontrada.' });
    }

    const nombreLimpio = nombre ? String(nombre).trim() : materiaExistente.rows[0].nombre;
    const codigoLimpio = codigo ? String(codigo).trim() : materiaExistente.rows[0].codigo;
    const grupoLimpio  = grupo !== undefined ? String(grupo).trim() : materiaExistente.rows[0].grupo;

    // Validar conflicto de (codigo, grupo) si cambiaron
    const conflicto = await pool.query(
      'SELECT id FROM materias WHERE LOWER(TRIM(codigo)) = LOWER($1) AND LOWER(TRIM(grupo)) = LOWER($2) AND id != $3::int',
      [codigoLimpio, grupoLimpio, id]
    );

    if (conflicto.rows.length > 0) {
      return res.status(409).json({
        error: `El ${grupoLimpio} ya se encuentra asignado a la materia con código "${codigoLimpio}".`
      });
    }

    const resultado = await pool.query(
      `UPDATE materias
       SET nombre = $1, codigo = $2, grupo = $3
       WHERE id = $4::int
       RETURNING *`,
      [nombreLimpio, codigoLimpio, grupoLimpio, id]
    );

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'ACTUALIZAR_MATERIA',
      descripcion: `Actualizó la materia ${codigoLimpio} · ${nombreLimpio} (${grupoLimpio})`,
      detalles: { materia_id: id, codigo: codigoLimpio, nombre: nombreLimpio, grupo: grupoLimpio },
    });

    res.json({ mensaje: 'Materia actualizada.', materia: resultado.rows[0] });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Ya existe una materia con ese código y grupo.'
      });
    }
    console.error('Error al actualizar materia:', error);
    res.status(500).json({ error: 'Error al actualizar la materia.' });
  }
});

// DELETE /api/materias/:id — eliminar materia (solo admin)
router.delete('/:id', soloRoles('administrador'), async (req, res) => {
  const { id } = req.params
  try {
    const borrada = await pool.query('DELETE FROM materias WHERE id = $1::int RETURNING *', [id])
    if (borrada.rows[0]) {
      const m = borrada.rows[0]
      await registrarMovimiento({
        usuario_id: req.usuario?.id,
        usuario_rol: req.usuario?.rol || 'administrador',
        tipo_accion: 'ELIMINAR_MATERIA',
        descripcion: `Eliminó la materia ${m.codigo || ''} · ${m.nombre} (${m.grupo || ''})`,
        detalles: { materia_id: id, codigo: m.codigo, nombre: m.nombre },
      })
    }
    res.json({ mensaje: 'Materia eliminada.' })
  } catch (error) {
    console.error('Error al eliminar materia:', error)
    res.status(500).json({ error: 'Error al eliminar la materia.' })
  }
})

module.exports = router