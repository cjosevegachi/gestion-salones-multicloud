import '../styles/CargaAcademica.css'

import { useState, useRef, useEffect, useId, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  importarCargaAcademica,
  procesarLote,
  getResultadoLote,
  aprobarAsignacion,
  aprobarTodoElLote,
  verificarPasswordAdmin,
  liberarSalonesSemestre,
  getSalonesDisponiblesCarga,
  getSugerenciasLibresCarga,
  editarItemCarga,
  descartarItemCarga,
} from '../api/endpoints'

const DIAS_SEMANA = [
  { value: 'lunes',     label: 'Lunes' },
  { value: 'martes',    label: 'Martes' },
  { value: 'miercoles', label: 'Miércoles' },
  { value: 'jueves',    label: 'Jueves' },
  { value: 'viernes',   label: 'Viernes' },
  { value: 'sabado',    label: 'Sábado' },
]

const GRUPOS_OPCIONES = Array.from({ length: 10 }, (_, idx) => {
  const num = String(idx + 1)
  return { value: num, label: `Grupo ${num}` }
})

const HORA_MIN_JORNADA = 6 * 60   // 06:00 AM
const HORA_MAX_INICIO  = 21 * 60  // 09:00 PM
const HORA_MAX_FIN     = 22 * 60  // 10:00 PM

function aHora24ConSegundos(h) {
  if (!h) return '08:00:00'
  const str = String(h).trim()
  const match = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/)
  if (!match) return '08:00:00'
  const hh = Math.min(23, Math.max(0, parseInt(match[1], 10)))
  const mm = Math.min(59, Math.max(0, parseInt(match[2], 10)))
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`
}

function horaAMinutosUi(h) {
  const norm = aHora24ConSegundos(h)
  const [hh, mm] = norm.split(':').map(Number)
  return hh * 60 + mm
}

function minutosAHora24(min) {
  const hh = Math.floor(min / 60)
  const mm = min % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`
}

function formatearHora12h(h) {
  if (!h) return ''
  const norm = aHora24ConSegundos(h)
  const [hh, mm] = norm.split(':').map(Number)
  const periodo = hh >= 12 ? 'PM' : 'AM'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${periodo}`
}

function generarOpcionesHoraInicio(horaActual) {
  const lista = []
  for (let min = HORA_MIN_JORNADA; min <= HORA_MAX_INICIO; min += 60) {
    const val = minutosAHora24(min)
    lista.push({ value: val, label: formatearHora12h(val), minutos: min })
  }
  if (horaActual) {
    const actualNorm = aHora24ConSegundos(horaActual)
    const actualMin = horaAMinutosUi(actualNorm)
    if (actualMin < HORA_MAX_FIN && !lista.some(o => o.value === actualNorm)) {
      lista.push({ value: actualNorm, label: formatearHora12h(actualNorm), minutos: actualMin })
      lista.sort((a, b) => a.minutos - b.minutos)
    }
  }
  return lista
}

function generarOpcionesHoraFin(horaInicio) {
  const iniMin = horaAMinutosUi(horaInicio)
  const opciones = []
  for (const duracionHoras of [1, 2, 3]) {
    const finMin = iniMin + duracionHoras * 60
    if (finMin <= HORA_MAX_FIN) {
      const val = minutosAHora24(finMin)
      const sufijo = duracionHoras === 1 ? '1 hora' : `${duracionHoras} horas`
      opciones.push({
        value: val,
        label: `${formatearHora12h(val)} (${sufijo})`,
        duracionHoras,
      })
    }
  }
  return opciones
}

function ajustarHoraFinParaInicio(horaInicio, horaFinActual) {
  const opciones = generarOpcionesHoraFin(horaInicio)
  if (opciones.length === 0) return aHora24ConSegundos(horaFinActual)
  const actualNorm = aHora24ConSegundos(horaFinActual)
  if (opciones.some(o => o.value === actualNorm)) {
    return actualNorm
  }
  const porDefecto = opciones.find(o => o.duracionHoras === 2) || opciones[0]
  return porDefecto.value
}

function normalizarGrupoNumerico(valor) {
  const str = String(valor || '').trim()
  const match = str.match(/\d+/)
  if (match) {
    const num = parseInt(match[0], 10)
    if (num >= 1 && num <= 10) return String(num)
  }
  return '1'
}

function normalizarDiaUi(d) {
  return String(d || 'lunes')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

// ── Determina el color del semáforo según el estado de la fila ─
function colorSemaforo(fila) {
  if (fila.estado === 'aprobado' || fila.estado_aprobacion === 'aprobado') return 'verde'
  if (fila.estado === 'sin_solucion' || fila.estado === 'rechazado') return 'rojo'
  if (fila.estado === 'reasignado' || fila.tuvo_conflicto) return 'amarillo'
  return 'verde'
}

function etiquetaEstado(estado) {
  const mapa = {
    pendiente:     'Pendiente',
    sin_conflicto: 'Sin conflicto',
    reasignado:    'Reasignada',
    sin_solucion:  'Sin solución',
    aprobado:      'Aprobado',
    rechazado:     'Rechazado',
  }
  return mapa[estado] || estado
}

function obtenerMotivoBreve(fila) {
  if (fila.estado === 'aprobado' || fila.estado_aprobacion === 'aprobado') {
    const m = String(fila.motivo_cambio || fila.motivo || '').trim()
    if (/^aprobad/i.test(m)) return m
    return fila.tuvo_conflicto
      ? 'Aprobada tras reasignación automática'
      : 'Aprobada en el horario oficial'
  }
  const texto = fila.razon_sin_solucion || fila.motivo_cambio || fila.motivo
  if (texto) return texto
  if (fila.estado === 'sin_conflicto') return 'Sin conflictos detectados'
  if (fila.estado === 'pendiente') return 'Pendiente de procesar'
  return '—'
}

function esFilaConInconveniente(fila) {
  return fila.estado === 'sin_solucion' || fila.estado === 'rechazado'
}

function claveArchivo(file) {
  if (!file) return ''
  return `${file.name}::${file.size}::${file.lastModified}`
}

// ── Zona de subida del Excel ────────────────────────────────
function ZonaSubidaCarga({ onArchivo, archivo }) {
  const inputRef = useRef()

  function handleDrop(e) {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) onArchivo(file)
  }

  return (
    <div
      onDrop={handleDrop}
      onDragOver={e => e.preventDefault()}
      onClick={() => inputRef.current.click()}
      className={`zona-subida-carga ${archivo ? 'con-archivo' : ''}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="zona-subida-carga-input"
        onChange={e => onArchivo(e.target.files[0])}
      />
      {archivo ? (
        <p>✅ <strong>{archivo.name}</strong></p>
      ) : (
        <p>📂 Arrastra el Excel de carga académica aquí o haz clic para seleccionar</p>
      )}
    </div>
  )
}

