import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../config/app_theme.dart';
import '../models/usuario_model.dart';
import '../providers/auth_provider.dart';
import '../providers/dashboard_provider.dart';
import '../widgets/futuristic_sidebar.dart';
import 'dashboard/dashboard_admin_screen.dart';
import 'dashboard/dashboard_docente_screen.dart';
import 'dashboard/dashboard_monitor_screen.dart';
import 'docentes/docentes_screen.dart';
import 'historial/historial_screen.dart';
import 'horarios/horario_general_screen.dart';
import 'materias/materias_screen.dart';
import 'salones/salones_screen.dart';
import 'solicitudes/solicitudes_screen.dart';
import 'usuarios/usuarios_screen.dart';

class MainShellScreen extends StatefulWidget {
  const MainShellScreen({super.key});

  @override
  State<MainShellScreen> createState() => _MainShellScreenState();
}

class _MainShellScreenState extends State<MainShellScreen> {
  int _currentIndex = 0;
  bool _isSidebarCollapsed = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final rol = context.read<AuthProvider>().usuario?.rol;
      context.read<DashboardProvider>().cargarTodo(rol: rol);
    });
  }

  String _getTitle(Usuario? usuario) {
    switch (_currentIndex) {
      case 0:
        if (usuario?.esAdmin ?? false) return 'Portal Administrador';
        if (usuario?.esMonitor ?? false) return 'Portal Monitor';
        return 'Portal Docente';
      case 1:
        return (usuario?.esDocente ?? false)
            ? 'Mis Solicitudes'
            : 'Gestión de Solicitudes';
      case 2:
        return 'Salones y Espacios';
      case 3:
        return 'Directorio Docentes';
      case 4:
        return (usuario?.esDocente ?? false) ? 'Mi Horario' : 'Horario General';
      case 5:
        return 'Materias y Asignaturas';
      case 6:
        return 'Historial de Préstamos';
      case 7:
        return 'Gestión de Usuarios';
      default:
        return 'Gestión de Salones';
    }
  }

  Widget _getScreen(Usuario? usuario) {
    switch (_currentIndex) {
      case 0:
        if (usuario?.esAdmin ?? false) {
          return DashboardAdminScreen(
            onNavigateTab: (index) => setState(() => _currentIndex = index),
          );
        }
        if (usuario?.esMonitor ?? false) {
          return DashboardMonitorScreen(
            onNavigateTab: (index) => setState(() => _currentIndex = index),
          );
        }
        return const DashboardDocenteScreen();
      case 1:
        return const SolicitudesScreen();
      case 2:
        return const SalonesScreen();
      case 3:
        return const DocentesScreen();
      case 4:
        return const HorarioGeneralScreen();
      case 5:
        return const MateriasScreen();
      case 6:
        return const HistorialScreen();
      case 7:
        return const UsuariosScreen();
      default:
        return const DashboardDocenteScreen();
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final dash = context.watch<DashboardProvider>();
    final Usuario? usuario = auth.usuario;

    final screenWidth = MediaQuery.of(context).size.width;
    final isWideScreen = screenWidth >= 780;

    // The main body with page transition
    final bodyContent = AnimatedSwitcher(
      duration: const Duration(milliseconds: 250),
      switchInCurve: Curves.easeInOut,
      switchOutCurve: Curves.easeInOut,
      transitionBuilder: (Widget child, Animation<double> animation) {
        return FadeTransition(
          opacity: animation,
          child: SlideTransition(
            position: Tween<Offset>(
              begin: const Offset(0.02, 0),
              end: Offset.zero,
            ).animate(animation),
            child: child,
          ),
        );
      },
      child: KeyedSubtree(
        key: ValueKey<int>(_currentIndex),
        child: _getScreen(usuario),
      ),
    );

    if (isWideScreen) {
      // DESKTOP / WIDE VIEW: PERMANENT FUTURISTIC SIDEBAR + MAIN CONTENT
      return Scaffold(
        backgroundColor: AppTheme.bgDashboard,
        body: Row(
          children: [
            FuturisticSidebar(
              selectedIndex: _currentIndex,
              isPermanent: true,
              isCollapsed: _isSidebarCollapsed,
              onToggleCollapse: () {
                setState(() {
                  _isSidebarCollapsed = !_isSidebarCollapsed;
                });
              },
              onItemSelected: (idx) {
                setState(() => _currentIndex = idx);
              },
            ),
            Expanded(
              child: Scaffold(
                backgroundColor: AppTheme.bgDashboard,
                appBar: _buildFuturisticAppBar(
                  context,
                  usuario,
                  dash,
                  isWide: true,
                ),
                body: bodyContent,
              ),
            ),
          ],
        ),
      );
    }

    // MOBILE / COMPACT VIEW: SLIDING FUTURISTIC DRAWER WITH NEW EYE-CATCHING BUTTON
    return Scaffold(
      backgroundColor: AppTheme.bgDashboard,
      appBar: _buildFuturisticAppBar(context, usuario, dash, isWide: false),
      drawer: Drawer(
        backgroundColor: Colors.transparent,
        elevation: 0,
        child: FuturisticSidebar(
          selectedIndex: _currentIndex,
          isPermanent: false,
          isCollapsed: false,
          onItemSelected: (idx) {
            setState(() => _currentIndex = idx);
          },
        ),
      ),
      body: bodyContent,
    );
  }

  PreferredSizeWidget _buildFuturisticAppBar(
    BuildContext context,
    Usuario? usuario,
    DashboardProvider dash, {
    required bool isWide,
  }) {
    return AppBar(
      backgroundColor: Colors.white,
      elevation: 0,
      surfaceTintColor: Colors.transparent,
      bottom: PreferredSize(
        preferredSize: const Size.fromHeight(1),
        child: Container(color: const Color(0xFFE2E8F0), height: 1),
      ),
      leadingWidth: isWide ? 0 : 72,
      leading:
          isWide
              ? null
              : Builder(
                builder: (ctx) {
                  return Padding(
                    padding: const EdgeInsets.only(left: 14),
                    child: Center(
                      child: _FuturisticNavTriggerButton(
                        onTap: () => Scaffold.of(ctx).openDrawer(),
                      ),
                    ),
                  );
                },
              ),
      title: Padding(
        padding: EdgeInsets.only(left: isWide ? 8 : 0),
        child: Row(
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  _getTitle(usuario),
                  style: GoogleFonts.dmSans(
                    fontSize: 17,
                    fontWeight: FontWeight.bold,
                    color: const Color(0xFF0F172A),
                    letterSpacing: -0.3,
                  ),
                ),
                Row(
                  children: [
                    Container(
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: usuario?.rolColor ?? AppTheme.primaryGreen,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Text(
                      usuario?.rolDisplay ?? 'Gestión de Salones',
                      style: GoogleFonts.dmSans(
                        fontSize: 11.5,
                        color: usuario?.rolColor ?? AppTheme.primaryGreen,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ],
        ),
      ),
      actions: [
        // Sync indicator button
        Container(
          margin: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(
            color: const Color(0xFFF1F5F9),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: const Color(0xFFE2E8F0)),
          ),
          child: IconButton(
            icon:
                dash.cargando
                    ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        valueColor: AlwaysStoppedAnimation<Color>(
                          AppTheme.primaryGreen,
                        ),
                      ),
                    )
                    : const Icon(
                      Icons.sync_rounded,
                      color: Color(0xFF475569),
                      size: 20,
                    ),
            tooltip: 'Sincronizar Datos',
            onPressed: dash.cargando ? null : () => dash.cargarTodo(),
          ),
        ),
        const SizedBox(width: 14),
      ],
    );
  }
}

