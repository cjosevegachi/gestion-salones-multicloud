const express = require('express');
const pool = require('../config/db');
const { verificarToken } = require('../middlewares/auth.middleware');
const { soloRoles } = require('../middlewares/roles.middleware');
const {
  normalizarIdentificadorBloque,
  buscarBloqueDuplicado,
} = require('../utils/bloqueNormalizer');

const router = express.Router();
router.use(verificarToken);

// GET /api/bloques — Obtener bloques normalizados y sin duplicados canónicos
router.get('/', async (req, res) => {
  try {
    const resultado = await pool.query(
      'SELECT * FROM bloques ORDER BY id ASC'
    );

    const mapaUnicos = new Map();
    for (const row of resultado.rows) {
      const { sufijo, nombreCanonico } = normalizarIdentificadorBloque(row.nombre);
      const clave = nombreCanonico || String(row.nombre || '').trim().toUpperCase();
      if (!clave) continue;

      const existente = mapaUnicos.get(clave);
      const esExactoCanonico = row.nombre === clave;

      if (!existente || (esExactoCanonico && !existente._exacto)) {
        mapaUnicos.set(clave, {
          ...row,
          nombre: clave,
          sufijo: sufijo || clave,
          _exacto: esExactoCanonico,
        });
      }
    }

    const bloquesUnicos = Array.from(mapaUnicos.values())
      .map(({ _exacto, ...limpio }) => limpio)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));

    res.json(bloquesUnicos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error obteniendo bloques.' });
  }
});

// POST /api/bloques — Crear bloque con validación estricta anti-duplicados
router.post('/', soloRoles('administrador'), async (req, res) => {
  const { nombre, nombre_bloque } = req.body || {};
  const { sufijo, nombreCanonico } = normalizarIdentificadorBloque(nombre_bloque ?? nombre);

  if (!sufijo || !nombreCanonico) {
    return res.status(400).json({
      error: 'Debe indicar un identificador válido para el bloque.',
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const duplicado = await buscarBloqueDuplicado(client, { sufijo, nombreCanonico });
    if (duplicado) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: `El ${nombreCanonico} ya existe en el sistema. No se permite crear bloques duplicados.`,
      });
    }

    const resultado = await client.query(
      'INSERT INTO bloques (nombre) VALUES ($1) RETURNING *',
      [nombreCanonico]
    );

    await client.query('COMMIT');
    res.status(201).json(resultado.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      return res.status(409).json({
        error: `El ${nombreCanonico} ya existe en el sistema. No se permite crear bloques duplicados.`,
      });
    }
    console.error('ERROR CREANDO BLOQUE:', error);
    res.status(500).json({ error: 'Error creando bloque.' });
  } finally {
    client.release();
  }
});

// DELETE /api/bloques/:id — Eliminar bloque
router.delete('/:id', soloRoles('administrador'), async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('DELETE FROM bloques WHERE id = $1', [id]);
    res.json({ mensaje: 'Bloque eliminado.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error eliminando bloque.' });
  }
});

module.exports = router;
