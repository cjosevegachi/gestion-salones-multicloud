const express = require('express');
const multer  = require('multer');
const XLSX    = require('xlsx');
const bcrypt  = require('bcryptjs');
const pool    = require('../config/db');
const { verificarToken } = require('../middlewares/auth.middleware');
const { soloRoles }      = require('../middlewares/roles.middleware');

const router = express.Router();

// ── Multer: guardar en memoria, no en disco ──────────────────
const storage = multer.memoryStorage();
const upload  = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const validos = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
    ];
    if (validos.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos Excel (.xlsx, .xls)'));
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB máximo
});

// ─────────────────────────────────────────────────────────────
// POST /api/importar/docentes
// Importa docentes y sus materias desde un Excel
// Columnas: nombre | apellidos | email | materia1 | materia2 | materia3 ...
// ─────────────────────────────────────────────────────────────
router.post(
  '/docentes',
  verificarToken,
  soloRoles('administrador'),
  upload.single('archivo'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No se recibió ningún archivo.' });
      }

      // Leer el Excel desde el buffer en memoria
      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const hoja     = workbook.Sheets[workbook.SheetNames[0]];
      const filas    = XLSX.utils.sheet_to_json(hoja, { defval: '' });

      if (filas.length === 0) {
        return res.status(400).json({ error: 'El archivo está vacío.' });
      }

      const resultado = {
        creados:      0,
        actualizados: 0,
        errores:      [],
      };

      // Obtener rol_id de docente
      const rolDocente = await pool.query(
        "SELECT id FROM roles WHERE nombre = 'docente'"
      );
      if (!rolDocente.rows[0]) {
        return res.status(500).json({ error: "No existe el rol 'docente'." });
      }
      const rolId = rolDocente.rows[0].id;

      for (const [index, fila] of filas.entries()) {
        const numeroFila = index + 2; // +2 porque la fila 1 es el encabezado

        try {
          const nombre    = String(fila.nombre    || '').trim();
          const apellidos = String(fila.apellidos || '').trim();
          const email     = String(fila.email     || '').trim().toLowerCase();

          if (!nombre || !email) {
            resultado.errores.push({
              fila: numeroFila,
              error: 'Nombre o email vacío.',
            });
            continue;
          }

          // Recopilar materias de las columnas materia1, materia2, materia3...
          const materias = Object.keys(fila)
            .filter(k => k.startsWith('materia'))
            .map(k => String(fila[k]).trim())
            .filter(m => m !== '');

          // Verificar si el usuario ya existe
          const existente = await pool.query(
            'SELECT id FROM usuarios WHERE email = $1',
            [email]
          );

          let usuarioId;

          if (existente.rows.length > 0) {
            // Actualizar nombre si cambió
            usuarioId = existente.rows[0].id;
            await pool.query(
              'UPDATE usuarios SET nombre = $1, apellidos = $2 WHERE id = $3',
              [nombre, apellidos, usuarioId]
            );
            resultado.actualizados++;
          } else {
            // Crear usuario nuevo — contraseña temporal = parte del email
            const passwordTemporal = email.split('@')[0] + '123';
            const hash = await bcrypt.hash(passwordTemporal, 10);

            const nuevo = await pool.query(
              `INSERT INTO usuarios (nombre, apellidos, email, password_hash, rol_id, activo)
               VALUES ($1, $2, $3, $4, $5, true) RETURNING id`,
              [nombre, apellidos, email, hash, rolId]
            );
            usuarioId = nuevo.rows[0].id;
            resultado.creados++;
          }

          // Procesar materias
          if (materias.length > 0) {
            // Limpiar asignaciones anteriores
            await pool.query(
              'DELETE FROM docente_materias WHERE usuario_id = $1',
              [usuarioId]
            );

            for (const nombreMateria of materias) {
              // Buscar o crear la materia
              let materia = await pool.query(
                'SELECT id FROM materias WHERE LOWER(nombre) = LOWER($1)',
                [nombreMateria]
              );

              let materiaId;
              if (materia.rows.length === 0) {
                // Crear materia si no existe
                const codigo = nombreMateria
                  .substring(0, 3)
                  .toUpperCase() + Math.floor(Math.random() * 900 + 100);

                const nueva = await pool.query(
                  'INSERT INTO materias (nombre, codigo) VALUES ($1, $2) ON CONFLICT (codigo) DO UPDATE SET nombre = $1 RETURNING id',
                  [nombreMateria, codigo]
                );
                materiaId = nueva.rows[0].id;
              } else {
                materiaId = materia.rows[0].id;
              }

              // Asignar materia al docente
              await pool.query(
                `INSERT INTO docente_materias (usuario_id, materia_id)
                 VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [usuarioId, materiaId]
              );
            }
          }
        } catch (error) {
          resultado.errores.push({
            fila:  numeroFila,
            error: error.message,
          });
        }
      }

      res.json({
        mensaje: 'Importación completada.',
        ...resultado,
        total: filas.length,
      });
    } catch (error) {
      console.error('Error importando docentes:', error);
      res.status(500).json({ error: 'Error procesando la importación de docentes: ' + error.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────
// POST /api/importar/salones
// Importa salones desde un Excel
// Columnas: nombre | bloque | capacidad | piso
// ─────────────────────────────────────────────────────────────
router.post(
  '/salones',
  verificarToken,
  soloRoles('administrador'),
  upload.single('archivo'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No se recibió ningún archivo.' });
      }

      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const hoja     = workbook.Sheets[workbook.SheetNames[0]];
      const filas    = XLSX.utils.sheet_to_json(hoja, { defval: '' });

      if (filas.length === 0) {
        return res.status(400).json({ error: 'El archivo está vacío.' });
      }

      const resultado = {
        creados:      0,
        actualizados: 0,
        errores:      [],
      };

      for (const [index, fila] of filas.entries()) {
        const numeroFila = index + 2;

        try {
          const nombre     = String(fila.nombre     || '').trim();
          const bloque     = String(fila.bloque     || '').trim();
          const capacidad  = parseInt(fila.capacidad) || 30;
          const piso       = parseInt(fila.piso)      || 1;

          if (!nombre || !bloque) {
            resultado.errores.push({
              fila: numeroFila,
              error: 'Nombre o bloque vacío.',
            });
            continue;
          }

          // Verificar si el salón ya existe
          const existente = await pool.query(
            'SELECT id FROM salones WHERE LOWER(nombre) = LOWER($1) AND LOWER(bloque) = LOWER($2)',
            [nombre, bloque]
          );

          if (existente.rows.length > 0) {
            // Actualizar capacidad y piso
            await pool.query(
              'UPDATE salones SET capacidad = $1, piso = $2 WHERE id = $3',
              [capacidad, piso, existente.rows[0].id]
            );
            resultado.actualizados++;
          } else {
            // Crear salón nuevo
            await pool.query(
              `INSERT INTO salones (nombre, bloque, capacidad, piso, disponible)
               VALUES ($1, $2, $3, $4, true)`,
              [nombre, bloque, capacidad, piso]
            );
            resultado.creados++;
          }
        } catch (error) {
          resultado.errores.push({
            fila:  numeroFila,
            error: error.message,
          });
        }
      }

      res.json({
        mensaje: 'Importación completada.',
        ...resultado,
        total: filas.length,
      });
    } catch (error) {
      console.error('Error importando salones:', error);
      res.status(500).json({ error: 'Error procesando la importación de salones: ' + error.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────
// GET /api/importar/plantilla/docentes
// Descarga una plantilla Excel de ejemplo para docentes
// ─────────────────────────────────────────────────────────────
router.get('/plantilla/docentes', verificarToken, soloRoles('administrador'), (req, res) => {
  const wb = XLSX.utils.book_new();
  const datos = [
    ['nombre', 'apellidos', 'email', 'materia1', 'materia2', 'materia3'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(datos);
  XLSX.utils.book_append_sheet(wb, ws, 'Docentes');
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename=plantilla_docentes.xlsx');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

// ─────────────────────────────────────────────────────────────
// GET /api/importar/plantilla/salones
// Descarga una plantilla Excel de ejemplo para salones
// ─────────────────────────────────────────────────────────────
router.get('/plantilla/salones', verificarToken, soloRoles('administrador'), (req, res) => {
  const wb = XLSX.utils.book_new();
  const datos = [
    ['nombre', 'bloque', 'capacidad', 'piso'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(datos);
  XLSX.utils.book_append_sheet(wb, ws, 'Salones');
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename=plantilla_salones.xlsx');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

module.exports = router;