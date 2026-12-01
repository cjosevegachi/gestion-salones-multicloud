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
  Users,
  Search,
  RefreshCw,
  X,
  CheckCircle2,
  CalendarDays,
  BookOpen,
  GraduationCap,
  ChevronDown,
} from 'lucide-react'

const DIAS_JS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']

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

export default function SalonesDisponibles() {
  const navigate = useNavigate()
  const [ahora, setAhora] = useState(() => new Date())
  const [filtroBloque, setFiltroBloque] = useState('todos')
  const [filtroPiso, setFiltroPiso] = useState('todos')
  const [soloLibresTodoElDia, setSoloLibresTodoElDia] = useState(false)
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

  const {
    data,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['salones-en-uso-ahora', diaActual, horaActualMinuto],
    queryFn: () =>
      getSalonesEnUsoAhora({
        dia: diaActual,
        hora: horaActualMinuto,
      }).then((r) => r.data),
    refetchInterval: 30000,
  })

  const salonesDisponibles = useMemo(
    () => data?.salones_disponibles || [],
    [data]
  )
  const totalSalones = data?.total_salones ?? salonesDisponibles.length

  const bloquesDisponibles = useMemo(() => {
    const set = new Set(salonesDisponibles.map((s) => s.bloque).filter(Boolean))
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
  }, [salonesDisponibles])

  const pisosDisponibles = useMemo(() => {
    const base =
      filtroBloque === 'todos'
        ? salonesDisponibles
        : salonesDisponibles.filter((s) => s.bloque === filtroBloque)
    const set = new Set(base.map((s) => Number(s.piso) || 1))
    return Array.from(set).sort((a, b) => a - b)
  }, [salonesDisponibles, filtroBloque])

  const salonesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return salonesDisponibles.filter((s) => {
      if (filtroBloque !== 'todos' && s.bloque !== filtroBloque) return false
      if (filtroPiso !== 'todos' && String(s.piso) !== String(filtroPiso)) return false
      if (soloLibresTodoElDia && s.proxima_clase_hoy) return false
      if (!q) return true
      const texto = `${s.salon} ${s.bloque} piso ${s.piso} capacidad ${s.capacidad}`.toLowerCase()
      return texto.includes(q)
    })
  }, [salonesDisponibles, filtroBloque, filtroPiso, soloLibresTodoElDia, busqueda])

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
            salones: [...salones].sort((a, b) =>
              String(a.salon).localeCompare(String(b.salon), 'es', { numeric: true })
            ),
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
              Salones disponibles ahora
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <CheckCircle2 size={14} />
              {salonesDisponibles.length} libres de {totalSalones}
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

      {/* ─── Barra de filtros (Bloque, Piso, Búsqueda) ───────── */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-4 shadow-sm space-y-3.5">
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
              placeholder="Buscar por código de salón, bloque o piso..."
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

          {/* Toggle libres todo el resto del día */}
          <button
            type="button"
            onClick={() => setSoloLibresTodoElDia((prev) => !prev)}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border transition whitespace-nowrap ${
              soloLibresTodoElDia
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
            }`}
          >
            {soloLibresTodoElDia ? '✓ ' : ''}Libres todo el resto del día
          </button>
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
              Todos ({salonesDisponibles.length})
            </button>
            {bloquesDisponibles.map((b) => {
              const count = salonesDisponibles.filter((s) => s.bloque === b).length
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
          Consultando salones disponibles...
        </div>
      ) : estructuraPorBloque.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mx-auto mb-4">
            <DoorOpen size={30} />
          </div>
          <h3 className="text-lg font-bold text-gray-800">
            Sin salones disponibles para el filtro aplicado
          </h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
            Intenta cambiar el bloque, el piso o desactivar el filtro de disponibilidad total.
          </p>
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
                        {grupoBloque.pisos.length === 1
                          ? 'piso con salones libres'
                          : 'pisos con salones libres'}
                        {' · '}
                        {estaAbierto ? 'Clic para recoger' : 'Clic para desplegar'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                      {grupoBloque.total}{' '}
                      {grupoBloque.total === 1 ? 'salón disponible' : 'salones disponibles'}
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
                            {grupoPiso.salones.length === 1 ? 'salón libre' : 'salones libres'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                          {grupoPiso.salones.map((s) => (
                            <button
                              key={s.salon_id}
                              type="button"
                              onClick={() => setSalonSeleccionado(s)}
                              className="text-left p-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/25 hover:bg-white hover:border-emerald-400 hover:shadow-md transition group"
                            >
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-gray-900">
                                  <DoorOpen size={17} className="text-emerald-600" />
                                  Salón {s.salon}
                                </span>
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                                  Libre
                                </span>
                              </div>

                              <p className="text-xs text-gray-600 flex items-center gap-1.5">
                                <Users size={13} className="text-slate-500 shrink-0" />
                                <span>
                                  Capacidad: <strong>{s.capacidad || 30}</strong> estudiantes
                                </span>
                              </p>

                              <div className="mt-3 pt-2.5 border-t border-emerald-100 flex items-center justify-between gap-2 text-[11px] font-semibold">
                                {s.proxima_clase_hoy ? (
                                  <span className="text-amber-700 flex items-center gap-1 truncate">
                                    <Clock size={12} className="shrink-0" />
                                    <span className="truncate">
                                      Libre hasta {formatearHora12h(s.proxima_clase_hoy.hora_inicio)}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-emerald-700 flex items-center gap-1">
                                    <CheckCircle2 size={12} className="shrink-0" />
                                    Libre resto del día
                                  </span>
                                )}
                                <span className="text-emerald-700 shrink-0 group-hover:underline">
                                  Ver →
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

      {/* ─── Modal detalle del salón disponible ──────────────── */}
      {salonSeleccionado && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSalonSeleccionado(null)}
        >
          <div
            className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-gray-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-gradient-to-r from-emerald-50 to-white border-b border-gray-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                  <DoorOpen size={22} />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-gray-900">
                    Salón {salonSeleccionado.salon}
                  </h2>
                  <p className="text-xs text-gray-500 font-medium">
                    {salonSeleccionado.bloque} • Piso {salonSeleccionado.piso} • Capacidad:{' '}
                    {salonSeleccionado.capacidad || 30}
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

            <div className="p-6 space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
                <CheckCircle2 size={22} className="text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold text-emerald-900">
                    Disponible en este momento
                  </p>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    {salonSeleccionado.proxima_clase_hoy
                      ? `Sin clase en curso. Próxima clase programada hoy a las ${formatearHora12h(
                          salonSeleccionado.proxima_clase_hoy.hora_inicio
                        )}.`
                      : 'No tiene más clases programadas durante el resto del día.'}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5 mb-2.5">
                  <CalendarDays size={14} /> Próximas clases hoy en este salón (
                  {salonSeleccionado.clases_restantes_hoy?.length || 0})
                </h3>

                {!salonSeleccionado.clases_restantes_hoy?.length ? (
                  <p className="text-xs text-gray-500 p-3.5 rounded-xl bg-gray-50 border border-dashed border-gray-200">
                    Este salón permanecerá libre durante todo el resto de la jornada de hoy.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {salonSeleccionado.clases_restantes_hoy.map((c, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-gray-200 bg-white flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                            <BookOpen size={13} className="text-emerald-600 shrink-0" />
                            <span className="truncate">
                              {c.materia_codigo ? `${c.materia_codigo} · ` : ''}
                              {c.materia}
                            </span>
                          </p>
                          <p className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-1">
                            <GraduationCap size={12} className="shrink-0" />
                            <span className="truncate">{c.docente_nombre}</span>
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold whitespace-nowrap shrink-0">
                          {formatearHora12h(c.hora_inicio)} – {formatearHora12h(c.hora_fin)}
                        </span>
                      </div>
                    ))}
                  </div>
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
