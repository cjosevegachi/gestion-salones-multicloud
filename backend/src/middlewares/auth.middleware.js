const jwt = require('jsonwebtoken');
const pool = require('../config/db');

/**
 * Verifica que el request tenga un token JWT válido y que el usuario siga activo en BD.
 */
async function verificarToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Acceso denegado. Token no proporcionado.' });
  }

  try {
    const datos = jwt.verify(token, process.env.JWT_SECRET || 'mi_secreto_super_seguro_123');

    // Verificar en BD que el usuario siga activo
    const userRes = await pool.query(
      `SELECT u.id, u.activo, r.nombre AS rol
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1`,
      [datos.id]
    );

    if (userRes.rows.length === 0 || userRes.rows[0].activo === false || userRes.rows[0].activo === 0) {
      return res.status(403).json({ error: 'Tu cuenta de usuario ha sido desactivada. Contacta al administrador.' });
    }

    req.usuario = {
      ...datos,
      rol: userRes.rows[0].rol,
      activo: userRes.rows[0].activo,
    };

    next();
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido o expirado.' });
  }
}

module.exports = { verificarToken };
