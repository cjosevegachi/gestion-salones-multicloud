require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const pool    = require('./src/config/db');

const authRoutes           = require('./src/routes/auth.routes.js');
const usuariosRoutes       = require('./src/routes/usuarios.routes');
const salonesRoutes        = require('./src/routes/salones.routes');
const solicitudesRoutes    = require('./src/routes/solicitudes.routes');
const historialRoutes      = require('./src/routes/historial.routes');
const materiasRoutes       = require('./src/routes/materias.routes.js');
const bloquesRoutes        = require('./src/routes/bloques.routes');
const importarRoutes       = require('./src/routes/importar.routes');
const cargaAcademicaRoutes = require('./src/routes/cargaAcademica.routes');
const horariosFijosRoutes  = require('./src/routes/horariosFijos.routes');
const horarioGeneralRoutes = require('./src/routes/horarioGeneral.routes.js');

const app  = express();
const PORT = process.env.PORT || 4000;

// ─── Middlewares globales ────────────────────────────────────
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json());

// ─── Endpoint de Health Check (para AWS ALB Target Group y monitoreo) ────
const healthCheckHandler = async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({
      status: 'ok',
      service: 'click-backend',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error en Health Check BD:', error.message);
    res.status(503).json({
      status: 'error',
      service: 'click-backend',
      error: 'Base de datos no disponible',
      timestamp: new Date().toISOString(),
    });
  }
};

app.get('/health', healthCheckHandler);
app.get('/api/health', healthCheckHandler);

// ─── Rutas de la API ─────────────────────────────────────────
app.use('/api/auth',        authRoutes);
app.use('/api/usuarios',    usuariosRoutes);
app.use('/api/salones',     salonesRoutes);
app.use('/api/solicitudes', solicitudesRoutes);
app.use('/api/historial',   historialRoutes);
app.use('/api/materias',    materiasRoutes);
app.use('/api/bloques',     bloquesRoutes);
app.use('/api/importar', importarRoutes);
app.use('/api/carga-academica', cargaAcademicaRoutes);
app.use('/api/horarios-fijos', horariosFijosRoutes);
app.use('/api/horario-general', horarioGeneralRoutes);

// ─── Manejo de rutas no encontradas ─────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// ─── Manejo global de errores ────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Error interno del servidor' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor corriendo en red en puerto ${PORT}`);
});
