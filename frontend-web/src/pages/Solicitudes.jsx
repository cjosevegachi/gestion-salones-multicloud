import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getSolicitudes,
  aprobarSolicitud,
  rechazarSolicitud,
  finalizarSolicitud,
  getSolicitudesApertura,
  actualizarEstadoApertura,
} from '../api/endpoints'
import useAuthStore from '../store/authStore'
import { KeyRound, CheckCircle2, DoorOpen } from 'lucide-react'

const colores = {
  pendiente:  'bg-amber-50 text-amber-700',
  aprobada:   'bg-green-50 text-green-700',
  rechazada:  'bg-red-50 text-red-700',
  finalizada: 'bg-gray-100 text-gray-600',
}

const ETIQUETAS_DIA = {
  lunes: 'Lunes',
  martes: 'Martes',
  miercoles: 'Miércoles',
  jueves: 'Jueves',
  viernes: 'Viernes',
  sabado: 'Sábado',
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

export default function Solicitudes() {
  const queryClient = useQueryClient()
  const { usuario } = useAuthStore()
  const esStaff =
    usuario?.rol?.toLowerCase() === 'monitor' ||
    usuario?.rol?.toLowerCase() === 'administrador'

  const { data: solicitudes = [], isLoading } = useQuery({
    queryKey: [esStaff ? 'solicitudes' : 'solicitudes-docente'],
    queryFn: () => getSolicitudes().then(r => r.data),
    refetchInterval: 10000,
  })

  const finalizar = useMutation({
    mutationFn: finalizarSolicitud,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['solicitudes-docente'] })
      queryClient.invalidateQueries({ queryKey: ['horario-docente-mios'] })
      queryClient.invalidateQueries({ queryKey: ['disponibilidad-solicitud'] })
      queryClient.invalidateQueries({ queryKey: ['salones-en-uso-ahora'] })
      queryClient.invalidateQueries({ queryKey: ['salones'] })
      queryClient.invalidateQueries({ queryKey: ['mi-historial-docente'] })
    },
    onError: (err) => {
      alert(err.response?.data?.error || 'No se pudo liberar el salón.')
    },
  })

  const { data: aperturas = [] } = useQuery({
    queryKey: ['aperturas-monitor'],
    queryFn: () => getSolicitudesApertura().then(r => r.data),
    refetchInterval: 5000,
  })

  const atenderApertura = useMutation({
    mutationFn: ({ id, estado }) => actualizarEstadoApertura(id, estado),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['aperturas-monitor'] })
      queryClient.invalidateQueries({ queryKey: ['movimientosSistema'] })
    },
    onError: (err) => {
      alert(err.response?.data?.error || 'No se pudo actualizar la solicitud de apertura.')
    },
  })

  const aprobar = useMutation({
    mutationFn: aprobarSolicitud,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['solicitudes'] })
      queryClient.invalidateQueries({ queryKey: ['salones'] })
      queryClient.invalidateQueries({ queryKey: ['salones-en-uso-ahora'] })
      queryClient.invalidateQueries({ queryKey: ['horario-general'] })
      queryClient.invalidateQueries({ queryKey: ['horario-docente-mios'] })
      queryClient.invalidateQueries({ queryKey: ['movimientosSistema'] })
    },
    onError: (err) => {
      alert(err.response?.data?.error || 'No se pudo aprobar la solicitud.')
    },
  })

  const rechazar = useMutation({
    mutationFn: rechazarSolicitud,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['solicitudes'] })
      queryClient.invalidateQueries({ queryKey: ['movimientosSistema'] })
    },
  })

  if (isLoading) return <p className="text-sm text-gray-400">Cargando...</p>

  const aperturasActivas = aperturas.filter(
    a => a.estado === 'pendiente' || a.estado === 'en_camino'
  )
  const pendientes  = solicitudes.filter(s => s.estado === 'pendiente')
  const historial   = solicitudes.filter(s => s.estado !== 'pendiente')

  return (
    <div className="w-full max-w-full">
      <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-6">Solicitudes</h2>

      {/* ── Solicitudes de apertura de salones (Monitor) ─────── */}
      {esStaff && (
        <>
          <h3 className="text-xs sm:text-sm font-bold text-emerald-700 uppercase tracking-wider mb-3 flex items-center gap-2">
            <KeyRound size={15} />
            Solicitudes de apertura de salones ({aperturasActivas.length})
          </h3>

          <div className="bg-white rounded-2xl border border-emerald-200/80 shadow-sm overflow-hidden mb-8">
            <div className="divide-y divide-gray-100">
              {aperturasActivas.length === 0 ? (
                <p className="px-4 sm:px-6 py-8 text-sm text-gray-400 text-center">
                  No hay solicitudes de apertura de salones pendientes.
                </p>
              ) : (
                aperturasActivas.map(a => (
                  <div
                    key={a.id}
                    className="p-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-emerald-50/30 transition"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm sm:text-base font-bold text-gray-900">
                          Salón {a.salon} ({a.bloque || 'Bloque'} · Piso {a.piso || 1})
                        </p>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                            a.estado === 'pendiente'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {a.estado === 'pendiente' ? 'Pendiente de abrir' : 'Monitor en camino'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-gray-600 mt-1">
                        Docente: <strong>{a.docente}</strong>
                        {a.materia ? ` · ${a.materia}` : ''}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Solicitado: {new Date(a.creado_en).toLocaleString('es-CO')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                      {a.estado === 'pendiente' && (
                        <button
                          type="button"
                          onClick={() => atenderApertura.mutate({ id: a.id, estado: 'en_camino' })}
                          disabled={atenderApertura.isPending}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 sm:py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl transition disabled:opacity-50"
                        >
                          <DoorOpen size={14} />
                          Voy en camino
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => atenderApertura.mutate({ id: a.id, estado: 'abierto' })}
                        disabled={atenderApertura.isPending}
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 sm:py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold rounded-xl transition disabled:opacity-50"
                      >
                        <CheckCircle2 size={14} />
                        Salón abierto
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {/* ── Pendientes ─────────────────────────────────────── */}
      <h3 className="text-xs sm:text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">
        Pendientes ({pendientes.length})
      </h3>

      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden mb-8">
        <div className="divide-y divide-gray-100">
          {pendientes.length === 0 ? (
            <p className="px-4 sm:px-6 py-10 text-sm text-gray-400 text-center">
              No hay solicitudes pendientes
            </p>
          ) : (
            pendientes.map(s => (
              <div key={s.id} className="p-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-gray-50/50 transition">
                <div className="flex-1 min-w-0">
                  <p className="text-sm sm:text-base font-semibold text-gray-900">{s.docente}</p>
                  <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                    {s.salon} · {s.bloque} · {s.materia}
                  </p>
                  {s.dia_solicitado && s.hora_inicio_solicitada && s.hora_fin_solicitada && (
                    <p className="text-xs text-emerald-700 font-semibold mt-0.5">
                      Horario solicitado: {ETIQUETAS_DIA[s.dia_solicitado] || s.dia_solicitado} ·{' '}
                      {formatearHora12h(s.hora_inicio_solicitada)} – {formatearHora12h(s.hora_fin_solicitada)}
                    </p>
                  )}
                  <p className="text-xs text-gray-400 mt-0.5">
                    Solicitado: {new Date(s.hora_solicitud).toLocaleString('es-CO')}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                  {esStaff ? (
                    <>
                      <button
                        onClick={() => aprobar.mutate(s.id)}
                        disabled={aprobar.isPending}
                        className="flex-1 sm:flex-initial px-4 py-2 sm:py-1.5 bg-green-600 hover:bg-green-700 text-white text-xs sm:text-sm font-semibold rounded-xl transition disabled:opacity-50"
                      >
                        Aprobar
                      </button>
                      <button
                        onClick={() => rechazar.mutate(s.id)}
                        disabled={rechazar.isPending}
                        className="flex-1 sm:flex-initial px-4 py-2 sm:py-1.5 bg-red-100 hover:bg-red-200 text-red-700 text-xs sm:text-sm font-semibold rounded-xl transition disabled:opacity-50"
                      >
                        Rechazar
                      </button>
                    </>
                  ) : (
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-amber-50 text-amber-700">
                      En espera de respuesta
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Respuestas / Historial reciente ─────────────────── */}
      <h3 className="text-xs sm:text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">
        {esStaff ? 'Recientes' : `Respuestas recibidas (${historial.length})`}
      </h3>
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden">
        <div className="divide-y divide-gray-100">
          {historial.length === 0 ? (
            <p className="px-4 sm:px-6 py-8 text-sm text-gray-400 text-center">
              {esStaff ? 'Sin historial reciente' : 'Aún no tienes solicitudes respondidas.'}
            </p>
          ) : (
            historial.slice(0, 20).map(s => (
              <div key={s.id} className="p-4 sm:px-6 sm:py-4 flex items-center justify-between gap-3 flex-wrap hover:bg-gray-50/50 transition">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {esStaff ? s.docente : s.materia}
                  </p>
                  <p className="text-xs text-gray-500 truncate mt-0.5">
                    Salón {s.salon} ({s.bloque || 'Bloque'}){esStaff ? ` · ${s.materia}` : ''}
                  </p>
                  {s.dia_solicitado && s.hora_inicio_solicitada && s.hora_fin_solicitada && (
                    <p className="text-xs text-emerald-700 font-semibold mt-0.5">
                      {ETIQUETAS_DIA[s.dia_solicitado] || s.dia_solicitado} ·{' '}
                      {formatearHora12h(s.hora_inicio_solicitada)} – {formatearHora12h(s.hora_fin_solicitada)}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-xs font-semibold px-3 py-1 rounded-full capitalize ${colores[s.estado]}`}>
                    {s.estado}
                  </span>
                  {!esStaff && s.estado === 'aprobada' && (
                    <button
                      type="button"
                      onClick={() => finalizar.mutate(s.id)}
                      disabled={finalizar.isPending}
                      className="px-3 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg transition disabled:opacity-50"
                    >
                      Liberar salón
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

