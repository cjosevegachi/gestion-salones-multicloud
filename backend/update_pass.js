require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./src/config/db.js');

async function run() {
  const password = process.argv[2] || 'DAPC970613';
  const hash = await bcrypt.hash(password, 10);
  const res = await pool.query('UPDATE usuarios SET password_hash = $1', [hash]);
  console.log(`UPDATE LOCAL DB EXITO para contraseña "${password}". Filas actualizadas:`, res.rowCount);
  process.exit(0);
}

run().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

