import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import ModalConfirmacionPeligrosa from '../components/ModalConfirmacionPeligrosa'
import { getUsuarios, crearUsuario, actualizarUsuario, eliminarUsuario } from '../api/endpoints'
import '../styles/Usuarios.css'
import {
  User,
  Mail,
  Shield,
  Plus,
  CheckCircle,
  XCircle,
  Loader2,
  Users,
  GraduationCap,
  UserCog,
  Filter,
  Trash2,
  Pencil,
  Search,
} from 'lucide-react'

const rolesOpciones = [
  { id: 1, nombre: 'administrador' },
  { id: 2, nombre: 'monitor' },
  { id: 3, nombre: 'docente' },
]

const FORM_VACIO = {
  nombre: '',
  apellidos: '',
  email: '',
  password: '',
  rol_id: 3,
}

export default function Usuarios() {
  const queryClient = useQueryClient()

  const [mostrarForm, setMostrarForm] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [form, setForm] = useState({ ...FORM_VACIO })
  const [error, setError] = useState('')
  const [filtroRol, setFiltroRol] = useState('todos')
  const [busqueda, setBusqueda] = useState('')

  const [usuarioAEditar, setUsuarioAEditar] = useState(null)
  const [formEditar, setFormEditar] = useState(null)
  const [usuarioAEliminar, setUsuarioAEliminar] = useState(null)

  const { data: usuarios = [], isLoading } = useQuery({
    queryKey: ['usuarios'],
    queryFn: () => getUsuarios().then(r => r.data),
  })

  const crear = useMutation({
    mutationFn: crearUsuario,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['usuarios'],
      })
      queryClient.invalidateQueries({
        queryKey: ['docentes'],
      })

      setMostrarForm(false)
      setForm(FORM_VACIO)
      setError('')
    },

    onError: (err) =>
      setError(
        err.response?.data?.error ||
        'Error al crear usuario.'
      ),
  })

  const actualizar = useMutation({
    mutationFn: ({ id, datos }) => actualizarUsuario(id, datos),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['usuarios'] })
      queryClient.invalidateQueries({ queryKey: ['docentes'] })
      setUsuarioAEditar(null)
      setFormEditar(null)
    },
    onError: (err) => {
      alert(err.response?.data?.error || 'Error al actualizar el usuario.')
    },
  })

  function abrirEdicion(u) {
    setUsuarioAEditar(u)
    setFormEditar({
      nombre: u.nombre || '',
      apellidos: u.apellidos || '',
      email: u.email || '',
      password: '',
      rol_id: u.rol_id || (u.rol?.toLowerCase() === 'administrador' ? 1 : u.rol?.toLowerCase() === 'monitor' ? 2 : 3),
      activo: u.activo ?? true,
    })
  }

  const toggleActivo = useMutation({
    mutationFn: ({ id, activo }) =>
      actualizarUsuario(id, { activo }),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['usuarios'],
      })
      queryClient.invalidateQueries({
        queryKey: ['docentes'],
      })
    },
  })

