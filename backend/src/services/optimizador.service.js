/**
 * Cliente HTTP hacia el microservicio Python de optimización (desplegado en Azure Container Instances o Docker local).
 * Node.js NO decide asignaciones aquí — solo arma el payload,
 * llama al motor, y devuelve la respuesta tal cual la recibe.
 */
const OPTIMIZER_URL = process.env.OPTIMIZER_URL || process.env.OPTIMIZER_SERVICE_URL || 'http://optimizer-service:5000';
const OPTIMIZER_TIMEOUT_MS = 30000;

async function optimizarLote({ loteId, clases, salones, horariosComprometidos, configuracion }) {
  const payload = {
    lote_id: loteId,
    clases: clases.map(c => ({
      carga_id:       c.id,
      codigo_materia: c.codigo_materia || null,
      materia:        c.nombre_materia,
      docente_id:     c.docente_id,
      docente_email:  String(c.docente_email || c.docente_nombre_original || '').trim().toLowerCase() || null,
      docente_nombre: c.docente_nombre_original,
      grupo:          c.grupo,
      estudiantes:    c.estudiantes || 0,
      dia:            c.dia,
      hora_inicio:    c.hora_inicio,
      hora_fin:       c.hora_fin,
      salon_id:       c.salon_id,
    })),
    salones: salones.map(s => ({
      id:        s.id,
      nombre:    s.nombre,
      bloque:    s.bloque,
      capacidad: s.capacidad,
      piso:      s.piso || 1,
    })),
    horarios_comprometidos: horariosComprometidos.map(h => ({
      salon_id:       h.salon_id,
      docente_id:     h.docente_id || null,
      docente_email:  String(h.docente_email || '').trim().toLowerCase() || null,
      codigo_materia: h.codigo_materia || null,
      materia:        h.materia || null,
      grupo:          h.grupo || null,
      dia:            h.dia,
      hora_inicio:    h.hora_inicio,
      hora_fin:       h.hora_fin,
    })),
    configuracion: configuracion || {
      hora_apertura: '06:00',
      hora_cierre: '22:00',
      paso_minutos: 30,
    },
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), OPTIMIZER_TIMEOUT_MS);

  try {
    const response = await fetch(`${OPTIMIZER_URL}/optimizar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const detalle = await response.json().catch(() => ({}));
      throw new Error(detalle.detail || `Error en el servicio de optimización (HTTP ${response.status})`);
    }

    return await response.json();
  } catch (error) {
    clearTimeout(timeoutId);

    if (error.name === 'AbortError') {
      throw new Error(`Timeout de ${OPTIMIZER_TIMEOUT_MS / 1000}s excedido al invocar el servicio de optimización en ${OPTIMIZER_URL}.`);
    }

    throw new Error(`Fallo en la comunicación con el servicio de optimización: ${error.message}`);
  }
}

module.exports = { optimizarLote };