class _FuturisticNavTriggerButton extends StatefulWidget {
  final VoidCallback onTap;

  const _FuturisticNavTriggerButton({required this.onTap});

  @override
  State<_FuturisticNavTriggerButton> createState() =>
      _FuturisticNavTriggerButtonState();
}

class _FuturisticNavTriggerButtonState
    extends State<_FuturisticNavTriggerButton> {
  bool _isHovered = false;

  @override
  Widget build(BuildContext context) {
    return MouseRegion(
      onEnter: (_) => setState(() => _isHovered = true),
      onExit: (_) => setState(() => _isHovered = false),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: widget.onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color:
                _isHovered
                    ? const Color(0xFF023E1E)
                    : const Color(0xFF012F16), // Official forest green
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color:
                  _isHovered
                      ? const Color(0xFF16A34A)
                      : Colors.white.withValues(alpha: 0.1),
              width: 1,
            ),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF012F16).withValues(alpha: 0.25),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Center(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 18,
                  height: 2.2,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
                const SizedBox(height: 3.5),
                Container(
                  width: 12,
                  height: 2.2,
                  decoration: BoxDecoration(
                    color: const Color(0xFF16A34A),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
                const SizedBox(height: 3.5),
                Container(
                  width: 16,
                  height: 2.2,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
