import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getMaterias,
  getMateriaDetalle,
  crearMateria,
  eliminarMateria,
} from '../api/endpoints'
import ModalConfirmacionPeligrosa from '../components/ModalConfirmacionPeligrosa'
import '../styles/Materias.css'
import {
  BookOpen,
  Plus,
  Search,
  Trash2,
  Loader2,
  Code,
  Users,
  X,
  GraduationCap,
  Mail,
  CalendarDays,
  Clock,
  MapPin,
  UserX,
} from 'lucide-react'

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

const FORM_VACIO = {
  nombre: '',
  codigo: '',
  grupo: 'Grupo 01',
}

const OPCIONES_GRUPOS = Array.from({ length: 10 }, (_, i) => {
  const num = String(i + 1).padStart(2, '0')
  return `Grupo ${num}`
})

export default function Materias() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [mostrarForm, setMostrarForm] = useState(false)
  const [form, setForm] = useState(FORM_VACIO)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [materiaAEliminar, setMateriaAEliminar] = useState(null)
  const [materiaSeleccionada, setMateriaSeleccionada] = useState(null)

  const { data: materias = [], isLoading } = useQuery({
    queryKey: ['materias'],
    queryFn: () => getMaterias().then((r) => r.data),
  })

  const {
    data: detalleMateria,
    isLoading: cargandoDetalle,
  } = useQuery({
    queryKey: ['materia-detalle', materiaSeleccionada?.id],
    queryFn: () => getMateriaDetalle(materiaSeleccionada.id).then((r) => r.data),
    enabled: !!materiaSeleccionada?.id,
  })

  const crear = useMutation({
    mutationFn: crearMateria,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['materias'] })
      setMostrarForm(false)
      setForm(FORM_VACIO)
      setError('')
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Error al crear la materia.')
    },
  })

  const eliminarMutation = useMutation({
    mutationFn: eliminarMateria,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['materias'] })
      setMateriaAEliminar(null)
    },
    onError: (err) => {
      alert(err.response?.data?.error || 'Error al eliminar la materia.')
      setMateriaAEliminar(null)
    }
  })

  function handleChange(e) {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }))
  }

  // Identificar qué grupos ya existen para el código ingresado
  const codigoTrim = (form.codigo || '').trim().toLowerCase()
  const gruposOcupadosParaCodigo = materias
    .filter((m) => (m.codigo || '').trim().toLowerCase() === codigoTrim)
    .map((m) => (m.grupo || '').trim().toLowerCase())

  const grupoSeleccionadoOcupado = Boolean(
    codigoTrim &&
    form.grupo &&
    gruposOcupadosParaCodigo.includes(form.grupo.trim().toLowerCase())
  )

  const materiasFiltradas = materias.filter(m => {
    const q = busqueda.toLowerCase().trim()
    if (!q) return true
    return (
      (m.nombre || '').toLowerCase().includes(q) ||
      (m.codigo || '').toLowerCase().includes(q) ||
      (m.grupo || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="materias-page">
      {/* HEADER */}
      <div className="materias-header">
        <div>
          <h1 className="materias-title">Materias</h1>
          <p className="materias-subtitle">
            Administración de materias académicas ({materias.length} en total)
          </p>
        </div>

        <button
          onClick={() => {
            setMostrarForm(!mostrarForm)
            setError('')
          }}
          className="materias-btn"
        >
          {mostrarForm ? (
            'Cancelar'
          ) : (
            <>
              <Plus size={18} />
              Nueva materia
            </>
          )}
        </button>
      </div>

      {/* FORMULARIO DE CREACION */}
      {mostrarForm && (
        <div className="materias-form-card">
          <div className="materias-form-header">
            <h3>Nueva materia</h3>
            <span>Completa la información requerida</span>
          </div>

          {(error || grupoSeleccionadoOcupado) && (
            <div className="materias-error">
              {error || (
                <>
                  El <strong>{form.grupo}</strong> ya se encuentra asignado a la materia con código <strong>{form.codigo.toUpperCase()}</strong>. Por favor selecciona otro grupo.
                </>
              )}
            </div>
          )}

          <div className="materias-grid">
            <div className="materias-field">
              <label>Nombre de la materia</label>
              <input
                type="text"
                name="nombre"
                value={form.nombre}
                onChange={handleChange}
                placeholder="Ej: Matemáticas I"
              />
            </div>

            <div className="materias-field">
              <label>Código académico</label>
              <input
                type="text"
                name="codigo"
                value={form.codigo}
                onChange={handleChange}
                placeholder="Ej: MAT101"
              />
            </div>

            <div className="materias-field">
              <label>Grupo</label>
              <select
                name="grupo"
                value={form.grupo}
                onChange={handleChange}
              >
                {OPCIONES_GRUPOS.map((g) => {
                  const estaOcupado = gruposOcupadosParaCodigo.includes(g.toLowerCase())
                  return (
                    <option key={g} value={g} disabled={estaOcupado}>
                      {g} {estaOcupado ? ' (Ya asignado)' : ''}
                    </option>
                  )
                })}
              </select>
            </div>
          </div>

          <div className="materias-actions">
            <button
              onClick={() => crear.mutate(form)}
              disabled={
                crear.isPending ||
                !form.nombre ||
                !form.codigo ||
                !form.grupo ||
                grupoSeleccionadoOcupado
              }
              className="guardar-btn"
            >
              {crear.isPending && <Loader2 size={16} className="spin" />}
              {crear.isPending ? 'Creando...' : 'Crear materia'}
            </button>
          </div>
        </div>
      )}

      {/* FILTRO / BUSCADOR */}
      <div className="materias-filtro">
        <div style={{ position: 'relative', flex: '1', maxWidth: '400px' }}>
          <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#16a34a' }} />
          <input
            type="text"
            placeholder="Buscar materia por nombre, código o grupo..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{
              width: '100%',
              padding: '0.65rem 1rem 0.65rem 2.8rem',
              borderRadius: '12px',
              border: '1px solid #d1d5db',
              outline: 'none',
              fontSize: '0.9rem',
              background: '#ffffff',
              color: '#111827'
            }}
          />
        </div>
      </div>

      {/* TABLA DE MATERIAS (ESTILO DATA TABLE) */}
      <div className="materias-table-card">
        <div className="materias-table-wrapper">
          <table className="materias-table-content">
            <thead>
              <tr>
                <th>Materia</th>
                <th>Código Académico</th>
                <th>Grupo</th>
                <th style={{ textAlign: 'right' }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="materias-loading">
                    Cargando materias...
                  </td>
                </tr>
              ) : materiasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={4} className="materias-loading">
                    No se encontraron materias.
                  </td>
                </tr>
              ) : (
                materiasFiltradas.map((m) => (
                  <tr
                    key={m.id}
                    className="materia-row-clickable"
                    onClick={() => setMateriaSeleccionada(m)}
                    title="Clic para ver docente y horario de esta materia"
                  >
                    <td>
                      <div className="materia-info">
                        <div className="materia-avatar">
                          <BookOpen size={18} />
                        </div>
                        <span className="materia-nombre">{m.nombre}</span>
                      </div>
                    </td>

                    <td>
                      <span className="materia-codigo-badge">
                        <Code size={13} style={{ display: 'inline', marginRight: '4px' }} />
                        {m.codigo}
                      </span>
                    </td>

                    <td>
                      <span className="materia-grupo-badge">
                        <Users size={13} style={{ display: 'inline', marginRight: '4px' }} />
                        {m.grupo || 'Grupo 01'}
                      </span>
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="eliminar-btn"
                        onClick={(e) => {
                          e.stopPropagation()
                          setMateriaAEliminar(m)
                        }}
                        title="Eliminar materia"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL DETALLE DE MATERIA (DOCENTE Y HORARIO) */}
      {materiaSeleccionada && (
        <div
          className="materia-modal-overlay"
          onClick={() => setMateriaSeleccionada(null)}
        >
          <div
            className="materia-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="materia-modal-header">
              <div className="materia-modal-title-wrap">
                <div className="materia-modal-icon">
                  <BookOpen size={22} />
                </div>
                <div>
                  <h2 className="materia-modal-title">
                    {detalleMateria?.nombre || materiaSeleccionada.nombre}
                  </h2>
                  <div className="materia-modal-badges">
                    <span className="materia-codigo-badge">
                      <Code size={12} style={{ marginRight: '4px' }} />
                      {detalleMateria?.codigo || materiaSeleccionada.codigo}
                    </span>
                    <span className="materia-grupo-badge">
                      <Users size={12} style={{ marginRight: '4px' }} />
                      Grupo {detalleMateria?.grupo || materiaSeleccionada.grupo || '01'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="materia-modal-close"
                onClick={() => setMateriaSeleccionada(null)}
                aria-label="Cerrar detalle"
              >
                <X size={18} />
              </button>
            </div>

            {cargandoDetalle ? (
              <div className="materia-modal-loading">
                <Loader2 size={20} className="spin" />
                <span>Cargando docente y horarios...</span>
              </div>
            ) : (
              <div className="materia-modal-body">
                {/* Sección Docentes */}
                <div className="materia-detalle-seccion">
                  <h3 className="materia-detalle-subtitulo">
                    <GraduationCap size={16} />
                    Docente(s) que la brindan ({detalleMateria?.docentes?.length || 0})
                  </h3>

                  {!detalleMateria?.docentes?.length ? (
                    <p className="materia-detalle-vacio">
                      Esta materia aún no tiene un docente asignado.
                    </p>
                  ) : (
                    <div className="materia-docentes-list">
                      {detalleMateria.docentes.map((doc) => (
                        <div
                          key={doc.email || doc.id}
                          className={`materia-docente-card ${
                            !doc.registrado ? 'sin-registro' : ''
                          }`}
                          onClick={() => {
                            setMateriaSeleccionada(null)
                            navigate('/docentes', {
                              state: {
                                docenteId: doc.id || null,
                                docenteEmail: doc.email || null,
                              },
                            })
                          }}
                          title="Ver ficha completa del docente"
                        >
                          <div
                            className={`materia-docente-avatar ${
                              !doc.registrado ? 'gray' : ''
                            }`}
                          >
                            <GraduationCap size={18} />
                          </div>
                          <div className="materia-docente-info">
                            <div className="materia-docente-nombre-row">
                              <strong>{doc.nombre}</strong>
                              {doc.registrado ? (
                                <span className="materia-doc-pill registrado">
                                  Registrado
                                </span>
                              ) : (
                                <span className="materia-doc-pill sin-registro">
                                  <UserX size={11} /> Sin registro
                                </span>
                              )}
                            </div>
                            <span className="materia-docente-email">
                              <Mail size={12} /> {doc.email || 'Sin correo'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sección Horarios */}
                <div className="materia-detalle-seccion">
                  <h3 className="materia-detalle-subtitulo">
                    <CalendarDays size={16} />
                    Horario programado ({detalleMateria?.horarios?.length || 0})
                  </h3>

                  {!detalleMateria?.horarios?.length ? (
                    <p className="materia-detalle-vacio">
                      Esta materia no tiene bloques horarios aprobados todavía.
                    </p>
                  ) : (
                    <div className="materia-horarios-list">
                      {detalleMateria.horarios.map((h) => (
                        <div key={h.id} className="materia-horario-item">
                          <span className="materia-dia-pill">
                            {ETIQUETAS_DIA[h.dia] || h.dia}
                          </span>
                          <div className="materia-horario-datos">
                            <p className="materia-horario-hora">
                              <Clock size={13} />
                              <strong>
                                {formatearHora12h(h.hora_inicio)} –{' '}
                                {formatearHora12h(h.hora_fin)}
                              </strong>
                              {h.grupo && (
                                <span className="materia-horario-grupo">
                                  Grupo {h.grupo}
                                </span>
                              )}
                            </p>
                            <p className="materia-horario-lugar">
                              <MapPin size={12} /> Salón <strong>{h.salon}</strong> (
                              {h.bloque || 'Bloque'} · Piso {h.piso || 1})
                              {h.docente_nombre ? ` • ${h.docente_nombre}` : ''}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL ELIMINAR */}
      {materiaAEliminar && (
        <ModalConfirmacionPeligrosa
          titulo="Eliminar materia"
          mensaje={`¿Eliminar la materia ${materiaAEliminar.nombre} (${materiaAEliminar.codigo} - ${materiaAEliminar.grupo || 'Grupo 01'})?`}
          detalle="Esta acción no se puede deshacer y desvinculará los salones asignados a esta materia."
          textoConfirmar="ELIMINAR MATERIA"
          cargando={eliminarMutation.isPending}
          onCancelar={() => setMateriaAEliminar(null)}
          onConfirmar={() => eliminarMutation.mutate(materiaAEliminar.id)}
        />
      )}
    </div>
  )
}