// ── Modal nativo (<dialog>) de Reasignación Manual ──────────
function ModalReasignacion({ fila, loteId, onCerrar, onGuardado }) {
  const dialogRef = useRef(null)
  const titleId = useId()

  const diaInicial = fila ? normalizarDiaUi(fila.dia_propuesto || fila.dia_original || 'lunes') : 'lunes'
  const horaInicioInicial = fila
    ? aHora24ConSegundos(fila.hora_inicio_propuesta || fila.hora_inicio_original || '08:00:00')
    : '08:00:00'
  const horaFinInicial = fila
    ? ajustarHoraFinParaInicio(
        horaInicioInicial,
        aHora24ConSegundos(fila.hora_fin_propuesta || fila.hora_fin_original || '10:00:00')
      )
    : '10:00:00'
  const salonInicial = fila ? String(fila.salon_propuesto_id || fila.salon_original_id || '') : ''
  const motivoInicial = fila ? obtenerMotivoBreve(fila) : ''

  const [dia, setDia] = useState(diaInicial)
  const [horaInicio, setHoraInicio] = useState(horaInicioInicial)
  const [horaFin, setHoraFin] = useState(horaFinInicial)
  const [salonManualId, setSalonManualId] = useState(null)
  const [salonBaseId, setSalonBaseId] = useState(salonInicial)
  const [docenteEmail, setDocenteEmail] = useState(fila?.docente_email || '')
  const [grupo, setGrupo] = useState(normalizarGrupoNumerico(fila?.grupo))
  const [estudiantes, setEstudiantes] = useState(Number(fila?.estudiantes) || 0)
  const [forzarAprobacion, setForzarAprobacion] = useState(false)
  const [alertaConflicto, setAlertaConflicto] = useState(motivoInicial)
  const [tipoConflicto, setTipoConflicto] = useState(
    /cruce de docente|docente ya/i.test(motivoInicial) ? 'docente' : null
  )
  const [errorForm, setErrorForm] = useState('')

  // Sincronizar únicamente la apertura/cierre del elemento DOM <dialog> nativo
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (fila && !dialog.open) {
      dialog.showModal()
    } else if (!fila && dialog.open) {
      dialog.close()
    }
  }, [fila])

  const opcionesHoraInicio = useMemo(
    () => generarOpcionesHoraInicio(horaInicio),
    [horaInicio]
  )

  const opcionesHoraFin = useMemo(
    () => generarOpcionesHoraFin(horaInicio),
    [horaInicio]
  )

  const rangoValido = Boolean(
    dia &&
    horaInicio &&
    horaFin &&
    horaAMinutosUi(horaFin) > horaAMinutosUi(horaInicio)
  )

  // Consulta en vivo de salones disponibles (se recarga al cambiar día, horas o estudiantes)
  const {
    data: salones = [],
    isFetching: cargandoSalones,
    isError: errorSalones,
  } = useQuery({
    queryKey: ['salones-disponibles-carga', loteId, fila?.carga_id, dia, horaInicio, horaFin, estudiantes],
    queryFn: () =>
      getSalonesDisponiblesCarga({
        dia,
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        estudiantes,
        lote_id: loteId,
        exclude_item_id: fila?.carga_id,
      }).then(r => r.data),
    enabled: Boolean(fila && rangoValido),
    staleTime: 0,
  })

  const duracionHorasActual = useMemo(() => {
    const diff = Math.round((horaAMinutosUi(horaFin) - horaAMinutosUi(horaInicio)) / 60)
    return Math.min(3, Math.max(1, diff || 2))
  }, [horaInicio, horaFin])

  // Consulta en vivo de opciones 100% libres (sin cruces de docente, grupo ni salón)
  const {
    data: sugerenciasLibres = [],
    isFetching: cargandoSugerencias,
  } = useQuery({
    queryKey: ['sugerencias-libres-carga', loteId, fila?.carga_id, docenteEmail.trim(), estudiantes, duracionHorasActual],
    queryFn: () =>
      getSugerenciasLibresCarga({
        loteId,
        itemId: fila?.carga_id,
        docenteEmail: docenteEmail.trim(),
        estudiantes,
        duracionHoras: duracionHorasActual,
      }).then(r => r.data),
    enabled: Boolean(fila),
    staleTime: 0,
  })

  function handleAplicarSugerencia(sug) {
    setDia(sug.dia)
    setHoraInicio(sug.hora_inicio)
    setHoraFin(sug.hora_fin)
    setSalonBaseId(String(sug.salon_id))
    setSalonManualId(String(sug.salon_id))
    setErrorForm('')
  }

  function etiquetaDiaBonita(diaKey) {
    return DIAS_SEMANA.find(d => d.value === diaKey)?.label || diaKey
  }

  // Derivar el salón seleccionado: si el usuario cambió día/franja y el salón previo estaba
  // ocupado (o vacío), selecciona automáticamente el primer salón disponible con capacidad.
  const salonId = useMemo(() => {
    if (salonManualId !== null) return salonManualId
    if (!cargandoSalones && salones.length > 0) {
      const actual = salones.find(s => String(s.id) === String(salonBaseId))
      if (!actual || !actual.disponible) {
        const candidato = salones.find(s => s.disponible && s.cumple_capacidad)
        if (candidato) return String(candidato.id)
      }
    }
    return salonBaseId
  }, [salonManualId, cargandoSalones, salones, salonBaseId])

  function handleCambioDia(nuevoDia) {
    setSalonBaseId(salonId)
    setSalonManualId(null)
    setDia(nuevoDia)
  }

  function handleCambioHoraInicio(nuevaHoraInicio) {
    const nuevaHoraFin = ajustarHoraFinParaInicio(nuevaHoraInicio, horaFin)
    setSalonBaseId(salonId)
    setSalonManualId(null)
    setHoraInicio(nuevaHoraInicio)
    setHoraFin(nuevaHoraFin)
  }

  function handleCambioHoraFin(nuevaHoraFin) {
    setSalonBaseId(salonId)
    setSalonManualId(null)
    setHoraFin(nuevaHoraFin)
  }

  const guardarMutation = useMutation({
    mutationFn: (payload) => editarItemCarga(fila.carga_id, payload),
    onSuccess: (res) => {
      const data = res.data
      if (data.tiene_solucion) {
        setErrorForm('')
        setTipoConflicto(null)
        onGuardado(data)
        dialogRef.current?.close()
      } else {
        setAlertaConflicto(data.motivo || 'La fila aún presenta un conflicto.')
        setTipoConflicto(data.tipo_conflicto || (/cruce de docente|docente ya/i.test(data.motivo || '') ? 'docente' : null))
        setErrorForm(data.mensaje || 'Se detectó un conflicto al revalidar.')
        onGuardado(data, { mantenerAbierto: true })
      }
    },
    onError: (err) => {
      const msgReal =
        err.response?.data?.error ||
        err.response?.data?.detalle ||
        err.message ||
        'Error al guardar y revalidar la fila.'
      setErrorForm(msgReal)
    },
  })

  function handleSubmit(e) {
    e.preventDefault()
    setErrorForm('')

    if (!rangoValido) {
      setErrorForm('La hora de fin debe ser mayor a la hora de inicio.')
      return
    }
    if (!salonId) {
      setErrorForm('Selecciona un salón disponible de la lista.')
      return
    }

    guardarMutation.mutate({
      salon_asignado: Number(salonId),
      dia,
      hora_inicio: horaInicio,
      hora_fin: horaFin,
      docente_email: docenteEmail.trim(),
      grupo,
      estudiantes: Number(estudiantes) || 0,
      forzar_aprobacion: forzarAprobacion,
    })
  }

  const salonesDisponibles = salones.filter(s => s.disponible)
  const salonesOcupados = salones.filter(s => !s.disponible)
  const salonSeleccionado = salones.find(s => String(s.id) === String(salonId))

  const tipoAlerta = fila && esFilaConInconveniente(fila) ? 'peligro' : 'advertencia'
  const esCruceDocente = tipoConflicto === 'docente' || /cruce de docente|docente ya/i.test(alertaConflicto)

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="modal-reasignacion"
      onClose={() => {
        if (fila) onCerrar()
      }}
    >
      {fila && (
        <div className="modal-reasignacion-contenido">
          <div className="modal-reasignacion-header">
            <div>
              <h1 id={titleId} className="modal-reasignacion-titulo">
                Resolver / Reasignar clase
              </h1>
              <p className="modal-reasignacion-subtitulo">
                {fila.codigo_materia ? `${fila.codigo_materia} · ` : ''}
                <strong>{fila.nombre_materia}</strong>
                {` · Grupo ${grupo}`}
                {` · ${estudiantes || 0} est.`}
              </p>
            </div>
            <button
              type="button"
              className="modal-btn-cerrar"
              onClick={() => dialogRef.current?.close()}
              aria-label="Cerrar ventana"
            >
              ✕
            </button>
          </div>

          {/* Alerta con el motivo breve del conflicto */}
          <div className={`modal-alerta-conflicto ${tipoAlerta}`} role="status">
            <strong>Diagnóstico del conflicto:</strong> {alertaConflicto}
          </div>

          {esCruceDocente && (
            <div className="modal-guia-docente" role="note">
              <strong>Cómo resolverlo:</strong> El docente ya tiene clase en esta franja. Cambia el{' '}
              <strong>Día</strong> o la <strong>Hora inicio/fin</strong> para eliminar el cruce.
            </div>
          )}

          {/* Panel verde de opciones 100% libres recomendadas */}
          <div className="modal-sugerencias-box">
            <p className="modal-sugerencias-titulo">
              ✓ Espacios y horarios 100% disponibles (sin cruces de docente ni salón)
            </p>
            {cargandoSugerencias ? (
              <p className="modal-sugerencias-vacio">Buscando combinaciones libres...</p>
            ) : sugerenciasLibres.length === 0 ? (
              <p className="modal-sugerencias-vacio">
                No se encontraron franjas estándar libres con capacidad para {estudiantes || 0} estudiantes.
                Puedes elegir otro salón/horario manualmente o marcar forzar capacidad.
              </p>
            ) : (
              <div className="modal-sugerencias-grid">
                {sugerenciasLibres.map((sug, idx) => {
                  const seleccionada =
                    dia === sug.dia &&
                    horaInicio === sug.hora_inicio &&
                    horaFin === sug.hora_fin &&
                    String(salonId) === String(sug.salon_id)

                  return (
                    <button
                      key={`${sug.dia}-${sug.hora_inicio}-${sug.salon_id}-${idx}`}
                      type="button"
                      className={`btn-sugerencia-chip ${seleccionada ? 'seleccionada' : ''}`}
                      onClick={() => handleAplicarSugerencia(sug)}
                    >
                      <span className="sugerencia-principal">
                        {etiquetaDiaBonita(sug.dia)} · {sug.hora_label_12h}
                      </span>
                      <span className="sugerencia-salon">
                        {sug.salon_nombre} ({sug.bloque}, Cap. {sug.capacidad})
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="modal-form">
            {/* Franja horaria: Día, Hora inicio (12h AM/PM), Hora fin (1-3 horas) */}
            <div className="modal-grid-3">
              <label className="modal-campo">
                <span>Día</span>
                <select value={dia} onChange={e => handleCambioDia(e.target.value)} required>
                  {DIAS_SEMANA.map(d => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </label>

              <label className="modal-campo">
                <span>Hora inicio</span>
                <select
                  value={horaInicio}
                  onChange={e => handleCambioHoraInicio(e.target.value)}
                  required
                >
                  {opcionesHoraInicio.map(op => (
                    <option key={op.value} value={op.value}>{op.label}</option>
                  ))}
                </select>
              </label>

              <label className="modal-campo">
                <span>Hora fin</span>
                <select
                  value={horaFin}
                  onChange={e => handleCambioHoraFin(e.target.value)}
                  required
                >
                  {opcionesHoraFin.map(op => (
                    <option key={op.value} value={op.value}>{op.label}</option>
                  ))}
                </select>
              </label>
            </div>

            {!rangoValido && (
              <p className="modal-error-inline">
                La hora de fin debe ser estrictamente mayor a la hora de inicio.
              </p>
            )}

            {/* Desplegable de salones disponibles */}
            <label className="modal-campo">
              <span>
                Salón asignado{' '}
                {cargandoSalones && <small className="modal-cargando">(actualizando disponibilidad...)</small>}
              </span>
              <select
                autoFocus
                value={salonId}
                onChange={e => setSalonManualId(e.target.value)}
                disabled={!rangoValido || cargandoSalones}
                required
              >
                <option value="">-- Selecciona un salón --</option>
                {salonesDisponibles.length > 0 && (
                  <optgroup label={`✓ Salones disponibles en este horario (${salonesDisponibles.length})`}>
                    {salonesDisponibles.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.cumple_capacidad ? '✓' : '⚠'} {s.nombre} ({s.bloque}, Piso {s.piso}) — {s.estado_detalle}
                      </option>
                    ))}
                  </optgroup>
                )}
                {salonesOcupados.length > 0 && (
                  <optgroup label={`✕ Ocupados en esta franja (${salonesOcupados.length})`}>
                    {salonesOcupados.map(s => (
                      <option key={s.id} value={s.id}>
                        ✕ {s.nombre} ({s.bloque}, Piso {s.piso}) — {s.estado_detalle}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            {errorSalones && (
              <p className="modal-error-inline">No se pudo cargar la disponibilidad de salones.</p>
            )}

            {salonSeleccionado && (
              <div
                className={`modal-salon-estado ${
                  !salonSeleccionado.disponible
                    ? 'ocupado'
                    : salonSeleccionado.cumple_capacidad
                      ? 'disponible'
                      : 'capacidad'
                }`}
              >
                <strong>{salonSeleccionado.nombre}</strong> ({salonSeleccionado.bloque}, Piso {salonSeleccionado.piso}):{' '}
                {salonSeleccionado.estado_detalle}
              </div>
            )}

            {/* Docente, Grupo (1-10), Estudiantes */}
            <div className="modal-grid-docente">
              <label className="modal-campo">
                <span>Correo del docente</span>
                <input
                  type="email"
                  value={docenteEmail}
                  onChange={e => setDocenteEmail(e.target.value)}
                  placeholder="docente@unicesar.edu.co"
                />
              </label>

              <label className="modal-campo">
                <span>Grupo</span>
                <select value={grupo} onChange={e => setGrupo(e.target.value)} required>
                  {GRUPOS_OPCIONES.map(g => (
                    <option key={g.value} value={g.value}>{g.label}</option>
                  ))}
                </select>
              </label>

              <label className="modal-campo">
                <span>Estudiantes</span>
                <input
                  type="number"
                  min="0"
                  value={estudiantes}
                  onChange={e => setEstudiantes(Math.max(0, parseInt(e.target.value, 10) || 0))}
                />
              </label>
            </div>

            {/* Forzar capacidad */}
            <label className="modal-checkbox">
              <input
                type="checkbox"
                checked={forzarAprobacion}
                onChange={e => setForzarAprobacion(e.target.checked)}
              />
              <span>Forzar asignación (solo ignora alerta de capacidad de estudiantes, no cruces de horario)</span>
            </label>

            {errorForm && (
              <div className="carga-aviso error" style={{ marginTop: 0 }}>
                {errorForm}
              </div>
            )}

            <div className="modal-acciones">
              <button
                type="button"
                className="modal-btn-cancelar"
                onClick={() => dialogRef.current?.close()}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="carga-btn-primario"
                style={{ marginTop: 0 }}
                disabled={guardarMutation.isPending || !rangoValido}
              >
                {guardarMutation.isPending ? 'Revalidando...' : 'Guardar y revalidar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </dialog>
  )
}

// ── Modal nativo (<dialog>) de Confirmación: Fin de Semestre ─
function ModalLiberarSalones({ abierto, onCerrar, onConfirmar, cargando, errorMsg }) {
  const dialogRef = useRef(null)
  const timerRef = useRef(null)
  const reqIdRef = useRef(0)
  const titleId = useId()
  const passwordInputId = useId()

  const [password, setPassword] = useState('')
  const [estadoPass, setEstadoPass] = useState('vacio') // 'vacio' | 'verificando' | 'valida' | 'invalida'
  const [mensajePass, setMensajePass] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (abierto) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [abierto])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  function validarContraServidor(valor) {
    const reqActual = ++reqIdRef.current
    setEstadoPass('verificando')
    setMensajePass('')

    verificarPasswordAdmin(valor)
      .then((res) => {
        if (reqActual !== reqIdRef.current) return
        if (res.data?.valida) {
          setEstadoPass('valida')
          setMensajePass('Contraseña de administrador verificada. Ya puedes confirmar la liberación.')
        } else {
          setEstadoPass('invalida')
          setMensajePass(res.data?.error || 'Contraseña incorrecta. No puedes liberar los salones.')
        }
      })
      .catch((err) => {
        if (reqActual !== reqIdRef.current) return
        setEstadoPass('invalida')
        setMensajePass(err.response?.data?.error || 'Error al verificar la contraseña.')
      })
  }

  function handlePasswordChange(e) {
    const valor = e.target.value
    setPassword(valor)
    if (timerRef.current) clearTimeout(timerRef.current)

    if (!valor.trim()) {
      reqIdRef.current += 1
      setEstadoPass('vacio')
      setMensajePass('')
      return
    }

    setEstadoPass('verificando')
    setMensajePass('')
    timerRef.current = setTimeout(() => {
      validarContraServidor(valor)
    }, 350)
  }

  const puedeConfirmar = Boolean(
    !cargando && password.trim() && estadoPass === 'valida'
  )

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="modal-reasignacion modal-liberar-semestre"
      onClose={() => {
        if (abierto) onCerrar()
      }}
    >
      {abierto && (
        <div className="modal-reasignacion-contenido">
          <div className="modal-reasignacion-header">
            <div>
              <h1 id={titleId} className="modal-reasignacion-titulo">
                Liberar salones (Fin de semestre)
              </h1>
              <p className="modal-reasignacion-subtitulo">
                Cierre del período académico actual
              </p>
            </div>
            <button
              type="button"
              className="modal-btn-cerrar"
              onClick={() => dialogRef.current?.close()}
              disabled={cargando}
              aria-label="Cerrar ventana"
            >
              ✕
            </button>
          </div>

          <div className="modal-alerta-conflicto advertencia" role="status">
            <strong>Atención:</strong> Esta acción finalizará las asignaciones horarias actuales y
            dejará <strong>TODOS los salones en estado Disponible</strong> para iniciar un nuevo
            semestre. Los bloques, salones, materias y docentes registrados se conservarán.
          </div>

          {/* Verificación obligatoria de contraseña de administrador */}
          <div className="liberar-auth-box">
            <label htmlFor={passwordInputId} className="liberar-auth-label">
              Contraseña de administrador (obligatoria)
            </label>
            <input
              id={passwordInputId}
              type="password"
              value={password}
              onChange={handlePasswordChange}
              placeholder="Ingresa tu contraseña de administrador..."
              autoComplete="current-password"
              autoFocus
              disabled={cargando}
              className={`liberar-auth-input ${
                estadoPass === 'valida'
                  ? 'valida'
                  : estadoPass === 'invalida'
                  ? 'invalida'
                  : ''
              }`}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (puedeConfirmar) {
                    onConfirmar(password)
                  } else if (password.trim() && estadoPass !== 'verificando') {
                    if (timerRef.current) clearTimeout(timerRef.current)
                    validarContraServidor(password)
                  }
                }
              }}
            />

            {estadoPass === 'verificando' && (
              <p className="liberar-auth-msg verificando">
                Verificando contraseña de administrador...
              </p>
            )}
            {estadoPass === 'valida' && (
              <p className="liberar-auth-msg valida">
                ✓ {mensajePass}
              </p>
            )}
            {estadoPass === 'invalida' && (
              <p className="liberar-auth-msg invalida">
                ✕ {mensajePass}
              </p>
            )}
            {estadoPass === 'vacio' && (
              <p className="liberar-auth-msg neutro">
                Por seguridad, el botón de confirmación permanecerá bloqueado hasta verificar tu contraseña.
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="carga-aviso error" style={{ marginTop: 0, marginBottom: '1rem' }}>
              {errorMsg}
            </div>
          )}

          <div className="modal-acciones">
            <button
              type="button"
              className="modal-btn-cancelar"
              onClick={() => dialogRef.current?.close()}
              disabled={cargando}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn-confirmar-liberar"
              onClick={() => {
                if (puedeConfirmar) onConfirmar(password)
              }}
              disabled={!puedeConfirmar}
              title={
                puedeConfirmar
                  ? 'Confirmar y liberar todos los salones'
                  : 'Ingresa la contraseña correcta de administrador para habilitar esta acción'
              }
            >
              {cargando ? 'Liberando salones...' : 'Confirmar y liberar todos los salones'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}

// ── Página principal ─────────────────────────────────────────
export default function CargaAcademica() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const redirectTimerRef = useRef(null)

  const [archivo, setArchivo]                     = useState(null)
  const [archivoImportadoKey, setArchivoImpKey]   = useState('')
  const [loteId, setLoteId]                       = useState(null)
  const [loteProcesadoLocal, setLoteProcesado]    = useState(false)
  const [avisoImportar, setAviso]                 = useState(null)
  const [avisoProcesar, setAvisoProcesar]         = useState(null)
  const [avisoAprobarTodo, setAvisoAprobar]       = useState(null)
  const [avisoTabla, setAvisoTabla]               = useState(null)
  const [avisoSemestre, setAvisoSemestre]         = useState(null)
  const [modalLiberarAbierto, setModalLib]        = useState(false)
  const [errorLiberar, setErrorLiberar]           = useState('')
  const [cargandoImportar, setCargI]              = useState(false)
  const [cargandoProcesar, setCargP]              = useState(false)
  const [filtroEstado, setFiltroEstado]           = useState('todos')
  const [filaEditando, setFilaEditando]           = useState(null)

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current)
      }
    }
  }, [])

  const columnasEsperadas = [
    'codigo_materia', 'nombre_materia', 'docente_email',
    'grupo', 'estudiantes', 'dia', 'hora_inicio', 'hora_fin', 'salon',
  ]

  // ── Resultado del lote (tabla) ───────────────────────────
  const { data: resultado = [], isLoading: cargandoResultado } = useQuery({
    queryKey: ['carga-resultado', loteId],
    queryFn: () => getResultadoLote(loteId).then(r => r.data),
    enabled: !!loteId,
  })

  function handleSeleccionarArchivo(nuevoArchivo) {
    if (!nuevoArchivo) return
    setArchivo(nuevoArchivo)
    if (claveArchivo(nuevoArchivo) !== archivoImportadoKey) {
      setAviso(null)
    }
  }

  // ── Importar Excel (Paso 1) ──────────────────────────────
  async function handleImportar() {
    if (!archivo) return
    setCargI(true)
    setAviso(null)
    setAvisoProcesar(null)
    setAvisoAprobar(null)
    setAvisoTabla(null)
    setFiltroEstado('todos')
    try {
      const formData = new FormData()
      formData.append('archivo', archivo)
      const { data } = await importarCargaAcademica(formData)
      setLoteId(data.lote_id)
      setArchivoImpKey(claveArchivo(archivo))
      setLoteProcesado(false)
      setAviso({
        tipo: data.errores?.length ? 'error' : 'exito',
        texto: `Se importaron ${data.insertadas} de ${data.total_filas} filas.` +
          (data.errores?.length ? ` ${data.errores.length} filas con error.` : ' Ahora continúa con el Paso 2 (Procesar lote).'),
      })
    } catch (err) {
      setAviso({ tipo: 'error', texto: err.response?.data?.error || 'Error al importar el archivo.' })
    } finally {
      setCargI(false)
    }
  }

  // ── Procesar lote (Paso 2: llama al motor de optimización)
  async function handleProcesar() {
    if (!loteId) return
    setCargP(true)
    setAvisoProcesar(null)
    setAvisoAprobar(null)
    setAvisoTabla(null)
    try {
      const { data } = await procesarLote(loteId)
      setLoteProcesado(true)
      setAvisoProcesar({
        tipo: 'exito',
        texto: `Lote procesado: ${data.resumen.sin_conflicto} sin conflicto, ` +
          `${data.resumen.reasignadas} reasignadas, ${data.resumen.sin_solucion} sin solución.`,
      })
      queryClient.invalidateQueries({ queryKey: ['carga-resultado', loteId] })
    } catch (err) {
      setAvisoProcesar({ tipo: 'error', texto: err.response?.data?.error || 'Error al procesar el lote.' })
    } finally {
      setCargP(false)
    }
  }

  // ── Aprobar fila individual ───────────────────────────────
  const aprobarFila = useMutation({
    mutationFn: (id) => aprobarAsignacion(id),
    onSuccess: (res) => {
      setAvisoTabla({ tipo: 'exito', texto: res.data.mensaje || 'Fila aprobada y enviada al horario oficial.' })
      queryClient.invalidateQueries({ queryKey: ['carga-resultado', loteId] })
      queryClient.invalidateQueries({ queryKey: ['horario-general'] })
    },
    onError: (err) => {
      setAvisoTabla({ tipo: 'error', texto: err.response?.data?.error || 'No se pudo aprobar la fila.' })
      queryClient.invalidateQueries({ queryKey: ['carga-resultado', loteId] })
    },
  })

  // ── Descartar fila (eliminar del lote) ────────────────────
  const descartarFila = useMutation({
    mutationFn: (itemId) => descartarItemCarga(itemId),
    onSuccess: (res) => {
      setAvisoTabla({ tipo: 'info', texto: res.data.mensaje || 'Fila descartada del lote.' })
      queryClient.invalidateQueries({ queryKey: ['carga-resultado', loteId] })
    },
    onError: (err) => {
      setAvisoTabla({ tipo: 'error', texto: err.response?.data?.error || 'No se pudo descartar la fila.' })
    },
  })

  function handleDescartar(fila) {
    const ok = window.confirm(
      `¿Descartar "${fila.nombre_materia}"${fila.grupo ? ` (Grupo ${fila.grupo})` : ''} del lote actual? Esta fila no se agregará al horario oficial.`
    )
    if (ok) {
      descartarFila.mutate(fila.carga_id)
    }
  }

  function handleReiniciarFlujo() {
    setLoteId(null)
    setArchivo(null)
    setArchivoImpKey('')
    setLoteProcesado(false)
    setAviso(null)
    setAvisoProcesar(null)
    setAvisoAprobar(null)
    setAvisoTabla(null)
    setFiltroEstado('todos')
  }

  // ── Aprobar todo el lote (Paso 3 — Tolerancia cero) ───────
  const aprobarTodo = useMutation({
    mutationFn: () => aprobarTodoElLote(loteId),
    onSuccess: (res) => {
      const loteAprobado = loteId
      setLoteId(null)
      setArchivo(null)
      setArchivoImpKey('')
      setLoteProcesado(false)
      setAviso(null)
      setAvisoProcesar(null)
      setAvisoTabla(null)
      setFiltroEstado('todos')
      setAvisoAprobar({
        tipo: 'exito',
        texto: `${res.data.mensaje || 'Lote aprobado correctamente.'} Redirigiendo al Dashboard...`,
      })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['salones'] })
      queryClient.invalidateQueries({ queryKey: ['horarios'] })
      queryClient.invalidateQueries({ queryKey: ['horario-general'] })
      queryClient.invalidateQueries({ queryKey: ['carga-academica'] })
      queryClient.invalidateQueries({ queryKey: ['carga-resultado', loteAprobado] })

      redirectTimerRef.current = setTimeout(() => {
        navigate('/dashboard')
      }, 900)
    },
    onError: (err) => {
      setAvisoAprobar({ tipo: 'error', texto: err.response?.data?.error || 'Error al aprobar el lote.' })
      queryClient.invalidateQueries({ queryKey: ['carga-resultado', loteId] })
    },
  })

  // ── Liberar salones (Fin de semestre) ─────────────────────
  const liberarSemestre = useMutation({
    mutationFn: liberarSalonesSemestre,
    onSuccess: (res) => {
      const data = res.data || {}
      const totalSalones = data.salones_liberados ?? 0
      const totalHorarios = data.horarios_cerrados ?? 0
      setModalLib(false)
      setErrorLiberar('')
      setLoteId(null)
      setArchivo(null)
      setArchivoImpKey('')
      setLoteProcesado(false)
      setAviso(null)
      setAvisoProcesar(null)
      setAvisoAprobar(null)
      setAvisoTabla(null)
      setFiltroEstado('todos')
      setAvisoSemestre({
        tipo: 'exito',
        texto: `${data.mensaje || 'Todos los salones han sido liberados y están disponibles para el nuevo semestre.'} (${totalSalones} salones liberados, ${totalHorarios} horarios finalizados).`,
      })
      queryClient.invalidateQueries({ queryKey: ['salones'] })
      queryClient.invalidateQueries({ queryKey: ['horarios'] })
      queryClient.invalidateQueries({ queryKey: ['horario-general'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['solicitudes'] })
      queryClient.invalidateQueries({ queryKey: ['carga-academica'] })
      queryClient.invalidateQueries({ queryKey: ['carga-resultado'] })
      queryClient.invalidateQueries({ queryKey: ['salones-disponibles-carga'] })
    },
    onError: (err) => {
      setErrorLiberar(err.response?.data?.error || 'No se pudieron liberar los salones del semestre.')
    },
  })

  // ── Resumen numérico y máquina de estados secuencial ──────
  const total             = resultado.length
  const pendientesMotor   = resultado.filter(r => r.estado === 'pendiente').length
  const sinConflicto      = resultado.filter(r => r.estado === 'sin_conflicto' || r.estado === 'aprobado').length
  const reasignadas       = resultado.filter(r => r.estado === 'reasignado').length
  const inconvenientes    = resultado.filter(esFilaConInconveniente).length
  const viablesPendientes = resultado.filter(
    r =>
      (r.estado === 'sin_conflicto' || r.estado === 'reasignado') &&
      r.estado_aprobacion === 'pendiente' &&
      r.tiene_solucion &&
      Boolean(r.salon_propuesto_id)
  ).length

  const archivoYaImportado = Boolean(
    loteId && archivo && claveArchivo(archivo) === archivoImportadoKey
  )
  const loteProcesado = Boolean(
    loteId && (loteProcesadoLocal || (total > 0 && pendientesMotor === 0))
  )

  // pasoActual: 1 (sin lote) -> 2 (importado pendiente) -> 3 (procesado)
  const pasoActual = !loteId ? 1 : !loteProcesado ? 2 : 3

  // Bloqueo estricto de Paso 1, Paso 2 y Paso 3 (tolerancia cero a conflictos o pendientes)
  const puedeImportar = Boolean(archivo) && !archivoYaImportado && !cargandoImportar
  const puedeProcesar =
    Boolean(loteId) &&
    !loteProcesado &&
    (total === 0 || pendientesMotor > 0) &&
    !cargandoProcesar
  const puedeAprobarTodo =
    Boolean(loteId) &&
    loteProcesado &&
    total > 0 &&
    inconvenientes === 0 &&
    pendientesMotor === 0 &&
    viablesPendientes > 0 &&
    !aprobarTodo.isPending

  const estadoCardPaso1 = pasoActual === 1 ? 'paso-activo' : 'paso-completado'
  const estadoCardPaso2 =
    pasoActual === 2 ? 'paso-activo' : pasoActual > 2 ? 'paso-completado' : 'paso-bloqueado'
  const estadoCardPaso3 =
    pasoActual === 3 && inconvenientes === 0 && pendientesMotor === 0
      ? 'paso-activo'
      : 'paso-bloqueado'

  const filasFiltradas = resultado.filter(fila => {
    if (filtroEstado === 'sin_conflicto') return fila.estado === 'sin_conflicto' || fila.estado === 'aprobado'
    if (filtroEstado === 'reasignadas') return fila.estado === 'reasignado'
    if (filtroEstado === 'inconvenientes') return esFilaConInconveniente(fila)
    return true
  })

  const filtros = [
    { id: 'todos',          label: 'Todos',              count: total },
    { id: 'sin_conflicto',  label: 'Sin conflicto',      count: sinConflicto },
    { id: 'reasignadas',    label: 'Reasignadas',        count: reasignadas },
    { id: 'inconvenientes', label: 'Con inconvenientes', count: inconvenientes },
  ]

  return (
    <div>
      <div className="carga-header carga-header-bar">
        <div className="carga-header-texto">
          <h2 className="carga-title">Optimización de espacios académicos</h2>
          <p className="carga-subtitle">
            Motor de asignación y optimización basado en programación por restricciones.
            Sigue los 3 pasos secuenciales para importar, detectar conflictos y aprobar el horario oficial.
          </p>
        </div>

        <button
          type="button"
          className="btn-liberar-semestre"
          onClick={() => {
            setErrorLiberar('')
            setModalLib(true)
          }}
        >
          Liberar salones (Fin de semestre)
        </button>
      </div>

      {avisoSemestre && (
        <div className={`carga-aviso ${avisoSemestre.tipo} carga-aviso-dismiss`} role="status">
          <span>{avisoSemestre.texto}</span>
          <button
            type="button"
            className="carga-aviso-cerrar"
            onClick={() => setAvisoSemestre(null)}
            aria-label="Cerrar aviso"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Paso 1: importar Excel ───────────────────────────── */}
      <div className={`carga-card ${estadoCardPaso1}`}>
        <div className="paso-header-row">
          <p className="carga-card-titulo">1. Cargar archivo de carga académica</p>
          <span className={`paso-badge ${pasoActual === 1 ? 'activo' : 'completado'}`}>
            {pasoActual === 1 ? 'Paso actual' : 'Completado ✓'}
          </span>
        </div>

        <div className="carga-columnas">
          {columnasEsperadas.map(col => (
            <span key={col} className="carga-columna-chip">{col}</span>
          ))}
        </div>

        <ZonaSubidaCarga onArchivo={handleSeleccionarArchivo} archivo={archivo} />

        <div className="paso-accion-row">
          <button
            type="button"
            className={`carga-btn-primario ${archivoYaImportado ? 'carga-btn-completado' : ''}`}
            onClick={handleImportar}
            disabled={!puedeImportar}
            title={
              archivoYaImportado
                ? 'Este archivo ya fue importado. Selecciona un archivo diferente o limpia el flujo para importar otro lote.'
                : !archivo
                  ? 'Selecciona primero un archivo Excel (.xlsx)'
                  : 'Importar archivo de carga académica'
            }
          >
            {cargandoImportar
              ? 'Importando...'
              : archivoYaImportado
                ? 'Archivo importado ✓'
                : 'Importar archivo'}
          </button>

          {loteId && (
            <button
              type="button"
              className="btn-reiniciar-flujo"
              onClick={handleReiniciarFlujo}
              disabled={cargandoImportar || cargandoProcesar || aprobarTodo.isPending}
            >
              Limpiar / Nuevo lote
            </button>
          )}

          {archivoYaImportado && (
            <span className="paso-ayuda-texto">
              Archivo cargado. Para cargar otro lote, limpia el flujo o selecciona un archivo nuevo.
            </span>
          )}
        </div>

        {avisoImportar && (
          <div className={`carga-aviso ${avisoImportar.tipo}`}>
            {avisoImportar.texto}
          </div>
        )}
      </div>

      {/* ── Paso 2: procesar con el motor ─────────────────────── */}
      <div className={`carga-card ${estadoCardPaso2}`}>
        <div className="paso-header-row">
          <p className="carga-card-titulo">2. Procesar y detectar conflictos</p>
          <span
            className={`paso-badge ${
              pasoActual === 2 ? 'activo' : loteProcesado ? 'completado' : 'bloqueado'
            }`}
          >
            {pasoActual === 2 ? 'Paso actual' : loteProcesado ? 'Completado ✓' : 'Bloqueado'}
          </span>
        </div>

        {loteId ? (
          <p className="paso-meta-texto">
            Lote activo: <code>{loteId}</code>
          </p>
        ) : (
          <p className="paso-meta-texto">
            Importa primero el archivo de carga académica en el Paso 1 para habilitar el motor.
          </p>
        )}

        <div className="paso-accion-row">
          <button
            type="button"
            className={`carga-btn-primario ${loteProcesado ? 'carga-btn-completado' : ''}`}
            onClick={handleProcesar}
            disabled={!puedeProcesar}
            title={
              !loteId
                ? 'Primero debes importar un archivo en el Paso 1'
                : loteProcesado
                  ? 'Este lote ya fue procesado por el motor'
                  : 'Ejecutar motor de detección de conflictos'
            }
          >
            {cargandoProcesar
              ? 'Procesando con el motor...'
              : loteProcesado
                ? 'Lote procesado ✓'
                : 'Procesar lote'}
          </button>
        </div>

        {avisoProcesar && (
          <div className={`carga-aviso ${avisoProcesar.tipo}`}>
            {avisoProcesar.texto}
          </div>
        )}
      </div>

      {/* ── Paso 3: aprobar todo el lote de una vez ───────────── */}
      <div className={`carga-card ${estadoCardPaso3}`}>
        <div className="paso-header-row">
          <p className="carga-card-titulo">3. Confirmar el horario oficial</p>
          <span
            className={`paso-badge ${
              pasoActual === 3 && inconvenientes === 0 && pendientesMotor === 0
                ? 'activo'
                : 'bloqueado'
            }`}
          >
            {pasoActual === 3 && inconvenientes === 0 && pendientesMotor === 0
              ? 'Paso actual'
              : 'Bloqueado'}
          </span>
        </div>

        <p className="paso-meta-texto">
          Se habilita únicamente cuando todas las filas están sin conflictos ni inconvenientes
          pendientes. Al confirmar, guarda el lote en el Horario general y redirige al Dashboard.
        </p>

        <div className="paso-accion-row">
          <button
            type="button"
            className="carga-btn-primario"
            onClick={() => aprobarTodo.mutate()}
            disabled={!puedeAprobarTodo}
            title={
              !loteId
                ? 'Primero debes importar y procesar un lote'
                : !loteProcesado || pendientesMotor > 0
                  ? 'Primero debes ejecutar el Paso 2 (Procesar lote)'
                  : inconvenientes > 0
                    ? `Debes resolver los ${inconvenientes} inconvenientes pendientes antes de aprobar`
                    : viablesPendientes === 0
                      ? 'No hay asignaciones pendientes por aprobar'
                      : `Aprobar ${viablesPendientes} asignaciones oficiales`
            }
          >
            {aprobarTodo.isPending
              ? 'Aprobando y redirigiendo...'
              : puedeAprobarTodo
                ? `Aprobar todo el lote (${viablesPendientes})`
                : 'Aprobar todo el lote'}
          </button>

          {loteId && !loteProcesado && (
            <span className="paso-ayuda-texto">
              Primero debes ejecutar el Paso 2 (Procesar lote)
            </span>
          )}
          {loteProcesado && inconvenientes === 0 && pendientesMotor === 0 && viablesPendientes === 0 && (
            <span className="paso-ayuda-texto">
              Todas las filas de este lote ya fueron aprobadas.
            </span>
          )}
        </div>

        {loteProcesado && inconvenientes > 0 && (
          <div className="paso-alerta-bloqueo-aprobar" role="alert">
            <strong>Aprobación bloqueada:</strong> Debes resolver los{' '}
            <strong>{inconvenientes}</strong> inconvenientes pendientes en la tabla antes de aprobar
            y guardar el lote.
          </div>
        )}

        {avisoAprobarTodo && (
          <div className={`carga-aviso ${avisoAprobarTodo.tipo}`}>
            {avisoAprobarTodo.texto}
          </div>
        )}
      </div>

      {/* ── Resumen numérico ───────────────────────────────────── */}
      {loteId && resultado.length > 0 && (
        <div className="resumen-grid">
          <div className="resumen-box total">
            <p className="resumen-numero">{total}</p>
            <p className="resumen-label">Total procesadas</p>
          </div>
          <div className="resumen-box sin-conflicto">
            <p className="resumen-numero">{sinConflicto}</p>
            <p className="resumen-label">Sin conflicto</p>
          </div>
          <div className="resumen-box reasignadas">
            <p className="resumen-numero">{reasignadas}</p>
            <p className="resumen-label">Reasignadas</p>
          </div>
          <div className="resumen-box sin-solucion">
            <p className="resumen-numero">{inconvenientes}</p>
            <p className="resumen-label">Con inconvenientes</p>
          </div>
        </div>
      )}

      {/* ── Filtro rápido por estado ───────────────────────────── */}
      {loteId && resultado.length > 0 && (
        <div className="filtros-estado-bar" role="group" aria-label="Filtrar resultados por estado">
          {filtros.map(f => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtroEstado === f.id}
              className={`filtro-estado-btn ${f.id} ${filtroEstado === f.id ? 'activo' : ''}`}
              onClick={() => setFiltroEstado(f.id)}
            >
              <span>{f.label}</span>
              <span className="filtro-estado-count">{f.count}</span>
            </button>
          ))}
        </div>
      )}

      {avisoTabla && (
        <div className={`carga-aviso ${avisoTabla.tipo}`} style={{ marginBottom: '1rem', marginTop: 0 }}>
          {avisoTabla.texto}
        </div>
      )}

      {/* ── Tabla de resultados con semáforo ───────────────────── */}
      {loteId && (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="tabla-carga-caption"
          className="tabla-resultados-wrap"
        >
          {cargandoResultado ? (
            <div className="sin-resultados">Cargando resultado...</div>
          ) : resultado.length === 0 ? (
            <div className="sin-resultados">
              Aún no hay resultados. Procesa el lote para ver la tabla de conflictos.
            </div>
          ) : filasFiltradas.length === 0 ? (
            <div className="sin-resultados">
              No hay filas que coincidan con el filtro seleccionado.
            </div>
          ) : (
            <table className="tabla-resultados">
              <caption id="tabla-carga-caption" className="sr-only">
                Resultados de evaluación y reasignación de carga académica
              </caption>
              <thead>
                <tr>
                  <th className="fila-semaforo" aria-label="Indicador de estado"></th>
                  <th>Materia</th>
                  <th>Docente</th>
                  <th>Grupo</th>
                  <th>Día original</th>
                  <th>Hora original</th>
                  <th>Salón original</th>
                  <th>Estado</th>
                  <th>Nueva asignación</th>
                  <th>Motivo / razón</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filasFiltradas.map(fila => {
                  const aprobada = fila.estado === 'aprobado' || fila.estado_aprobacion === 'aprobado'
                  const puedeAprobarIndividual =
                    !aprobada &&
                    fila.tiene_solucion &&
                    Boolean(fila.salon_propuesto_id) &&
                    fila.estado !== 'sin_solucion' &&
                    fila.estado_aprobacion === 'pendiente'
                  const mostrarResolver =
                    !aprobada && (esFilaConInconveniente(fila) || fila.estado === 'reasignado' || fila.estado === 'pendiente')
                  const color = colorSemaforo(fila)
                  const salonAsignadoReal =
                    fila.salon_asignado_codigo || fila.salon_final_nombre || fila.salon_propuesto || null

                  return (
                    <tr key={fila.carga_id}>
                      <td className="fila-semaforo">
                        <span className={`fila-semaforo-barra ${color}`} />
                      </td>
                      <th scope="row" className="celda-materia">
                        <div>{fila.nombre_materia}</div>
                        <small className="celda-submeta">
                          {fila.codigo_materia ? `${fila.codigo_materia} · ` : ''}
                          {fila.estudiantes || 0} est.
                        </small>
                      </th>
                      <td>{fila.docente || '—'}</td>
                      <td>{fila.grupo ? (/^\d+$/.test(String(fila.grupo).trim()) ? `Grupo ${fila.grupo}` : fila.grupo) : '—'}</td>
                      <td style={{ textTransform: 'capitalize' }}>{fila.dia_original}</td>
                      <td>{formatearHora12h(fila.hora_inicio_original)} – {formatearHora12h(fila.hora_fin_original)}</td>
                      <td>{fila.salon_original || '—'}</td>
                      <td>
                        <span className={`badge-estado ${fila.estado}`}>
                          {etiquetaEstado(fila.estado)}
                        </span>
                      </td>
                      <td>
                        {salonAsignadoReal ? (
                          <span className="asignacion-propuesta-txt">
                            <strong>{salonAsignadoReal}</strong> ·{' '}
                            <span style={{ textTransform: 'capitalize' }}>{fila.dia_propuesto}</span> ·{' '}
                            {formatearHora12h(fila.hora_inicio_propuesta)} – {formatearHora12h(fila.hora_fin_propuesta)}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="motivo-texto">
                        <span className={`motivo-pill ${color}`}>
                          {obtenerMotivoBreve(fila)}
                        </span>
                      </td>
                      <td>
                        {aprobada ? (
                          <span className="estado-oficial-tag">✓ En horario oficial</span>
                        ) : (
                          <div className="acciones-fila">
                            {mostrarResolver && (
                              <button
                                type="button"
                                className="btn-resolver-fila"
                                onClick={() => setFilaEditando(fila)}
                              >
                                Resolver / Reasignar
                              </button>
                            )}
                            {!mostrarResolver && (
                              <button
                                type="button"
                                className="btn-editar-fila"
                                onClick={() => setFilaEditando(fila)}
                              >
                                Reasignar
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-aprobar-fila"
                              onClick={() => aprobarFila.mutate(fila.asignacion_id || fila.carga_id)}
                              disabled={
                                fila.estado === 'sin_solucion' ||
                                !puedeAprobarIndividual ||
                                aprobarFila.isPending
                              }
                              title={
                                fila.estado === 'sin_solucion' || !puedeAprobarIndividual
                                  ? 'Resuelve el conflicto y revalida esta fila antes de aprobar'
                                  : 'Aprobar y enviar al horario oficial'
                              }
                            >
                              Aprobar fila
                            </button>
                            <button
                              type="button"
                              className="btn-descartar-fila"
                              onClick={() => handleDescartar(fila)}
                              disabled={descartarFila.isPending}
                            >
                              Descartar
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── Modal nativo de reasignación manual ────────────────── */}
      <ModalReasignacion
        key={filaEditando ? filaEditando.carga_id : 'modal-cerrado'}
        fila={filaEditando}
        loteId={loteId}
        onCerrar={() => setFilaEditando(null)}
        onGuardado={(data, opts = {}) => {
          if (data.item) {
            queryClient.setQueryData(['carga-resultado', loteId], (prev = []) =>
              prev.map(row => (row.carga_id === data.item.carga_id ? data.item : row))
            )
          }
          queryClient.invalidateQueries({ queryKey: ['carga-resultado', loteId] })
          queryClient.invalidateQueries({ queryKey: ['salones-disponibles-carga'] })
          if (!opts.mantenerAbierto) {
            setFilaEditando(null)
            setAvisoTabla({
              tipo: 'exito',
              texto: `${data.mensaje} (${data.motivo || 'Revalidada'})`,
            })
          }
        }}
      />

      {/* ── Modal nativo de confirmación: Liberar salones ──────── */}
      <ModalLiberarSalones
        key={modalLiberarAbierto ? 'liberar-abierto' : 'liberar-cerrado'}
        abierto={modalLiberarAbierto}
        onCerrar={() => {
          if (!liberarSemestre.isPending) {
            setModalLib(false)
            setErrorLiberar('')
          }
        }}
        onConfirmar={(password) => liberarSemestre.mutate(password)}
        cargando={liberarSemestre.isPending}
        errorMsg={errorLiberar}
      />
    </div>
  )
}