const eliminar = useMutation({
  mutationFn: (id) => eliminarUsuario(id),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['usuarios'] })
    queryClient.invalidateQueries({ queryKey: ['docentes'] })
    setUsuarioAEliminar(null)
  },
  onError: (err) => {
    alert(err.response?.data?.error || 'Error al eliminar el usuario.')
    setUsuarioAEliminar(null)
  },
})

  const admins = usuarios.filter(
    u => u.rol?.toLowerCase() === 'administrador'
  ).length

  const monitores = usuarios.filter(
    u => u.rol?.toLowerCase() === 'monitor'
  ).length

  const docentes = usuarios.filter(
    u => u.rol?.toLowerCase() === 'docente'
  ).length

  const usuariosFiltrados = usuarios.filter(u => {
    const cumpleRol = filtroRol === 'todos' || u.rol?.toLowerCase() === filtroRol
    const q = busqueda.toLowerCase().trim()
    const nombreCompleto = `${u.nombre || ''} ${u.apellidos || ''}`.toLowerCase()
    const email = (u.email || '').toLowerCase()
    const cumpleBusqueda = !q || nombreCompleto.includes(q) || email.includes(q)
    return cumpleRol && cumpleBusqueda
  })

  function handleToggleForm() {
    setForm({ ...FORM_VACIO })
    setError('')
    setMostrarForm(prev => {
      const siguiente = !prev
      if (siguiente) {
        setFormKey(k => k + 1)
      }
      return siguiente
    })
  }

  function handleChange(e) {
    setForm(prev => ({
      ...prev,
      [e.target.name]: e.target.value,
    }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    crear.mutate(form)
  }

  return (
    <div className="usuarios-container">

      <div className="usuarios-header">
        <div>
          <h1 className="usuarios-title">
            Gestión de Usuarios
          </h1>

          <p className="usuarios-subtitle">
            Administra los usuarios del sistema
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleForm}
          className="usuarios-btn-primary"
        >
          <Plus size={18} />

          {mostrarForm
            ? 'Cancelar'
            : 'Nuevo usuario'}
        </button>
      </div>

      <div className="usuarios-stats">

        <div
          className={`stat-card cursor-pointer transition-transform hover:scale-[1.02] ${filtroRol === 'administrador' ? 'ring-2 ring-blue-500' : ''}`}
          onClick={() => setFiltroRol(filtroRol === 'administrador' ? 'todos' : 'administrador')}
          title="Filtrar administradores"
        >
          <div className="stat-icon admin">
            <UserCog size={24} />
          </div>

          <div>
            <h3>{admins}</h3>
            <p>Administradores</p>
          </div>
        </div>

        <div
          className={`stat-card cursor-pointer transition-transform hover:scale-[1.02] ${filtroRol === 'monitor' ? 'ring-2 ring-cyan-500' : ''}`}
          onClick={() => setFiltroRol(filtroRol === 'monitor' ? 'todos' : 'monitor')}
          title="Filtrar monitores"
        >
          <div className="stat-icon monitor">
            <Users size={24} />
          </div>

          <div>
            <h3>{monitores}</h3>
            <p>Monitores</p>
          </div>
        </div>

        <div
          className={`stat-card cursor-pointer transition-transform hover:scale-[1.02] ${filtroRol === 'docente' ? 'ring-2 ring-emerald-500' : ''}`}
          onClick={() => setFiltroRol(filtroRol === 'docente' ? 'todos' : 'docente')}
          title="Filtrar docentes"
        >
          <div className="stat-icon docente">
            <GraduationCap size={24} />
          </div>

          <div>
            <h3>{docentes}</h3>
            <p>Docentes</p>
          </div>
        </div>

      </div>

      <div className="usuarios-filtro">
        <div style={{ position: 'relative', flex: '1', minWidth: '240px' }}>
          <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#16a34a' }} />
          <input
            type="text"
            placeholder="Buscar por nombre o correo..."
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div className="filtro-label">
            <Filter size={18} />
            <span>Filtrar por rol</span>
          </div>

          <select
            value={filtroRol}
            onChange={(e) =>
              setFiltroRol(e.target.value)
            }
            className="filtro-select"
          >
            <option value="todos">
              Todos
            </option>

            <option value="administrador">
              Administradores
            </option>

            <option value="monitor">
              Monitores
            </option>

            <option value="docente">
              Docentes
            </option>
          </select>
        </div>
      </div>

      {mostrarForm && (

        <div className="usuarios-form-card">

          <div className="usuarios-form-header">
            <h2>
              Crear nuevo usuario
            </h2>
          </div>

          {error && (
            <div className="usuarios-error">
              {error}
            </div>
          )}

          <form
            key={formKey}
            onSubmit={handleSubmit}
            className="usuarios-form"
            autoComplete="off"
          >

            <div className="usuarios-input-group">

              <label>Nombre</label>

              <div className="usuarios-input-wrapper">

                <User size={18} />

                <input
                  type="text"
                  name="nuevo_nombre"
                  value={form.nombre}
                  onChange={e => setForm(prev => ({ ...prev, nombre: e.target.value }))}
                  placeholder="Nombre"
                  autoComplete="off"
                  required
                />

              </div>

            </div>

            <div className="usuarios-input-group">

              <label>Apellidos</label>

              <div className="usuarios-input-wrapper">

                <User size={18} />

                <input
                  type="text"
                  name="nuevo_apellidos"
                  value={form.apellidos}
                  onChange={e => setForm(prev => ({ ...prev, apellidos: e.target.value }))}
                  placeholder="Apellidos"
                  autoComplete="off"
                  required
                />

              </div>

            </div>

            <div className="usuarios-input-group">

              <label>Email</label>

              <div className="usuarios-input-wrapper">

                <Mail size={18} />

                <input
                  type="email"
                  name="nuevo_email"
                  value={form.email}
                  onChange={e => setForm(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="correo@email.com"
                  autoComplete="off"
                  required
                />

              </div>

            </div>

            <div className="usuarios-input-group">

              <label>Contraseña</label>

              <div className="usuarios-input-wrapper">

                <Shield size={18} />

                <input
                  type="password"
                  name="nuevo_password"
                  value={form.password}
                  onChange={e => setForm(prev => ({ ...prev, password: e.target.value }))}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  required
                />

              </div>

            </div>

            <div className="usuarios-input-group">

              <label>Rol</label>

              <div className="usuarios-input-wrapper">

                <Shield size={18} />

                <select
                  name="rol_id"
                  value={form.rol_id}
                  onChange={handleChange}
                >

                  {rolesOpciones.map(r => (

                    <option
                      key={r.id}
                      value={r.id}
                    >
                      {r.nombre}
                    </option>

                  ))}

                </select>

              </div>

            </div>

            <div className="usuarios-form-actions">

              <button
                type="submit"
                disabled={crear.isPending}
                className="usuarios-btn-save"
              >

                {crear.isPending ? (

                  <>
                    <Loader2
                      size={18}
                      className="spin"
                    />
                    Creando...
                  </>

                ) : (

                  <>
                    <Plus size={18} />
                    Crear usuario
                  </>

                )}

              </button>

            </div>

          </form>

        </div>

      )}

      <div className="usuarios-table-card">
        <div className="usuarios-table-wrapper">
          <table className="usuarios-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Email</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Acción</th>
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="usuarios-loading"
                  >
                    Cargando usuarios...
                  </td>
                </tr>
              ) : usuariosFiltrados.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="usuarios-loading"
                  >
                    No existen usuarios
                  </td>
                </tr>
              ) : (
                usuariosFiltrados.map(u => (
                  <tr key={u.id}>
                    <td>
                      <div className="usuario-info">
                        <div className="usuario-avatar">
                          {`${u.nombre?.[0] || ''}${u.apellidos?.[0] || ''}`
                            .toUpperCase()}
                        </div>
                        <div>
                          <span className="usuario-nombre">
                            {u.nombre} {u.apellidos}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td>
                      {u.email}
                    </td>

                    <td>
                      <span className="usuario-rol">
                        {u.rol}
                      </span>
                    </td>

                    <td>
                      {u.activo ? (
                        <span className="estado activo">
                          <CheckCircle size={15}/>
                          Activo
                        </span>
                      ) : (
                        <span className="estado inactivo">
                          <XCircle size={15}/>
                          Inactivo
                        </span>
                      )}
                    </td>

                    <td>
                      <button
                        onClick={() =>
                          toggleActivo.mutate({
                            id: u.id,
                            activo: !u.activo,
                          })
                        }
                        className={
                          u.activo
                            ? 'btn-estado desactivar'
                            : 'btn-estado activar'
                        }
                      >
                        {u.activo
                          ? 'Desactivar'
                          : 'Activar'}
                      </button>
                      <button
                        onClick={() => abrirEdicion(u)}
                        className="btn-estado editar"
                        style={{ marginLeft: '0.4rem' }}
                        title="Editar usuario"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => setUsuarioAEliminar(u)}
                        className="btn-estado eliminar"
                        style={{ marginLeft: '0.4rem' }}
                        title="Eliminar usuario"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
          {usuarioAEditar && formEditar && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '1rem'
        }}>
          <div style={{
            background: 'white',
            borderRadius: '20px',
            padding: '1.75rem',
            maxWidth: '500px',
            width: '100%',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)'
          }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#111827', marginBottom: '1rem' }}>
              Editar Usuario
            </h3>
            
            <form onSubmit={(e) => {
              e.preventDefault()
              actualizar.mutate({ id: usuarioAEditar.id, datos: formEditar })
            }}>
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.3rem' }}>Nombre</label>
                  <input
                    type="text"
                    required
                    value={formEditar.nombre}
                    onChange={e => setFormEditar({ ...formEditar, nombre: e.target.value })}
                    style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '10px', border: '1px solid #d1d5db', outline: 'none', background: '#ffffff', color: '#111827' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.3rem' }}>Apellidos</label>
                  <input
                    type="text"
                    required
                    value={formEditar.apellidos}
                    onChange={e => setFormEditar({ ...formEditar, apellidos: e.target.value })}
                    style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '10px', border: '1px solid #d1d5db', outline: 'none', background: '#ffffff', color: '#111827' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.3rem' }}>Correo electrónico</label>
                  <input
                    type="email"
                    required
                    value={formEditar.email}
                    onChange={e => setFormEditar({ ...formEditar, email: e.target.value })}
                    style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '10px', border: '1px solid #d1d5db', outline: 'none', background: '#ffffff', color: '#111827' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.3rem' }}>Rol</label>
                  <select
                    value={formEditar.rol_id}
                    onChange={e => setFormEditar({ ...formEditar, rol_id: Number(e.target.value) })}
                    style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '10px', border: '1px solid #d1d5db', outline: 'none', background: '#ffffff', color: '#111827' }}
                  >
                    {rolesOpciones.map(r => (
                      <option key={r.id} value={r.id}>
                        {r.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.3rem' }}>Nueva contraseña (opcional)</label>
                  <input
                    type="password"
                    placeholder="Dejar en blanco para mantener actual"
                    value={formEditar.password}
                    onChange={e => setFormEditar({ ...formEditar, password: e.target.value })}
                    style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '10px', border: '1px solid #d1d5db', outline: 'none', background: '#ffffff', color: '#111827' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button
                  type="button"
                  onClick={() => { setUsuarioAEditar(null); setFormEditar(null); }}
                  style={{ padding: '0.55rem 1.1rem', borderRadius: '10px', border: '1px solid #d1d5db', background: 'white', color: '#374151', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actualizar.isPending}
                  style={{ padding: '0.55rem 1.1rem', borderRadius: '10px', border: 'none', background: '#19A34A', color: 'white', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  {actualizar.isPending && <Loader2 size={14} className="spin" />}
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {usuarioAEliminar && (
        <ModalConfirmacionPeligrosa
          titulo="Eliminar usuario"
          mensaje={`¿Eliminar a ${usuarioAEliminar.nombre} ${usuarioAEliminar.apellidos}?`}
          detalle="Se borrarán también sus solicitudes, historial de uso de salones y materias asignadas. Esto no afecta a otros usuarios."
          textoConfirmar="ELIMINAR USUARIO"
          cargando={eliminar.isPending}
          onCancelar={() => setUsuarioAEliminar(null)}
          onConfirmar={() => eliminar.mutate(usuarioAEliminar.id)}
        />
      )}
    </div>
  )
}