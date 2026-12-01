const pool = require('../config/db');

/**
 * Crea la tabla auditoria_sistema si no existe en PostgreSQL.
 */
async function initAuditoriaTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS auditoria_sistema (
        id SERIAL PRIMARY KEY,
        usuario_id INT,
        usuario_nombre VARCHAR(150),
        usuario_rol VARCHAR(50),
        tipo_accion VARCHAR(100) NOT NULL,
        descripcion TEXT NOT NULL,
        detalles JSONB DEFAULT '{}'::jsonb,
        fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } catch (error) {
    console.error('Error al inicializar la tabla auditoria_sistema:', error.message);
  }
}

// Inicializar automáticamente la tabla al requerir este módulo
initAuditoriaTable();

/**
 * Registra un movimiento o acción administrativa en la base de datos.
 */
async function registrarMovimiento({
  usuario_id,
  usuario_nombre,
  usuario_rol,
  tipo_accion,
  descripcion,
  detalles = {},
}) {
  try {
    let nombreFinal = usuario_nombre ? String(usuario_nombre).trim() : '';
    let rolFinal = usuario_rol ? String(usuario_rol).trim().toLowerCase() : '';

    if (usuario_id && (!nombreFinal || !rolFinal)) {
      const uRes = await pool.query(
        `SELECT u.nombre, u.apellidos, r.nombre AS rol
         FROM usuarios u
         JOIN roles r ON r.id = u.rol_id
         WHERE u.id = $1::int
         LIMIT 1`,
        [usuario_id]
      );
      if (uRes.rows[0]) {
        if (!nombreFinal) {
          nombreFinal = `${uRes.rows[0].nombre || ''} ${uRes.rows[0].apellidos || ''}`.trim();
        }
        if (!rolFinal) {
          rolFinal = uRes.rows[0].rol;
        }
      }
    }

    await pool.query(
      `INSERT INTO auditoria_sistema (usuario_id, usuario_nombre, usuario_rol, tipo_accion, descripcion, detalles)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        usuario_id || null,
        nombreFinal || (rolFinal === 'monitor' ? 'Monitor' : rolFinal === 'docente' ? 'Docente' : 'Administrador'),
        rolFinal || 'administrador',
        tipo_accion,
        descripcion,
        JSON.stringify(detalles),
      ]
    );
  } catch (error) {
    console.error('Error al registrar auditoría de movimiento:', error.message);
  }
}

module.exports = {
  registrarMovimiento,
  initAuditoriaTable,
};
