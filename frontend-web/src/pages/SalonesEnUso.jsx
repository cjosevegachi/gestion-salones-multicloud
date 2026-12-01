import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getSalonesEnUsoAhora } from '../api/endpoints'
import {
  ArrowLeft,
  Building2,
  Layers,
  DoorOpen,
  Clock,
  BookOpen,
  GraduationCap,
  Mail,
  Users,
  Search,
  RefreshCw,
  X,
  UserX,
  CheckCircle2,
  Radio,
  ChevronDown,
  CalendarDays,
} from 'lucide-react'

const DIAS_JS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']

const DIAS_CONSULTA = [
  { value: 'lunes', label: 'Lunes' },
  { value: 'martes', label: 'Martes' },
  { value: 'miercoles', label: 'Miércoles' },
  { value: 'jueves', label: 'Jueves' },
  { value: 'viernes', label: 'Viernes' },
  { value: 'sabado', label: 'Sábado' },
]

const HORAS_CONSULTA = Array.from({ length: 32 }, (_, idx) => {
  const totalMin = 6 * 60 + idx * 30 // 06:00 AM a 09:30 PM
  const hh = Math.floor(totalMin / 60)
  const mm = totalMin % 60
  const value = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
  const periodo = hh >= 12 ? 'PM' : 'AM'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  const label = `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${periodo}`
  return { value, label }
})

const ETIQUETAS_DIA = {
  domingo: 'Domingo',
  lunes: 'Lunes',
  martes: 'Martes',
  miercoles: 'Miércoles',
  jueves: 'Jueves',
  viernes: 'Viernes',
  sabado: 'Sábado',
}

function obtenerDiaHoraLocal(fecha) {
  const dia = DIAS_JS[fecha.getDay()] || 'lunes'
  const hh = String(fecha.getHours()).padStart(2, '0')
  const mm = String(fecha.getMinutes()).padStart(2, '0')
  return { dia, hora: `${hh}:${mm}` }
}

