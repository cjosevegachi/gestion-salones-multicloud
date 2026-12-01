import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

import useAuthStore from '../store/authStore'
import {
  getSolicitudes,
  getSolicitudesApertura,
  actualizarEstadoApertura,
} from '../api/endpoints'

import {
  LayoutDashboard,
  ClipboardList,
  History,
  Users,
  User,
  School,
  BookOpen,
  LogOut,
  Upload,
  CalendarDays,
  Menu,
  X,
  FileSpreadsheet,
  BellRing,
  KeyRound,
  CheckCircle2,
  MapPin,
} from 'lucide-react'

import '../styles/layout.css'

export default function Layout() {
  const [sidebarAbierto, setSidebarAbierto] = useState(false)
  const { usuario, logout } = useAuthStore()
  const queryClient = useQueryClient()

  const navigate = useNavigate()

  const rolNorm = usuario?.rol?.toLowerCase()
  const esAdmin = rolNorm === 'administrador'
  const esMonitor = rolNorm === 'monitor'

  // Notificaciones en tiempo real de apertura de salones para Monitor (y Admin)
  const { data: aperturasActivas = [] } = useQuery({
    queryKey: ['aperturas-monitor'],
    queryFn: () => getSolicitudesApertura().then((r) => r.data),
    enabled: esMonitor || esAdmin,
    refetchInterval: 5000,
  })

  // Solicitudes de espacios de salón pendientes en tiempo real para Monitor (y Admin)
  const { data: solicitudesSistema = [] } = useQuery({
    queryKey: ['solicitudes'],
    queryFn: () => getSolicitudes().then((r) => r.data),
    enabled: esMonitor || esAdmin,
    refetchInterval: 5000,
  })

  const aperturasPendientes = aperturasActivas.filter(
    (a) => a.estado === 'pendiente' || a.estado === 'en_camino'
  )

  const solicitudesEspacioPendientes = solicitudesSistema.filter(
    (s) => s.estado === 'pendiente'
  ).length

  const totalSolicitudesPendientes =
    solicitudesEspacioPendientes + aperturasPendientes.length

  const atenderApertura = useMutation({
    mutationFn: ({ id, estado }) => actualizarEstadoApertura(id, estado),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['aperturas-monitor'] })
    },
  })

  function cerrarSesion() {
    logout()
    navigate('/login')
  }

  const cerrarSidebarMovil = () => {
    setSidebarAbierto(false)
  }

  return (
    <div className="layout-container">
      {/* ───────────── OVERLAY MÓVIL ───────────── */}
      {sidebarAbierto && (
        <div
          className="sidebar-backdrop"
          onClick={cerrarSidebarMovil}
          aria-hidden="true"
        />
      )}

      {/* ───────────── SIDEBAR ───────────── */}
      <aside className={`sidebar ${sidebarAbierto ? 'sidebar-open' : ''}`}>
        {/* HEADER */}
        <div className="sidebar-header">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="sidebar-brand-badge">
                <School size={19} className="text-emerald-400" />
              </div>
              <div>
                <h1 className="sidebar-title">
                  Gestión de Salones
                </h1>
                <span className="sidebar-role-badge">
                  {usuario?.rol}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="sidebar-close-btn lg:hidden"
              onClick={cerrarSidebarMovil}
              aria-label="Cerrar menú"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* NAV */}
        <nav className="sidebar-nav">
          {/* PRINCIPAL */}
          <div className="sidebar-menu">
            <NavLink
              to="/dashboard"
              onClick={cerrarSidebarMovil}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
              }
            >
              <LayoutDashboard size={18} strokeWidth={2.2} />
              <span className="sidebar-link-text">Dashboard</span>
            </NavLink>

            <NavLink
              to="/solicitudes"
              onClick={cerrarSidebarMovil}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
              }
            >
              <ClipboardList size={18} strokeWidth={2.2} />
              <span className="sidebar-link-text flex-1">Solicitudes</span>
              {(esMonitor || esAdmin) && totalSolicitudesPendientes > 0 && (
                <span
                  className="min-w-[22px] h-[22px] px-1.5 inline-flex items-center justify-center text-[11px] font-extrabold rounded-full bg-amber-400 text-amber-950 shadow-sm"
                  title={`${solicitudesEspacioPendientes} de espacio · ${aperturasPendientes.length} de apertura`}
                >
                  {totalSolicitudesPendientes}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/historial"
              onClick={cerrarSidebarMovil}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
              }
            >
              <History size={18} strokeWidth={2.2} />
              <span className="sidebar-link-text">Historial</span>
            </NavLink>
          </div>

          {/* ADMIN */}
          {esAdmin && (
            <div className="sidebar-section">
              <p className="sidebar-section-title">
                Administración
              </p>

              <div className="sidebar-menu">
                <NavLink
                  to="/docentes"
                  onClick={cerrarSidebarMovil}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
                  }
                >
                  <Users size={18} strokeWidth={2.2} />
                  <span className="sidebar-link-text">Docentes</span>
                </NavLink>

                <NavLink
                  to="/horario-general"
                  onClick={cerrarSidebarMovil}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
                  }
                >
                  <CalendarDays size={18} strokeWidth={2.2} />
                  <span className="sidebar-link-text">Horario general</span>
                </NavLink>

                <NavLink
                  to="/usuarios"
                  onClick={cerrarSidebarMovil}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
                  }
                >
                  <User size={18} strokeWidth={2.2} />
                  <span className="sidebar-link-text">Usuarios</span>
                </NavLink>

                <NavLink
                  to="/salones"
                  onClick={cerrarSidebarMovil}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
                  }
                >
                  <School size={18} strokeWidth={2.2} />
                  <span className="sidebar-link-text">Salones</span>
                </NavLink>

                <NavLink
                  to="/materias"
                  onClick={cerrarSidebarMovil}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
                  }
                >
                  <BookOpen size={18} strokeWidth={2.2} />
                  <span className="sidebar-link-text">Materias</span>
                </NavLink>

                <NavLink
                  to="/carga-academica"
                  onClick={cerrarSidebarMovil}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
                  }
                >
                  <Upload size={18} strokeWidth={2.2} />
                  <span className="sidebar-link-text">Optimización de espacios</span>
                </NavLink>

                <NavLink
                  to="/importar"
                  onClick={cerrarSidebarMovil}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
                  }
                >
                  <FileSpreadsheet size={18} strokeWidth={2.2} />
                  <span className="sidebar-link-text">Importar datos</span>
                </NavLink>
              </div>
            </div>
          )}
        </nav>

        {/* FOOTER */}
        <div className="sidebar-footer">
          <div className="sidebar-user-box">
            {/* USER */}
            <div className="sidebar-user">
              <div className="sidebar-avatar">
                {usuario?.nombre?.charAt(0)}
              </div>

              <div className="sidebar-user-info">
                <p className="sidebar-user-name">
                  {usuario?.nombre}
                </p>
                <p className="sidebar-user-email">
                  {usuario?.email}
                </p>
              </div>
            </div>

            {/* LOGOUT */}
            <button
              onClick={cerrarSesion}
              className="sidebar-logout"
            >
              <LogOut size={17} />
              Cerrar sesión
            </button>
          </div>
        </div>
      </aside>

      {/* ───────────── CONTENEDOR PRINCIPAL ───────────── */}
      <div className="layout-main-wrapper">
        {/* TOPBAR MÓVIL */}
        <header className="mobile-topbar lg:hidden">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setSidebarAbierto(true)}
            aria-label="Abrir menú"
          >
            <Menu size={24} />
          </button>

          <div className="mobile-topbar-info">
            <h2 className="mobile-topbar-title">Gestión de Salones</h2>
            <span className="mobile-topbar-role">{usuario?.rol}</span>
          </div>

          <div className="mobile-user-avatar">
            {usuario?.nombre?.charAt(0)}
          </div>
        </header>

        {/* CONTENIDO DE LA PÁGINA */}
        <main className="layout-content">
          {/* Notificación en tiempo real para Monitor: solicitudes de apertura */}
          {esMonitor && aperturasPendientes.length > 0 && (
            <div className="mb-5 space-y-2.5">
              {aperturasPendientes.map((ap) => (
                <div
                  key={ap.id}
                  className={`p-4 rounded-2xl border-2 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    ap.estado === 'pendiente'
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-blue-50 border-blue-300 text-blue-950'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        ap.estado === 'pendiente'
                          ? 'bg-amber-500 text-white'
                          : 'bg-blue-600 text-white'
                      }`}
                    >
                      <BellRing size={20} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                        {ap.estado === 'pendiente'
                          ? 'Nueva solicitud de apertura de salón'
                          : 'Apertura en curso (en camino)'}
                      </p>
                      <p className="text-sm sm:text-base font-bold mt-0.5">
                        Salón {ap.salon} ({ap.bloque || 'Bloque'} · Piso {ap.piso || 1})
                      </p>
                      <p className="text-xs sm:text-sm opacity-90 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <MapPin size={13} className="shrink-0" />
                        <span>
                          Docente: <strong>{ap.docente}</strong>
                        </span>
                        {ap.materia && <span>• {ap.materia}</span>}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {ap.estado === 'pendiente' && (
                      <button
                        type="button"
                        disabled={atenderApertura.isPending}
                        onClick={() =>
                          atenderApertura.mutate({ id: ap.id, estado: 'en_camino' })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
                      >
                        <KeyRound size={14} />
                        Voy en camino
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={atenderApertura.isPending}
                      onClick={() =>
                        atenderApertura.mutate({ id: ap.id, estado: 'abierto' })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
                    >
                      <CheckCircle2 size={14} />
                      Salón abierto
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <Outlet />
        </main>
      </div>
    </div>
  )
}