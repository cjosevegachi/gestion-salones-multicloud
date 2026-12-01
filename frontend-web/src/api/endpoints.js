import api from './axios'

// ─── Auth ────────────────────────────────────────────────────
export const login = (email, password) =>
  api.post('/auth/login', { email, password })

// ─── Usuarios ────────────────────────────────────────────────
export const getUsuarios    = ()           => api.get('/usuarios')
export const getDocentes    = ()           => api.get('/usuarios/docentes')
export const getDocentePorEmail = (email)  => api.get('/usuarios/docentes/por-email', { params: { email } })
export const getUsuario     = (id)         => api.get(`/usuarios/${id}`)
export const crearUsuario   = (datos)      => api.post('/usuarios', datos)
export const actualizarUsuario = (id, datos) => api.put(`/usuarios/${id}`, datos)
export const eliminarUsuario   = (id)      => api.delete(`/usuarios/${id}`)
export const asignarMaterias   = (id, materias) =>
  api.post(`/usuarios/${id}/materias`, { materias })
export const asignarCargaDocente = (id, datos) =>
  api.post(`/usuarios/${id}/asignar-carga`, datos)
export const asignarCargaDocentePorEmail = (datos) =>
  api.post('/usuarios/docentes/asignar-carga-email', datos)
export const eliminarHorarioDocente = (docenteId, horarioId) =>
  api.delete(`/usuarios/${docenteId}/horarios/${horarioId}`)
export const eliminarHorarioDocenteImportado = (horarioId) =>
  api.delete(`/usuarios/docentes/horarios/${horarioId}`)

// ─── Salones ─────────────────────────────────────────────────
export const getSalones     = ()           => api.get('/salones')
export const getSalonesEnUsoAhora = (params = {}) =>
  api.get('/salones/en-uso-ahora', { params })
export const crearSalon     = (datos)      => api.post('/salones', datos)
export const generarBloqueSalones = (datos) => api.post('/salones/generar-bloque', datos)
export const actualizarSalon = (id, datos) => api.put(`/salones/${id}`, datos)
export const eliminarSalon  = (id)         => api.delete(`/salones/${id}`)

// ─── Solicitudes ─────────────────────────────────────────────
export const getSolicitudes    = ()   => api.get('/solicitudes')
export const getDisponibilidadSolicitud = (params) =>
  api.get('/solicitudes/disponibilidad', { params })
export const crearSolicitud    = (datos) => api.post('/solicitudes', datos)
export const aprobarSolicitud  = (id) => api.patch(`/solicitudes/${id}/aprobar`)
export const rechazarSolicitud = (id) => api.patch(`/solicitudes/${id}/rechazar`)
export const finalizarSolicitud = (id) => api.patch(`/solicitudes/${id}/finalizar`)
export const solicitarAperturaSalon = (datos) =>
  api.post('/solicitudes/apertura', datos)
export const getSolicitudesApertura = () =>
  api.get('/solicitudes/aperturas')
export const actualizarEstadoApertura = (id, estado) =>
  api.patch(`/solicitudes/aperturas/${id}/estado`, { estado })

// ─── Horarios Fijos (Docente) ────────────────────────────────
export const getHorariosFijosMios = () => api.get('/horarios-fijos/mios')

// ─── Historial ───────────────────────────────────────────────
export const getHistorial = (filtros = {}) =>
  api.get('/historial', { params: filtros })

export const getMovimientosSistema = (filtros = {}) =>
  api.get('/historial/sistema', { params: filtros })

export const getMiHistorialDocente = (filtros = {}) =>
  api.get('/historial/mio', { params: filtros })

export const getHistorialDocente = (id) =>
  api.get(`/historial/docente/${id}`)

// ─── Materias ────────────────────────────────────────────────
export const getMaterias       = ()      => api.get('/materias')
export const getMateriaDetalle = (id)    => api.get(`/materias/${id}/detalle`)
export const crearMateria      = (datos) => api.post('/materias', datos)
export const eliminarMateria   = (id)    => api.delete(`/materias/${id}`)

// ─── Bloques ─────────────────────────────────────────────────
export const getBloques  = ()      => api.get('/bloques')
export const crearBloque = (datos) => api.post('/bloques', datos)

// ─── Carga académica / optimización de espacios ───────────────
export const importarCargaAcademica = (formData) =>
  api.post('/carga-academica/importar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })

export const procesarLote = (loteId) =>
  api.post(`/carga-academica/${loteId}/procesar`)

export const getResultadoLote = (loteId) =>
  api.get(`/carga-academica/${loteId}/resultado`)

export const aprobarAsignacion = (id) =>
  api.patch(`/carga-academica/asignaciones/${id}/aprobar`)

export const rechazarAsignacion = (id) =>
  api.patch(`/carga-academica/asignaciones/${id}/rechazar`)

export const aprobarTodoElLote = (loteId) =>
  api.post(`/carga-academica/${loteId}/aprobar-todo`)

export const verificarPasswordAdmin = (password) =>
  api.post('/carga-academica/verificar-password-admin', { password })

export const liberarSalonesSemestre = (password) =>
  api.post('/carga-academica/liberar-salones', { password })

export const getSalonesDisponiblesCarga = (params) =>
  api.get('/carga-academica/salones-disponibles', { params })

export const getSugerenciasLibresCarga = (params) =>
  api.get('/carga-academica/sugerencias-libres', { params })

export const editarItemCarga = (itemId, datos) =>
  api.patch(`/carga-academica/items/${itemId}`, datos)

export const descartarItemCarga = (itemId) =>
  api.delete(`/carga-academica/items/${itemId}`)

export const getHorarioGeneral = (filtros = {}) =>
  api.get('/horario-general/general', { params: filtros })