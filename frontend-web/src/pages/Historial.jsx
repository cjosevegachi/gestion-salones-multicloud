// Historial.jsx

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import {
  CalendarDays,
  Clock3,
  User2,
  School,
  BookOpen,
  FilterX,
  History,
  Search,
  Activity,
  ShieldCheck,
  Tag,
  ChevronDown,
} from 'lucide-react'

import {
  getHistorial,
  getMovimientosSistema,
  getMiHistorialDocente,
  getDocentes,
  getSalones,
} from '../api/endpoints'
import useAuthStore from '../store/authStore'

import '../styles/historial.css'

const ETIQUETAS_ACCION = {
  // Monitor y Docente (solicitudes y aperturas)
  SOLICITUD_APERTURA: 'Solicitud de apertura',
  APERTURA_EN_CAMINO: 'Apertura en camino',
  APERTURA_SALON: 'Apertura de salón',
  INICIO_ASIGNATURA_APERTURA: 'Apertura e inicio de clase',
  INICIO_ASIGNATURA: 'Inicio de asignatura',
  SOLICITUD_SALON: 'Solicitud de salón',
  SOLICITUD_SALON_ENVIADA: 'Solicitud enviada',
  SOLICITUD_SALON_APROBADA: 'Solicitud aprobada',
  SOLICITUD_SALON_RECHAZADA: 'Solicitud rechazada',
  SOLICITUD_SALON_FINALIZADA: 'Espacio liberado',
  APROBAR_SOLICITUD_SALON: 'Aprobación de espacio',
  RECHAZAR_SOLICITUD_SALON: 'Rechazo de espacio',
  LIBERAR_SALON_SOLICITUD: 'Liberación de salón',
  LIBERAR_SALON_AUTOMATICO: 'Liberación automática',
  // Administración (materias, horarios, salones, usuarios)
  ASIGNAR_MATERIA_DOCENTE: 'Asignación de materia y horario',
  ASIGNAR_MATERIAS_CATALOGO: 'Asignación de catálogo',
  ELIMINAR_HORARIO_DOCENTE: 'Eliminación de horario',
  CAMBIO_HORARIO_SALON: 'Cambio de horario / salón',
  DESCARTAR_CLASE_LOTE: 'Clase descartada del lote',
  IMPORTAR_CARGA_ACADEMICA: 'Importación de carga',
  PROCESAR_OPTIMIZACION: 'Optimización de espacios',
  APROBAR_ASIGNACION: 'Aprobación de asignación',
  RECHAZAR_ASIGNACION: 'Rechazo de asignación',
  APROBAR_LOTE_COMPLETO: 'Aprobación de lote completo',
  LIBERAR_SALONES_SEMESTRE: 'Liberación fin de semestre',
  CREAR_MATERIA: 'Creación de materia',
  ACTUALIZAR_MATERIA: 'Actualización de materia',
  ELIMINAR_MATERIA: 'Eliminación de materia',
  GENERAR_BLOQUE_SALONES: 'Generación de bloque y salones',
  CREAR_SALON: 'Creación de salón',
  ACTUALIZAR_SALON: 'Actualización de salón',
  ELIMINAR_SALON: 'Eliminación de salón',
  REGISTRO_ADMINISTRADOR: 'Registro de administrador',
  REGISTRO_MONITOR: 'Registro de monitor',
  REGISTRO_DOCENTE: 'Registro de docente',
  ACTUALIZAR_USUARIO: 'Actualización de usuario',
  ELIMINAR_USUARIO: 'Eliminación de usuario',
}

