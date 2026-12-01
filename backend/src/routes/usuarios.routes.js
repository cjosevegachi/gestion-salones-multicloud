const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { verificarToken } = require('../middlewares/auth.middleware');
const { soloRoles } = require('../middlewares/roles.middleware');
const { registrarMovimiento } = require('../services/auditoria.service');

const router = express.Router();

const DIAS_VALIDOS = new Set(['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']);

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

function nombreLegibleDesdeEmail(nombreOrig, email) {
  const limpio = String(nombreOrig || '').trim();
  if (limpio && !limpio.includes('@')) {
    return limpio;
  }
  const correo = String(email || limpio || '').trim().toLowerCase();
  const local = correo.split('@')[0] || '';
  if (!local) return 'Docente importado';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}


// ─────────────────────────────────────────────
// POST /api/usuarios → CREAR USUARIO
// ─────────────────────────────────────────────
router.post('/', async (req, res) => {
  try {

    let {
      nombre,
      apellidos,
      email,
      password,
      rol_id
    } = req.body;

    // Normalizar datos
    nombre = nombre?.trim();
    apellidos = apellidos?.trim();
    email = email?.trim().toLowerCase();
    password = password?.trim();

    console.log("CREAR USUARIO:", email);

    if (
      !nombre ||
      !apellidos ||
      !email ||
      !password ||
      !rol_id
    ) {
      return res.status(400).json({
        error: 'Todos los campos son obligatorios.'
      });
    }

    // Verificar si ya existe
    const existe = await pool.query(
      `
      SELECT id
      FROM usuarios
      WHERE email = $1
      `,
      [email]
    );

    if (existe.rows.length > 0) {
      return res.status(400).json({
        error: 'El usuario ya existe.'
      });
    }

    // Generar hash
    const password_hash =
      await bcrypt.hash(password, 10);

    // Insertar usuario
    const resultado = await pool.query(
      `
      INSERT INTO usuarios
      (
        nombre,
        apellidos,
        email,
        password_hash,
        rol_id,
        activo
      )
      VALUES
      (
        $1,
        $2,
        $3,
        $4,
        $5,
        true
      )
      RETURNING
        id,
        nombre,
        apellidos,
        email
      `,
      [
        nombre,
        apellidos,
        email,
        password_hash,
        rol_id
      ]
    );

    console.log("USUARIO CREADO");

    // Auto-vincular horarios y materias importadas previamente por correo institucional
    const nuevoUsuarioId = resultado.rows[0]?.id;
    if (nuevoUsuarioId) {
      try {
        await pool.query(
          `UPDATE horarios_fijos
           SET docente_id = $1::int
           WHERE docente_id IS NULL
             AND LOWER(TRIM(docente_email)) = LOWER(TRIM($2))`,
          [nuevoUsuarioId, email]
        );
        await pool.query(
          `INSERT INTO docente_materias (usuario_id, materia_id)
           SELECT DISTINCT $1::int, hf.materia_id
           FROM horarios_fijos hf
           WHERE hf.activo = TRUE
             AND hf.materia_id IS NOT NULL
             AND (hf.docente_id = $1::int OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2)))
           ON CONFLICT (usuario_id, materia_id) DO NOTHING`,
          [nuevoUsuarioId, email]
        );
      } catch (vincErr) {
        console.warn('Advertencia auto-vinculando nuevo usuario:', vincErr.message);
      }
    }

    // Auditoría
    const rolRes = await pool.query('SELECT nombre FROM roles WHERE id = $1', [rol_id]);
    const rolNombre = rolRes.rows[0]?.nombre || 'usuario';
    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_nombre: req.usuario?.nombre,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: `REGISTRO_${rolNombre.toUpperCase()}`,
      descripcion: `Registro de nuevo ${rolNombre}: ${nombre} ${apellidos} (${email})`,
      detalles: { email, rol: rolNombre }
    });

    res.status(201).json(
      resultado.rows[0]
    );

  } catch (error) {

    console.error(
      "ERROR CREAR USUARIO:",
      error
    );

    res.status(500).json({
      error: 'Error en el servidor.'
    });

  }
});


// ─────────────────────────────────────────────
// POST /api/usuarios/login
// ─────────────────────────────────────────────
router.post('/login', async (req, res) => {

  try {

    let { email, password } = req.body;

    email = email?.trim().toLowerCase();
    password = password?.trim();

    if (!email || !password) {
      return res.status(400).json({
        error: 'Email y contraseña obligatorios.'
      });
    }

    const resultado = await pool.query(
      `
      SELECT
        u.id,
        u.nombre,
        u.apellidos,
        u.email,
        u.password_hash,
        u.activo,
        r.nombre AS rol
      FROM usuarios u
      JOIN roles r
      ON r.id = u.rol_id
      WHERE u.email = $1
      `,
      [email]
    );

    const usuario = resultado.rows[0];

    if (!usuario) {
      return res.status(401).json({
        error: 'Usuario o contraseña incorrectos.'
      });
    }

    if (!usuario.activo) {
      return res.status(403).json({
        error: 'Tu cuenta de usuario se encuentra desactivada. Contacta al administrador.'
      });
    }

    const passwordValida =
      await bcrypt.compare(
        password,
        usuario.password_hash
      );

    if (!passwordValida) {
      return res.status(401).json({
        error: 'Usuario o contraseña incorrectos.'
      });
    }

    console.log(
      "LOGIN EXITOSO:",
      usuario.email
    );

    res.json({
      ok: true,

      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        apellidos: usuario.apellidos,
        nombreCompleto:
          `${usuario.nombre} ${usuario.apellidos}`,
        email: usuario.email,
        rol: usuario.rol
      }

    });

  } catch (error) {

    console.error(
      "ERROR LOGIN:",
      error
    );

    res.status(500).json({
      error: 'Error en servidor.'
    });

  }

});


