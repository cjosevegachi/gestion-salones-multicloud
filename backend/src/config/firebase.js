const admin = require('firebase-admin');
const fs    = require('fs');
const path  = require('path');

// Inicializar Firebase Admin una sola vez
if (!admin.apps.length) {
  try {
    let serviceAccount = null;

    // 1. Prioridad: Variable de entorno en producción (AWS ECS / Azure / CI-CD)
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      try {
        serviceAccount = typeof process.env.FIREBASE_SERVICE_ACCOUNT_JSON === 'object'
          ? process.env.FIREBASE_SERVICE_ACCOUNT_JSON
          : JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      } catch (parseError) {
        console.warn('Advertencia: FIREBASE_SERVICE_ACCOUNT_JSON no contiene un JSON válido:', parseError.message);
      }
    }

    // 2. Fallback: Ruta definida en FIREBASE_CREDENTIALS
    if (!serviceAccount && process.env.FIREBASE_CREDENTIALS) {
      try {
        const customPath = path.isAbsolute(process.env.FIREBASE_CREDENTIALS)
          ? process.env.FIREBASE_CREDENTIALS
          : path.resolve(process.cwd(), process.env.FIREBASE_CREDENTIALS);

        if (fs.existsSync(customPath)) {
          serviceAccount = JSON.parse(fs.readFileSync(customPath, 'utf8'));
        }
      } catch (err) {
        console.warn('Advertencia: No se pudo cargar FIREBASE_CREDENTIALS:', err.message);
      }
    }

    // 3. Fallback en desarrollo: archivo local firebase-credentials.json
    if (!serviceAccount) {
      const defaultLocalPath = path.join(__dirname, 'firebase-credentials.json');
      if (fs.existsSync(defaultLocalPath)) {
        try {
          serviceAccount = JSON.parse(fs.readFileSync(defaultLocalPath, 'utf8'));
        } catch (err) {
          console.warn('Advertencia: Error leyendo firebase-credentials.json local:', err.message);
        }
      }
    }

    // Inicialización si se encontró credencial válida
    if (serviceAccount) {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      console.log('Firebase Admin inicializado correctamente.');
    } else {
      console.warn('Advertencia: No se encontraron credenciales de Firebase configuradas (FIREBASE_SERVICE_ACCOUNT_JSON o archivo local). Las notificaciones push estarán deshabilitadas.');
    }
  } catch (error) {
    console.warn('Advertencia: Error general al inicializar Firebase Admin:', error.message);
  }
}

async function enviarNotificacion(token, titulo, cuerpo, datos = {}) {
  try {
    if (!admin.apps.length) {
      console.warn('Notificación omitida: Firebase no está configurado.');
      return;
    }
    await admin.messaging().send({
      token,
      notification: { title: titulo, body: cuerpo },
      data: datos,
    });
  } catch (error) {
    console.error('Error enviando notificación push:', error.message);
  }
}

module.exports = { admin, enviarNotificacion };
