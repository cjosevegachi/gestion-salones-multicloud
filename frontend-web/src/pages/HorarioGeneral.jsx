import '../styles/HorarioGeneral.css'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getHorarioGeneral, getSalones, getDocentes } from '../api/endpoints'

const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']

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

export default function HorarioGeneral() {
  const [filtros, setFiltros] = useState({ dia: '', salon_id: '', docente_email: '' })
  const [vista, setVista]     = useState('semanal') // 'semanal' | 'tabla'

  const { data: horario = [], isLoading } = useQuery({
    queryKey: ['horario-general', filtros],
    queryFn: () => getHorarioGeneral(filtros).then(r => r.data),
  })

  const { data: salones = [] } = useQuery({
    queryKey: ['salones'],
    queryFn: () => getSalones().then(r => r.data),
  })

  const { data: docentes = [] } = useQuery({
    queryKey: ['docentes'],
    queryFn: () => getDocentes().then(r => r.data),
  })

  function handleFiltro(e) {
    setFiltros(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const tieneFiltrosActivos = Boolean(
    filtros.dia || filtros.salon_id || filtros.docente_email.trim()
  )

  return (
    <div>
      <div className="horario-header">
        <h2 className="horario-title">Horario general</h2>
        <p className="horario-subtitle">
          Agenda oficial ya aprobada. Solo aparecen aquí las clases confirmadas
          desde el módulo de optimización de espacios o asignadas directamente a docentes.
        </p>
      </div>

      {/* ── Filtros ─────────────────────────────────────────── */}
      <div className="horario-filtros">
        <div className="filtro-campo">
          <label>Día</label>
          <select name="dia" value={filtros.dia} onChange={handleFiltro}>
            <option value="">Todos</option>
            {DIAS.map(d => (
              <option key={d} value={d}>{ETIQUETAS_DIA[d] || d}</option>
            ))}
          </select>
        </div>

        <div className="filtro-campo">
          <label>Salón</label>
          <select name="salon_id" value={filtros.salon_id} onChange={handleFiltro}>
            <option value="">Todos</option>
            {salones.map(s => (
              <option key={s.id} value={s.id}>{s.nombre} · {s.bloque}</option>
            ))}
          </select>
        </div>

        <div className="filtro-campo filtro-campo-docente">
          <label htmlFor="filtro-docente-correo">Docente (correo)</label>
          <input
            id="filtro-docente-correo"
            type="text"
            name="docente_email"
            list="docentes-correos-list"
            value={filtros.docente_email}
            onChange={handleFiltro}
            placeholder="Ingresa el correo del docente..."
            autoComplete="off"
          />
          <datalist id="docentes-correos-list">
            {docentes
              .filter(d => d.email)
              .map(d => (
                <option
                  key={d.clave || d.id || d.email}
                  value={d.email}
                >
                  {`${d.nombre || ''} ${d.apellidos || ''}`.trim()}
                  {d.registrado === false ? ' (Sin registro)' : ''}
                </option>
              ))}
          </datalist>
        </div>

        <button
          className="filtro-limpiar"
          onClick={() => setFiltros({ dia: '', salon_id: '', docente_email: '' })}
        >
          Limpiar filtros
        </button>
      </div>

      {/* ── Toggle de vista ─────────────────────────────────── */}
      <div className="vista-toggle">
        <button
          className={vista === 'semanal' ? 'activo' : ''}
          onClick={() => setVista('semanal')}
        >
          Vista semanal
        </button>
        <button
          className={vista === 'tabla' ? 'activo' : ''}
          onClick={() => setVista('tabla')}
        >
          Vista tabla
        </button>
      </div>

      {isLoading ? (
        <div className="sin-horario">Cargando horario...</div>
      ) : horario.length === 0 ? (
        <div className="sin-horario">
          {tieneFiltrosActivos
            ? 'No se encontraron clases para los filtros ingresados.'
            : 'Aún no hay horarios aprobados. Ve a "Optimización de espacios" para procesar y aprobar una carga académica.'}
        </div>
      ) : vista === 'semanal' ? (
        <VistaSemanal horario={horario} />
      ) : (
        <VistaTabla horario={horario} />
      )}
    </div>
  )
}

// ── Vista de cuadrícula semanal ───────────────────────────────
function VistaSemanal({ horario }) {
  return (
    <div className="grid-semanal-wrap">
      <div className="grid-semanal">
        {DIAS.map(dia => {
          const clasesDelDia = horario
            .filter(h => h.dia === dia)
            .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))

          return (
            <div key={dia}>
              <div className="grid-dia-header">{ETIQUETAS_DIA[dia] || dia}</div>
              <div className="grid-dia-columna">
                {clasesDelDia.length === 0 ? (
                  <div className="grid-dia-vacio">Sin clases</div>
                ) : (
                  clasesDelDia.map(c => (
                    <div key={c.clave || `${c.origen || 'hf'}-${c.id}`} className="clase-card">
                      <div className="clase-hora">
                        {formatearHora12h(c.hora_inicio)} - {formatearHora12h(c.hora_fin)}
                      </div>
                      <div className="clase-materia">
                        {c.materia || 'Sin materia'}
                        {c.origen === 'solicitud' && (
                          <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold">
                            Solicitud aprobada
                          </span>
                        )}
                      </div>
                      <div className="clase-detalle">{c.docente}</div>
                      {c.docente_email && c.docente !== c.docente_email && (
                        <div className="clase-detalle clase-correo">{c.docente_email}</div>
                      )}
                      <div className="clase-detalle">{c.salon} · {c.bloque}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Vista de tabla plana ──────────────────────────────────────
function VistaTabla({ horario }) {
  return (
    <div className="tabla-horario-wrap">
      <table className="tabla-horario">
        <thead>
          <tr>
            <th>Día</th>
            <th>Hora</th>
            <th>Materia</th>
            <th>Docente</th>
            <th>Grupo</th>
            <th>Salón</th>
            <th>Bloque</th>
            <th>Piso</th>
          </tr>
        </thead>
        <tbody>
          {horario.map(h => (
            <tr key={h.clave || `${h.origen || 'hf'}-${h.id}`}>
              <td>{ETIQUETAS_DIA[h.dia] || h.dia}</td>
              <td>{formatearHora12h(h.hora_inicio)} - {formatearHora12h(h.hora_fin)}</td>
              <td>
                {h.materia || '—'}
                {h.origen === 'solicitud' && (
                  <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold">
                    Solicitud aprobada
                  </span>
                )}
              </td>
              <td>
                <div>{h.docente}</div>
                {h.docente_email && h.docente !== h.docente_email && (
                  <div className="clase-correo">{h.docente_email}</div>
                )}
              </td>
              <td>{h.grupo || '—'}</td>
              <td>{h.salon}</td>
              <td>{h.bloque}</td>
              <td>{h.piso}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}