// ─────────────────────────────────────────────
// GET /api/usuarios/docentes
// Devuelve TODOS los docentes registrados + los docentes importados
// (horarios_fijos / carga_academica) que aún no tienen cuenta en usuarios.
// ─────────────────────────────────────────────
router.get('/docentes', async (req, res) => {
  try {
    const [registradosRes, importadosRes] = await Promise.all([
      pool.query(
        `SELECT
          u.id,
          u.id AS docente_id,
          u.nombre,
          u.apellidos,
          u.email,
          u.activo,
          TRUE AS registrado,
          COALESCE(
            (
              SELECT ARRAY_AGG(DISTINCT m.nombre ORDER BY m.nombre)
              FROM (
                SELECT dm.materia_id FROM docente_materias dm WHERE dm.usuario_id = u.id
                UNION
                SELECT hf.materia_id FROM horarios_fijos hf
                WHERE hf.activo = TRUE AND hf.materia_id IS NOT NULL
                  AND (hf.docente_id = u.id OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM(u.email)))
              ) rel
              JOIN materias m ON m.id = rel.materia_id
            ),
            ARRAY[]::text[]
          ) AS materias,
          (
            SELECT COUNT(*)::int
            FROM horarios_fijos hf
            WHERE hf.activo = TRUE
              AND (hf.docente_id = u.id OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM(u.email)))
          ) AS total_bloques,
          (
            SELECT COUNT(DISTINCT hf.salon_id)::int
            FROM horarios_fijos hf
            WHERE hf.activo = TRUE
              AND (hf.docente_id = u.id OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM(u.email)))
          ) AS total_salones
        FROM usuarios u
        JOIN roles r ON r.id = u.rol_id
        WHERE r.nombre = 'docente'
        ORDER BY u.nombre`
      ),
      pool.query(
        `WITH correos_importados AS (
           SELECT LOWER(TRIM(hf.docente_email)) AS email,
                  NULL::text AS nombre_orig
           FROM horarios_fijos hf
           WHERE hf.activo = TRUE
             AND hf.docente_email IS NOT NULL
             AND TRIM(hf.docente_email) != ''
           UNION
           SELECT LOWER(TRIM(ca.docente_email)) AS email,
                  ca.docente_nombre_original AS nombre_orig
           FROM carga_academica ca
           WHERE ca.docente_email IS NOT NULL
             AND TRIM(ca.docente_email) != ''
         ),
         unicos AS (
           SELECT email,
                  MAX(CASE WHEN nombre_orig IS NOT NULL AND nombre_orig NOT LIKE '%@%' THEN nombre_orig ELSE NULL END) AS nombre_limpio,
                  MAX(nombre_orig) AS nombre_fallback
           FROM correos_importados
           WHERE NOT EXISTS (
             SELECT 1 FROM usuarios u
             WHERE LOWER(TRIM(u.email)) = correos_importados.email
           )
           GROUP BY email
         )
         SELECT
           u.email,
           COALESCE(u.nombre_limpio, u.nombre_fallback, u.email) AS nombre_orig,
           COALESCE(
             (
               SELECT ARRAY_AGG(DISTINCT nombre_mat ORDER BY nombre_mat)
               FROM (
                 SELECT m.nombre AS nombre_mat
                 FROM horarios_fijos hf
                 JOIN materias m ON m.id = hf.materia_id
                 WHERE hf.activo = TRUE
                   AND LOWER(TRIM(hf.docente_email)) = u.email
                 UNION
                 SELECT ca.nombre_materia AS nombre_mat
                 FROM carga_academica ca
                 WHERE LOWER(TRIM(ca.docente_email)) = u.email
                   AND ca.nombre_materia IS NOT NULL
                   AND TRIM(ca.nombre_materia) != ''
               ) mats
             ),
             ARRAY[]::text[]
           ) AS materias,
           (
             SELECT COUNT(*)::int
             FROM horarios_fijos hf
             WHERE hf.activo = TRUE
               AND LOWER(TRIM(hf.docente_email)) = u.email
           ) AS total_bloques,
           (
             SELECT COUNT(DISTINCT hf.salon_id)::int
             FROM horarios_fijos hf
             WHERE hf.activo = TRUE
               AND LOWER(TRIM(hf.docente_email)) = u.email
           ) AS total_salones
         FROM unicos u
         ORDER BY u.email`
      ),
    ]);

    const registrados = registradosRes.rows.map((d) => ({
      ...d,
      registrado: true,
      clave: `id:${d.id}`,
    }));

    const noRegistrados = importadosRes.rows.map((d) => ({
      id: null,
      docente_id: null,
      clave: `email:${d.email}`,
      nombre: nombreLegibleDesdeEmail(d.nombre_orig, d.email),
      apellidos: '',
      email: d.email,
      activo: null,
      registrado: false,
      materias: d.materias || [],
      total_bloques: d.total_bloques || 0,
      total_salones: d.total_salones || 0,
    }));

    res.json([...registrados, ...noRegistrados]);
  } catch (error) {
    console.error('ERROR DOCENTES:', error);
    res.status(500).json({ error: 'Error en servidor.' });
  }
});

