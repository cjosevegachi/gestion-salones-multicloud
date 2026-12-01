import '../styles/Docentes.css'

import { useState, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import {
  getDocentes,
  getDocentePorEmail,
  getUsuario,
  getMaterias,
  getSalonesDisponiblesCarga,
  asignarMaterias,
  asignarCargaDocente,
  asignarCargaDocentePorEmail,
  eliminarHorarioDocente,
  eliminarHorarioDocenteImportado,
} from '../api/endpoints'

import useAuthStore from '../store/authStore'

import {
  GraduationCap,
  Mail,
  Sparkles,
  X,
  Check,
  Search,
  BookOpen,
  XCircle,
  CalendarDays,
  Clock,
  DoorOpen,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Layers,
  UserPlus,
  UserX,
} from 'lucide-react'

const DIAS_OPCIONES = [
  { value: 'lunes', label: 'Lunes' },
  { value: 'martes', label: 'Martes' },
  { value: 'miercoles', label: 'Miércoles' },
  { value: 'jueves', label: 'Jueves' },
  { value: 'viernes', label: 'Viernes' },
  { value: 'sabado', label: 'Sábado' },
]

const GRUPOS_OPCIONES = Array.from({ length: 10 }, (_, idx) => {
  const num = String(idx + 1).padStart(2, '0')
  return `Grupo ${num}`
})

const HORAS_INICIO_OPCIONES = Array.from({ length: 16 }, (_, idx) => {
  const hh = 6 + idx // 06:00 a 21:00
  const valor = `${String(hh).padStart(2, '0')}:00`
  const periodo = hh >= 12 ? 'PM' : 'AM'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return {
    value: valor,
    label: `${String(h12).padStart(2, '0')}:00 ${periodo}`,
  }
})

function formatearHora12h(hora) {
  if (!hora) return ''
  const match = String(hora).trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return String(hora)
  const hh = parseInt(match[1], 10)
  const mm = match[2]
  const periodo = hh >= 12 ? 'PM' : 'AM'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${String(h12).padStart(2, '0')}:${mm} ${periodo}`
}

function calcularHoraFin(horaInicio, duracionHoras) {
  const match = String(horaInicio || '08:00').match(/^(\d{1,2}):(\d{2})/)
  const hh = match ? parseInt(match[1], 10) : 8
  const mm = match ? match[2] : '00'
  const finH = Math.min(22, hh + Number(duracionHoras || 2))
  return `${String(finH).padStart(2, '0')}:${mm}`
}

function etiquetaDia(dia) {
  const norm = String(dia || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  return DIAS_OPCIONES.find(d => d.value === norm)?.label || dia
}

function getNombreCorto(nombre, apellidos) {
  if (!nombre) return 'Docente'
  const pNombre = nombre.trim().split(' ')[0]
  let pApellido = ''
  if (apellidos) {
    pApellido = apellidos.trim().split(' ')[0]
  } else {
    const partes = nombre.trim().split(' ')
    if (partes.length >= 3) {
      pApellido = partes[2]
    } else if (partes.length === 2) {
      pApellido = partes[1]
    }
  }
  return pApellido ? `${pNombre} ${pApellido}` : pNombre
}

function getNombreCompleto(docente) {
  if (!docente) return 'Docente'
  const base = docente.nombre || docente.docente || ''
  const apellidos = docente.apellidos || ''
  return `${base} ${apellidos}`.trim() || 'Docente'
}

export default function Docentes() {
  const { usuario } = useAuthStore()
  const location = useLocation()
  const navigate = useNavigate()
  const esAdmin = usuario?.rol === 'administrador'
  const queryClient = useQueryClient()

  const [docenteActivoRef, setDocenteActivoRef] = useState(() => {
    if (location.state?.docenteId) {
      return {
        id: location.state.docenteId,
        email: location.state.docenteEmail || null,
        registrado: true,
        clave: `id:${location.state.docenteId}`,
      }
    }
    if (location.state?.docenteEmail) {
      const emailNorm = String(location.state.docenteEmail).trim().toLowerCase()
      return {
        id: null,
        email: emailNorm,
        registrado: false,
        clave: `email:${emailNorm}`,
      }
    }
    return null
  })
  const [modalCatalogoAbierto, setModalCatalogoAbierto] = useState(false)
  const [materiasElegidas, setMateriasElegidas] = useState([])
  const [modalAsignarCarga, setModalAsignarCarga] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [mensajeFeedback, setMensajeFeedback] = useState('')
  const [errorAsignacion, setErrorAsignacion] = useState('')

  // Estado del formulario de asignación completa (materia + horario + salón)
  const [modoMateria, setModoMateria] = useState('existente') // 'existente' | 'nueva'
  const [materiaIdSel, setMateriaIdSel] = useState('')
  const [nuevaCodigo, setNuevaCodigo] = useState('')
  const [nuevaNombre, setNuevaNombre] = useState('')
  const [grupoSel, setGrupoSel] = useState('Grupo 01')
  const [diaSel, setDiaSel] = useState('lunes')
  const [horaInicioSel, setHoraInicioSel] = useState('08:00')
  const [duracionHoras, setDuracionHoras] = useState(2)
  const [filtroBloque, setFiltroBloque] = useState('todos')
  const [salonIdSel, setSalonIdSel] = useState('')

  const horaFinSel = useMemo(
    () => calcularHoraFin(horaInicioSel, duracionHoras),
    [horaInicioSel, duracionHoras]
  )

  const duracionesPermitidas = useMemo(() => {
    const inicioH = parseInt(horaInicioSel.split(':')[0], 10)
    const maxHoras = Math.max(1, 22 - inicioH)
    return [1, 2, 3].filter(h => h <= maxHoras)
  }, [horaInicioSel])

  // ─── Queries ──────────────────────────────────────────────
  const { data: docentes = [], isLoading } = useQuery({
    queryKey: ['docentes'],
    queryFn: () => getDocentes().then(r => r.data),
  })

  const docenteResumenBase = useMemo(() => {
    if (!docenteActivoRef) return null
    return (
      docentes.find(d => {
        if (docenteActivoRef.id && (d.id || d.docente_id) === docenteActivoRef.id) return true
        if (
          docenteActivoRef.email &&
          String(d.email || '').toLowerCase() === String(docenteActivoRef.email).toLowerCase()
        ) {
          return true
        }
        return false
      }) || null
    )
  }, [docentes, docenteActivoRef])

  const {
    data: detalleDocente,
    isLoading: cargandoDetalle,
  } = useQuery({
    queryKey: ['docente-detalle', docenteActivoRef?.clave],
    queryFn: () => {
      if (docenteActivoRef?.id) {
        return getUsuario(docenteActivoRef.id).then(r => r.data)
      }
      return getDocentePorEmail(docenteActivoRef.email).then(r => r.data)
    },
    enabled: !!docenteActivoRef,
  })

  const { data: materias = [] } = useQuery({
    queryKey: ['materias'],
    queryFn: () => getMaterias().then(r => r.data),
    enabled: esAdmin,
  })

  const {
    data: salonesDisponibilidad = [],
    isLoading: cargandoSalonesDisp,
  } = useQuery({
    queryKey: ['salones-disponibles-docente', diaSel, horaInicioSel, horaFinSel],
    queryFn: () =>
      getSalonesDisponiblesCarga({
        dia: diaSel,
        hora_inicio: horaInicioSel,
        hora_fin: horaFinSel,
      }).then(r => r.data),
    enabled: esAdmin && modalAsignarCarga && !!diaSel && !!horaInicioSel && !!horaFinSel,
  })

  const bloquesDisponibles = useMemo(() => {
    const set = new Set()
    for (const s of salonesDisponibilidad) {
      if (s.bloque) set.add(s.bloque)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
  }, [salonesDisponibilidad])

  const salonesFiltradosPorBloque = useMemo(() => {
    const lista =
      filtroBloque === 'todos'
        ? salonesDisponibilidad
        : salonesDisponibilidad.filter(s => s.bloque === filtroBloque)
    return [...lista].sort((a, b) => {
      if (a.disponible !== b.disponible) return a.disponible ? -1 : 1
      return String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { numeric: true })
    })
  }, [salonesDisponibilidad, filtroBloque])

  const totalSalonesLibresFranja = useMemo(
    () => salonesFiltradosPorBloque.filter(s => s.disponible).length,
    [salonesFiltradosPorBloque]
  )

  // Invalidar todas las vistas del sistema impactadas al modificar carga docente
  function invalidarTodoElSistema() {
    queryClient.invalidateQueries({ queryKey: ['docentes'] })
    if (docenteActivoRef?.clave) {
      queryClient.invalidateQueries({ queryKey: ['docente-detalle', docenteActivoRef.clave] })
    }
    queryClient.invalidateQueries({ queryKey: ['materias'] })
    queryClient.invalidateQueries({ queryKey: ['salones'] })
    queryClient.invalidateQueries({ queryKey: ['salones-disponibles'] })
    queryClient.invalidateQueries({ queryKey: ['salones-disponibles-carga'] })
    queryClient.invalidateQueries({ queryKey: ['salones-disponibles-docente'] })
    queryClient.invalidateQueries({ queryKey: ['horario-general'] })
    queryClient.invalidateQueries({ queryKey: ['horario-docente-mios'] })
    queryClient.invalidateQueries({ queryKey: ['perfil-docente'] })
    queryClient.invalidateQueries({ queryKey: ['movimientosSistema'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  // ─── Mutaciones ───────────────────────────────────────────
  const guardarCatalogo = useMutation({
    mutationFn: () => asignarMaterias(docenteActivoRef.id, materiasElegidas),
    onSuccess: () => {
      invalidarTodoElSistema()
      setModalCatalogoAbierto(false)
      setMensajeFeedback('Catálogo de materias actualizado correctamente.')
    },
    onError: (err) => {
      alert(err.response?.data?.error || 'Error al asignar materias.')
    },
  })

  const guardarCarga = useMutation({
    mutationFn: (payload) => {
      if (docenteActivoRef?.id) {
        return asignarCargaDocente(docenteActivoRef.id, payload)
      }
      return asignarCargaDocentePorEmail({
        ...payload,
        docente_email: docenteActivoRef?.email,
      })
    },
    onSuccess: (res) => {
      invalidarTodoElSistema()
      setModalAsignarCarga(false)
      setErrorAsignacion('')
      setMensajeFeedback(
        res.data?.mensaje ||
          'Materia, horario y salón asignados y sincronizados en todo el sistema.'
      )
    },
    onError: (err) => {
      setErrorAsignacion(
        err.response?.data?.error || 'Error al asignar la materia y el horario.'
      )
    },
  })

  const quitarBloque = useMutation({
    mutationFn: (horarioId) => {
      if (docenteActivoRef?.id) {
        return eliminarHorarioDocente(docenteActivoRef.id, horarioId)
      }
      return eliminarHorarioDocenteImportado(horarioId)
    },
    onSuccess: (res) => {
      invalidarTodoElSistema()
      setMensajeFeedback(
        res.data?.mensaje || 'Bloque horario eliminado y salón actualizado.'
      )
    },
    onError: (err) => {
      alert(err.response?.data?.error || 'Error al eliminar el bloque horario.')
    },
  })

  // ─── Filtro de docentes ───────────────────────────────────
  const docentesFiltrados = docentes.filter(d => {
    const estadoTexto = d.registrado === false ? 'no registrado sin registro importado' : 'registrado'
    const texto = `${d.nombre || d.docente || ''} ${d.apellidos || ''} ${d.email || ''} ${(d.materias || []).join(' ')} ${estadoTexto}`.toLowerCase()
    return texto.includes(busqueda.toLowerCase())
  })

  const totalRegistrados = docentesFiltrados.filter(d => d.registrado !== false).length
  const totalSinRegistro = docentesFiltrados.filter(d => d.registrado === false).length

  // ─── Helpers UI ───────────────────────────────────────────
  const docenteModal = detalleDocente || docenteResumenBase
  const docenteModalRegistrado =
    docenteModal?.registrado !== false && Boolean(docenteModal?.id || docenteActivoRef?.id)
  const docenteModalInactivo =
    docenteModalRegistrado &&
    (docenteModal?.activo === false || docenteModal?.activo === 0)

  const materiasDetalle = useMemo(() => {
    if (Array.isArray(detalleDocente?.materias)) {
      return detalleDocente.materias
    }
    return (docenteResumenBase?.materias || []).filter(Boolean).map((nombre, idx) => ({
      id: `tmp-${idx}`,
      nombre,
      codigo: '',
      total_bloques: 0,
    }))
  }, [detalleDocente, docenteResumenBase])

  const horariosDetalle = useMemo(
    () => (Array.isArray(detalleDocente?.horarios) ? detalleDocente.horarios : []),
    [detalleDocente]
  )

  const salonesDetalle = useMemo(
    () => (Array.isArray(detalleDocente?.salones) ? detalleDocente.salones : []),
    [detalleDocente]
  )

  function abrirModalDocente(docente) {
    setMensajeFeedback('')
    setErrorAsignacion('')
    const idReal = docente.id || docente.docente_id || null
    const emailReal = String(docente.email || '').trim().toLowerCase()
    setDocenteActivoRef({
      id: idReal,
      email: emailReal,
      registrado: docente.registrado !== false && Boolean(idReal),
      clave: docente.clave || (idReal ? `id:${idReal}` : `email:${emailReal}`),
    })
  }

  function cerrarModalDocente() {
    setDocenteActivoRef(null)
    setModalAsignarCarga(false)
    setModalCatalogoAbierto(false)
    setMensajeFeedback('')
    setErrorAsignacion('')
  }

  function abrirModalAsignarCarga() {
    if (docenteModalInactivo) {
      alert('El docente está inactivo. No se le pueden asignar materias ni salones.')
      return
    }
    setErrorAsignacion('')
    setMensajeFeedback('')
    setModoMateria(materias.length > 0 ? 'existente' : 'nueva')
    setMateriaIdSel('')
    setNuevaCodigo('')
    setNuevaNombre('')
    setGrupoSel('Grupo 01')
    setDiaSel('lunes')
    setHoraInicioSel('08:00')
    setDuracionHoras(2)
    setFiltroBloque('todos')
    setSalonIdSel('')
    setModalAsignarCarga(true)
  }

  function abrirModalCatalogo() {
    if (docenteModalInactivo) {
      alert('El docente está inactivo. No se le pueden asignar materias ni salones.')
      return
    }
    const idsActuales = materiasDetalle
      .map(m => Number(m.id))
      .filter(id => !Number.isNaN(id))
    setMateriasElegidas(idsActuales)
    setModalCatalogoAbierto(true)
  }

  function toggleMateria(id) {
    setMateriasElegidas(prev =>
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    )
  }

  function handleHoraInicioChange(nuevaHora) {
    setHoraInicioSel(nuevaHora)
    const inicioH = parseInt(nuevaHora.split(':')[0], 10)
    const maxHoras = Math.max(1, 22 - inicioH)
    if (duracionHoras > maxHoras) {
      setDuracionHoras(maxHoras)
    }
    setSalonIdSel('')
  }

  function handleSubmitAsignarCarga(e) {
    e.preventDefault()
    setErrorAsignacion('')

    if (modoMateria === 'existente' && !materiaIdSel) {
      setErrorAsignacion('Selecciona una materia del catálogo o cambia a "Crear nueva materia".')
      return
    }
    if (modoMateria === 'nueva' && (!nuevaCodigo.trim() || !nuevaNombre.trim())) {
      setErrorAsignacion('Ingresa el código y el nombre de la nueva materia.')
      return
    }
    if (!salonIdSel) {
      setErrorAsignacion('Selecciona un salón disponible para esta franja horaria.')
      return
    }

    guardarCarga.mutate({
      crear_materia: modoMateria === 'nueva',
      materia_id: modoMateria === 'existente' ? Number(materiaIdSel) : undefined,
      codigo_materia: modoMateria === 'nueva' ? nuevaCodigo.trim().toUpperCase() : undefined,
      nombre_materia: modoMateria === 'nueva' ? nuevaNombre.trim() : undefined,
      grupo: grupoSel,
      dia: diaSel,
      hora_inicio: horaInicioSel,
      hora_fin: horaFinSel,
      salon_id: Number(salonIdSel),
    })
  }

  return (
    <div className="docentes-container">
      {/* HEADER */}
      <div className="docentes-header">
        <div>
          <h1 className="docentes-title">Gestión Docentes</h1>
          <p className="docentes-subtitle">
            Administra docentes, materias, salones asignados y horarios oficiales
          </p>
        </div>

        <div className="docentes-stats">
          <BookOpen className="w-5 h-5" />
          <span>
            {docentesFiltrados.length}{' '}
            {docentesFiltrados.length === 1 ? 'docente' : 'docentes'}
            {totalSinRegistro > 0 && (
              <small className="docentes-stats-detail">
                ({totalRegistrados} reg. · {totalSinRegistro} sin registro)
              </small>
            )}
          </span>
        </div>
      </div>

      {/* SEARCH */}
      <div className="search-container">
        <Search className="search-icon w-5 h-5" />
        <input
          type="text"
          placeholder="Buscar docente, correo, materia o estado..."
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          className="search-input"
        />
      </div>

      {/* GRID */}
      <div className="docentes-grid">
        {isLoading ? (
          <div className="empty-box">Cargando docentes...</div>
        ) : docentesFiltrados.length === 0 ? (
          <div className="empty-box">No se encontraron docentes.</div>
        ) : (
          docentesFiltrados.map(d => {
            const noRegistrado = d.registrado === false
            const esInactivo = !noRegistrado && (d.activo === false || d.activo === 0)
            const listaMat = (d.materias || []).filter(Boolean)
            const cardKey = d.clave || d.id || d.docente_id || d.email
            return (
              <div
                key={cardKey}
                className={`docente-card ${
                  noRegistrado
                    ? 'docente-card-sin-registro'
                    : esInactivo
                    ? 'docente-card-inactivo'
                    : ''
                }`}
                onClick={() => abrirModalDocente(d)}
              >
                <div className="docente-top">
                  <div className="docente-avatar">
                    <GraduationCap className="w-7 h-7 text-white" />
                  </div>

                  <div className="docente-info">
                    <h3 className="docente-name">
                      {noRegistrado
                        ? d.nombre
                        : getNombreCorto(d.nombre || d.docente, d.apellidos)}
                    </h3>

                    <div className="docente-email" title={d.email}>
                      <Mail className="w-4 h-4 shrink-0" />
                      <span>{d.email}</span>
                    </div>

                    <div className="docente-card-meta">
                      <span className="docente-meta-pill">
                        <BookOpen size={12} /> {listaMat.length}{' '}
                        {listaMat.length === 1 ? 'materia' : 'materias'}
                      </span>
                      <span className="docente-meta-pill">
                        <DoorOpen size={12} /> {d.total_salones || 0}{' '}
                        {(d.total_salones || 0) === 1 ? 'salón' : 'salones'}
                      </span>
                      <span className="docente-meta-pill">
                        <Clock size={12} /> {d.total_bloques || 0}{' '}
                        {(d.total_bloques || 0) === 1 ? 'clase' : 'clases'}
                      </span>
                    </div>

                    {noRegistrado && (
                      <span className="docente-status-badge sin-registro">
                        <UserX size={12} /> No registrado en el sistema
                      </span>
                    )}

                    {esInactivo && (
                      <span className="docente-status-badge inactivo">
                        Inactivo
                      </span>
                    )}
                  </div>
                </div>

                <div className="docente-tags">
                  {listaMat.length > 0 ? (
                    <>
                      {listaMat.slice(0, 3).map(m => (
                        <span key={m} className="materia-tag">
                          {m}
                        </span>
                      ))}
                      {listaMat.length > 3 && (
                        <span className="materia-tag materia-tag-more">
                          +{listaMat.length - 3} más
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="docente-empty">Sin materias asignadas</span>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* ─── MODAL FICHA COMPLETA DEL DOCENTE ────────────────── */}
      {docenteActivoRef && docenteModal && (
        <div className="modal-overlay" onClick={cerrarModalDocente}>
          <div
            className="details-modal details-modal-wide"
            onClick={e => e.stopPropagation()}
          >
            <button
              className="close-btn"
              onClick={cerrarModalDocente}
              aria-label="Cerrar ficha del docente"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Encabezado docente */}
            <div className="details-top">
              <div
                className={`details-avatar ${
                  !docenteModalRegistrado ? 'details-avatar-gray' : ''
                }`}
              >
                <GraduationCap
                  className={`w-11 h-11 ${
                    !docenteModalRegistrado ? 'text-slate-500' : 'text-green-600'
                  }`}
                />
              </div>

              <h2 className="details-name">{getNombreCompleto(docenteModal)}</h2>

              <p className="details-email">{docenteModal.email}</p>

              <div className="details-status-row">
                {!docenteModalRegistrado ? (
                  <span className="docente-status-badge sin-registro">
                    <UserX size={13} /> Importado · No registrado en el sistema
                  </span>
                ) : (
                  <span
                    className={`docente-status-badge ${
                      docenteModalInactivo ? 'inactivo' : 'activo'
                    }`}
                  >
                    {docenteModalInactivo ? 'Cuenta Inactiva' : 'Docente Activo'}
                  </span>
                )}
              </div>
            </div>

            {!docenteModalRegistrado && (
              <div className="docente-unregistered-notice">
                <AlertCircle size={16} className="shrink-0" />
                <span>
                  Este docente fue detectado a partir de la importación de carga
                  académica y aún no tiene cuenta creada. Al registrarlo en{' '}
                  <strong>Usuarios</strong> con el correo{' '}
                  <strong>{docenteModal.email}</strong>, su perfil y sus clases
                  se vincularán automáticamente.
                </span>
              </div>
            )}

            {/* Mini KPIs del docente */}
            <div className="details-kpis">
              <div className="details-kpi-box">
                <BookOpen size={18} className="text-emerald-600" />
                <div>
                  <strong>{materiasDetalle.length}</strong>
                  <span>Materias</span>
                </div>
              </div>
              <div className="details-kpi-box">
                <DoorOpen size={18} className="text-blue-600" />
                <div>
                  <strong>{salonesDetalle.length}</strong>
                  <span>Salones</span>
                </div>
              </div>
              <div className="details-kpi-box">
                <CalendarDays size={18} className="text-amber-600" />
                <div>
                  <strong>{horariosDetalle.length}</strong>
                  <span>Bloques semanales</span>
                </div>
              </div>
            </div>

            {mensajeFeedback && (
              <div className="docente-feedback-ok">
                <CheckCircle2 size={16} className="shrink-0" />
                <span>{mensajeFeedback}</span>
              </div>
            )}

            {cargandoDetalle ? (
              <div className="details-loading">
                Cargando información completa del docente...
              </div>
            ) : (
              <>
                {/* 1. Materias que brinda */}
                <div className="details-section">
                  <h3 className="details-title">
                    <BookOpen size={16} /> Materias que brinda ({materiasDetalle.length})
                  </h3>

                  <div className="materias-list-tags">
                    {materiasDetalle.length > 0 ? (
                      materiasDetalle.map(m => (
                        <span key={m.id || m.nombre} className="materia-big-tag">
                          {m.codigo ? <strong>{m.codigo}</strong> : null}
                          {m.codigo ? ' · ' : ''}
                          {m.nombre}
                          {m.total_bloques > 0 && (
                            <em className="materia-bloques-pill">
                              {m.total_bloques}{' '}
                              {m.total_bloques === 1 ? 'clase' : 'clases'}
                            </em>
                          )}
                        </span>
                      ))
                    ) : (
                      <div className="no-materias">
                        Este docente aún no tiene materias asignadas.
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Salones que ocupa */}
                <div className="details-section">
                  <h3 className="details-title">
                    <DoorOpen size={16} /> Salones asignados ({salonesDetalle.length})
                  </h3>

                  <div className="materias-list-tags">
                    {salonesDetalle.length > 0 ? (
                      salonesDetalle.map(s => (
                        <span key={s.salon_id} className="salon-chip-tag">
                          <MapPin size={13} />
                          <strong>{s.salon}</strong>
                          <span>({s.bloque || 'Bloque'})</span>
                          <em className="salon-bloques-count">
                            {s.bloques} {s.bloques === 1 ? 'bloque' : 'bloques'}
                          </em>
                        </span>
                      ))
                    ) : (
                      <div className="no-materias">
                        No tiene salones asignados actualmente.
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Horario semanal completo */}
                <div className="details-section">
                  <h3 className="details-title">
                    <CalendarDays size={16} /> Horario semanal oficial ({horariosDetalle.length})
                  </h3>

                  {horariosDetalle.length === 0 ? (
                    <div className="no-materias">
                      No tiene bloques horarios programados esta semana.
                    </div>
                  ) : (
                    <div className="docente-horarios-list">
                      {horariosDetalle.map(h => (
                        <div key={h.id} className="docente-horario-row">
                          <div className="docente-horario-main">
                            <span className="docente-dia-badge">
                              {etiquetaDia(h.dia)}
                            </span>
                            <div className="docente-horario-info">
                              <p className="docente-horario-materia">
                                {h.codigo_materia ? `${h.codigo_materia} · ` : ''}
                                {h.materia}
                                {h.grupo ? (
                                  <span className="docente-horario-grupo">
                                    {h.grupo}
                                  </span>
                                ) : null}
                              </p>
                              <p className="docente-horario-sub">
                                <Clock size={12} />{' '}
                                {formatearHora12h(h.hora_inicio)} –{' '}
                                {formatearHora12h(h.hora_fin)}
                                <span className="sep">•</span>
                                <MapPin size={12} /> Salón <strong>{h.salon}</strong> (
                                {h.bloque || 'Bloque'} · Piso {h.piso || 1})
                              </p>
                            </div>
                          </div>

                          {esAdmin && (
                            <button
                              type="button"
                              className="btn-quitar-horario"
                              disabled={quitarBloque.isPending}
                              title="Eliminar este bloque horario y actualizar el salón"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `¿Eliminar el bloque de "${h.materia}" el ${etiquetaDia(
                                      h.dia
                                    )} (${formatearHora12h(h.hora_inicio)} - ${formatearHora12h(
                                      h.hora_fin
                                    )}) en Salón ${h.salon}?`
                                  )
                                ) {
                                  quitarBloque.mutate(h.id)
                                }
                              }}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Acciones de administrador */}
            {esAdmin &&
              (docenteModalInactivo ? (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs text-center font-bold flex items-center justify-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0 text-red-500" />
                  Docente inactivo: No se le pueden asignar materias ni salones.
                </div>
              ) : (
                <div className="details-actions-row">
                  <button
                    type="button"
                    onClick={abrirModalAsignarCarga}
                    className="assign-btn"
                  >
                    <Plus className="w-4 h-4" />
                    Asignar nueva materia y horario
                  </button>
                  {docenteModalRegistrado ? (
                    <button
                      type="button"
                      onClick={abrirModalCatalogo}
                      className="secondary-btn"
                    >
                      <Sparkles className="w-4 h-4" />
                      Solo catálogo de materias
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/usuarios')}
                      className="secondary-btn secondary-btn-gray"
                    >
                      <UserPlus className="w-4 h-4" />
                      Registrar en Usuarios
                    </button>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ─── MODAL ASIGNAR NUEVA MATERIA + HORARIO + SALÓN ───── */}
      {modalAsignarCarga && docenteModal && (
        <div
          className="modal-overlay modal-overlay-top"
          onClick={() => setModalAsignarCarga(false)}
        >
          <div
            className="modal-container modal-container-wide"
            onClick={e => e.stopPropagation()}
          >
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h3 className="modal-title">
                    Asignar materia, horario y salón
                  </h3>
                  <p className="modal-subtitle">
                    Docente: <strong>{getNombreCompleto(docenteModal)}</strong> (
                    {docenteModal.email})
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setModalAsignarCarga(false)}
                  className="close-btn close-btn-static"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="assign-sync-note">
                <Layers size={15} className="shrink-0" />
                <span>
                  Al guardar se registrará automáticamente en <strong>Materias</strong>,{' '}
                  <strong>Docentes</strong>, <strong>Horario General</strong>, el{' '}
                  <strong>Panel del Docente</strong> y el salón pasará a{' '}
                  <strong>Ocupado</strong> en <strong>Gestión de Salones</strong>.
                </span>
              </div>

              {errorAsignacion && (
                <div className="docente-feedback-error">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{errorAsignacion}</span>
                </div>
              )}

              <form onSubmit={handleSubmitAsignarCarga} className="carga-form">
                {/* Selector de modo de materia */}
                <div className="modo-tabs">
                  <button
                    type="button"
                    className={`modo-tab ${modoMateria === 'existente' ? 'active' : ''}`}
                    onClick={() => setModoMateria('existente')}
                  >
                    Materia existente ({materias.length})
                  </button>
                  <button
                    type="button"
                    className={`modo-tab ${modoMateria === 'nueva' ? 'active' : ''}`}
                    onClick={() => setModoMateria('nueva')}
                  >
                    + Crear nueva materia
                  </button>
                </div>

                {modoMateria === 'existente' ? (
                  <div className="carga-grid-2">
                    <div className="carga-field carga-span-full">
                      <label>Materia del catálogo</label>
                      <select
                        value={materiaIdSel}
                        onChange={e => {
                          const val = e.target.value
                          setMateriaIdSel(val)
                          const mat = materias.find(m => String(m.id) === val)
                          if (mat?.grupo && GRUPOS_OPCIONES.includes(mat.grupo)) {
                            setGrupoSel(mat.grupo)
                          }
                        }}
                        required
                      >
                        <option value="">Selecciona una materia...</option>
                        {materias.map(m => (
                          <option key={m.id} value={m.id}>
                            {m.codigo ? `${m.codigo} · ` : ''}
                            {m.nombre}
                            {m.grupo ? ` (${m.grupo})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="carga-grid-2">
                    <div className="carga-field">
                      <label>Código de materia</label>
                      <input
                        type="text"
                        placeholder="Ej. SIS501"
                        value={nuevaCodigo}
                        onChange={e => setNuevaCodigo(e.target.value)}
                        required
                      />
                    </div>
                    <div className="carga-field">
                      <label>Nombre de la materia</label>
                      <input
                        type="text"
                        placeholder="Ej. Inteligencia Artificial"
                        value={nuevaNombre}
                        onChange={e => setNuevaNombre(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}

                {/* Grupo + Día + Horario 12h AM/PM */}
                <div className="carga-grid-2">
                  <div className="carga-field">
                    <label>Grupo</label>
                    <select
                      value={grupoSel}
                      onChange={e => setGrupoSel(e.target.value)}
                    >
                      {GRUPOS_OPCIONES.map(g => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="carga-field">
                    <label>Día de la semana</label>
                    <select
                      value={diaSel}
                      onChange={e => {
                        setDiaSel(e.target.value)
                        setSalonIdSel('')
                      }}
                    >
                      {DIAS_OPCIONES.map(d => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="carga-field">
                    <label>Hora de inicio (AM/PM)</label>
                    <select
                      value={horaInicioSel}
                      onChange={e => handleHoraInicioChange(e.target.value)}
                    >
                      {HORAS_INICIO_OPCIONES.map(h => (
                        <option key={h.value} value={h.value}>
                          {h.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="carga-field">
                    <label>Duración del bloque</label>
                    <select
                      value={duracionHoras}
                      onChange={e => {
                        setDuracionHoras(Number(e.target.value))
                        setSalonIdSel('')
                      }}
                    >
                      {duracionesPermitidas.map(h => (
                        <option key={h} value={h}>
                          {h} {h === 1 ? 'hora' : 'horas'} (hasta{' '}
                          {formatearHora12h(calcularHoraFin(horaInicioSel, h))})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Franja resultante */}
                <div className="franja-preview">
                  <Clock size={14} />
                  <span>
                    Franja seleccionada: <strong>{etiquetaDia(diaSel)}</strong> de{' '}
                    <strong>
                      {formatearHora12h(horaInicioSel)} a {formatearHora12h(horaFinSel)}
                    </strong>
                  </span>
                </div>

                {/* Filtro por bloque + Salón con disponibilidad real */}
                <div className="carga-grid-2">
                  <div className="carga-field">
                    <label>Filtrar por bloque</label>
                    <select
                      value={filtroBloque}
                      onChange={e => {
                        setFiltroBloque(e.target.value)
                        setSalonIdSel('')
                      }}
                    >
                      <option value="todos">Todos los bloques</option>
                      {bloquesDisponibles.map(b => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="carga-field">
                    <label>
                      Salón a ocupar{' '}
                      <span className="disp-badge">
                        {cargandoSalonesDisp
                          ? 'Verificando...'
                          : `${totalSalonesLibresFranja} disponibles`}
                      </span>
                    </label>
                    <select
                      value={salonIdSel}
                      onChange={e => setSalonIdSel(e.target.value)}
                      required
                    >
                      <option value="">
                        {cargandoSalonesDisp
                          ? 'Consultando disponibilidad...'
                          : 'Selecciona un salón disponible...'}
                      </option>
                      {salonesFiltradosPorBloque.map(s => (
                        <option
                          key={s.id}
                          value={s.id}
                          disabled={!s.disponible}
                        >
                          {s.disponible ? '✅ ' : '⛔ '}
                          {s.nombre} — {s.bloque || 'Bloque'} (Cap. {s.capacidad || 0}) ·{' '}
                          {s.disponible
                            ? 'Disponible'
                            : s.estado_detalle || 'Ocupado en esta franja'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    onClick={() => setModalAsignarCarga(false)}
                    className="cancel-btn"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardarCarga.isPending}
                    className="save-btn"
                  >
                    {guardarCarga.isPending
                      ? 'Guardando y sincronizando...'
                      : 'Guardar asignación completa'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL CATÁLOGO RÁPIDO DE MATERIAS ───────────────── */}
      {modalCatalogoAbierto && docenteModal && (
        <div
          className="modal-overlay modal-overlay-top"
          onClick={() => setModalCatalogoAbierto(false)}
        >
          <div
            className="modal-container"
            onClick={e => e.stopPropagation()}
          >
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h3 className="modal-title">Catálogo de materias</h3>
                  <p className="modal-subtitle">
                    {getNombreCompleto(docenteModal)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setModalCatalogoAbierto(false)}
                  className="close-btn close-btn-static"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="materias-list">
                {materias.map(m => {
                  const active = materiasElegidas.includes(m.id)
                  return (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => toggleMateria(m.id)}
                      className={`materia-item ${active ? 'active' : ''}`}
                    >
                      <div className="text-left">
                        <p className="materia-name">{m.nombre}</p>
                        <p className="materia-code">
                          {m.codigo}
                          {m.grupo ? ` · ${m.grupo}` : ''}
                        </p>
                      </div>

                      <div className={`check-box ${active ? 'checked' : ''}`}>
                        <Check className="w-4 h-4" />
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setModalCatalogoAbierto(false)}
                  className="cancel-btn"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => guardarCatalogo.mutate()}
                  disabled={guardarCatalogo.isPending}
                  className="save-btn"
                >
                  {guardarCatalogo.isPending
                    ? 'Guardando...'
                    : 'Guardar catálogo'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