function obtenerClaveDiaLocal(fechaValor) {
  if (!fechaValor) return 'sin-fecha'
  const d = new Date(fechaValor)
  if (Number.isNaN(d.getTime())) return 'sin-fecha'
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function formatearTituloDia(fechaValor) {
  if (!fechaValor) return 'Sin fecha'
  const d = new Date(fechaValor)
  if (Number.isNaN(d.getTime())) return 'Sin fecha'
  const texto = d.toLocaleDateString('es-CO', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function formatearHoraLocal(fechaValor) {
  if (!fechaValor) return '—'
  const d = new Date(fechaValor)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
}

function agruparRegistrosPorDia(lista, obtenerFecha) {
  const hoy = new Date()
  const hoyClave = obtenerClaveDiaLocal(hoy)
  const ayer = new Date(hoy)
  ayer.setDate(hoy.getDate() - 1)
  const ayerClave = obtenerClaveDiaLocal(ayer)

  const mapa = new Map()
  for (const item of lista) {
    const fechaRaw = obtenerFecha(item)
    const clave = obtenerClaveDiaLocal(fechaRaw)
    if (!mapa.has(clave)) {
      mapa.set(clave, {
        clave,
        titulo: formatearTituloDia(fechaRaw),
        etiquetaRelativa: clave === hoyClave ? 'Hoy' : clave === ayerClave ? 'Ayer' : null,
        items: [],
      })
    }
    mapa.get(clave).items.push(item)
  }

  return Array.from(mapa.values()).sort((a, b) => b.clave.localeCompare(a.clave))
}

export default function Historial() {
  const { usuario } = useAuthStore()
  const rolNorm = usuario?.rol?.toLowerCase()
  const esMonitor = rolNorm === 'monitor'
  const esDocente = rolNorm === 'docente'
  const esAdmin = rolNorm === 'administrador'

  const [tabActivo, setTabActivo] = useState('movimientos') // 'movimientos' | 'salones'
  const [filtroRolAdmin, setFiltroRolAdmin] = useState('todos') // 'todos' | 'administrador' | 'monitor' | 'docente'
  const [filtroCategoriaMonitor, setFiltroCategoriaMonitor] = useState('todas') // 'todas' | 'aperturas' | 'aprobaciones' | 'rechazos'
  const [filtroCategoriaDocente, setFiltroCategoriaDocente] = useState('todas') // 'todas' | 'aperturas' | 'aprobaciones' | 'rechazos' | 'pendientes'
  const [diasAbiertos, setDiasAbiertos] = useState({})

  const toggleDia = (clave) => {
    setDiasAbiertos((prev) => ({
      ...prev,
      [clave]: !prev[clave],
    }))
  }

  // Filtros uso de salones
  const [filtrosSalones, setFiltrosSalones] = useState({
    docente_id: '',
    salon_id: '',
    desde: '',
    hasta: '',
  })

  // Filtros movimientos
  const [filtrosMov, setFiltrosMov] = useState({
    busqueda: '',
    desde: '',
    hasta: '',
  })

  /* ─────────────────────────────
     CONSULTAS
  ───────────────────────────── */

  const { data: docentes = [] } = useQuery({
    queryKey: ['docentes'],
    queryFn: () => getDocentes().then((r) => r.data),
    enabled: esAdmin,
  })

  const { data: salones = [] } = useQuery({
    queryKey: ['salones'],
    queryFn: () => getSalones().then((r) => r.data),
    enabled: esAdmin,
  })

  // Historial uso de salones (solo admin)
  const {
    data: historialSalones = [],
    isLoading: loadingSalones,
  } = useQuery({
    queryKey: ['historial', filtrosSalones],
    queryFn: () => getHistorial(filtrosSalones).then((r) => r.data),
    enabled: esAdmin && tabActivo === 'salones',
  })

  // Historial movimientos (Admin: general | Monitor: solo sus propias acciones)
  const {
    data: movimientosSistema = [],
    isLoading: loadingMovimientos,
  } = useQuery({
    queryKey: ['movimientosSistema', usuario?.id, filtrosMov.desde, filtrosMov.hasta],
    queryFn: () =>
      getMovimientosSistema({
        desde: filtrosMov.desde,
        hasta: filtrosMov.hasta,
      }).then((r) => r.data),
    enabled: (esAdmin || esMonitor) && tabActivo === 'movimientos',
    refetchInterval: 10000,
  })

  // Historial personal exclusivo del docente
  const {
    data: historialDocente = [],
    isLoading: loadingDocente,
  } = useQuery({
    queryKey: ['mi-historial-docente', usuario?.id, filtrosMov.desde, filtrosMov.hasta],
    queryFn: () =>
      getMiHistorialDocente({
        desde: filtrosMov.desde,
        hasta: filtrosMov.hasta,
      }).then((r) => r.data),
    enabled: esDocente,
    refetchInterval: 10000,
  })

  /* ─────────────────────────────
     FILTRADO LOCAL MOVIMIENTOS
  ───────────────────────────── */
  const movimientosFiltrados = movimientosSistema.filter((m) => {
    if (esAdmin && filtroRolAdmin !== 'todos') {
      if ((m.usuario_rol || '').toLowerCase() !== filtroRolAdmin) return false
    }
    if (esMonitor && filtroCategoriaMonitor !== 'todas') {
      const act = (m.tipo_accion || '').toUpperCase()
      if (filtroCategoriaMonitor === 'aperturas' && !act.includes('APERTURA')) return false
      if (filtroCategoriaMonitor === 'aprobaciones' && !act.includes('APROBAR')) return false
      if (filtroCategoriaMonitor === 'rechazos' && !act.includes('RECHAZAR')) return false
    }
    if (!filtrosMov.busqueda.trim()) return true
    const q = filtrosMov.busqueda.toLowerCase().trim()
    return (
      m.descripcion?.toLowerCase().includes(q) ||
      m.usuario_nombre?.toLowerCase().includes(q) ||
      m.tipo_accion?.toLowerCase().includes(q) ||
      (ETIQUETAS_ACCION[m.tipo_accion] || '').toLowerCase().includes(q) ||
      m.usuario_rol?.toLowerCase().includes(q)
    )
  })

  const historialDocenteFiltrado = historialDocente.filter((ev) => {
    if (filtroCategoriaDocente !== 'todas' && ev.categoria !== filtroCategoriaDocente) {
      return false
    }
    if (!filtrosMov.busqueda.trim()) return true
    const q = filtrosMov.busqueda.toLowerCase().trim()
    return (
      ev.descripcion?.toLowerCase().includes(q) ||
      ev.salon?.toLowerCase().includes(q) ||
      ev.bloque?.toLowerCase().includes(q) ||
      ev.materia?.toLowerCase().includes(q) ||
      ev.responsable?.toLowerCase().includes(q) ||
      (ETIQUETAS_ACCION[ev.tipo_accion] || ev.tipo_accion || '').toLowerCase().includes(q)
    )
  })

  const gruposMovimientosPorDia = useMemo(
    () => agruparRegistrosPorDia(movimientosFiltrados, (m) => m.fecha),
    [movimientosFiltrados]
  )

  const gruposDocentePorDia = useMemo(
    () => agruparRegistrosPorDia(historialDocenteFiltrado, (ev) => ev.fecha),
    [historialDocenteFiltrado]
  )

  const gruposSalonesPorDia = useMemo(
    () => agruparRegistrosPorDia(historialSalones, (h) => h.hora_inicio),
    [historialSalones]
  )

  const gruposActivos =
    tabActivo === 'salones'
      ? gruposSalonesPorDia
      : esDocente
      ? gruposDocentePorDia
      : gruposMovimientosPorDia

  const hayBusquedaActiva = tabActivo === 'movimientos' && filtrosMov.busqueda.trim().length > 0
  const todosLosDiasAbiertos =
    gruposActivos.length > 0 &&
    gruposActivos.every((g) => Boolean(diasAbiertos[`${tabActivo}:${g.clave}`]))

  function alternarTodosLosDias() {
    if (todosLosDiasAbiertos) {
      setDiasAbiertos({})
      return
    }
    const next = {}
    for (const g of gruposActivos) {
      next[`${tabActivo}:${g.clave}`] = true
    }
    setDiasAbiertos(next)
  }

  function handleFiltroSalones(e) {
    setFiltrosSalones((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }))
  }

  function limpiarFiltrosSalones() {
    setFiltrosSalones({
      docente_id: '',
      salon_id: '',
      desde: '',
      hasta: '',
    })
  }

  function limpiarFiltrosMov() {
    setFiltroRolAdmin('todos')
    setFiltroCategoriaMonitor('todas')
    setFiltroCategoriaDocente('todas')
    setFiltrosMov({
      busqueda: '',
      desde: '',
      hasta: '',
    })
  }

  function getBadgeEstilo(accion) {
    const act = (accion || '').toUpperCase()
    if (act.includes('APERTURA_EN_CAMINO')) {
      return 'bg-blue-50 text-blue-700 border-blue-200'
    }
    if (act.includes('INICIO_ASIGNATURA') || act.includes('APERTURA_SALON')) {
      return 'bg-teal-50 text-teal-700 border-teal-200'
    }
    if (act.includes('SOLICITUD_APERTURA') || act.includes('SOLICITUD_SALON_ENVIADA')) {
      return 'bg-amber-50 text-amber-800 border-amber-200'
    }
    if (act.includes('RECHAZ')) {
      return 'bg-red-50 text-red-700 border-red-200'
    }
    if (act.includes('APROB')) {
      return 'bg-green-50 text-green-700 border-green-200'
    }
    if (act.includes('FINALIZADA')) {
      return 'bg-slate-100 text-slate-700 border-slate-200'
    }
    if (act.includes('REGISTRO') || act.includes('MONITOR')) {
      return 'bg-blue-50 text-blue-700 border-blue-200'
    }
    if (act.includes('ASIGNACION') || act.includes('MATERIA')) {
      return 'bg-purple-50 text-purple-700 border-purple-200'
    }
    if (act.includes('ELIMINAR')) {
      return 'bg-red-50 text-red-700 border-red-200'
    }
    if (act.includes('SALON') || act.includes('CREAR')) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    }
    return 'bg-gray-100 text-gray-700 border-gray-200'
  }

  return (
    <div className="historial-container">

      {/* HEADER */}
      <div className="historial-header">
        <div className="historial-title-box">
          <div>
            <h1 className="historial-title">
              {esDocente
                ? 'Mi Historial Docente'
                : esMonitor
                ? 'Mi Historial de Monitor'
                : 'Historial del Sistema'}
            </h1>
            <p className="historial-subtitle">
              {esDocente
                ? 'Registro personal de aperturas de salón, inicio de asignaturas y solicitudes de espacios (aprobadas o rechazadas)'
                : esMonitor
                ? 'Registro personal de tus solicitudes de apertura atendidas, aprobaciones y rechazos de espacios'
                : 'Registro de movimientos administrativos, auditoría y uso de salones'}
            </p>
          </div>
        </div>

        {/* TABS: generales solo para administrador */}
        {esAdmin && (
          <div className="historial-tabs">
            <button
              className={`historial-tab ${tabActivo === 'movimientos' ? 'activo' : ''}`}
              onClick={() => setTabActivo('movimientos')}
            >
              <Activity size={18} />
              Movimientos del Sistema
            </button>

            <button
              className={`historial-tab ${tabActivo === 'salones' ? 'activo' : ''}`}
              onClick={() => setTabActivo('salones')}
            >
              <History size={18} />
              Uso de Salones
            </button>
          </div>
        )}
      </div>

      {/* FILTRO RÁPIDO POR ROL EN HISTORIAL COMPLETO (EXCLUSIVO ADMIN) */}
      {esAdmin && tabActivo === 'movimientos' && (
        <div className="flex flex-wrap items-center gap-2 mb-3 shrink-0">
          {[
            { key: 'todos', label: `Todos los roles (${movimientosSistema.length})` },
            {
              key: 'administrador',
              label: `Administrador (${movimientosSistema.filter((m) => (m.usuario_rol || '').toLowerCase() === 'administrador').length})`,
            },
            {
              key: 'monitor',
              label: `Monitor (${movimientosSistema.filter((m) => (m.usuario_rol || '').toLowerCase() === 'monitor').length})`,
            },
            {
              key: 'docente',
              label: `Docente (${movimientosSistema.filter((m) => (m.usuario_rol || '').toLowerCase() === 'docente').length})`,
            },
          ].map((rolItem) => (
            <button
              key={rolItem.key}
              type="button"
              onClick={() => setFiltroRolAdmin(rolItem.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                filtroRolAdmin === rolItem.key
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {rolItem.label}
            </button>
          ))}
        </div>
      )}

      {/* FILTRO RÁPIDO POR TIPO DE EVENTO (SOLO DOCENTE) */}
      {esDocente && (
        <div className="flex flex-wrap items-center gap-2 mb-3 shrink-0">
          {[
            { key: 'todas', label: `Todas (${historialDocente.length})` },
            {
              key: 'aperturas',
              label: `Aperturas e inicio de clase (${historialDocente.filter((e) => e.categoria === 'aperturas').length})`,
            },
            {
              key: 'aprobaciones',
              label: `Aprobadas (${historialDocente.filter((e) => e.categoria === 'aprobaciones').length})`,
            },
            {
              key: 'rechazos',
              label: `Rechazadas (${historialDocente.filter((e) => e.categoria === 'rechazos').length})`,
            },
            {
              key: 'pendientes',
              label: `Pendientes (${historialDocente.filter((e) => e.categoria === 'pendientes').length})`,
            },
          ].map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setFiltroCategoriaDocente(cat.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                filtroCategoriaDocente === cat.key
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      )}

      {/* FILTRO RÁPIDO POR TIPO DE ACCIÓN (SOLO MONITOR) */}
      {esMonitor && (
        <div className="flex flex-wrap items-center gap-2 mb-3 shrink-0">
          {[
            { key: 'todas', label: `Todas (${movimientosSistema.length})` },
            {
              key: 'aperturas',
              label: `Aperturas (${movimientosSistema.filter((m) => (m.tipo_accion || '').toUpperCase().includes('APERTURA')).length})`,
            },
            {
              key: 'aprobaciones',
              label: `Aprobaciones (${movimientosSistema.filter((m) => (m.tipo_accion || '').toUpperCase().includes('APROBAR')).length})`,
            },
            {
              key: 'rechazos',
              label: `Rechazos (${movimientosSistema.filter((m) => (m.tipo_accion || '').toUpperCase().includes('RECHAZAR')).length})`,
            },
          ].map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setFiltroCategoriaMonitor(cat.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                filtroCategoriaMonitor === cat.key
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      )}

      {/* VISTA 1: MOVIMIENTOS DEL SISTEMA */}
      {tabActivo === 'movimientos' && (
        <>
          {/* FILTROS MOVIMIENTOS */}
          <div className="historial-filtros">

            {/* BÚSQUEDA LIBRE */}
            <div className="historial-input-group">
              <label>Buscar movimiento</label>
              <div className="historial-input-icon">
                <Search size={18} />
                <input
                  type="text"
                  placeholder="Buscar por usuario, acción o detalle..."
                  value={filtrosMov.busqueda}
                  onChange={(e) =>
                    setFiltrosMov({ ...filtrosMov, busqueda: e.target.value })
                  }
                />
              </div>
            </div>

            {/* DESDE */}
            <div className="historial-input-group">
              <label>Desde</label>
              <div className="historial-input-icon">
                <CalendarDays size={18} />
                <input
                  type="date"
                  value={filtrosMov.desde}
                  onChange={(e) =>
                    setFiltrosMov({ ...filtrosMov, desde: e.target.value })
                  }
                />
              </div>
            </div>

            {/* HASTA */}
            <div className="historial-input-group">
              <label>Hasta</label>
              <div className="historial-input-icon">
                <CalendarDays size={18} />
                <input
                  type="date"
                  value={filtrosMov.hasta}
                  onChange={(e) =>
                    setFiltrosMov({ ...filtrosMov, hasta: e.target.value })
                  }
                />
              </div>
            </div>

            {/* LIMPIAR */}
            <button
              onClick={limpiarFiltrosMov}
              className="historial-clear-btn"
            >
              <FilterX size={16} />
              Limpiar filtros
            </button>

          </div>

          {/* BARRA RESUMEN DE DÍAS (ESTÁTICA) */}
          {gruposActivos.length > 0 && (
            <div className="flex items-center justify-between gap-2 mb-2.5 px-1 shrink-0 flex-wrap">
              <p className="text-xs font-semibold text-gray-500">
                {gruposActivos.length}{' '}
                {gruposActivos.length === 1 ? 'día con actividad' : 'días con actividad'} •{' '}
                {esDocente ? historialDocenteFiltrado.length : movimientosFiltrados.length}{' '}
                {(esDocente ? historialDocenteFiltrado.length : movimientosFiltrados.length) === 1
                  ? 'registro'
                  : 'registros'}
              </p>
              <button
                type="button"
                onClick={alternarTodosLosDias}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-white border border-emerald-200 hover:border-emerald-300 px-3 py-1.5 rounded-xl shadow-xs transition"
              >
                {todosLosDiasAbiertos ? 'Recoger todos los días' : 'Desplegar todos los días'}
              </button>
            </div>
          )}

          {/* ÁREA SCROLLABLE DE DETALLE AGRUPADO POR DÍA */}
          <div className="historial-scroll-area">
            {esDocente ? (
              loadingDocente ? (
                <div className="historial-table-container historial-empty">
                  Cargando tu historial docente...
                </div>
              ) : gruposDocentePorDia.length === 0 ? (
                <div className="historial-table-container historial-empty">
                  <div className="historial-empty-box flex flex-col items-center gap-2">
                    <Search size={40} />
                    <h3 className="text-gray-700 font-bold">Sin registros encontrados</h3>
                    <p className="text-sm text-gray-400 max-w-md">
                      Aquí aparecerán tus solicitudes de apertura, inicios de asignatura y
                      aprobaciones o rechazos de solicitudes de salones.
                    </p>
                  </div>
                </div>
              ) : (
                gruposDocentePorDia.map((grupoDia) => {
                  const keyEstado = `movimientos:${grupoDia.clave}`
                  const abierto = Boolean(diasAbiertos[keyEstado]) || hayBusquedaActiva

                  return (
                    <section key={grupoDia.clave} className="historial-dia-card">
                      <button
                        type="button"
                        onClick={() => toggleDia(keyEstado)}
                        aria-expanded={abierto}
                        className={`historial-dia-header ${abierto ? 'abierto' : ''}`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
                            <CalendarDays size={18} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h2 className="text-sm sm:text-base font-extrabold text-gray-900">
                                {grupoDia.titulo}
                              </h2>
                              {grupoDia.etiquetaRelativa && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wide">
                                  {grupoDia.etiquetaRelativa}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {abierto ? 'Clic para recoger el detalle' : 'Clic para desplegar el detalle'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                            {grupoDia.items.length}{' '}
                            {grupoDia.items.length === 1 ? 'evento' : 'eventos'}
                          </span>
                          <span className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 flex items-center justify-center">
                            <ChevronDown
                              size={17}
                              className={`transition-transform duration-200 ${abierto ? 'rotate-180' : ''}`}
                            />
                          </span>
                        </div>
                      </button>

                      {abierto && (
                        <div className="historial-dia-table-wrap">
                          <table className="historial-table">
                            <thead>
                              <tr>
                                <th>Hora</th>
                                <th>Salón / Materia</th>
                                <th>Atendido por / Estado</th>
                                <th>Evento</th>
                                <th>Detalle</th>
                              </tr>
                            </thead>
                            <tbody>
                              {grupoDia.items.map((ev) => (
                                <tr key={ev.id}>
                                  <td>
                                    <div className="historial-info">
                                      <Clock3 size={15} />
                                      {formatearHoraLocal(ev.fecha)}
                                    </div>
                                  </td>

                                  <td>
                                    <div className="text-sm font-semibold text-gray-900">
                                      Salón {ev.salon} ({ev.bloque})
                                    </div>
                                    <div className="text-xs text-gray-500 mt-0.5">{ev.materia}</div>
                                  </td>

                                  <td>
                                    <div className="historial-docente">
                                      <div className="historial-avatar">
                                        <User2 size={16} />
                                      </div>
                                      <span>{ev.responsable}</span>
                                    </div>
                                  </td>

                                  <td>
                                    <span
                                      className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${getBadgeEstilo(
                                        ev.tipo_accion
                                      )}`}
                                    >
                                      <Tag size={12} />
                                      {ETIQUETAS_ACCION[ev.tipo_accion] || ev.tipo_accion}
                                    </span>
                                  </td>

                                  <td className="font-medium text-gray-800">{ev.descripcion}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>
                  )
                })
              )
            ) : loadingMovimientos ? (
              <div className="historial-table-container historial-empty">
                Cargando registros de historial...
              </div>
            ) : gruposMovimientosPorDia.length === 0 ? (
              <div className="historial-table-container historial-empty">
                <div className="historial-empty-box flex flex-col items-center gap-2">
                  <Search size={40} />
                  <h3 className="text-gray-700 font-bold">No se encontraron movimientos</h3>
                  <p className="text-sm text-gray-400 max-w-md">
                    {esMonitor
                      ? 'Aquí aparecerán todas las aperturas, aprobaciones y rechazos de espacios que realices como monitor.'
                      : 'Los movimientos realizados en el sistema se registrarán aquí.'}
                  </p>
                </div>
              </div>
            ) : (
              gruposMovimientosPorDia.map((grupoDia) => {
                const keyEstado = `movimientos:${grupoDia.clave}`
                const abierto = Boolean(diasAbiertos[keyEstado]) || hayBusquedaActiva

                return (
                  <section key={grupoDia.clave} className="historial-dia-card">
                    <button
                      type="button"
                      onClick={() => toggleDia(keyEstado)}
                      aria-expanded={abierto}
                      className={`historial-dia-header ${abierto ? 'abierto' : ''}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
                          <CalendarDays size={18} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-sm sm:text-base font-extrabold text-gray-900">
                              {grupoDia.titulo}
                            </h2>
                            {grupoDia.etiquetaRelativa && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wide">
                                {grupoDia.etiquetaRelativa}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {abierto ? 'Clic para recoger el detalle' : 'Clic para desplegar el detalle'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                          {grupoDia.items.length}{' '}
                          {grupoDia.items.length === 1 ? 'movimiento' : 'movimientos'}
                        </span>
                        <span className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 flex items-center justify-center">
                          <ChevronDown
                            size={17}
                            className={`transition-transform duration-200 ${abierto ? 'rotate-180' : ''}`}
                          />
                        </span>
                      </div>
                    </button>

                    {abierto && (
                      <div className="historial-dia-table-wrap">
                        <table className="historial-table">
                          <thead>
                            <tr>
                              <th>Hora</th>
                              <th>{esMonitor ? 'Monitor' : 'Usuario / Admin'}</th>
                              <th>Rol</th>
                              <th>Acción</th>
                              <th>Descripción del Movimiento</th>
                            </tr>
                          </thead>
                          <tbody>
                            {grupoDia.items.map((m) => (
                              <tr key={m.id}>
                                {/* HORA */}
                                <td>
                                  <div className="historial-info">
                                    <Clock3 size={15} />
                                    {formatearHoraLocal(m.fecha)}
                                  </div>
                                </td>

                                {/* USUARIO */}
                                <td>
                                  <div className="historial-docente">
                                    <div className="historial-avatar">
                                      <User2 size={16} />
                                    </div>
                                    <span>{m.usuario_nombre || (esMonitor ? 'Monitor' : 'Administrador')}</span>
                                  </div>
                                </td>

                                {/* ROL */}
                                <td>
                                  <span className="historial-role-badge">
                                    <ShieldCheck size={14} />
                                    {m.usuario_rol || (esMonitor ? 'monitor' : 'administrador')}
                                  </span>
                                </td>

                                {/* ACCION */}
                                <td>
                                  <span
                                    className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${getBadgeEstilo(
                                      m.tipo_accion
                                    )}`}
                                  >
                                    <Tag size={12} />
                                    {ETIQUETAS_ACCION[m.tipo_accion] || m.tipo_accion}
                                  </span>
                                </td>

                                {/* DESCRIPCION */}
                                <td className="font-medium text-gray-800">
                                  {m.descripcion}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )
              })
            )}
          </div>
        </>
      )}

      {/* VISTA 2: USO DE SALONES */}
      {tabActivo === 'salones' && (
        <>
          {/* FILTROS SALONES */}
          <div className="historial-filtros">

            {/* DOCENTES */}
            <div className="historial-input-group">
              <label>Filtrar por docente</label>
              <div className="historial-input-icon">
                <User2 size={18} />
                <select
                  name="docente_id"
                  value={filtrosSalones.docente_id}
                  onChange={handleFiltroSalones}
                >
                  <option value="">Todos los docentes</option>
                  {docentes.filter((d) => d.id).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* SALONES */}
            <div className="historial-input-group">
              <label>Filtrar por salón</label>
              <div className="historial-input-icon">
                <School size={18} />
                <select
                  name="salon_id"
                  value={filtrosSalones.salon_id}
                  onChange={handleFiltroSalones}
                >
                  <option value="">Todos los salones</option>
                  {salones.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre || s.salon}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* DESDE */}
            <div className="historial-input-group">
              <label>Desde</label>
              <div className="historial-input-icon">
                <CalendarDays size={18} />
                <input
                  type="date"
                  name="desde"
                  value={filtrosSalones.desde}
                  onChange={handleFiltroSalones}
                />
              </div>
            </div>

            {/* HASTA */}
            <div className="historial-input-group">
              <label>Hasta</label>
              <div className="historial-input-icon">
                <CalendarDays size={18} />
                <input
                  type="date"
                  name="hasta"
                  value={filtrosSalones.hasta}
                  onChange={handleFiltroSalones}
                />
              </div>
            </div>

            {/* LIMPIAR */}
            <button
              onClick={limpiarFiltrosSalones}
              className="historial-clear-btn"
            >
              <FilterX size={16} />
              Limpiar filtros
            </button>

          </div>

          {/* BARRA RESUMEN DE DÍAS (USO DE SALONES) */}
          {gruposSalonesPorDia.length > 0 && (
            <div className="flex items-center justify-between gap-2 mb-2.5 px-1 shrink-0 flex-wrap">
              <p className="text-xs font-semibold text-gray-500">
                {gruposSalonesPorDia.length}{' '}
                {gruposSalonesPorDia.length === 1 ? 'día con registros' : 'días con registros'} •{' '}
                {historialSalones.length}{' '}
                {historialSalones.length === 1 ? 'uso de salón' : 'usos de salón'}
              </p>
              <button
                type="button"
                onClick={alternarTodosLosDias}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-white border border-emerald-200 hover:border-emerald-300 px-3 py-1.5 rounded-xl shadow-xs transition"
              >
                {todosLosDiasAbiertos ? 'Recoger todos los días' : 'Desplegar todos los días'}
              </button>
            </div>
          )}

          {/* ÁREA SCROLLABLE USO DE SALONES AGRUPADO POR DÍA */}
          <div className="historial-scroll-area">
            {loadingSalones ? (
              <div className="historial-table-container historial-empty">
                Cargando historial...
              </div>
            ) : gruposSalonesPorDia.length === 0 ? (
              <div className="historial-table-container historial-empty">
                <div className="historial-empty-box flex flex-col items-center gap-2">
                  <Search size={40} />
                  <h3 className="text-gray-700 font-bold">No se encontraron registros</h3>
                  <p className="text-sm text-gray-400">Intenta modificar los filtros de búsqueda</p>
                </div>
              </div>
            ) : (
              gruposSalonesPorDia.map((grupoDia) => {
                const keyEstado = `salones:${grupoDia.clave}`
                const abierto = Boolean(diasAbiertos[keyEstado])

                return (
                  <section key={grupoDia.clave} className="historial-dia-card">
                    <button
                      type="button"
                      onClick={() => toggleDia(keyEstado)}
                      aria-expanded={abierto}
                      className={`historial-dia-header ${abierto ? 'abierto' : ''}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
                          <CalendarDays size={18} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-sm sm:text-base font-extrabold text-gray-900">
                              {grupoDia.titulo}
                            </h2>
                            {grupoDia.etiquetaRelativa && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wide">
                                {grupoDia.etiquetaRelativa}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {abierto ? 'Clic para recoger el detalle' : 'Clic para desplegar el detalle'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                          {grupoDia.items.length}{' '}
                          {grupoDia.items.length === 1 ? 'registro' : 'registros'}
                        </span>
                        <span className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 flex items-center justify-center">
                          <ChevronDown
                            size={17}
                            className={`transition-transform duration-200 ${abierto ? 'rotate-180' : ''}`}
                          />
                        </span>
                      </div>
                    </button>

                    {abierto && (
                      <div className="historial-dia-table-wrap">
                        <table className="historial-table">
                          <thead>
                            <tr>
                              <th>Docente</th>
                              <th>Salón</th>
                              <th>Materia</th>
                              <th>Inicio</th>
                              <th>Fin</th>
                              <th>Duración</th>
                            </tr>
                          </thead>
                          <tbody>
                            {grupoDia.items.map((h) => (
                              <tr key={h.id}>
                                {/* DOCENTE */}
                                <td>
                                  <div className="historial-docente">
                                    <div className="historial-avatar">
                                      <User2 size={16} />
                                    </div>
                                    <span>{h.docente}</span>
                                  </div>
                                </td>

                                {/* SALON */}
                                <td>
                                  <div className="historial-info">
                                    <School size={15} />
                                    {h.salon} · {h.bloque}
                                  </div>
                                </td>

                                {/* MATERIA */}
                                <td>
                                  <div className="historial-info">
                                    <BookOpen size={15} />
                                    {h.materia}
                                  </div>
                                </td>

                                {/* HORA INICIO */}
                                <td>{formatearHoraLocal(h.hora_inicio)}</td>

                                {/* HORA FIN */}
                                <td>{formatearHoraLocal(h.hora_fin)}</td>

                                {/* DURACION */}
                                <td>
                                  <span className="historial-badge">
                                    <Clock3 size={14} />
                                    {h.duracion_minutos} min
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )
              })
            )}
          </div>
        </>
      )}

    </div>
  )
}