// ─────────────────────────────────────────────
// GET /api/usuarios/docentes/por-email?email=...
// Devuelve la ficha completa de un docente importado (registrado o no registrado)
// ─────────────────────────────────────────────
router.get('/docentes/por-email', async (req, res) => {
  const email = String(req.query.email || '').trim().toLowerCase();
  if (!email) {
    return res.status(400).json({ error: 'El parámetro email es obligatorio.' });
  }

  try {
    // Verificar si ya existe en usuarios
    const userRes = await pool.query(
      `SELECT u.id, u.nombre, u.apellidos, u.email, u.activo, r.nombre AS rol
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE LOWER(TRIM(u.email)) = LOWER(TRIM($1))
       LIMIT 1`,
      [email]
    );
    const usuario = userRes.rows[0] || null;
    const usuarioId = usuario?.id || null;

    const [caNombreRes, materiasRes, horariosRes] = await Promise.all([
      pool.query(
        `SELECT docente_nombre_original
         FROM carga_academica
         WHERE LOWER(TRIM(docente_email)) = LOWER(TRIM($1))
           AND docente_nombre_original IS NOT NULL
         ORDER BY id DESC
         LIMIT 1`,
        [email]
      ),
      pool.query(
        `SELECT DISTINCT ON (COALESCE(NULLIF(LOWER(TRIM(m.codigo)), ''), LOWER(TRIM(m.nombre))))
                m.id,
                m.nombre,
                m.codigo,
                COALESCE(m.grupo, '') AS grupo,
                (
                  SELECT COUNT(*)::int
                  FROM horarios_fijos hf2
                  LEFT JOIN materias m2 ON m2.id = hf2.materia_id
                  WHERE hf2.activo = TRUE
                    AND (
                      hf2.materia_id = m.id
                      OR (
                        NULLIF(LOWER(TRIM(m.codigo)), '') IS NOT NULL
                        AND LOWER(TRIM(COALESCE(m2.codigo, ''))) = LOWER(TRIM(m.codigo))
                      )
                    )
                    AND (
                      ($1::int IS NOT NULL AND hf2.docente_id = $1::int)
                      OR LOWER(TRIM(hf2.docente_email)) = LOWER(TRIM($2))
                    )
                ) AS total_bloques
         FROM (
           SELECT dm.materia_id
           FROM docente_materias dm
           WHERE $1::int IS NOT NULL AND dm.usuario_id = $1::int
           UNION
           SELECT hf.materia_id
           FROM horarios_fijos hf
           WHERE hf.activo = TRUE
             AND hf.materia_id IS NOT NULL
             AND (
               ($1::int IS NOT NULL AND hf.docente_id = $1::int)
               OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2))
             )
         ) src
         JOIN materias m ON m.id = src.materia_id
         ORDER BY COALESCE(NULLIF(LOWER(TRIM(m.codigo)), ''), LOWER(TRIM(m.nombre))), m.id ASC`,
        [usuarioId, email]
      ),
      pool.query(
        `SELECT hf.id,
                hf.materia_id,
                COALESCE(m.codigo, '') AS codigo_materia,
                COALESCE(m.nombre, 'Sin materia') AS materia,
                COALESCE(hf.grupo, '') AS grupo,
                s.id AS salon_id,
                s.nombre AS salon,
                s.bloque,
                COALESCE(s.piso, 1) AS piso,
                COALESCE(s.capacidad, 0) AS capacidad,
                LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) AS dia,
                TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
                TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin
         FROM horarios_fijos hf
         JOIN salones s ON s.id = hf.salon_id
         LEFT JOIN materias m ON m.id = hf.materia_id
         WHERE hf.activo = TRUE
           AND (
             ($1::int IS NOT NULL AND hf.docente_id = $1::int)
             OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2))
           )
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
        [usuarioId, email]
      ),
    ]);

    const salonesMap = new Map();
    for (const h of horariosRes.rows) {
      if (!salonesMap.has(h.salon_id)) {
        salonesMap.set(h.salon_id, {
          salon_id: h.salon_id,
          salon: h.salon,
          bloque: h.bloque,
          piso: h.piso,
          capacidad: h.capacidad,
          bloques: 1,
        });
      } else {
        salonesMap.get(h.salon_id).bloques += 1;
      }
    }

    const nombreImportado = nombreLegibleDesdeEmail(
      caNombreRes.rows[0]?.docente_nombre_original,
      email
    );

    res.json({
      id: usuario?.id || null,
      nombre: usuario?.nombre || nombreImportado,
      apellidos: usuario?.apellidos || '',
      email: usuario?.email || email,
      activo: usuario ? usuario.activo : null,
      rol: usuario?.rol || 'docente',
      registrado: Boolean(usuario),
      materias: materiasRes.rows,
      horarios: horariosRes.rows,
      salones: Array.from(salonesMap.values()),
      resumen: {
        total_materias: materiasRes.rows.length,
        total_bloques: horariosRes.rows.length,
        total_salones: salonesMap.size,
      },
    });
  } catch (error) {
    console.error('ERROR GET DOCENTE POR EMAIL:', error);
    res.status(500).json({ error: 'Error al consultar la ficha del docente.' });
  }
});

// ─────────────────────────────────────────────
// POST /api/usuarios/docentes/asignar-carga-email
// Permite asignar una nueva materia + horario + salón a un docente importado
// aunque todavía no esté registrado en la tabla usuarios.
// ─────────────────────────────────────────────
router.post('/docentes/asignar-carga-email', verificarToken, soloRoles('administrador'), async (req, res) => {
  const emailNorm = String(req.body.docente_email || '').trim().toLowerCase();
  if (!emailNorm || !emailNorm.includes('@')) {
    return res.status(400).json({ error: 'Correo del docente inválido.' });
  }

  const {
    crear_materia = false,
    materia_id,
    nombre_materia,
    codigo_materia,
    grupo,
    salon_id,
    dia,
    hora_inicio,
    hora_fin,
  } = req.body;

  const diaNorm = normalizarDia(dia);
  const horaIniNorm = normalizarHora(hora_inicio);
  const horaFinNorm = normalizarHora(hora_fin);
  const salonIdNum = parseInt(salon_id, 10);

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
  if (Number.isNaN(salonIdNum)) {
    return res.status(400).json({ error: 'Debes seleccionar un salón válido.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Verificar si ya existe un usuario con ese correo
    const userRes = await client.query(
      'SELECT id, nombre, apellidos, email, activo FROM usuarios WHERE LOWER(TRIM(email)) = LOWER(TRIM($1)) LIMIT 1',
      [emailNorm]
    );
    const usuario = userRes.rows[0] || null;
    if (usuario && usuario.activo === false) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'El docente está inactivo. Reactívalo antes de asignarle materias o salones.' });
    }
    const docenteIdFinal = usuario?.id || null;

    const salonRes = await client.query(
      'SELECT id, nombre, bloque, COALESCE(piso, 1) AS piso, COALESCE(capacidad, 0) AS capacidad FROM salones WHERE id = $1::int',
      [salonIdNum]
    );
    const salonObj = salonRes.rows[0];
    if (!salonObj) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'El salón seleccionado no existe.' });
    }

    let materiaObj = null;
    const grupoLimpio = String(grupo || 'Grupo 01').trim() || 'Grupo 01';

    if (crear_materia) {
      const nombreLimpio = String(nombre_materia || '').trim();
      const codigoLimpio = String(codigo_materia || '').trim().toUpperCase();
      if (!nombreLimpio || !codigoLimpio) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'El código y el nombre de la nueva materia son obligatorios.' });
      }
      const existente = await client.query(
        `SELECT * FROM materias
         WHERE LOWER(TRIM(codigo)) = LOWER($1) AND LOWER(TRIM(COALESCE(grupo, ''))) = LOWER($2)
         LIMIT 1`,
        [codigoLimpio, grupoLimpio]
      );
      if (existente.rows[0]) {
        materiaObj = existente.rows[0];
      } else {
        const nuevaMat = await client.query(
          'INSERT INTO materias (nombre, codigo, grupo) VALUES ($1, $2, $3) RETURNING *',
          [nombreLimpio, codigoLimpio, grupoLimpio]
        );
        materiaObj = nuevaMat.rows[0];
      }
    } else {
      const matIdNum = parseInt(materia_id, 10);
      if (Number.isNaN(matIdNum)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Selecciona una materia o elige crear una nueva.' });
      }
      const matRes = await client.query('SELECT * FROM materias WHERE id = $1::int', [matIdNum]);
      if (!matRes.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'La materia seleccionada no existe.' });
      }
      materiaObj = matRes.rows[0];
    }

    const grupoFinal = String(grupo || materiaObj.grupo || 'Grupo 01').trim() || 'Grupo 01';
    const horaIniSql = `${horaIniNorm}:00`;
    const horaFinSql = `${horaFinNorm}:00`;

    // Validar cruce de salón
    const cruceSalon = await client.query(
      `SELECT hf.id,
              TO_CHAR(hf.hora_inicio, 'HH24:MI') AS h_ini,
              TO_CHAR(hf.hora_fin, 'HH24:MI') AS h_fin,
              COALESCE(m.nombre, 'Otra clase') AS materia,
              COALESCE(u.nombre, hf.docente_email, 'Otro docente') AS docente
       FROM horarios_fijos hf
       LEFT JOIN materias m ON m.id = hf.materia_id
       LEFT JOIN usuarios u ON u.id = hf.docente_id
       WHERE hf.activo = TRUE
         AND hf.salon_id = $1::int
         AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $2::text
         AND hf.hora_inicio < $4::time
         AND hf.hora_fin > $3::time
       LIMIT 1`,
      [salonIdNum, diaNorm, horaIniSql, horaFinSql]
    );
    if (cruceSalon.rows[0]) {
      const c = cruceSalon.rows[0];
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: `El salón ${salonObj.nombre} ya está ocupado el ${diaNorm} de ${formatearHora12h(c.h_ini)} a ${formatearHora12h(c.h_fin)} por "${c.materia}" (${c.docente}).`,
      });
    }

    // Validar cruce de docente por email o id
    const cruceDocente = await client.query(
      `SELECT hf.id,
              TO_CHAR(hf.hora_inicio, 'HH24:MI') AS h_ini,
              TO_CHAR(hf.hora_fin, 'HH24:MI') AS h_fin,
              COALESCE(m.nombre, 'Otra clase') AS materia,
              COALESCE(s.nombre, '') AS salon
       FROM horarios_fijos hf
       LEFT JOIN materias m ON m.id = hf.materia_id
       LEFT JOIN salones s ON s.id = hf.salon_id
       WHERE hf.activo = TRUE
         AND (
           ($1::int IS NOT NULL AND hf.docente_id = $1::int)
           OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2))
         )
         AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $3::text
         AND hf.hora_inicio < $5::time
         AND hf.hora_fin > $4::time
       LIMIT 1`,
      [docenteIdFinal, emailNorm, diaNorm, horaIniSql, horaFinSql]
    );
    if (cruceDocente.rows[0]) {
      const c = cruceDocente.rows[0];
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: `El docente ya dicta "${c.materia}" en el salón ${c.salon} el ${diaNorm} de ${formatearHora12h(c.h_ini)} a ${formatearHora12h(c.h_fin)}.`,
      });
    }

    const horarioIns = await client.query(
      `INSERT INTO horarios_fijos
         (materia_id, docente_id, docente_email, salon_id, grupo, dia, hora_inicio, hora_fin, activo)
       VALUES ($1::int, $2::int, $3::varchar, $4::int, $5::varchar, $6::varchar, $7::time, $8::time, TRUE)
       RETURNING id`,
      [materiaObj.id, docenteIdFinal, emailNorm, salonIdNum, grupoFinal, diaNorm, horaIniSql, horaFinSql]
    );

    if (docenteIdFinal) {
      await client.query(
        `INSERT INTO docente_materias (usuario_id, materia_id)
         VALUES ($1::int, $2::int)
         ON CONFLICT (usuario_id, materia_id) DO NOTHING`,
        [docenteIdFinal, materiaObj.id]
      );
    }

    await client.query('UPDATE salones SET disponible = FALSE WHERE id = $1::int', [salonIdNum]);

    await client.query('COMMIT');

    try {
      await registrarMovimiento({
        usuario_id: req.usuario?.id,
        usuario_nombre: req.usuario?.nombre,
        usuario_rol: req.usuario?.rol || 'administrador',
        tipo_accion: 'ASIGNAR_MATERIA_DOCENTE',
        descripcion: `Asignada ${materiaObj.codigo ? `${materiaObj.codigo} · ` : ''}${materiaObj.nombre} (${grupoFinal}) a ${emailNorm} en Salón ${salonObj.nombre} (${diaNorm} ${formatearHora12h(horaIniNorm)} - ${formatearHora12h(horaFinNorm)})`,
        detalles: { docente_email: emailNorm, materia_id: materiaObj.id, salon_id: salonIdNum, horario_id: horarioIns.rows[0]?.id },
      });
    } catch (auditErr) {
      console.warn('Advertencia auditoría asignar-carga-email:', auditErr.message);
    }

    res.status(201).json({
      mensaje: `Materia "${materiaObj.nombre}" asignada en el salón ${salonObj.nombre} (${diaNorm} ${formatearHora12h(horaIniNorm)} - ${formatearHora12h(horaFinNorm)}).`,
      horario_id: horarioIns.rows[0]?.id,
      materia: materiaObj,
      salon: salonObj,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR ASIGNAR CARGA EMAIL:', error);
    res.status(500).json({ error: error.message || 'Error al asignar la materia y horario.' });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────
// DELETE /api/usuarios/docentes/horarios/:horarioId
// Elimina un bloque horario fijo de un docente importado (por email) y libera el salón si quedó libre.
// ─────────────────────────────────────────────
router.delete('/docentes/horarios/:horarioId', verificarToken, soloRoles('administrador'), async (req, res) => {
  const horarioId = parseInt(req.params.horarioId, 10);
  if (Number.isNaN(horarioId)) {
    return res.status(400).json({ error: 'Identificador de horario inválido.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const borrado = await client.query(
      `DELETE FROM horarios_fijos
       WHERE id = $1::int
       RETURNING id, salon_id, materia_id, docente_id, docente_email, dia, TO_CHAR(hora_inicio, 'HH24:MI') AS h_ini, TO_CHAR(hora_fin, 'HH24:MI') AS h_fin`,
      [horarioId]
    );
    if (!borrado.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Horario asignado no encontrado.' });
    }

    const { salon_id: salonId, materia_id: materiaId, docente_id: docId, docente_email: docEmail } = borrado.rows[0];

    if (salonId) {
      const restantesSalon = await client.query(
        `SELECT
           (SELECT COUNT(*)::int FROM horarios_fijos WHERE salon_id = $1::int AND activo = TRUE) +
           (SELECT COUNT(*)::int FROM solicitudes WHERE salon_id = $1::int AND estado = 'aprobada') AS total`,
        [salonId]
      );
      if ((restantesSalon.rows[0]?.total || 0) === 0) {
        await client.query('UPDATE salones SET disponible = TRUE WHERE id = $1::int', [salonId]);
      }
    }

    if (docId && materiaId) {
      const restantesMateria = await client.query(
        `SELECT COUNT(*)::int AS total
         FROM horarios_fijos
         WHERE activo = TRUE
           AND materia_id = $1::int
           AND (docente_id = $2::int OR LOWER(TRIM(docente_email)) = LOWER(TRIM($3)))`,
        [materiaId, docId, docEmail || '']
      );
      if ((restantesMateria.rows[0]?.total || 0) === 0) {
        await client.query('DELETE FROM docente_materias WHERE usuario_id = $1::int AND materia_id = $2::int', [docId, materiaId]);
      }
    }

    await client.query('COMMIT');
    res.json({ mensaje: 'Bloque horario eliminado y disponibilidad de salón actualizada.' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR ELIMINAR HORARIO DOCENTE IMPORTADO:', error);
    res.status(500).json({ error: 'Error al eliminar el bloque horario.' });
  } finally {
    client.release();
  }
});


// ─────────────────────────────────────────────
// GET /api/usuarios
// ─────────────────────────────────────────────
router.get('/', async (req, res) => {

  try {

    const resultado = await pool.query(
      `
      SELECT
        u.id,
        u.nombre,
        u.apellidos,
        u.email,
        u.activo,
        u.rol_id,
        r.nombre AS rol
      FROM usuarios u
      JOIN roles r
      ON r.id = u.rol_id
      ORDER BY u.id DESC
      `
    );

    res.json(
      resultado.rows
    );

  } catch (error) {

    console.error(
      "ERROR USUARIOS:",
      error
    );

    res.status(500).json({
      error: 'Error en servidor.'
    });

  }

});

// ─────────────────────────────────────────────
// PUT /api/usuarios/:id → ACTUALIZAR USUARIO
// ─────────────────────────────────────────────
router.put('/:id', verificarToken, soloRoles('administrador'), async (req, res) => {
  const { id } = req.params;
  let { nombre, apellidos, email, password, rol_id, activo } = req.body;

  try {
    nombre = nombre?.trim();
    apellidos = apellidos?.trim();
    email = email?.trim().toLowerCase();

    // Obtener usuario actual
    const actualRes = await pool.query('SELECT * FROM usuarios WHERE id = $1', [id]);
    if (actualRes.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const uActual = actualRes.rows[0];

    let password_hash = uActual.password_hash;
    if (password && String(password).trim().length > 0) {
      password_hash = await bcrypt.hash(String(password).trim(), 10);
    }

    const nuevoNombre = nombre !== undefined ? nombre : uActual.nombre;
    const nuevoApellidos = apellidos !== undefined ? apellidos : uActual.apellidos;
    const nuevoEmail = email !== undefined ? email : uActual.email;
    const nuevoRolId = rol_id !== undefined ? rol_id : uActual.rol_id;
    const nuevoActivo = activo !== undefined ? activo : uActual.activo;

    await pool.query(
      `UPDATE usuarios
       SET nombre = $1,
           apellidos = $2,
           email = $3,
           password_hash = $4,
           rol_id = $5,
           activo = $6
       WHERE id = $7`,
      [nuevoNombre, nuevoApellidos, nuevoEmail, password_hash, nuevoRolId, nuevoActivo, id]
    );

    // Auditoría
    const rolRes = await pool.query('SELECT nombre FROM roles WHERE id = $1', [nuevoRolId]);
    const rolNombre = rolRes.rows[0]?.nombre || 'usuario';
    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_nombre: req.usuario?.nombre,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'ACTUALIZAR_USUARIO',
      descripcion: `Actualización de usuario ${nuevoNombre} ${nuevoApellidos} (${nuevoEmail}) - Rol: ${rolNombre}`,
      detalles: { usuario_id: id, email: nuevoEmail, rol: rolNombre }
    });

    res.json({ mensaje: 'Usuario actualizado correctamente.' });
  } catch (error) {
    console.error('ERROR ACTUALIZAR USUARIO:', error);
    res.status(500).json({ error: 'Error al actualizar el usuario.' });
  }
});
// ─────────────────────────────────────────────
// POST /api/usuarios/:id/materias
// Asignar materias a un docente
// ─────────────────────────────────────────────
router.post('/:id/materias', verificarToken, soloRoles('administrador'), async (req, res) => {
  const { id } = req.params;
  const { materias } = req.body; // array de IDs

  if (!Array.isArray(materias)) {
    return res.status(400).json({
      error: 'materias debe ser un arreglo de IDs.'
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Verificar si el docente está activo
    const userCheck = await client.query(
      'SELECT nombre, apellidos, email, activo FROM usuarios WHERE id = $1',
      [id]
    );

    if (!userCheck.rows[0] || userCheck.rows[0].activo === false) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: 'El docente está inactivo y no se le pueden asignar materias ni salones.'
      });
    }

    // Eliminar asignaciones previas
    await client.query(
      'DELETE FROM docente_materias WHERE usuario_id = $1',
      [id]
    );

    // Insertar las nuevas
    for (const materia_id of materias) {
      await client.query(
        'INSERT INTO docente_materias (usuario_id, materia_id) VALUES ($1, $2)',
        [id, materia_id]
      );
    }

    await client.query('COMMIT');

    const docInfo = userCheck.rows[0];
    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'ASIGNAR_MATERIAS_CATALOGO',
      descripcion: `Actualizó el catálogo de materias (${materias.length}) del docente ${docInfo.nombre} ${docInfo.apellidos || ''} (${docInfo.email})`,
      detalles: { docente_id: id, total_materias: materias.length },
    });

    res.json({ mensaje: 'Materias asignadas correctamente.' });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR ASIGNAR MATERIAS:', error);
    res.status(500).json({ error: 'Error al asignar materias.' });
  } finally {
    client.release();
  }
});
// ─────────────────────────────────────────────
// POST /api/usuarios/:id/asignar-carga
// Asigna una materia (existente o nueva) con horario y salón al docente,
// sincronizando materias, docente_materias, horarios_fijos y salones.disponible.
// ─────────────────────────────────────────────
router.post('/:id/asignar-carga', verificarToken, soloRoles('administrador'), async (req, res) => {
  const docenteId = parseInt(req.params.id, 10);
  if (Number.isNaN(docenteId)) {
    return res.status(400).json({ error: 'ID de docente inválido.' });
  }

  const {
    crear_materia = false,
    materia_id,
    nombre_materia,
    codigo_materia,
    grupo,
    salon_id,
    dia,
    hora_inicio,
    hora_fin,
  } = req.body;

  const diaNorm = normalizarDia(dia);
  const horaIniNorm = normalizarHora(hora_inicio);
  const horaFinNorm = normalizarHora(hora_fin);
  const salonIdNum = parseInt(salon_id, 10);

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
  if (Number.isNaN(salonIdNum)) {
    return res.status(400).json({ error: 'Debes seleccionar un salón válido.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Verificar docente activo
    const docenteRes = await client.query(
      `SELECT u.id, u.nombre, u.apellidos, u.email, u.activo, r.nombre AS rol
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1::int`,
      [docenteId]
    );
    const docente = docenteRes.rows[0];
    if (!docente) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Docente no encontrado.' });
    }
    if (!docente.activo) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'El docente está inactivo. Reactívalo antes de asignarle materias o salones.' });
    }

    // 2. Verificar salón existente
    const salonRes = await client.query(
      'SELECT id, nombre, bloque, COALESCE(piso, 1) AS piso, COALESCE(capacidad, 0) AS capacidad FROM salones WHERE id = $1::int',
      [salonIdNum]
    );
    const salonObj = salonRes.rows[0];
    if (!salonObj) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'El salón seleccionado no existe.' });
    }

    // 3. Resolver o crear la materia en tabla `materias`
    let materiaObj = null;
    const grupoLimpio = String(grupo || 'Grupo 01').trim() || 'Grupo 01';

    if (crear_materia) {
      const nombreLimpio = String(nombre_materia || '').trim();
      const codigoLimpio = String(codigo_materia || '').trim().toUpperCase();
      if (!nombreLimpio || !codigoLimpio) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'El código y el nombre de la nueva materia son obligatorios.' });
      }

      const existente = await client.query(
        `SELECT * FROM materias
         WHERE LOWER(TRIM(codigo)) = LOWER($1) AND LOWER(TRIM(COALESCE(grupo, ''))) = LOWER($2)
         LIMIT 1`,
        [codigoLimpio, grupoLimpio]
      );
      if (existente.rows[0]) {
        materiaObj = existente.rows[0];
      } else {
        const nuevaMat = await client.query(
          'INSERT INTO materias (nombre, codigo, grupo) VALUES ($1, $2, $3) RETURNING *',
          [nombreLimpio, codigoLimpio, grupoLimpio]
        );
        materiaObj = nuevaMat.rows[0];
      }
    } else {
      const matIdNum = parseInt(materia_id, 10);
      if (Number.isNaN(matIdNum)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Selecciona una materia o elige crear una nueva.' });
      }
      const matRes = await client.query('SELECT * FROM materias WHERE id = $1::int', [matIdNum]);
      if (!matRes.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'La materia seleccionada no existe.' });
      }
      materiaObj = matRes.rows[0];
    }

    const grupoFinal = String(grupo || materiaObj.grupo || 'Grupo 01').trim() || 'Grupo 01';
    const horaIniSql = `${horaIniNorm}:00`;
    const horaFinSql = `${horaFinNorm}:00`;

    // 4. Validar cero cruces de salón en horarios_fijos activos
    const cruceSalon = await client.query(
      `SELECT hf.id,
              TO_CHAR(hf.hora_inicio, 'HH24:MI') AS h_ini,
              TO_CHAR(hf.hora_fin, 'HH24:MI') AS h_fin,
              COALESCE(m.nombre, 'Otra clase') AS materia,
              COALESCE(u.nombre, hf.docente_email, 'Otro docente') AS docente
       FROM horarios_fijos hf
       LEFT JOIN materias m ON m.id = hf.materia_id
       LEFT JOIN usuarios u ON u.id = hf.docente_id
       WHERE hf.activo = TRUE
         AND hf.salon_id = $1::int
         AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $2::text
         AND hf.hora_inicio < $4::time
         AND hf.hora_fin > $3::time
       LIMIT 1`,
      [salonIdNum, diaNorm, horaIniSql, horaFinSql]
    );
    if (cruceSalon.rows[0]) {
      const c = cruceSalon.rows[0];
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: `El salón ${salonObj.nombre} ya está ocupado el ${diaNorm} de ${formatearHora12h(c.h_ini)} a ${formatearHora12h(c.h_fin)} por "${c.materia}" (${c.docente}).`,
      });
    }

    // 5. Validar cero cruces del docente en horarios_fijos activos
    const cruceDocente = await client.query(
      `SELECT hf.id,
              TO_CHAR(hf.hora_inicio, 'HH24:MI') AS h_ini,
              TO_CHAR(hf.hora_fin, 'HH24:MI') AS h_fin,
              COALESCE(m.nombre, 'Otra clase') AS materia,
              COALESCE(s.nombre, '') AS salon
       FROM horarios_fijos hf
       LEFT JOIN materias m ON m.id = hf.materia_id
       LEFT JOIN salones s ON s.id = hf.salon_id
       WHERE hf.activo = TRUE
         AND (hf.docente_id = $1::int OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2)))
         AND LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = $3::text
         AND hf.hora_inicio < $5::time
         AND hf.hora_fin > $4::time
       LIMIT 1`,
      [docenteId, docente.email, diaNorm, horaIniSql, horaFinSql]
    );
    if (cruceDocente.rows[0]) {
      const c = cruceDocente.rows[0];
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: `El docente ya dicta "${c.materia}" en el salón ${c.salon} el ${diaNorm} de ${formatearHora12h(c.h_ini)} a ${formatearHora12h(c.h_fin)}.`,
      });
    }

    // 6. Insertar horario oficial en horarios_fijos
    const horarioIns = await client.query(
      `INSERT INTO horarios_fijos
         (materia_id, docente_id, docente_email, salon_id, grupo, dia, hora_inicio, hora_fin, activo)
       VALUES ($1::int, $2::int, $3::varchar, $4::int, $5::varchar, $6::varchar, $7::time, $8::time, TRUE)
       RETURNING id`,
      [materiaObj.id, docenteId, docente.email, salonIdNum, grupoFinal, diaNorm, horaIniSql, horaFinSql]
    );

    // 7. Vincular materia en docente_materias
    await client.query(
      `INSERT INTO docente_materias (usuario_id, materia_id)
       VALUES ($1::int, $2::int)
       ON CONFLICT (usuario_id, materia_id) DO NOTHING`,
      [docenteId, materiaObj.id]
    );

    // 8. Marcar salón como ocupado en gestión de salones
    await client.query(
      'UPDATE salones SET disponible = FALSE WHERE id = $1::int',
      [salonIdNum]
    );

    await client.query('COMMIT');

    // Auditoría (fuera de la transacción para no revertir si falla auditoría)
    try {
      await registrarMovimiento({
        usuario_id: req.usuario?.id,
        usuario_nombre: req.usuario?.nombre,
        usuario_rol: req.usuario?.rol || 'administrador',
        tipo_accion: 'ASIGNAR_MATERIA_DOCENTE',
        descripcion: `Asignada ${materiaObj.codigo ? `${materiaObj.codigo} · ` : ''}${materiaObj.nombre} (${grupoFinal}) a ${docente.nombre} ${docente.apellidos || ''} en Salón ${salonObj.nombre} (${diaNorm} ${formatearHora12h(horaIniNorm)} - ${formatearHora12h(horaFinNorm)})`,
        detalles: {
          docente_id: docenteId,
          materia_id: materiaObj.id,
          salon_id: salonIdNum,
          horario_id: horarioIns.rows[0]?.id,
          dia: diaNorm,
          hora_inicio: horaIniNorm,
          hora_fin: horaFinNorm,
          grupo: grupoFinal,
        },
      });
    } catch (auditErr) {
      console.warn('Advertencia auditoría asignar-carga:', auditErr.message);
    }

    res.status(201).json({
      mensaje: `Materia "${materiaObj.nombre}" asignada en el salón ${salonObj.nombre} (${diaNorm} ${formatearHora12h(horaIniNorm)} - ${formatearHora12h(horaFinNorm)}).`,
      horario_id: horarioIns.rows[0]?.id,
      materia: materiaObj,
      salon: salonObj,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR ASIGNAR CARGA DOCENTE:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Ya existe una asignación idéntica en ese salón y horario.' });
    }
    res.status(500).json({ error: error.message || 'Error al asignar la materia y horario al docente.' });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────
// DELETE /api/usuarios/:id/horarios/:horarioId
// Elimina un bloque horario fijo del docente y libera el salón si quedó sin clases.
// ─────────────────────────────────────────────
router.delete('/:id/horarios/:horarioId', verificarToken, soloRoles('administrador'), async (req, res) => {
  const docenteId = parseInt(req.params.id, 10);
  const horarioId = parseInt(req.params.horarioId, 10);
  if (Number.isNaN(docenteId) || Number.isNaN(horarioId)) {
    return res.status(400).json({ error: 'Identificadores inválidos.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const docenteRes = await client.query('SELECT id, nombre, apellidos, email FROM usuarios WHERE id = $1::int', [docenteId]);
    const docente = docenteRes.rows[0];
    if (!docente) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Docente no encontrado.' });
    }

    const borrado = await client.query(
      `DELETE FROM horarios_fijos
       WHERE id = $1::int
         AND (docente_id = $2::int OR LOWER(TRIM(docente_email)) = LOWER(TRIM($3)))
       RETURNING id, salon_id, materia_id, dia, TO_CHAR(hora_inicio, 'HH24:MI') AS h_ini, TO_CHAR(hora_fin, 'HH24:MI') AS h_fin`,
      [horarioId, docenteId, docente.email]
    );

    if (!borrado.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Horario asignado no encontrado para este docente.' });
    }

    const { salon_id: salonId, materia_id: materiaId, dia, h_ini, h_fin } = borrado.rows[0];

    // Si el salón ya no tiene otros horarios fijos activos ni solicitudes aprobadas, liberarlo
    if (salonId) {
      const restantesSalon = await client.query(
        `SELECT
           (SELECT COUNT(*)::int FROM horarios_fijos WHERE salon_id = $1::int AND activo = TRUE) +
           (SELECT COUNT(*)::int FROM solicitudes WHERE salon_id = $1::int AND estado = 'aprobada') AS total`,
        [salonId]
      );
      if ((restantesSalon.rows[0]?.total || 0) === 0) {
        await client.query('UPDATE salones SET disponible = TRUE WHERE id = $1::int', [salonId]);
      }
    }

    // Si el docente ya no tiene más bloques activos de esa materia, desasociarla de docente_materias
    if (materiaId) {
      const restantesMateria = await client.query(
        `SELECT COUNT(*)::int AS total
         FROM horarios_fijos
         WHERE activo = TRUE
           AND materia_id = $1::int
           AND (docente_id = $2::int OR LOWER(TRIM(docente_email)) = LOWER(TRIM($3)))`,
        [materiaId, docenteId, docente.email]
      );
      if ((restantesMateria.rows[0]?.total || 0) === 0) {
        await client.query(
          'DELETE FROM docente_materias WHERE usuario_id = $1::int AND materia_id = $2::int',
          [docenteId, materiaId]
        );
      }
    }

    await client.query('COMMIT');

    try {
      await registrarMovimiento({
        usuario_id: req.usuario?.id,
        usuario_nombre: req.usuario?.nombre,
        usuario_rol: req.usuario?.rol || 'administrador',
        tipo_accion: 'ELIMINAR_HORARIO_DOCENTE',
        descripcion: `Eliminado bloque horario (${dia} ${formatearHora12h(h_ini)} - ${formatearHora12h(h_fin)}) del docente ${docente.nombre} ${docente.apellidos || ''}`,
        detalles: { docente_id: docenteId, horario_id: horarioId, salon_id: salonId, materia_id: materiaId },
      });
    } catch (auditErr) {
      console.warn('Advertencia auditoría eliminar-horario:', auditErr.message);
    }

    res.json({ mensaje: 'Bloque horario eliminado y disponibilidad de salón actualizada.' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR ELIMINAR HORARIO DOCENTE:', error);
    res.status(500).json({ error: 'Error al eliminar el bloque horario.' });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────
// GET /api/usuarios/:id
// Devuelve usuario con toda su información: materias, horarios fijos y salones ocupados
// ─────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const usuario = await pool.query(
      `SELECT u.id, u.nombre, u.apellidos, u.email, u.activo, r.nombre AS rol
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1::int`,
      [id]
    );

    if (!usuario.rows[0]) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const emailDocente = usuario.rows[0].email || '';

    const [materiasRes, horariosRes] = await Promise.all([
      pool.query(
        `SELECT DISTINCT ON (COALESCE(NULLIF(LOWER(TRIM(m.codigo)), ''), LOWER(TRIM(m.nombre))))
                m.id,
                m.nombre,
                m.codigo,
                COALESCE(m.grupo, '') AS grupo,
                (
                  SELECT COUNT(*)::int
                  FROM horarios_fijos hf2
                  LEFT JOIN materias m2 ON m2.id = hf2.materia_id
                  WHERE hf2.activo = TRUE
                    AND (
                      hf2.materia_id = m.id
                      OR (
                        NULLIF(LOWER(TRIM(m.codigo)), '') IS NOT NULL
                        AND LOWER(TRIM(COALESCE(m2.codigo, ''))) = LOWER(TRIM(m.codigo))
                      )
                    )
                    AND (hf2.docente_id = $1::int OR LOWER(TRIM(hf2.docente_email)) = LOWER(TRIM($2)))
                ) AS total_bloques
         FROM (
           SELECT dm.materia_id
           FROM docente_materias dm
           WHERE dm.usuario_id = $1::int
           UNION
           SELECT hf.materia_id
           FROM horarios_fijos hf
           WHERE hf.activo = TRUE
             AND hf.materia_id IS NOT NULL
             AND (hf.docente_id = $1::int OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2)))
         ) src
         JOIN materias m ON m.id = src.materia_id
         ORDER BY COALESCE(NULLIF(LOWER(TRIM(m.codigo)), ''), LOWER(TRIM(m.nombre))), m.id ASC`,
        [id, emailDocente]
      ),
      pool.query(
        `SELECT hf.id,
                hf.materia_id,
                COALESCE(m.codigo, '') AS codigo_materia,
                COALESCE(m.nombre, 'Sin materia') AS materia,
                COALESCE(hf.grupo, '') AS grupo,
                s.id AS salon_id,
                s.nombre AS salon,
                s.bloque,
                COALESCE(s.piso, 1) AS piso,
                COALESCE(s.capacidad, 0) AS capacidad,
                LOWER(TRANSLATE(TRIM(hf.dia), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) AS dia,
                TO_CHAR(hf.hora_inicio, 'HH24:MI') AS hora_inicio,
                TO_CHAR(hf.hora_fin, 'HH24:MI')    AS hora_fin
         FROM horarios_fijos hf
         JOIN salones s ON s.id = hf.salon_id
         LEFT JOIN materias m ON m.id = hf.materia_id
         WHERE hf.activo = TRUE
           AND (hf.docente_id = $1::int OR LOWER(TRIM(hf.docente_email)) = LOWER(TRIM($2)))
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
        [id, emailDocente]
      ),
    ]);

    // Salones distintos ocupados por este docente
    const salonesMap = new Map();
    for (const h of horariosRes.rows) {
      if (!salonesMap.has(h.salon_id)) {
        salonesMap.set(h.salon_id, {
          salon_id: h.salon_id,
          salon: h.salon,
          bloque: h.bloque,
          piso: h.piso,
          capacidad: h.capacidad,
          bloques: 1,
        });
      } else {
        salonesMap.get(h.salon_id).bloques += 1;
      }
    }

    res.json({
      ...usuario.rows[0],
      materias: materiasRes.rows,
      horarios: horariosRes.rows,
      salones: Array.from(salonesMap.values()),
      resumen: {
        total_materias: materiasRes.rows.length,
        total_bloques: horariosRes.rows.length,
        total_salones: salonesMap.size,
      },
    });

  } catch (error) {
    console.error('ERROR GET USUARIO:', error);
    res.status(500).json({ error: 'Error en servidor.' });
  }
});
// ─────────────────────────────────────────────
// DELETE /api/usuarios/:id
// Eliminar usuario (solo admin)
// Elimina el usuario Y todos sus registros relacionados.
router.delete('/:id',verificarToken, soloRoles('administrador'), async (req, res) => {
  const { id } = req.params;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existe = await client.query(
      `SELECT u.id, u.nombre, u.apellidos, u.email, r.nombre AS rol
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1::int`,
      [id]
    );
    if (!existe.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    const usuarioEliminado = existe.rows[0];

    // 1. Notificaciones asociadas a sus solicitudes
    await client.query(
      `DELETE FROM notificaciones
       WHERE usuario_id = $1::int
          OR solicitud_id IN (SELECT id FROM solicitudes WHERE docente_id = $1::int OR aprobado_por = $1::int)`,
      [id]
    );

    // 2. Historial ligado a sus solicitudes
    await client.query(
      `DELETE FROM historial
       WHERE docente_id = $1::int
          OR solicitud_id IN (SELECT id FROM solicitudes WHERE docente_id = $1::int)`,
      [id]
    );

    // 3. Sus solicitudes (como docente o como quien aprobó)
    await client.query(
      'DELETE FROM solicitudes WHERE docente_id = $1::int OR aprobado_por = $1::int',
      [id]
    );

    // 4. Horarios fijos donde aparece como docente
    await client.query('DELETE FROM horarios_fijos WHERE docente_id = $1::int', [id]);

    // 4b. Carga académica y asignaciones donde aparece (docente o quien aprobó)
    await client.query(
      `DELETE FROM auditoria_asignaciones
       WHERE usuario_aprobo = $1::int
          OR asignacion_id IN (
            SELECT ap.id FROM asignaciones_propuestas ap
            JOIN carga_academica ca ON ca.id = ap.carga_academica_id
            WHERE ca.docente_id = $1::int OR ap.aprobado_por = $1::int
          )`,
      [id]
    );
    await client.query(
      `DELETE FROM asignaciones_propuestas
       WHERE aprobado_por = $1::int
          OR carga_academica_id IN (SELECT id FROM carga_academica WHERE docente_id = $1::int)`,
      [id]
    );
    await client.query('DELETE FROM carga_academica WHERE docente_id = $1::int', [id]);

    // 5. Materias que tenía asignadas (si era docente)
    await client.query('DELETE FROM docente_materias WHERE usuario_id = $1::int', [id]);

    // 6. Finalmente, el usuario
    await client.query('DELETE FROM usuarios WHERE id = $1::int', [id]);

    await client.query('COMMIT');

    await registrarMovimiento({
      usuario_id: req.usuario?.id,
      usuario_rol: req.usuario?.rol || 'administrador',
      tipo_accion: 'ELIMINAR_USUARIO',
      descripcion: `Eliminó al ${usuarioEliminado.rol} ${usuarioEliminado.nombre} ${usuarioEliminado.apellidos || ''} (${usuarioEliminado.email})`,
      detalles: { usuario_id: id, email: usuarioEliminado.email, rol: usuarioEliminado.rol },
    });

    res.json({ mensaje: 'Usuario y todos sus registros relacionados fueron eliminados.' });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('ERROR ELIMINAR USUARIO EN CASCADA:', error);
    res.status(500).json({ error: 'Error al eliminar el usuario.' });
  } finally {
    client.release();
  }
});
module.exports = router;