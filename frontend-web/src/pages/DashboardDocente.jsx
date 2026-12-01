import { useState, useEffect, useMemo, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CalendarDays,
  Clock,
  ClipboardList,
  CheckCircle2,
  BookOpen,
  PlusCircle,
  School,
  X,
  AlertCircle,
  MapPin,
  Check,
  Send,
  DoorOpen,
  KeyRound,
} from 'lucide-react'

import {
  getSolicitudes,
  getDisponibilidadSolicitud,
  getSolicitudesApertura,
  solicitarAperturaSalon,
  getHorariosFijosMios,
  getUsuario,
  crearSolicitud,
  finalizarSolicitud,
} from '../api/endpoints'

import '../styles/dashboard.css'

const DIAS_SEMANA_ORDEN = [
  { key: 'lunes',     label: 'Lunes' },
  { key: 'martes',    label: 'Martes' },
  { key: 'miercoles', label: 'Miércoles' },
  { key: 'jueves',    label: 'Jueves' },
  { key: 'viernes',   label: 'Viernes' },
  { key: 'sabado',    label: 'Sábado' },
]

function normalizarDia(dia) {
  return String(dia || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function etiquetaDia(diaKey) {
  const norm = normalizarDia(diaKey)
  if (norm === 'domingo') return 'Domingo'
  return DIAS_SEMANA_ORDEN.find(d => d.key === norm)?.label || diaKey
}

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

function formatearRango12h(inicio, fin) {
  return `${formatearHora12h(inicio)} - ${formatearHora12h(fin)}`
}

const HORAS_INICIO_SOLICITUD = Array.from({ length: 16 }, (_, idx) => {
  const hh = 6 + idx // 06:00 a 21:00
  const value = `${String(hh).padStart(2, '0')}:00`
  const periodo = hh >= 12 ? 'PM' : 'AM'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return {
    value,
    label: `${String(h12).padStart(2, '0')}:00 ${periodo}`,
  }
})

function calcularHoraFinSolicitud(horaInicio, duracionHoras) {
  const match = String(horaInicio || '08:00').match(/^(\d{1,2}):(\d{2})/)
  const hh = match ? parseInt(match[1], 10) : 8
  const mm = match ? match[2] : '00'
  const finH = Math.min(22, hh + Number(duracionHoras || 2))
  return `${String(finH).padStart(2, '0')}:${mm}`
}

function horaAMinutos(hora) {
  const match = String(hora || '').trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return -1
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10)
}

export default function DashboardDocente({ usuario }) {
  const queryClient = useQueryClient()
  const seccionHorarioRef = useRef(null)

  // Reloj en tiempo real
  const [fechaHora, setFechaHora] = useState(new Date())
  const [vistaHorario, setVistaHorario] = useState('hoy') // 'hoy' | 'semanal'
  const [modalSolicitud, setModalSolicitud] = useState(false)
  const [materiaSeleccionada, setMateriaSeleccionada] = useState('')
  const [diaSolicitud, setDiaSolicitud] = useState(() => {
    const dias = ['lunes', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
    return dias[new Date().getDay()] || 'lunes'
  })
  const [horaInicioSolicitud, setHoraInicioSolicitud] = useState('08:00')
  const [duracionSolicitud, setDuracionSolicitud] = useState(2)
  const [salonSeleccionado, setSalonSeleccionado] = useState('')
  const [mensajeExito, setMensajeExito] = useState('')
  const [mensajeError, setMensajeError] = useState('')
  const [avisoApertura, setAvisoApertura] = useState({ tipo: '', texto: '' })
  const [solicitandoHorarioId, setSolicitandoHorarioId] = useState(null)

  const horaFinSolicitud = useMemo(
    () => calcularHoraFinSolicitud(horaInicioSolicitud, duracionSolicitud),
    [horaInicioSolicitud, duracionSolicitud]
  )

  const duracionesPermitidas = useMemo(() => {
    const inicioH = parseInt(horaInicioSolicitud.split(':')[0], 10)
    const maxHoras = Math.max(1, 22 - inicioH)
    return [1, 2, 3].filter(h => h <= maxHoras)
  }, [horaInicioSolicitud])

  useEffect(() => {
    const intervalo = setInterval(() => {
      setFechaHora(new Date())
    }, 1000)
    return () => clearInterval(intervalo)
  }, [])

  const diasSemana = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
  const diaHoy = diasSemana[fechaHora.getDay()]

  const fechaFormateada = fechaHora.toLocaleDateString('es-CO', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const horaFormateada = fechaHora.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })

  // ─── Queries ───────────────────────────────────────────────
  const { data: solicitudes = [], isLoading: cargandoSolicitudes } = useQuery({
    queryKey: ['solicitudes-docente'],
    queryFn: () => getSolicitudes().then(r => r.data),
    refetchInterval: 10000,
  })

  const { data: horario = [], isLoading: cargandoHorario } = useQuery({
    queryKey: ['horario-docente-mios'],
    queryFn: () => getHorariosFijosMios().then(r => r.data),
    refetchInterval: 15000,
  })

  const { data: perfilDocente } = useQuery({
    queryKey: ['perfil-docente', usuario?.id],
    queryFn: () => getUsuario(usuario?.id).then(r => r.data),
    enabled: !!usuario?.id,
    refetchInterval: 15000,
  })

  const {
    data: disponibilidadSolicitud,
    isFetching: validandoDisponibilidad,
    isError: errorDisponibilidad,
  } = useQuery({
    queryKey: [
      'disponibilidad-solicitud',
      diaSolicitud,
      horaInicioSolicitud,
      horaFinSolicitud,
      salonSeleccionado,
    ],
    queryFn: () =>
      getDisponibilidadSolicitud({
        dia: diaSolicitud,
        hora_inicio: horaInicioSolicitud,
        hora_fin: horaFinSolicitud,
        salon_id: salonSeleccionado || undefined,
      }).then(r => r.data),
    enabled:
      modalSolicitud &&
      !mensajeExito &&
      !!diaSolicitud &&
      !!horaInicioSolicitud &&
      !!horaFinSolicitud,
  })

  const { data: aperturasHoy = [] } = useQuery({
    queryKey: ['aperturas-docente'],
    queryFn: () => getSolicitudesApertura().then(r => r.data),
    refetchInterval: 5000,
  })

  const mutationApertura = useMutation({
    mutationFn: ({ horario_fijo_id, salon_id, materia_id }) =>
      solicitarAperturaSalon({ horario_fijo_id, salon_id, materia_id }),
    onMutate: (vars) => {
      setSolicitandoHorarioId(vars._clave || vars.horario_fijo_id || vars.salon_id)
      setAvisoApertura({ tipo: '', texto: '' })
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['aperturas-docente'] })
      queryClient.invalidateQueries({ queryKey: ['mi-historial-docente'] })
      setAvisoApertura({
        tipo: 'ok',
        texto:
          res.data?.mensaje ||
          'Solicitud de apertura enviada al monitor.',
      })
    },
    onError: (err) => {
      setAvisoApertura({
        tipo: 'error',
        texto:
          err.response?.data?.error ||
          'No se pudo enviar la solicitud de apertura.',
      })
    },
    onSettled: () => {
      setSolicitandoHorarioId(null)
    },
  })

  const obtenerEstadoAperturaClase = (clase) => {
    if (clase.origen !== 'solicitud') {
      const hfId = clase.horario_fijo_id ?? clase.id
      const porHorario = aperturasHoy.find(
        (a) => a.horario_fijo_id && Number(a.horario_fijo_id) === Number(hfId)
      )
      if (porHorario) return porHorario
    }
    return aperturasHoy.find(
      (a) =>
        Number(a.salon_id) === Number(clase.salon_id) &&
        (a.estado === 'pendiente' || a.estado === 'en_camino' || a.estado === 'abierto')
    )
  }

  // ─── Mutaciones ────────────────────────────────────────────
  const mutationSolicitud = useMutation({
    mutationFn: crearSolicitud,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['solicitudes-docente'] })
      queryClient.invalidateQueries({ queryKey: ['disponibilidad-solicitud'] })
      queryClient.invalidateQueries({ queryKey: ['mi-historial-docente'] })
      setMensajeExito(
        res.data?.mensaje ||
          '¡Solicitud enviada exitosamente! Espera la aprobación del administrador.'
      )
      setMateriaSeleccionada('')
      setSalonSeleccionado('')
      setTimeout(() => {
        setModalSolicitud(false)
        setMensajeExito('')
      }, 2000)
    },
    onError: (err) => {
      setMensajeError(err.response?.data?.error || 'Error al enviar la solicitud.')
    },
  })

  const mutationLiberar = useMutation({
    mutationFn: finalizarSolicitud,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['solicitudes-docente'] })
      queryClient.invalidateQueries({ queryKey: ['horario-docente-mios'] })
      queryClient.invalidateQueries({ queryKey: ['disponibilidad-solicitud'] })
      queryClient.invalidateQueries({ queryKey: ['salones-en-uso-ahora'] })
      queryClient.invalidateQueries({ queryKey: ['salones'] })
      queryClient.invalidateQueries({ queryKey: ['mi-historial-docente'] })
    },
  })

  // ─── Cálculos y Métricas Reales ────────────────────────────
  const solicitudesPendientes = useMemo(
    () => solicitudes.filter(s => s.estado === 'pendiente'),
    [solicitudes]
  )
  const solicitudesAprobadas = useMemo(
    () => solicitudes.filter(s => s.estado === 'aprobada'),
    [solicitudes]
  )

  // Salones aprobados activos distintos (combinando horarios_fijos activos + solicitudes aprobadas)
  const salonesAprobadosActivos = useMemo(() => {
    const mapa = new Map()

    for (const h of horario) {
      const nombre = String(h.salon || '').trim()
      const clave = nombre.toUpperCase() || (h.salon_id ? `id:${h.salon_id}` : '')
      if (!clave) continue
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          salon: nombre || `Salón ${h.salon_id}`,
          bloque: h.bloque || '',
        })
      }
    }

    for (const s of solicitudesAprobadas) {
      const nombre = String(s.salon || '').trim()
      const clave = nombre.toUpperCase() || (s.salon_id ? `id:${s.salon_id}` : '')
      if (!clave) continue
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          salon: nombre || `Salón ${s.salon_id}`,
          bloque: s.bloque || '',
        })
      }
    }

    return Array.from(mapa.values())
  }, [horario, solicitudesAprobadas])

  // Materias distintas reales (combinando horarios_fijos activos + perfilDocente.materias)
  const materiasAsignadas = useMemo(() => {
    const mapa = new Map()

    for (const h of horario) {
      const clave =
        String(h.codigo_materia || '').trim().toLowerCase() ||
        (h.materia_id ? `id:${h.materia_id}` : '') ||
        String(h.materia || '').trim().toLowerCase()
      if (!clave) continue
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          id: h.materia_id || h.id,
          codigo: h.codigo_materia || '',
          nombre: h.materia || 'Sin materia',
        })
      }
    }

    for (const m of perfilDocente?.materias || []) {
      const clave =
        String(m.codigo || '').trim().toLowerCase() ||
        (m.id ? `id:${m.id}` : '') ||
        String(m.nombre || m || '').trim().toLowerCase()
      if (!clave) continue
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          id: m.id || m,
          codigo: m.codigo || '',
          nombre: m.nombre || String(m),
        })
      }
    }

    return Array.from(mapa.values())
  }, [horario, perfilDocente])

  // Clases totales de hoy
  const clasesDeHoyTotal = useMemo(
    () => horario.filter(h => normalizarDia(h.dia) === diaHoy),
    [horario, diaHoy]
  )

  // Solo las clases pendientes o en curso para el resto del día (oculta las que ya finalizaron)
  const ahoraMin = fechaHora.getHours() * 60 + fechaHora.getMinutes()
  const clasesDeHoy = useMemo(
    () => clasesDeHoyTotal.filter(c => horaAMinutos(c.hora_fin) > ahoraMin),
    [clasesDeHoyTotal, ahoraMin]
  )

  // Agrupación semanal Lunes a Sábado
  const cargaSemanalPorDia = useMemo(() => {
    return DIAS_SEMANA_ORDEN.map(d => ({
      ...d,
      esHoy: d.key === diaHoy,
      clases: horario.filter(h => normalizarDia(h.dia) === d.key),
    })).filter(d => d.clases.length > 0)
  }, [horario, diaHoy])

  // Próxima clase pendiente o en curso de hoy
  const proximaClase = clasesDeHoy[0] || null

  const esClaseEnCurso = (clase) => {
    if (!clase) return false
    const ini = horaAMinutos(clase.hora_inicio)
    const fin = horaAMinutos(clase.hora_fin)
    return ini !== -1 && fin !== -1 && ahoraMin >= ini && ahoraMin < fin
  }

  const proximaEnCurso = esClaseEnCurso(proximaClase)

  const abrirCargaSemanal = () => {
    setVistaHorario('semanal')
    seccionHorarioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const salonesEvaluadosOrdenados = useMemo(() => {
    const lista = disponibilidadSolicitud?.salones || []
    return [...lista].sort((a, b) => {
      if (a.disponible_franja !== b.disponible_franja) {
        return a.disponible_franja ? -1 : 1
      }
      return String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', {
        numeric: true,
      })
    })
  }, [disponibilidadSolicitud])

  const totalSalonesLibresEnFranja = useMemo(
    () => salonesEvaluadosOrdenados.filter(s => s.disponible_franja).length,
    [salonesEvaluadosOrdenados]
  )

  const puedeEnviarSolicitud = Boolean(
    materiaSeleccionada &&
      salonSeleccionado &&
      diaSolicitud &&
      horaInicioSolicitud &&
      horaFinSolicitud &&
      !validandoDisponibilidad &&
      !errorDisponibilidad &&
      disponibilidadSolicitud?.puede_solicitar === true &&
      !mutationSolicitud.isPending
  )

  const handleHoraInicioSolicitudChange = (nuevaHora) => {
    setHoraInicioSolicitud(nuevaHora)
    const inicioH = parseInt(nuevaHora.split(':')[0], 10)
    const maxHoras = Math.max(1, 22 - inicioH)
    if (duracionSolicitud > maxHoras) {
      setDuracionSolicitud(maxHoras)
    }
    setMensajeError('')
  }

  const handleEnviarSolicitud = (e) => {
    e.preventDefault()
    setMensajeError('')
    if (!materiaSeleccionada || !salonSeleccionado || !diaSolicitud || !horaInicioSolicitud || !horaFinSolicitud) {
      setMensajeError('Completa materia, día, horario y salón antes de continuar.')
      return
    }
    if (!puedeEnviarSolicitud) {
      setMensajeError(
        disponibilidadSolicitud?.motivo_docente ||
          disponibilidadSolicitud?.motivo_salon ||
          'El salón o el horario seleccionado no está disponible.'
      )
      return
    }
    mutationSolicitud.mutate({
      materia_id: Number(materiaSeleccionada),
      salon_id: Number(salonSeleccionado),
      dia: diaSolicitud,
      hora_inicio: horaInicioSolicitud,
      hora_fin: horaFinSolicitud,
    })
  }

  return (
    <div className="dashboard-container dashboard-docente-layout">
      {/* ─── Encabezado + KPIs estáticos al hacer scroll ──────── */}
      <div className="docente-top-sticky">
        {/* ─── Header ────────────────────────────────────────── */}
        <div className="dashboard-header flex-wrap gap-4">
          <div>
            <h1 className="dashboard-title flex items-center gap-2">
              <span>👋 Bienvenido, Prof. {usuario?.nombre}</span>
            </h1>
            <p className="text-gray-500 text-sm mt-1">
              Panel de control docente • Horarios y gestión de salones
            </p>
          </div>

          <div className="dashboard-header-right">
            <span className="dashboard-date capitalize">
              {fechaFormateada} • {horaFormateada}
            </span>
            <span className="dashboard-role bg-emerald-100 text-emerald-800">
              Docente
            </span>
            <button
              onClick={() => {
                if (usuario?.activo === false || perfilDocente?.activo === false) {
                  alert('Tu cuenta de docente está inactiva y no puedes solicitar salones.')
                  return
                }
                setMensajeError('')
                setMensajeExito('')
                setModalSolicitud(true)
              }}
              disabled={usuario?.activo === false || perfilDocente?.activo === false}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm shadow-sm transition hover:shadow disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <PlusCircle size={18} />
              Solicitar Salón
            </button>
          </div>
        </div>

        {(usuario?.activo === false || perfilDocente?.activo === false) && (
          <div className="mb-4 p-4 bg-red-50 border-2 border-red-200 rounded-2xl flex items-center gap-3 text-red-700">
            <AlertCircle className="w-6 h-6 shrink-0 text-red-600" />
            <div>
              <p className="font-bold text-sm sm:text-base">Tu cuenta se encuentra inactiva</p>
              <p className="text-xs sm:text-sm text-red-600 mt-0.5">
                No se te pueden asignar materias ni salones en el sistema hasta que un administrador reactive tu usuario.
              </p>
            </div>
          </div>
        )}

        {/* ─── Tarjetas de Resumen (KPIs Docente) ──────────────── */}
        <div className="dashboard-grid docente-kpi-grid">
        {/* Tarjeta 1: Clase en curso / Próxima clase */}
        <div
          className={`dashboard-card border-l-4 ${
            proximaEnCurso
              ? 'border-l-emerald-600 bg-emerald-50/30'
              : 'border-l-emerald-500'
          }`}
        >
          <div className="dashboard-card-body">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="dashboard-card-title">
                    {proximaEnCurso ? 'Clase en Curso' : 'Próxima Clase Hoy'}
                  </p>
                  {proximaEnCurso && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wide">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      En curso
                    </span>
                  )}
                  {proximaClase?.origen === 'solicitud' && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold">
                      Solicitud aprobada
                    </span>
                  )}
                </div>
                {proximaClase ? (
                  <>
                    <h3 className="text-lg font-bold text-gray-800 mt-2 truncate max-w-[200px]">
                      {proximaClase.materia}
                    </h3>
                    <p className="text-xs text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                      <DoorOpen size={14} /> Salón {proximaClase.salon} ({proximaClase.bloque || 'Bloque'})
                    </p>
                    <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                      <Clock size={13} />{' '}
                      {proximaEnCurso
                        ? `En curso hasta ${formatearHora12h(proximaClase.hora_fin)}`
                        : formatearRango12h(proximaClase.hora_inicio, proximaClase.hora_fin)}
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="text-base font-semibold text-gray-700 mt-3">
                      Sin clases hoy
                    </h3>
                    <p className="text-xs text-gray-400 mt-1">
                      No tienes horario programado para hoy {etiquetaDia(diaHoy)}.
                    </p>
                  </>
                )}
              </div>
              <div className="dashboard-card-icon bg-emerald-50 text-emerald-600">
                <CalendarDays size={22} />
              </div>
            </div>
          </div>
        </div>

        {/* Tarjeta 2: Solicitudes pendientes */}
        <div className="dashboard-card border-l-4 border-l-amber-500">
          <div className="dashboard-card-body">
            <div className="flex items-start justify-between">
              <div>
                <p className="dashboard-card-title">Mis Solicitudes Pendientes</p>
                <h2 className="dashboard-card-value text-amber-600">
                  {solicitudesPendientes.length}
                </h2>
                <p className="dashboard-card-description">
                  En espera de aprobación
                </p>
              </div>
              <div className="dashboard-card-icon bg-amber-50 text-amber-600">
                <ClipboardList size={22} />
              </div>
            </div>
          </div>
        </div>

        {/* Tarjeta 3: Salones aprobados activos (horarios fijos + solicitudes aprobadas) */}
        <div
          className="dashboard-card dashboard-card-clickable border-l-4 border-l-green-500"
          onClick={abrirCargaSemanal}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              abrirCargaSemanal()
            }
          }}
          title="Ver tus salones asignados en la carga semanal"
        >
          <div className="dashboard-card-body">
            <div className="flex items-start justify-between">
              <div>
                <p className="dashboard-card-title">Salones Aprobados Activos</p>
                <h2 className="dashboard-card-value text-green-600">
                  {salonesAprobadosActivos.length}
                </h2>
                <p className="dashboard-card-description">
                  {salonesAprobadosActivos.length > 0
                    ? `${salonesAprobadosActivos
                        .slice(0, 3)
                        .map(s => s.salon)
                        .join(', ')}${
                        salonesAprobadosActivos.length > 3
                          ? ` +${salonesAprobadosActivos.length - 3} más`
                          : ''
                      }`
                    : 'Listos para usar o en curso'}
                </p>
              </div>
              <div className="dashboard-card-icon bg-green-50 text-green-600">
                <CheckCircle2 size={22} />
              </div>
            </div>
          </div>
        </div>

        {/* Tarjeta 4: Materias asignadas (clic abre Mi Carga Académica Semanal) */}
        <div
          className="dashboard-card dashboard-card-clickable border-l-4 border-l-blue-500"
          onClick={abrirCargaSemanal}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              abrirCargaSemanal()
            }
          }}
          title="Ver toda tu carga académica semanal (Lunes a Sábado)"
        >
          <div className="dashboard-card-body">
            <div className="flex items-start justify-between">
              <div>
                <p className="dashboard-card-title">Materias Asignadas</p>
                <h2 className="dashboard-card-value text-blue-600">
                  {materiasAsignadas.length}
                </h2>
                <p className="dashboard-card-description">
                  {horario.length > 0
                    ? `${horario.length} ${horario.length === 1 ? 'bloque semanal' : 'bloques semanales'} • Ver carga`
                    : 'En tu carga académica'}
                </p>
              </div>
              <div className="dashboard-card-icon bg-blue-50 text-blue-600">
                <BookOpen size={22} />
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* ─── Contenido Principal en 2 Columnas (con scroll independiente) ── */}
      <div
        ref={seccionHorarioRef}
        className="docente-bottom-panels grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8"
      >

        {/* Columna Izquierda: Horario de Hoy / Mi Carga Académica Semanal (7 Cols) */}
        <div className="lg:col-span-7 docente-panel-col">
          <div className="dashboard-box docente-panel-box">
            <div className="dashboard-box-header flex-wrap gap-3 shrink-0">
              <div className="dashboard-box-title">
                <div className="w-3 h-3 rounded-full bg-emerald-500"></div>
                <h3 className="text-xl">
                  {vistaHorario === 'hoy'
                    ? `Mi Horario de Hoy (${etiquetaDia(diaHoy).toUpperCase()})`
                    : 'Mi Carga Académica Semanal'}
                </h3>
              </div>

              <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setVistaHorario('hoy')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    vistaHorario === 'hoy'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Hoy ({clasesDeHoy.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVistaHorario('semanal')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    vistaHorario === 'semanal'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Carga Semanal ({horario.length})
                </button>
              </div>
            </div>

            <div className="p-6 docente-panel-scroll">
              {avisoApertura.texto && (
                <div
                  className={`mb-4 p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                    avisoApertura.tipo === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {avisoApertura.tipo === 'ok' ? (
                      <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
                    ) : (
                      <AlertCircle size={15} className="shrink-0 text-red-600" />
                    )}
                    {avisoApertura.texto}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAvisoApertura({ tipo: '', texto: '' })}
                    className="opacity-70 hover:opacity-100"
                    aria-label="Cerrar aviso"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {cargandoHorario ? (
                <div className="py-12 text-center text-gray-400 text-sm">Cargando horario...</div>
              ) : vistaHorario === 'hoy' ? (
                clasesDeHoy.length === 0 ? (
                  <div className="py-10 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3 text-gray-400">
                      <CalendarDays size={28} />
                    </div>
                    <h4 className="text-base font-semibold text-gray-800">
                      {clasesDeHoyTotal.length > 0
                        ? '¡Jornada de hoy completada!'
                        : '¡Día libre de clases!'}
                    </h4>
                    <p className="text-sm text-gray-500 mt-1 max-w-sm mx-auto">
                      {clasesDeHoyTotal.length > 0
                        ? `Ya finalizaron todas tus clases programadas para hoy (${etiquetaDia(diaHoy)}). Puedes consultar tu semana completa en "Carga Semanal".`
                        : `No tienes asignaciones fijas para hoy (${etiquetaDia(diaHoy)}). Si necesitas un espacio, puedes solicitarlo con el botón superior.`}
                    </p>

                    {/* Vista previa del horario semanal si no hay clases hoy */}
                    {horario.length > 0 && (
                      <div className="mt-6 text-left border-t border-gray-100 pt-4">
                        <div className="flex items-center justify-between mb-3">
                          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                            Tus clases en otros días de la semana:
                          </p>
                          <button
                            type="button"
                            onClick={() => setVistaHorario('semanal')}
                            className="text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            Ver semana completa →
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {horario.slice(0, 4).map((c) => (
                            <div
                              key={c.clave || `${c.origen || 'hf'}-${c.id}`}
                              className="p-3 bg-gray-50 rounded-xl border border-gray-100 text-xs"
                            >
                              <span className="font-bold text-emerald-700">{etiquetaDia(c.dia)}: </span>
                              <span className="font-medium text-gray-800">
                                {c.codigo_materia ? `${c.codigo_materia} · ` : ''}{c.materia}
                              </span>
                              {c.origen === 'solicitud' && (
                                <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold">
                                  Solicitud aprobada
                                </span>
                              )}
                              <p className="text-gray-500 mt-0.5">
                                {formatearRango12h(c.hora_inicio, c.hora_fin)} • Salón {c.salon}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {clasesDeHoy.map((c) => {
                      const itemKey = c.clave || `${c.origen || 'hf'}-${c.id}`
                      const esSolicitudAprobada = c.origen === 'solicitud'
                      const aperturaClase = obtenerEstadoAperturaClase(c)
                      const enCurso = esClaseEnCurso(c)
                      const enviandoEsta =
                        mutationApertura.isPending &&
                        solicitandoHorarioId === itemKey
                      const cuentaInactiva =
                        usuario?.activo === false || perfilDocente?.activo === false

                      return (
                        <div
                          key={itemKey}
                          className={`p-4 rounded-2xl border transition flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap ${
                            enCurso
                              ? 'border-emerald-400 bg-emerald-50/45 ring-1 ring-emerald-200 shadow-sm'
                              : esSolicitudAprobada
                              ? 'border-blue-200 bg-blue-50/25 hover:border-blue-300 hover:shadow-sm'
                              : 'border-gray-100 bg-white hover:border-emerald-200 hover:shadow-sm'
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div
                              className={`min-w-[78px] px-2.5 py-2 rounded-xl flex flex-col items-center justify-center font-bold text-[11px] shrink-0 ${
                                enCurso
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : esSolicitudAprobada
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              <Clock size={15} className="mb-0.5" />
                              <span>{formatearHora12h(c.hora_inicio)}</span>
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-base font-bold text-gray-900">
                                  {c.codigo_materia ? `${c.codigo_materia} · ` : ''}{c.materia}
                                </h4>
                                {enCurso && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold whitespace-nowrap shadow-sm">
                                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                    En curso · hasta {formatearHora12h(c.hora_fin)}
                                  </span>
                                )}
                                {esSolicitudAprobada && (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold whitespace-nowrap">
                                    Solicitud aprobada
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                                <MapPin size={13} className="text-emerald-600" />
                                <span>Salón <strong>{c.salon}</strong></span>
                                <span>•</span>
                                <span>{c.bloque || 'Bloque Principal'}</span>
                                {c.grupo && <span>• Grupo {c.grupo}</span>}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0 flex-wrap justify-end">
                            {aperturaClase?.estado === 'pendiente' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold whitespace-nowrap">
                                <KeyRound size={13} />
                                Apertura solicitada
                              </span>
                            ) : aperturaClase?.estado === 'en_camino' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold whitespace-nowrap">
                                <DoorOpen size={13} />
                                Monitor en camino
                              </span>
                            ) : aperturaClase?.estado === 'abierto' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold whitespace-nowrap">
                                <CheckCircle2 size={13} />
                                Salón abierto
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={cuentaInactiva || enviandoEsta || !c.salon_id}
                                onClick={() =>
                                  mutationApertura.mutate({
                                    _clave: itemKey,
                                    horario_fijo_id: esSolicitudAprobada
                                      ? null
                                      : (c.horario_fijo_id ?? c.id),
                                    salon_id: c.salon_id,
                                    materia_id: c.materia_id || null,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                                title={`Avisar al monitor para abrir el Salón ${c.salon}`}
                              >
                                <KeyRound size={13} />
                                {enviandoEsta ? 'Enviando...' : 'Solicitar apertura'}
                              </button>
                            )}

                            {esSolicitudAprobada && (c.solicitud_id || c.id) && (
                              <button
                                type="button"
                                onClick={() => mutationLiberar.mutate(c.solicitud_id || c.id)}
                                disabled={mutationLiberar.isPending}
                                className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-semibold transition whitespace-nowrap disabled:opacity-50"
                                title="Liberar este salón solicitado ahora"
                              >
                                Liberar salón
                              </button>
                            )}

                            <span className="text-xs font-semibold px-3 py-1.5 bg-gray-100 text-gray-700 rounded-full whitespace-nowrap">
                              {formatearRango12h(c.hora_inicio, c.hora_fin)}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              ) : cargaSemanalPorDia.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3 text-gray-400">
                    <BookOpen size={28} />
                  </div>
                  <h4 className="text-base font-semibold text-gray-800">Sin carga académica asignada</h4>
                  <p className="text-sm text-gray-500 mt-1 max-w-sm mx-auto">
                    Aún no tienes horarios fijos aprobados para esta semana.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-emerald-50 border border-emerald-100 rounded-xl text-xs text-emerald-800">
                    <span>
                      <strong>{materiasAsignadas.length}</strong>{' '}
                      {materiasAsignadas.length === 1 ? 'materia distinta' : 'materias distintas'} asignadas
                    </span>
                    <span>
                      <strong>{horario.length}</strong>{' '}
                      {horario.length === 1 ? 'sesión semanal' : 'sesiones semanales'} (Lunes a Sábado)
                    </span>
                  </div>

                  {cargaSemanalPorDia.map(grupoDia => (
                    <div key={grupoDia.key} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg ${
                            grupoDia.esHoy
                              ? 'bg-emerald-600 text-white'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {grupoDia.label} {grupoDia.esHoy ? '• Hoy' : ''}
                        </span>
                        <span className="text-xs text-gray-400">
                          {grupoDia.clases.length} {grupoDia.clases.length === 1 ? 'clase' : 'clases'}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {grupoDia.clases.map(c => {
                          const itemKey = c.clave || `${c.origen || 'hf'}-${c.id}`
                          const esSolicitudAprobada = c.origen === 'solicitud'
                          const enCursoSem = grupoDia.esHoy && esClaseEnCurso(c)
                          return (
                            <div
                              key={itemKey}
                              className={`p-3.5 rounded-xl border transition flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap ${
                                enCursoSem
                                  ? 'border-emerald-400 bg-emerald-50/45 ring-1 ring-emerald-200'
                                  : esSolicitudAprobada
                                  ? 'border-blue-200 bg-blue-50/25 hover:border-blue-300'
                                  : 'border-gray-100 bg-white hover:border-emerald-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-gray-900 flex items-center gap-2 flex-wrap">
                                  <span>
                                    {c.codigo_materia ? `${c.codigo_materia} · ` : ''}{c.materia}
                                  </span>
                                  {enCursoSem && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                      En curso
                                    </span>
                                  )}
                                  {esSolicitudAprobada && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold">
                                      Solicitud aprobada
                                    </span>
                                  )}
                                </p>
                                <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                                  <MapPin size={12} className="text-emerald-600" />
                                  <span>Salón <strong>{c.salon}</strong></span>
                                  <span>•</span>
                                  <span>{c.bloque || 'Bloque'}</span>
                                  {c.grupo && <span>• Grupo {c.grupo}</span>}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                                {esSolicitudAprobada && (c.solicitud_id || c.id) && (
                                  <button
                                    type="button"
                                    onClick={() => mutationLiberar.mutate(c.solicitud_id || c.id)}
                                    disabled={mutationLiberar.isPending}
                                    className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[11px] font-semibold transition whitespace-nowrap disabled:opacity-50"
                                    title="Liberar este salón solicitado ahora"
                                  >
                                    Liberar
                                  </button>
                                )}
                                <span className="text-xs font-semibold px-3 py-1 bg-emerald-50 text-emerald-800 rounded-full whitespace-nowrap shrink-0">
                                  {formatearRango12h(c.hora_inicio, c.hora_fin)}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Columna Derecha: Mis Solicitudes Recientes (5 Cols) */}
        <div className="lg:col-span-5 docente-panel-col">
          <div className="dashboard-box docente-panel-box">
            <div className="dashboard-box-header shrink-0">
              <div className="dashboard-box-title">
                <div className="w-3 h-3 rounded-full bg-amber-500"></div>
                <h3 className="text-xl">Mis Solicitudes</h3>
              </div>
              <span className="text-xs text-gray-400 font-medium">
                {solicitudes.length} en total
              </span>
            </div>

            <div className="p-6 docente-panel-scroll">
              {cargandoSolicitudes ? (
                <div className="py-12 text-center text-gray-400 text-sm">Cargando solicitudes...</div>
              ) : solicitudes.length === 0 ? (
                <div className="py-10 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3 text-gray-400">
                    <ClipboardList size={24} />
                  </div>
                  <h4 className="text-sm font-semibold text-gray-800">No tienes solicitudes</h4>
                  <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
                    Cuando pidas un salón para reposiciones o actividades, podrás seguir el estado aquí.
                  </p>
                  <button
                    onClick={() => setModalSolicitud(true)}
                    className="mt-4 px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-xl text-xs transition"
                  >
                    Hacer mi primera solicitud
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {solicitudes.map((s) => (
                    <div
                      key={s.id}
                      className="p-3.5 rounded-xl border border-gray-100 bg-white hover:bg-gray-50 transition flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-gray-800 truncate">
                            {s.materia}
                          </p>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                              s.estado === 'pendiente'
                                ? 'bg-amber-100 text-amber-800'
                                : s.estado === 'aprobada'
                                ? 'bg-green-100 text-green-800'
                                : s.estado === 'rechazada'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {s.estado}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          Salón: <strong>{s.salon}</strong> ({s.bloque || 'Bloque'})
                        </p>
                        {s.dia_solicitado && s.hora_inicio_solicitada && s.hora_fin_solicitada && (
                          <p className="text-xs text-emerald-700 font-semibold mt-0.5 flex items-center gap-1">
                            <Clock size={12} />
                            {etiquetaDia(s.dia_solicitado)} •{' '}
                            {formatearRango12h(s.hora_inicio_solicitada, s.hora_fin_solicitada)}
                          </p>
                        )}
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          Solicitado: {new Date(s.hora_solicitud).toLocaleDateString('es-CO')}
                        </p>
                      </div>

                      {s.estado === 'aprobada' && (
                        <button
                          onClick={() => mutationLiberar.mutate(s.id)}
                          disabled={mutationLiberar.isPending}
                          className="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg transition shrink-0"
                          title="Liberar el salón una vez termines tu clase"
                        >
                          Liberar
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* ─── Modal para Nueva Solicitud ─────────────────────── */}
      {modalSolicitud && (
        <div className="dashboard-modal-overlay">
          <div className="dashboard-modal max-w-lg">
            <div className="dashboard-modal-header">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <School size={18} />
                </div>
                <h2>Nueva Solicitud de Salón</h2>
              </div>
              <button
                onClick={() => setModalSolicitud(false)}
                className="dashboard-modal-close"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEnviarSolicitud} className="p-6 space-y-4">
              {mensajeExito && (
                <div className="p-3 bg-green-50 border border-green-200 text-green-700 rounded-xl text-xs flex items-center gap-2">
                  <Check size={16} />
                  <span>{mensajeExito}</span>
                </div>
              )}

              {mensajeError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle size={16} />
                  <span>{mensajeError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                  Materia
                </label>
                <select
                  value={materiaSeleccionada}
                  onChange={(e) => {
                    setMateriaSeleccionada(e.target.value)
                    setMensajeError('')
                  }}
                  required
                  className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">Selecciona tu materia...</option>
                  {materiasAsignadas.map((m) => (
                    <option key={m.id || m.nombre} value={m.id}>
                      {m.nombre} {m.codigo ? `(${m.codigo})` : ''}
                    </option>
                  ))}
                </select>
                {materiasAsignadas.length === 0 && (
                  <p className="text-[11px] text-amber-600 mt-1">
                    Nota: No tienes materias asignadas en tu perfil aún. Solicita al administrador que te asigne materias.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                    Día
                  </label>
                  <select
                    value={diaSolicitud}
                    onChange={(e) => {
                      setDiaSolicitud(e.target.value)
                      setMensajeError('')
                    }}
                    required
                    className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {DIAS_SEMANA_ORDEN.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                    Hora inicio
                  </label>
                  <select
                    value={horaInicioSolicitud}
                    onChange={(e) => handleHoraInicioSolicitudChange(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {HORAS_INICIO_SOLICITUD.map((h) => (
                      <option key={h.value} value={h.value}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                    Duración
                  </label>
                  <select
                    value={duracionSolicitud}
                    onChange={(e) => {
                      setDuracionSolicitud(Number(e.target.value))
                      setMensajeError('')
                    }}
                    required
                    className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {duracionesPermitidas.map((h) => (
                      <option key={h} value={h}>
                        {h} {h === 1 ? 'hora' : 'horas'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-700 flex items-center gap-2">
                <Clock size={14} className="text-emerald-600 shrink-0" />
                <span>
                  Franja solicitada: <strong>{etiquetaDia(diaSolicitud)}</strong> de{' '}
                  <strong>{formatearRango12h(horaInicioSolicitud, horaFinSolicitud)}</strong>
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                    Salón
                  </label>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                    {validandoDisponibilidad
                      ? 'Validando...'
                      : `${totalSalonesLibresEnFranja} disponibles en esta franja`}
                  </span>
                </div>
                <select
                  value={salonSeleccionado}
                  onChange={(e) => {
                    setSalonSeleccionado(e.target.value)
                    setMensajeError('')
                  }}
                  required
                  className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">Selecciona un salón...</option>
                  {salonesEvaluadosOrdenados.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.disponible_franja ? '✅ ' : '⛔ '}
                      {s.nombre} — {s.bloque || 'Bloque'} (Cap. {s.capacidad || 0}) ·{' '}
                      {s.disponible_franja ? 'Disponible' : s.motivo}
                    </option>
                  ))}
                </select>
              </div>

              {/* Validación en tiempo real — Regla de Oro */}
              {mensajeExito ? null : validandoDisponibilidad ? (
                <div className="p-3 bg-blue-50 border border-blue-200 text-blue-700 rounded-xl text-xs flex items-center gap-2">
                  <Clock size={15} className="shrink-0" />
                  <span>Verificando disponibilidad del salón, día y horario...</span>
                </div>
              ) : errorDisponibilidad ? (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>No se pudo validar la disponibilidad. Intenta cambiar la franja.</span>
                </div>
              ) : disponibilidadSolicitud && !disponibilidadSolicitud.docente_disponible ? (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Cruce en tu horario docente</p>
                    <p className="mt-0.5">{disponibilidadSolicitud.motivo_docente}</p>
                  </div>
                </div>
              ) : salonSeleccionado && disponibilidadSolicitud?.salon_disponible === false ? (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Salón no disponible en esta franja</p>
                    <p className="mt-0.5">{disponibilidadSolicitud.motivo_salon}</p>
                  </div>
                </div>
              ) : puedeEnviarSolicitud ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2">
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
                  <div>
                    <p className="font-bold">Espacio 100% disponible</p>
                    <p className="mt-0.5">
                      {disponibilidadSolicitud.motivo_salon}. Ya puedes enviar la solicitud.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-gray-50 border border-gray-200 text-gray-600 rounded-xl text-xs">
                  Elige materia, día, hora y un salón disponible para habilitar el envío de la solicitud.
                </div>
              )}

              <div className="pt-4 border-t border-gray-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalSolicitud(false)}
                  className="px-4 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl text-sm font-semibold transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!puedeEnviarSolicitud}
                  className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Send size={16} />
                  {mutationSolicitud.isPending ? 'Enviando...' : 'Enviar Solicitud'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
