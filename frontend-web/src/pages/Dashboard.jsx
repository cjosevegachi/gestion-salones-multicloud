import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import {
  Home,
  CheckCircle2,
  Users,
  UserCheck,
  ClipboardCheck,
  Search,
  X,
  GraduationCap,
  BookOpen,
  DoorOpen,
  CalendarDays,
  Clock,
  MapPin,
  ArrowLeft,
  UserX,
} from 'lucide-react'

import {
  getSolicitudes,
  getSalones,
  getSalonesEnUsoAhora,
  getDocentes,
  getUsuario,
  getDocentePorEmail,
  getUsuarios,
} from '../api/endpoints'
import useAuthStore from '../store/authStore'
import DashboardDocente from './DashboardDocente'

import '../styles/dashboard.css'

const ETIQUETAS_DIA_DASH = {
  lunes: 'Lunes',
  martes: 'Martes',
  miercoles: 'Miércoles',
  jueves: 'Jueves',
  viernes: 'Viernes',
  sabado: 'Sábado',
}

function formatearHora12hDash(hora) {
  if (!hora) return ''
  const match = String(hora).trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return String(hora)
  const hh = parseInt(match[1], 10)
  const mm = match[2]
  const periodo = hh >= 12 ? 'PM' : 'AM'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${String(h12).padStart(2, '0')}:${mm} ${periodo}`
}

function Tarjeta({
  titulo,
  valor,
  descripcion,
  color,
  bgIcon,
  icono,
  onClick,
}) {
  return (
    <div
      className="dashboard-card dashboard-card-clickable"
      onClick={onClick}
    >
      <div
        className={`dashboard-card-line ${color}`}
      ></div>

      <div className="dashboard-card-body">

        <div className="dashboard-card-content">

          <div>

            <p className="dashboard-card-title">
              {titulo}
            </p>

            <h2
              className={`dashboard-card-value ${color.replace(
                'bg-',
                'text-'
              )}`}
            >
              {valor}
            </h2>

            <p className="dashboard-card-description">
              {descripcion}
            </p>

          </div>

          <div
            className={`dashboard-card-icon ${bgIcon}`}
          >
            {icono}
          </div>

        </div>

      </div>

    </div>
  )
}

function ModalInfo({
  abierto,
  titulo,
  datos,
  onClose,
}) {
  const [busqueda, setBusqueda] = useState('')
  const [prevAbierto, setPrevAbierto] = useState(abierto)

  if (abierto !== prevAbierto) {
    setPrevAbierto(abierto)
    if (!abierto) {
      setBusqueda('')
    }
  }

  if (!abierto) return null

  const datosFiltrados = datos.filter((item) => {
    if (!busqueda.trim()) return true
    const q = busqueda.toLowerCase().trim()
    return (
      item.titulo?.toLowerCase().includes(q) ||
      item.descripcion?.toLowerCase().includes(q) ||
      item.estado?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="dashboard-modal-overlay" onClick={onClose}>

      <div className="dashboard-modal" onClick={(e) => e.stopPropagation()}>

        <div className="dashboard-modal-header">

          <h2>{titulo}</h2>

          <button
            onClick={onClose}
            className="dashboard-modal-close"
            aria-label="Cerrar modal"
          >
            <X size={20} />
          </button>

        </div>

        {datos.length > 0 && (
          <div className="dashboard-modal-search">
            <Search size={18} className="text-gray-400 shrink-0" />
            <input
              type="text"
              placeholder="Buscar por nombre, correo o detalle..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="dashboard-modal-search-input"
            />
            {busqueda && (
              <button
                onClick={() => setBusqueda('')}
                className="text-gray-400 hover:text-gray-600 p-1"
                aria-label="Limpiar búsqueda"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        <div className="dashboard-modal-body">

          {datosFiltrados.length === 0 ? (

            <div className="dashboard-empty">

              <div className="dashboard-empty-icon">

                <ClipboardCheck
                  size={42}
                  className="text-gray-400"
                />

              </div>

              <h4 className="dashboard-empty-title">
                {datos.length === 0 ? "Sin información" : "Sin resultados"}
              </h4>

              <p className="dashboard-empty-text">
                {datos.length === 0
                  ? "No hay registros disponibles."
                  : `No se encontraron coincidencias para "${busqueda}".`}
              </p>

            </div>

          ) : (

            <div className="dashboard-list">

              {datosFiltrados.map((item, index) => (

                <div
                  key={index}
                  className={`dashboard-item ${
                    item.onClick ? 'cursor-pointer hover:bg-gray-50' : ''
                  }`}
                  onClick={item.onClick}
                >

                  <div>

                    <p className="dashboard-item-name">
                      {item.titulo}
                    </p>

                    <p className="dashboard-item-info">
                      {item.descripcion}
                    </p>

                  </div>

                  {item.estado && (

                    <span
                      className={`px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-full text-xs sm:text-sm font-semibold shrink-0 ${
                        item.badgeClass || 'bg-amber-50 text-amber-600'
                      }`}
                    >
                      {item.estado}
                    </span>

                  )}

                </div>

              ))}

            </div>

          )}

        </div>

      </div>

    </div>
  )
}

function ModalDetalleDocenteLectura({ docenteRef, onCerrar, onVolver }) {
  const { data: detalle, isLoading } = useQuery({
    queryKey: ['monitor-docente-detalle', docenteRef?.clave],
    queryFn: () => {
      if (docenteRef?.id) {
        return getUsuario(docenteRef.id).then((r) => r.data)
      }
      return getDocentePorEmail(docenteRef.email).then((r) => r.data)
    },
    enabled: !!docenteRef,
  })

  if (!docenteRef) return null

  const registrado =
    detalle?.registrado !== false && Boolean(detalle?.id || docenteRef.id)
  const inactivo = registrado && (detalle?.activo === false || detalle?.activo === 0)
  const nombreCompleto = detalle
    ? `${detalle.nombre || ''} ${detalle.apellidos || ''}`.trim() || detalle.email
    : docenteRef.nombre || docenteRef.email
  const emailDoc = detalle?.email || docenteRef.email || ''
  const materias = Array.isArray(detalle?.materias) ? detalle.materias : []
  const salones = Array.isArray(detalle?.salones) ? detalle.salones : []
  const horarios = Array.isArray(detalle?.horarios) ? detalle.horarios : []

  return (
    <div className="dashboard-modal-overlay" onClick={onCerrar}>
      <div
        className="dashboard-modal max-w-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header con botón volver y cerrar */}
        <div className="dashboard-modal-header">
          <button
            type="button"
            onClick={onVolver}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold transition"
          >
            <ArrowLeft size={15} />
            Volver a docentes
          </button>

          <button
            type="button"
            onClick={onCerrar}
            className="dashboard-modal-close"
            aria-label="Cerrar ficha del docente"
          >
            <X size={20} />
          </button>
        </div>

        {/* Cuerpo scrollable con toda la información de la BD (solo lectura) */}
        <div className="dashboard-modal-body p-5 sm:p-6 space-y-5">
          {/* Encabezado docente */}
          <div className="text-center">
            <div
              className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center ${
                registrado
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-slate-200 text-slate-500'
              }`}
            >
              <GraduationCap size={34} />
            </div>
            <h2 className="mt-3 text-xl sm:text-2xl font-extrabold text-gray-900">
              {nombreCompleto}
            </h2>
            <p className="text-sm text-gray-500 mt-0.5">{emailDoc}</p>
            <div className="mt-2">
              {!registrado ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-300">
                  <UserX size={13} /> Sin registro en el sistema
                </span>
              ) : inactivo ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-50 text-red-600 border border-red-200">
                  Cuenta Inactiva
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Docente Activo
                </span>
              )}
            </div>
          </div>

          {isLoading ? (
            <div className="py-10 text-center text-sm text-gray-400">
              Cargando información del docente...
            </div>
          ) : (
            <>
              {/* 3 KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <BookOpen size={18} className="text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-lg font-extrabold text-gray-900 leading-none">
                      {materias.length}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">Materias</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <DoorOpen size={18} className="text-blue-600 shrink-0" />
                  <div>
                    <p className="text-lg font-extrabold text-gray-900 leading-none">
                      {salones.length}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">Salones</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <CalendarDays size={18} className="text-amber-600 shrink-0" />
                  <div>
                    <p className="text-lg font-extrabold text-gray-900 leading-none">
                      {horarios.length}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">Bloques semanales</p>
                  </div>
                </div>
              </div>

              {/* Materias que brinda */}
              <div>
                <h3 className="text-sm font-bold text-emerald-800 flex items-center gap-2 mb-2.5">
                  <BookOpen size={16} /> Materias que brinda ({materias.length})
                </h3>
                {materias.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    Este docente no tiene materias asignadas.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {materias.map((m) => (
                      <span
                        key={m.id || m.nombre}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-semibold"
                      >
                        {m.codigo ? <strong>{m.codigo}</strong> : null}
                        {m.codigo ? ' · ' : ''}
                        {m.nombre}
                        {m.total_bloques > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-900 text-[11px] font-bold">
                            {m.total_bloques}{' '}
                            {m.total_bloques === 1 ? 'clase' : 'clases'}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Salones asignados */}
              <div>
                <h3 className="text-sm font-bold text-emerald-800 flex items-center gap-2 mb-2.5">
                  <DoorOpen size={16} /> Salones asignados ({salones.length})
                </h3>
                {salones.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    No tiene salones asignados actualmente.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {salones.map((s) => (
                      <span
                        key={s.salon_id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium"
                      >
                        <MapPin size={13} />
                        <strong>{s.salon}</strong>
                        <span>({s.bloque || 'Bloque'})</span>
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 text-[11px] font-bold">
                          {s.bloques} {s.bloques === 1 ? 'bloque' : 'bloques'}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Horario semanal oficial */}
              <div>
                <h3 className="text-sm font-bold text-emerald-800 flex items-center gap-2 mb-2.5">
                  <CalendarDays size={16} /> Horario semanal oficial ({horarios.length})
                </h3>
                {horarios.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    No tiene horarios programados esta semana.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {horarios.map((h) => (
                      <div
                        key={h.id}
                        className="p-3 rounded-xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center gap-2.5"
                      >
                        <span className="min-w-[82px] text-center px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-bold shrink-0">
                          {ETIQUETAS_DIA_DASH[h.dia] || h.dia}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-gray-900 flex flex-wrap items-center gap-1.5">
                            <span>
                              {h.codigo_materia ? `${h.codigo_materia} · ` : ''}
                              {h.materia}
                            </span>
                            {h.grupo && (
                              <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[11px] font-semibold">
                                Grupo {h.grupo}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                            <Clock size={12} />
                            <span>
                              {formatearHora12hDash(h.hora_inicio)} –{' '}
                              {formatearHora12hDash(h.hora_fin)}
                            </span>
                            <span>•</span>
                            <MapPin size={12} className="text-emerald-600" />
                            <span>
                              Salón <strong>{h.salon}</strong> ({h.bloque || 'Bloque'} · Piso{' '}
                              {h.piso || 1})
                            </span>
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function DashboardAdmin() {
  const navigate = useNavigate()
  const { usuario } = useAuthStore()
  const esAdmin = usuario?.rol?.toLowerCase() === 'administrador'

  const [modalOpen, setModalOpen] =
    useState(false)

  const [modalTitle, setModalTitle] =
    useState('')

  const [modalData, setModalData] =
    useState([])

  const [docenteDetalleMonitor, setDocenteDetalleMonitor] =
    useState(null)

  const [fechaHora, setFechaHora] =
    useState(new Date())

  useEffect(() => {

    const intervalo = setInterval(() => {

      setFechaHora(new Date())

    }, 1000)

    return () =>
      clearInterval(intervalo)

  }, [])

  const fechaActual =
    fechaHora.toLocaleDateString(
      'es-CO',
      {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }
    )

  const horaActual =
    fechaHora.toLocaleTimeString(
      'es-CO',
      {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }
    )

  const {
    data: solicitudes = [],
  } = useQuery({
    queryKey: ['solicitudes'],
    queryFn: () =>
      getSolicitudes().then(
        (r) => r.data
      ),
    refetchInterval: 10000,
  })

  const {
    data: salones = [],
  } = useQuery({
    queryKey: ['salones'],
    queryFn: () =>
      getSalones().then(
        (r) => r.data
      ),
    refetchInterval: 10000,
  })

  const diasJsDash = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
  const diaAhoraDash = diasJsDash[fechaHora.getDay()] || 'lunes'
  const horaAhoraDash = `${String(fechaHora.getHours()).padStart(2, '0')}:${String(fechaHora.getMinutes()).padStart(2, '0')}`

  const { data: salonesEnUsoAhora } = useQuery({
    queryKey: ['salones-en-uso-ahora', diaAhoraDash, horaAhoraDash],
    queryFn: () =>
      getSalonesEnUsoAhora({
        dia: diaAhoraDash,
        hora: horaAhoraDash,
      }).then((r) => r.data),
    refetchInterval: 30000,
  })

  const {
    data: docentes = [],
  } = useQuery({
    queryKey: ['docentes'],
    queryFn: () =>
      getDocentes().then(
        (r) => r.data
      ),
  })

  const {
    data: usuarios = [],
  } = useQuery({
    queryKey: ['usuarios'],
    queryFn: () =>
      getUsuarios().then(
        (r) => r.data
      ),
  })

  const monitores = usuarios.filter(
    (u) => u.rol?.toLowerCase() === 'monitor'
  )

  const disponibles =
    salones.filter(
      (s) => s.disponible
    ).length

  const docentesRegistradosCount = docentes.filter(
    (d) => d.registrado !== false
  ).length
  const docentesSinRegistroCount = docentes.length - docentesRegistradosCount

  const solicitudesPendientes =
    solicitudes.filter(
      (s) =>
        s.estado === 'pendiente' || s.estado === 'Pendiente'
    )

  const abrirModal = (
    titulo,
    datos
  ) => {

    setModalTitle(titulo)
    setModalData(datos)
    setModalOpen(true)

  }

  const cerrarModal = () => {

    setModalOpen(false)

  }

  const solicitudesPendientesDatos = solicitudesPendientes.map((s) => ({
    titulo: s.docente || 'Docente',
    descripcion: `${s.salon || 'Salón'} (${s.bloque || 'Bloque'}) • ${s.materia || 'Materia'}`,
    estado: 'Pendiente',
    badgeClass: 'bg-amber-50 text-amber-600',
    onClick: () => {
      cerrarModal()
      navigate('/solicitudes')
    },
  }))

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

  const docentesActivosDatos = docentes.map((d) => {
    const noRegistrado = d.registrado === false
    const nombreFormateado = noRegistrado
      ? d.nombre
      : getNombreCorto(d.nombre || d.docente, d.apellidos)
    const materiasTexto =
      d.materias && d.materias.length > 0
        ? d.materias.filter(Boolean).join(', ')
        : 'Sin materias asignadas'

    const esActivo = !noRegistrado && d.activo !== false && d.activo !== 0

    return {
      titulo: nombreFormateado,
      descripcion: `${d.email || ''} • ${materiasTexto}`,
      estado: noRegistrado ? 'Sin registro' : esActivo ? 'Activo' : 'Inactivo',
      badgeClass: noRegistrado
        ? 'bg-slate-100 text-slate-600 border border-slate-300'
        : esActivo
        ? 'bg-emerald-50 text-emerald-600'
        : 'bg-red-50 text-red-600 border border-red-200',
      onClick: () => {
        cerrarModal()
        if (esAdmin) {
          navigate('/docentes', {
            state: {
              docenteId: d.id || d.docente_id || null,
              docenteEmail: d.email || null,
            },
          })
        } else {
          const idReal = d.id || d.docente_id || null
          const emailReal = String(d.email || '').trim().toLowerCase()
          setDocenteDetalleMonitor({
            id: idReal,
            email: emailReal,
            nombre: nombreFormateado,
            clave: d.clave || (idReal ? `id:${idReal}` : `email:${emailReal}`),
          })
        }
      },
    }
  })

  const monitoresActivosDatos = monitores.map((m) => {
    const nombreFormateado = getNombreCorto(m.nombre, m.apellidos)
    const esActivo = m.activo !== false && m.activo !== 0
    return {
      titulo: nombreFormateado,
      descripcion: m.email || 'Monitor de sistema',
      estado: esActivo ? 'Activo' : 'Inactivo',
      badgeClass: esActivo
        ? 'bg-emerald-50 text-emerald-600'
        : 'bg-red-50 text-red-600 border border-red-200',
      onClick: esAdmin
        ? () => {
            cerrarModal()
            navigate('/usuarios')
          }
        : undefined,
    }
  })

  return (

    <div className="dashboard-container">

      <div className="dashboard-header">

        <h1 className="dashboard-title">
          Dashboard
        </h1>

        <div className="dashboard-header-right">

          <span className="dashboard-date">

            {fechaActual
              .charAt(0)
              .toUpperCase() +
              fechaActual.slice(1)}

            {' • '}

            {horaActual}

          </span>

          <span className="dashboard-role">
            {esAdmin ? 'Administrador' : 'Monitor'}
          </span>

        </div>

      </div>

      <div className="dashboard-grid">

        <Tarjeta
          titulo="Salones en uso"
          valor={salonesEnUsoAhora?.total_en_uso ?? 0}
          descripcion="Ocupados en este momento"
          color="bg-red-500"
          bgIcon="bg-red-50"
          onClick={() => navigate('/salones-en-uso')}
          icono={
            <Home
              size={22}
              className="text-red-500"
            />
          }
        />

        <Tarjeta
          titulo="Salones disponibles"
          valor={salonesEnUsoAhora?.total_disponibles_ahora ?? disponibles}
          descripcion={`Libres ahora de ${salonesEnUsoAhora?.total_salones ?? salones.length}`}
          color="bg-green-500"
          bgIcon="bg-green-50"
          onClick={() => navigate('/salones-disponibles')}
          icono={
            <CheckCircle2
              size={22}
              className="text-green-500"
            />
          }
        />

        <Tarjeta
          titulo="Docentes"
          valor={docentes.length}
          descripcion={
            docentesSinRegistroCount > 0
              ? `${docentesRegistradosCount} reg. · ${docentesSinRegistroCount} sin registro`
              : 'Registrados en el sistema'
          }
          color="bg-emerald-600"
          bgIcon="bg-emerald-50"
          onClick={() => {
            if (esAdmin) {
              navigate('/docentes')
            } else {
              abrirModal(
                'Docentes registrados',
                docentesActivosDatos
              )
            }
          }}
          icono={
            <Users
              size={22}
              className="text-emerald-600"
            />
          }
        />

        <Tarjeta
          titulo="Monitores"
          valor={monitores.length}
          descripcion="Registrados en el sistema"
          color="bg-teal-500"
          bgIcon="bg-teal-50"
          onClick={() =>
            abrirModal(
              'Monitores registrados',
              monitoresActivosDatos
            )
          }
          icono={
            <UserCheck
              size={22}
              className="text-teal-500"
            />
          }
        />

      </div>

      {/* SOLICITUDES */}
      <div className="dashboard-box">

        <div className="dashboard-box-header">

          <div className="dashboard-box-title">

            <div className="dashboard-box-dot"></div>

            <h3>
              Solicitudes pendientes
            </h3>

          </div>

          <button
            className="dashboard-button"
            onClick={() =>
              abrirModal(
                'Solicitudes pendientes',
                solicitudesPendientesDatos
              )
            }
          >
            Ver todas
          </button>

        </div>

        <div className="dashboard-box-content">

          {solicitudesPendientes.length === 0 ? (

            <div className="dashboard-empty">

              <div className="dashboard-empty-icon">

                <ClipboardCheck
                  size={42}
                  className="text-gray-400"
                />

              </div>

              <h4 className="dashboard-empty-title">
                Todo al día
              </h4>

              <p className="dashboard-empty-text">
                No hay solicitudes pendientes
                de aprobación en este momento.
              </p>

            </div>

          ) : (

            <div className="dashboard-list">

              {solicitudesPendientes
                .slice(0, 5)
                .map((s) => (

                  <div
                    key={s.id}
                    className="dashboard-item cursor-pointer hover:bg-gray-50"
                    onClick={() => navigate('/solicitudes')}
                  >

                    <div>

                      <p className="dashboard-item-name">
                        {s.docente}
                      </p>

                      <p className="dashboard-item-info">
                        {s.salon} — {s.bloque} · {s.materia}
                      </p>

                    </div>

                    <span className="dashboard-badge bg-amber-50 text-amber-600">
                      Pendiente
                    </span>

                  </div>

                ))}

            </div>

          )}

        </div>

      </div>

      <ModalInfo
        abierto={modalOpen}
        titulo={modalTitle}
        datos={modalData}
        onClose={cerrarModal}
      />

      <ModalDetalleDocenteLectura
        docenteRef={docenteDetalleMonitor}
        onCerrar={() => setDocenteDetalleMonitor(null)}
        onVolver={() => {
          setDocenteDetalleMonitor(null)
          abrirModal('Docentes registrados', docentesActivosDatos)
        }}
      />

    </div>

  )
}

export default function Dashboard() {
  const { usuario } = useAuthStore()

  if (usuario?.rol === 'docente') {
    return <DashboardDocente usuario={usuario} />
  }

  return <DashboardAdmin />
}