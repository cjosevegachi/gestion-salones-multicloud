require('dotenv').config();
const { Pool } = require('pg');

// SSL condicional: habilitado para Amazon RDS PostgreSQL si DB_SSL === 'true', desactivado en local
const sslConfig = process.env.DB_SSL === 'true'
  ? { rejectUnauthorized: false }
  : false;

// Configuración de conexión: soporta DATABASE_URL o variables individuales DB_*
const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: sslConfig,
    }
  : {
      host:     process.env.DB_HOST || 'localhost',
      port:     Number(process.env.DB_PORT) || 5432,
      database: process.env.DB_NAME,
      user:     process.env.DB_USER,
      password: String(process.env.DB_PASSWORD || ''),
      ssl:      sslConfig,
    };

// Pool de conexiones: reutiliza conexiones en lugar de abrir una nueva por cada petición
const pool = new Pool(poolConfig);

// Verificar conexión al iniciar
pool.connect((err, client, release) => {
  if (err) {
    console.error('Error conectando a la base de datos:', err.message);
  } else {
    console.log('Conectado a PostgreSQL correctamente');
    release();
  }
});

module.exports = pool;