function formatearHora12h(hora) {
  if (!hora) return '—'
  const match = String(hora).trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return String(hora)
  const hh = parseInt(match[1], 10)
  const mm = match[2]
  const periodo = hh >= 12 ? 'PM' : 'AM'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${String(h12).padStart(2, '0')}:${mm} ${periodo}`
}

export default function SalonesEnUso() {
  const navigate = useNavigate()
  const [ahora, setAhora] = useState(() => new Date())
  const [diaConsulta, setDiaConsulta] = useState(() => {
    const d = obtenerDiaHoraLocal(new Date()).dia
    return d === 'domingo' ? 'lunes' : d
  })
  const [horaConsulta, setHoraConsulta] = useState('ahora') // 'ahora' | 'todos' | 'HH:MM'
  const [filtroBloque, setFiltroBloque] = useState('todos')
  const [filtroPiso, setFiltroPiso] = useState('todos')
  const [busqueda, setBusqueda] = useState('')
  const [bloquesAbiertos, setBloquesAbiertos] = useState({})
  const [salonSeleccionado, setSalonSeleccionado] = useState(null)

  const toggleBloque = (bloque) => {
    setBloquesAbiertos((prev) => ({
      ...prev,
      [bloque]: !prev[bloque],
    }))
  }

  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const { dia: diaActual, hora: horaActualMinuto } = useMemo(
    () => obtenerDiaHoraLocal(ahora),
    [ahora]
  )

  const esModoEnVivo = horaConsulta === 'ahora' && diaConsulta === (diaActual === 'domingo' ? 'lunes' : diaActual)
  const diaQuery = horaConsulta === 'ahora' && diaConsulta === (diaActual === 'domingo' ? 'lunes' : diaActual)
    ? diaActual
    : diaConsulta
  const horaQuery = horaConsulta === 'ahora' ? horaActualMinuto : horaConsulta

  const volverAEnVivo = () => {
    setDiaConsulta(diaActual === 'domingo' ? 'lunes' : diaActual)
    setHoraConsulta('ahora')
    setFiltroBloque('todos')
    setFiltroPiso('todos')
  }

  const {
    data,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['salones-en-uso-ahora', diaQuery, horaQuery],
    queryFn: () =>
      getSalonesEnUsoAhora({
        dia: diaQuery,
        hora: horaQuery,
      }).then((r) => r.data),
    refetchInterval: 30000,
  })

  const salonesEnUso = useMemo(() => data?.salones || [], [data])

  const bloquesDisponibles = useMemo(() => {
    const set = new Set(salonesEnUso.map((s) => s.bloque).filter(Boolean))
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
  }, [salonesEnUso])

  const pisosDisponibles = useMemo(() => {
    const base =
      filtroBloque === 'todos'
        ? salonesEnUso
        : salonesEnUso.filter((s) => s.bloque === filtroBloque)
    const set = new Set(base.map((s) => Number(s.piso) || 1))
    return Array.from(set).sort((a, b) => a - b)
  }, [salonesEnUso, filtroBloque])

  const salonesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return salonesEnUso.filter((s) => {
      if (filtroBloque !== 'todos' && s.bloque !== filtroBloque) return false
      if (filtroPiso !== 'todos' && String(s.piso) !== String(filtroPiso)) return false
      if (!q) return true
      const texto = `${s.salon} ${s.bloque} piso ${s.piso} ${s.materia} ${s.materia_codigo} ${s.docente_nombre} ${s.docente_email}`.toLowerCase()
      return texto.includes(q)
    })
  }, [salonesEnUso, filtroBloque, filtroPiso, busqueda])

  // Agrupar jerárquicamente: Bloque -> Piso -> Salones[]
  const estructuraPorBloque = useMemo(() => {
    const mapaBloques = new Map()
    for (const s of salonesFiltrados) {
      const bKey = s.bloque || 'Sin bloque'
      if (!mapaBloques.has(bKey)) {
        mapaBloques.set(bKey, new Map())
      }
      const mapaPisos = mapaBloques.get(bKey)
      const pKey = Number(s.piso) || 1
      if (!mapaPisos.has(pKey)) {
        mapaPisos.set(pKey, [])
      }
      mapaPisos.get(pKey).push(s)
    }

    return Array.from(mapaBloques.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }))
      .map(([bloque, mapaPisos]) => {
        const pisos = Array.from(mapaPisos.entries())
          .sort(([a], [b]) => a - b)
          .map(([piso, salones]) => ({
            piso,
            salones: [...salones].sort((a, b) => {
              const cmpS = String(a.salon).localeCompare(String(b.salon), 'es', { numeric: true })
              if (cmpS !== 0) return cmpS
              return String(a.hora_inicio || '').localeCompare(String(b.hora_inicio || ''))
            }),
          }))
        const total = pisos.reduce((acc, p) => acc + p.salones.length, 0)
        return { bloque, total, pisos }
      })
  }, [salonesFiltrados])

  const fechaTexto = ahora.toLocaleDateString('es-CO', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const horaTexto = ahora.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })

  return (
    <div className="w-full max-w-full space-y-6">
      {/* ─── Encabezado ──────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900 mb-2 transition"
          >
            <ArrowLeft size={15} />
            Volver al Dashboard
          </button>

          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {esModoEnVivo ? 'Salones en uso ahora' : 'Salones en uso por horario'}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                esModoEnVivo
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-blue-50 border-blue-200 text-blue-700'
              }`}
            >
              {esModoEnVivo ? (
                <>
                  <Radio size={13} className="animate-pulse" />
                  En vivo · {salonesEnUso.length}{' '}
                  {salonesEnUso.length === 1 ? 'salón ocupado' : 'salones ocupados'}
                </>
              ) : (
                <>
                  <Clock size={13} />
                  {ETIQUETAS_DIA[diaQuery] || diaQuery} ·{' '}
                  {horaQuery === 'todos' ? 'Todo el día' : formatearHora12h(horaQuery)} ·{' '}
                  {salonesEnUso.length}{' '}
                  {salonesEnUso.length === 1 ? 'salón ocupado' : 'salones ocupados'}
                </>
              )}
            </span>
          </div>

          <p className="text-sm text-gray-500 mt-1 capitalize">
            {fechaTexto} • <strong className="text-gray-700">{horaTexto}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-200 hover:border-emerald-400 text-gray-700 text-sm font-semibold shadow-sm transition self-start lg:self-auto disabled:opacity-60"
        >
          <RefreshCw size={15} className={isFetching ? 'animate-spin text-emerald-600' : ''} />
          {isFetching ? 'Actualizando...' : 'Actualizar ahora'}
        </button>
      </div>

      {/* ─── Barra de filtros (Día, Hora, Bloque, Piso, Búsqueda) ─ */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-4 shadow-sm space-y-3.5">
        {/* Selector de Día y Hora específica */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pb-3 border-b border-gray-100 flex-wrap">
          <div className="flex items-center gap-2">
            <label
              htmlFor="consulta-dia"
              className="text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap flex items-center gap-1"
            >
              <CalendarDays size={13} className="text-emerald-600" />
              Día:
            </label>
            <select
              id="consulta-dia"
              value={diaConsulta}
              onChange={(e) => {
                setDiaConsulta(e.target.value)
                setFiltroBloque('todos')
                setFiltroPiso('todos')
              }}
              className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {DIAS_CONSULTA.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                  {d.value === diaActual ? ' (Hoy)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="consulta-hora"
              className="text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap flex items-center gap-1"
            >
              <Clock size={13} className="text-emerald-600" />
              Hora:
            </label>
            <select
              id="consulta-hora"
              value={horaConsulta}
              onChange={(e) => {
                setHoraConsulta(e.target.value)
                setFiltroBloque('todos')
                setFiltroPiso('todos')
              }}
              className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ahora">
                En vivo (hora actual — {formatearHora12h(horaActualMinuto)})
              </option>
              <option value="todos">Todo el día (todas las franjas)</option>
              {HORAS_CONSULTA.map((h) => (
                <option key={h.value} value={h.value}>
                  {h.label}
                </option>
              ))}
            </select>
          </div>

          {!esModoEnVivo && (
            <button
              type="button"
              onClick={volverAEnVivo}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold transition whitespace-nowrap"
            >
              <Radio size={13} />
              Volver a ahora (en vivo)
            </button>
          )}
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Buscador */}
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-600"
            />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por salón, materia o docente..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Selector de Piso */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">
              Piso:
            </label>
            <select
              value={filtroPiso}
              onChange={(e) => setFiltroPiso(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="todos">Todos los pisos</option>
              {pisosDisponibles.map((p) => (
                <option key={p} value={p}>
                  Piso {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pills de Bloques */}
        {bloquesDisponibles.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-gray-100">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider mr-1 flex items-center gap-1">
              <Building2 size={13} /> Bloques:
            </span>
            <button
              type="button"
              onClick={() => {
                setFiltroBloque('todos')
                setFiltroPiso('todos')
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                filtroBloque === 'todos'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Todos ({salonesEnUso.length})
            </button>
            {bloquesDisponibles.map((b) => {
              const count = salonesEnUso.filter((s) => s.bloque === b).length
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    setFiltroBloque(b)
                    setFiltroPiso('todos')
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    filtroBloque === b
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {b} ({count})
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* ─── Contenido agrupado por Bloque y Piso ────────────── */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm text-gray-400">
          Consultando salones ocupados en este momento...
        </div>
      ) : estructuraPorBloque.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={32} />
          </div>
          <h3 className="text-lg font-bold text-gray-800">
            {salonesEnUso.length === 0
              ? esModoEnVivo
                ? 'No hay salones ocupados en este preciso momento'
                : 'No hay salones ocupados en el horario consultado'
              : 'Sin resultados para el filtro aplicado'}
          </h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
            {salonesEnUso.length === 0
              ? horaQuery === 'todos'
                ? `No existen clases ni solicitudes activas programadas para el ${ETIQUETAS_DIA[diaQuery] || diaQuery}.`
                : `No existen clases ni solicitudes activas para el ${ETIQUETAS_DIA[diaQuery] || diaQuery} a las ${formatearHora12h(horaQuery)}.`
              : 'Prueba seleccionando otro bloque, piso o limpiando la búsqueda.'}
          </p>
          {salonesEnUso.length === 0 && horaQuery !== 'todos' && (
            <button
              type="button"
              onClick={() => setHoraConsulta('todos')}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
            >
              <CalendarDays size={14} />
              Ver todos los salones usados el {ETIQUETAS_DIA[diaQuery] || diaQuery}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {estructuraPorBloque.map((grupoBloque) => {
            const estaAbierto =
              Boolean(bloquesAbiertos[grupoBloque.bloque]) ||
              filtroBloque !== 'todos' ||
              busqueda.trim().length > 0

            return (
              <section
                key={grupoBloque.bloque}
                className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden"
              >
                {/* Header desplegable del Bloque (recogido por defecto) */}
                <button
                  type="button"
                  onClick={() => toggleBloque(grupoBloque.bloque)}
                  aria-expanded={estaAbierto}
                  className={`w-full text-left px-5 py-4 bg-gradient-to-r from-emerald-50 to-white hover:from-emerald-100/70 transition flex items-center justify-between flex-wrap gap-2 ${
                    estaAbierto ? 'border-b border-gray-100' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                      <Building2 size={18} />
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold text-gray-900">
                        {grupoBloque.bloque}
                      </h2>
                      <p className="text-xs text-gray-500">
                        {grupoBloque.pisos.length}{' '}
                        {grupoBloque.pisos.length === 1 ? 'piso con clases' : 'pisos con clases'}
                        {' · '}
                        {estaAbierto ? 'Clic para recoger' : 'Clic para desplegar'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                      {grupoBloque.total}{' '}
                      {grupoBloque.total === 1 ? 'salón en uso' : 'salones en uso'}
                    </span>
                    <span className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 flex items-center justify-center">
                      <ChevronDown
                        size={17}
                        className={`transition-transform duration-200 ${
                          estaAbierto ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </div>
                </button>

                {/* Pisos dentro del bloque (solo visibles al desplegar) */}
                {estaAbierto && (
                  <div className="divide-y divide-gray-100">
                    {grupoBloque.pisos.map((grupoPiso) => (
                      <div key={`${grupoBloque.bloque}-p${grupoPiso.piso}`} className="p-5">
                        <div className="flex items-center gap-2 mb-3.5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold uppercase tracking-wider">
                            <Layers size={13} /> Piso {grupoPiso.piso}
                          </span>
                          <span className="text-xs text-gray-400 font-medium">
                            {grupoPiso.salones.length}{' '}
                            {grupoPiso.salones.length === 1 ? 'salón ocupado' : 'salones ocupados'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                          {grupoPiso.salones.map((s) => (
                            <button
                              key={`${s.origen}-${s.salon_id}-${s.registro_id}`}
                              type="button"
                              onClick={() => setSalonSeleccionado(s)}
                              className="text-left p-4 rounded-2xl border border-red-200/80 bg-red-50/30 hover:bg-white hover:border-red-400 hover:shadow-md transition group"
                            >
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-gray-900">
                                  <DoorOpen size={17} className="text-red-600" />
                                  Salón {s.salon}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    s.origen === 'solicitud'
                                      ? 'bg-blue-100 text-blue-700'
                                      : 'bg-red-100 text-red-700'
                                  }`}
                                >
                                  {s.origen === 'solicitud' ? 'Solicitud' : 'En clase'}
                                </span>
                              </div>

                              <p className="text-xs font-bold text-gray-800 truncate">
                                {s.materia_codigo ? `${s.materia_codigo} · ` : ''}
                                {s.materia}
                              </p>

                              <p className="text-xs text-gray-600 mt-1 truncate flex items-center gap-1.5">
                                <GraduationCap size={13} className="text-emerald-600 shrink-0" />
                                <span className="truncate">{s.docente_nombre}</span>
                              </p>

                              <div className="mt-3 pt-2.5 border-t border-red-100 flex items-center justify-between text-[11px] font-semibold">
                                <span className="text-red-700 flex items-center gap-1">
                                  <Clock size={12} />
                                  {formatearHora12h(s.hora_inicio)}
                                  {s.hora_fin ? ` – ${formatearHora12h(s.hora_fin)}` : ''}
                                </span>
                                <span className="text-emerald-700 group-hover:underline">
                                  Ver detalle →
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}

      {/* ─── Modal de detalle al pulsar sobre un salón ───────── */}
      {salonSeleccionado && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSalonSeleccionado(null)}
        >
          <div
            className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-gray-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header modal */}
            <div className="px-6 py-4 bg-gradient-to-r from-red-50 to-white border-b border-gray-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-600 text-white flex items-center justify-center shadow-sm">
                  <DoorOpen size={22} />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-gray-900">
                    Salón {salonSeleccionado.salon}
                  </h2>
                  <p className="text-xs text-gray-500 font-medium">
                    {salonSeleccionado.bloque} • Piso {salonSeleccionado.piso}
                    {salonSeleccionado.capacidad
                      ? ` • Capacidad: ${salonSeleccionado.capacidad}`
                      : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSalonSeleccionado(null)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-red-100 text-gray-500 hover:text-red-600 flex items-center justify-center transition"
                aria-label="Cerrar detalle"
              >
                <X size={18} />
              </button>
            </div>

            {/* Cuerpo modal: Hora inicio, Asignatura y Docente */}
            <div className="p-6 space-y-4">
              {/* Hora de inicio y franja */}
              <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white text-red-600 border border-red-200 flex items-center justify-center shrink-0">
                    <Clock size={20} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-red-700 uppercase tracking-wider">
                      Hora de inicio de la clase
                    </p>
                    <p className="text-lg font-extrabold text-gray-900">
                      {formatearHora12h(salonSeleccionado.hora_inicio)}
                    </p>
                  </div>
                </div>
                {salonSeleccionado.hora_fin && (
                  <span className="px-3 py-1 rounded-full bg-white border border-red-200 text-xs font-bold text-red-700">
                    Franja: {formatearHora12h(salonSeleccionado.hora_inicio)} –{' '}
                    {formatearHora12h(salonSeleccionado.hora_fin)}
                  </span>
                )}
              </div>

              {/* Asignatura */}
              <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200">
                <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen size={13} /> Asignatura en curso
                </p>
                <p className="text-base font-extrabold text-gray-900 mt-1">
                  {salonSeleccionado.materia_codigo
                    ? `${salonSeleccionado.materia_codigo} · `
                    : ''}
                  {salonSeleccionado.materia}
                </p>
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  {salonSeleccionado.grupo && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800 text-xs font-semibold">
                      <Users size={12} /> Grupo {salonSeleccionado.grupo}
                    </span>
                  )}
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white border border-gray-200 text-gray-600 text-xs font-semibold">
                    {salonSeleccionado.origen === 'solicitud'
                      ? 'Solicitud aprobada'
                      : 'Horario oficial'}
                  </span>
                </div>
              </div>

              {/* Docente */}
              <div
                className={`p-4 rounded-2xl border ${
                  salonSeleccionado.docente_registrado
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-slate-100 border-dashed border-slate-300'
                }`}
              >
                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                  <GraduationCap size={14} /> Docente que brinda la asignatura
                </p>
                <div className="flex items-center justify-between gap-2 mt-1.5 flex-wrap">
                  <p className="text-base font-extrabold text-gray-900">
                    {salonSeleccionado.docente_nombre}
                  </p>
                  {!salonSeleccionado.docente_registrado && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[11px] font-bold">
                      <UserX size={11} /> Sin registro
                    </span>
                  )}
                </div>
                {salonSeleccionado.docente_email && (
                  <p className="text-xs text-gray-600 mt-1 flex items-center gap-1.5">
                    <Mail size={13} className="text-slate-500 shrink-0" />
                    <span>{salonSeleccionado.docente_email}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSalonSeleccionado(null)}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
