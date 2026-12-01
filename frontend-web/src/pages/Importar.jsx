import '../styles/Importar.css'

import { useState, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import * as XLSX from 'xlsx'
import api from '../api/axios'

// ── Componente de zona de subida ─────────────────────────────
function ZonaSubida({ onArchivo, archivo }) {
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
      className={`zona-subida ${archivo ? 'con-archivo' : ''}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="zona-subida-input"
        onChange={e => onArchivo(e.target.files[0])}
      />
      {archivo ? (
        <div className="zona-subida-archivo">
          <span>✅</span>
          <span className="zona-subida-archivo-nombre">{archivo.name}</span>
        </div>
      ) : (
        <div className="zona-subida-vacia">
          <p className="zona-subida-icono">📂</p>
          <p className="zona-subida-texto">
            Arrastra tu Excel aquí o haz clic para seleccionar
          </p>
          <p className="zona-subida-hint">.xlsx o .xls — máx 5MB</p>
        </div>
      )}
    </div>
  )
}

// ── Componente de previsualización ───────────────────────────
function Previsualizacion({ datos, columnas }) {
  if (!datos || datos.length === 0) return null

  return (
    <div className="previsualizacion">
      <div className="previsualizacion-header">
        <p className="previsualizacion-header-texto">
          Previsualización — {datos.length} filas encontradas
        </p>
      </div>
      <div className="previsualizacion-tabla-wrap">
        <table className="previsualizacion-tabla">
          <thead>
            <tr>
              {columnas.map(col => (
                <th key={col} className="previsualizacion-th">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {datos.slice(0, 5).map((fila, i) => (
              <tr key={i} className="previsualizacion-fila">
                {columnas.map(col => (
                  <td key={col} className="previsualizacion-td">
                    {fila[col] || '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {datos.length > 5 && (
        <div className="previsualizacion-footer">
          <p className="previsualizacion-footer-texto">
            Mostrando 5 de {datos.length} filas
          </p>
        </div>
      )}
    </div>
  )
}

// ── Componente de resultado ──────────────────────────────────
function Resultado({ resultado }) {
  if (!resultado) return null

  return (
    <div className="resultado">
      <p className="resultado-titulo">Resultado de la importación</p>

      <div className="resultado-grid">
        <div className="resultado-box creados">
          <p className="resultado-numero">{resultado.creados}</p>
          <p className="resultado-label">Creados</p>
        </div>
        <div className="resultado-box actualizados">
          <p className="resultado-numero">{resultado.actualizados}</p>
          <p className="resultado-label">Actualizados</p>
        </div>
        <div className="resultado-box errores">
          <p className="resultado-numero">{resultado.errores?.length || 0}</p>
          <p className="resultado-label">Errores</p>
        </div>
      </div>

      {resultado.errores?.length > 0 && (
        <div className="resultado-errores-box">
          <p className="resultado-errores-titulo">Filas con errores:</p>
          {resultado.errores.map((e, i) => (
            <p key={i} className="resultado-error-linea">
              Fila {e.fila}: {e.error}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Sección de importación ───────────────────────────────────
function SeccionImportacion({ titulo, descripcion, tipo, columnas }) {
  const [archivo, setArchivo]       = useState(null)
  const [previsualizacion, setPrev] = useState([])
  const [cargando, setCargando]     = useState(false)
  const [resultado, setResultado]   = useState(null)
  const queryClient = useQueryClient()

  function leerExcel(file) {
    setArchivo(file)
    setResultado(null)
    const reader = new FileReader()
    reader.onload = (e) => {
      const wb   = XLSX.read(e.target.result, { type: 'binary' })
      const ws   = wb.Sheets[wb.SheetNames[0]]
      const data = XLSX.utils.sheet_to_json(ws, { defval: '' })
      setPrev(data)
    }
    reader.readAsBinaryString(file)
  }

  async function handleImportar() {
    if (!archivo) return
    setCargando(true)
    setResultado(null)
    try {
      const formData = new FormData()
      formData.append('archivo', archivo)
      const { data } = await api.post(`/importar/${tipo}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setResultado(data)

      // Refrescar las listas que dependen de lo que se acaba de importar
      queryClient.invalidateQueries({ queryKey: ['materias'] })
      queryClient.invalidateQueries({ queryKey: ['docentes'] })
      queryClient.invalidateQueries({ queryKey: ['salones'] })
      queryClient.invalidateQueries({ queryKey: ['usuarios'] })
    } catch (err) {
      setResultado({
        creados: 0, actualizados: 0,
        errores: [{ fila: '-', error: err.response?.data?.error || 'Error al importar.' }],
      })
    } finally {
      setCargando(false)
    }
  }

  async function descargarPlantilla() {
    const response = await api.get(`/importar/plantilla/${tipo}`, {
      responseType: 'blob',
    })
    const url  = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href     = url
    link.download = `plantilla_${tipo}.xlsx`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="seccion-card">
      <div className="seccion-header">
        <div>
          <h3 className="seccion-titulo">{titulo}</h3>
          <p className="seccion-descripcion">{descripcion}</p>
        </div>
        <button onClick={descargarPlantilla} className="seccion-descarga-btn">
          Descargar plantilla
        </button>
      </div>

      {/* Columnas requeridas */}
      <div className="seccion-columnas">
        {columnas.map(col => (
          <span key={col} className="columna-chip">
            {col}
          </span>
        ))}
      </div>

      {/* Zona de subida */}
      <ZonaSubida onArchivo={leerExcel} archivo={archivo} />

      {/* Previsualización */}
      <Previsualizacion datos={previsualizacion} columnas={columnas} />

      {/* Botón importar */}
      {archivo && (
        <button
          onClick={handleImportar}
          disabled={cargando}
          className="seccion-importar-btn"
        >
          {cargando ? 'Importando...' : `Importar ${tipo}`}
        </button>
      )}

      {/* Resultado */}
      <Resultado resultado={resultado} />
    </div>
  )
}

// ── Página principal ─────────────────────────────────────────
export default function Importar() {
  return (
    <div className="importar-container">
      <div className="importar-header">
        <h2 className="importar-title">Importar datos</h2>
        <p className="importar-subtitle">
          Carga un archivo Excel para crear usuarios, asignar materias o registrar salones automáticamente.
        </p>
      </div>

      <div className="importar-grid">
        <SeccionImportacion
          titulo="Importar docentes"
          descripcion="Crea usuarios con rol docente y asigna sus materias automáticamente. La contraseña inicial será el nombre del correo antes del @ más '123'."
          tipo="docentes"
          columnas={['nombre', 'apellidos', 'email', 'materia1', 'materia2', 'materia3']}
        />

        <SeccionImportacion
          titulo="Importar salones"
          descripcion="Registra salones y bloques masivamente. Si el salón ya existe, actualiza su capacidad y piso."
          tipo="salones"
          columnas={['nombre', 'bloque', 'capacidad', 'piso']}
        />
      </div>
    </div>
  )
}