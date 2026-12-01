import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../models/usuario_model.dart';
import '../providers/auth_provider.dart';

class FuturisticSidebar extends StatelessWidget {
  final int selectedIndex;
  final Function(int) onItemSelected;
  final bool isPermanent;
  final bool isCollapsed;
  final VoidCallback? onToggleCollapse;

  const FuturisticSidebar({
    super.key,
    required this.selectedIndex,
    required this.onItemSelected,
    this.isPermanent = false,
    this.isCollapsed = false,
    this.onToggleCollapse,
  });

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final Usuario? usuario = auth.usuario;

    final esAdmin = usuario?.esAdmin ?? false;
    final esMonitor = usuario?.esMonitor ?? false;
    final esDocente = usuario?.esDocente ?? false;

    // Build navigation items
    final List<_SidebarItem> items = [];

    // Principal Section
    items.add(
      _SidebarItem(
        index: 0,
        title: 'Dashboard',
        icon: Icons.grid_view_rounded,
        section: 'Principal',
      ),
    );

    if (esAdmin || esMonitor) {
      items.add(
        _SidebarItem(
          index: 1,
          title: 'Solicitudes',
          icon: Icons.assignment_outlined,
          section: 'Principal',
        ),
      );
    } else if (esDocente) {
      items.add(
        _SidebarItem(
          index: 1,
          title: 'Mis Solicitudes',
          icon: Icons.assignment_outlined,
          section: 'Principal',
        ),
      );
    }

    items.add(
      _SidebarItem(
        index: 2,
        title: 'Salones',
        icon: Icons.meeting_room_outlined,
        section: 'Principal',
      ),
    );

    // Historial para Admin y Monitor (oculto para docentes por 403 Forbidden del backend)
    if (esAdmin || esMonitor) {
      items.add(
        _SidebarItem(
          index: 6,
          title: 'Historial',
          icon: Icons.history_rounded,
          section: 'Principal',
        ),
      );
    }

    // Horario General para Admin y Monitor (autorizado en backend con soloRoles('administrador', 'monitor'))
    if (esAdmin || esMonitor) {
      items.add(
        _SidebarItem(
          index: 4,
          title: 'Horario general',
          icon: Icons.calendar_month_outlined,
          section: esAdmin ? 'Administración' : 'Gestión',
        ),
      );
    }

    // Administración Section
    if (esAdmin) {
      items.add(
        _SidebarItem(
          index: 3,
          title: 'Docentes',
          icon: Icons.people_outline_rounded,
          section: 'Administración',
        ),
      );

      items.add(
        _SidebarItem(
          index: 7,
          title: 'Usuarios',
          icon: Icons.person_outline_rounded,
          section: 'Administración',
        ),
      );

      items.add(
        _SidebarItem(
          index: 5,
          title: 'Materias',
          icon: Icons.menu_book_outlined,
          section: 'Administración',
        ),
      );
    } else if (esDocente) {
      items.add(
        _SidebarItem(
          index: 4,
          title: 'Mi Horario',
          icon: Icons.calendar_month_outlined,
          section: 'Académico',
        ),
      );
    }

    final sidebarWidth = isCollapsed ? 76.0 : 280.0;

    return Container(
      width: sidebarWidth,
      height: double.infinity,
      decoration: const BoxDecoration(
        color: Color(0xFF012F16), // Exact official forest dark green
      ),
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // TOP HEADER: "Gestión de Salones" & "ADMINISTRADOR"
            _buildHeader(usuario, isCollapsed),

            // NAV ITEMS LIST
            Expanded(
              child: ListView(
                physics: const BouncingScrollPhysics(
                  parent: AlwaysScrollableScrollPhysics(),
                ),
                padding: EdgeInsets.symmetric(
                  horizontal: isCollapsed ? 8 : 14,
                  vertical: 4,
                ),
                children: _buildMenuItems(context, items, isCollapsed),
              ),
            ),

            // BOTTOM USER CARD & LOGOUT BUTTON
            _buildUserFooter(context, auth, usuario, isCollapsed),
          ],
        ),
      ),
    );
  }

  Widget _buildHeader(Usuario? usuario, bool isCollapsed) {
    if (isCollapsed) {
      return Container(
        padding: const EdgeInsets.symmetric(vertical: 22),
        child: Center(
          child: Image.asset(
            'assets/images/image_transparent.png',
            height: 28,
            fit: BoxFit.contain,
            errorBuilder: (context, error, stackTrace) => Image.asset(
              'assets/images/image.png',
              height: 28,
              fit: BoxFit.contain,
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.fromLTRB(20, 24, 20, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Gestión de Salones',
            style: GoogleFonts.dmSans(
              fontSize: 19,
              fontWeight: FontWeight.bold,
              color: Colors.white,
              letterSpacing: -0.3,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            (usuario?.rolDisplay ?? 'ADMINISTRADOR').toUpperCase(),
            style: GoogleFonts.dmSans(
              fontSize: 11.5,
              fontWeight: FontWeight.bold,
              color: const Color(0xFF6F9A86),
              letterSpacing: 2.0,
            ),
          ),
        ],
      ),
    );
  }

  List<Widget> _buildMenuItems(
    BuildContext context,
    List<_SidebarItem> items,
    bool isCollapsed,
  ) {
    final List<Widget> widgets = [];
    String? currentSection;

    for (final item in items) {
      // Section header if section changed (and not principal)
      if (!isCollapsed &&
          item.section != 'Principal' &&
          item.section != currentSection) {
        currentSection = item.section;
        widgets.add(
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 24, 10, 12),
            child: Text(
              currentSection.toUpperCase(),
              style: GoogleFonts.dmSans(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: const Color(0xFF5F8C75),
                letterSpacing: 1.8,
              ),
            ),
          ),
        );
      }

      final isSelected = selectedIndex == item.index;

      widgets.add(
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () {
                if (!isPermanent) {
                  Navigator.of(context).pop();
                }
                onItemSelected(item.index);
              },
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                padding: EdgeInsets.symmetric(
                  horizontal: isCollapsed ? 10 : 16,
                  vertical: 12,
                ),
                decoration: BoxDecoration(
                  color: isSelected
                      ? const Color(0xFF16A34A) // Exact vibrant green from image
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(16),
                  boxShadow: isSelected
                      ? [
                          BoxShadow(
                            color: const Color(0xFF16A34A).withValues(alpha: 0.35),
                            blurRadius: 10,
                            offset: const Offset(0, 3),
                          ),
                        ]
                      : null,
                ),
                child: Row(
                  mainAxisAlignment: isCollapsed
                      ? MainAxisAlignment.center
                      : MainAxisAlignment.start,
                  children: [
                    Icon(
                      item.icon,
                      size: 21,
                      color: isSelected ? Colors.white : const Color(0xFFA7C0B1),
                    ),
                    if (!isCollapsed) ...[
                      const SizedBox(width: 14),
                      Expanded(
                        child: Text(
                          item.title,
                          style: GoogleFonts.dmSans(
                            fontSize: 15,
                            fontWeight:
                                isSelected ? FontWeight.bold : FontWeight.w500,
                            color: isSelected
                                ? Colors.white
                                : const Color(0xFFA7C0B1),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }

    return widgets;
  }

  Widget _buildUserFooter(
    BuildContext context,
    AuthProvider auth,
    Usuario? usuario,
    bool isCollapsed,
  ) {
    if (isCollapsed) {
      return Container(
        padding: const EdgeInsets.symmetric(vertical: 16),
        child: Column(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: const Color(0xFF16A34A),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Center(
                child: Text(
                  (usuario?.nombre.isNotEmpty ?? false)
                      ? usuario!.nombre[0].toLowerCase()
                      : 'u',
                  style: GoogleFonts.dmSans(
                    fontWeight: FontWeight.bold,
                    fontSize: 18,
                    color: Colors.white,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 10),
            IconButton(
              icon: const Icon(
                Icons.logout_rounded,
                color: Color(0xFFF87171),
                size: 20,
              ),
              onPressed: () => _confirmarCerrarSesion(context, auth),
            ),
          ],
        ),
      );
    }

    final initial = (usuario?.nombre.isNotEmpty ?? false)
        ? usuario!.nombre[0].toLowerCase()
        : 'u';

    return Container(
      margin: const EdgeInsets.fromLTRB(14, 8, 14, 16),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFF063A1D), // Slightly lighter forest green container
        borderRadius: BorderRadius.circular(22),
      ),
      child: Column(
        children: [
          // USER PROFILE ROW
          Row(
            children: [
              // Avatar
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: const Color(0xFF16A34A),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Center(
                  child: Text(
                    initial,
                    style: GoogleFonts.dmSans(
                      fontSize: 20,
                      fontWeight: FontWeight.bold,
                      color: Colors.white,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              // Name & Email
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      usuario?.nombre ?? 'diego',
                      style: GoogleFonts.dmSans(
                        fontSize: 14.5,
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      usuario?.email ?? 'correo@unicesar.edu.co',
                      style: GoogleFonts.dmSans(
                        fontSize: 12,
                        color: const Color(0xFF9AB5A7),
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // CERRAR SESION BUTTON
          Material(
            color: Colors.transparent,
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => _confirmarCerrarSesion(context, auth),
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(vertical: 9),
                decoration: BoxDecoration(
                  color: const Color(0xFF1D2F23), // Dark green-red background
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(
                      Icons.logout_rounded,
                      color: Color(0xFFF87171),
                      size: 16,
                    ),
                    const SizedBox(width: 8),
                    Text(
                      'Cerrar sesión',
                      style: GoogleFonts.dmSans(
                        fontSize: 13.5,
                        fontWeight: FontWeight.bold,
                        color: const Color(0xFFF87171),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  void _confirmarCerrarSesion(BuildContext context, AuthProvider auth) {
    showDialog(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(22),
          ),
          title: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEE2E2),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(
                  Icons.logout_rounded,
                  color: Color(0xFFDC2626),
                  size: 20,
                ),
              ),
              const SizedBox(width: 10),
              Text(
                'Cerrar sesión',
                style: GoogleFonts.dmSans(
                  fontWeight: FontWeight.bold,
                  fontSize: 17,
                ),
              ),
            ],
          ),
          content: Text(
            '¿Estás seguro de que deseas salir del sistema?',
            style: GoogleFonts.dmSans(
              color: const Color(0xFF64748B),
              fontSize: 14,
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: Text(
                'Cancelar',
                style: GoogleFonts.dmSans(
                  color: const Color(0xFF64748B),
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            ElevatedButton(
              onPressed: () {
                Navigator.pop(ctx);
                auth.logout();
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFFDC2626),
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                elevation: 0,
              ),
              child: Text(
                'Salir',
                style: GoogleFonts.dmSans(
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}

class _SidebarItem {
  final int index;
  final String title;
  final IconData icon;
  final String section;

  _SidebarItem({
    required this.index,
    required this.title,
    required this.icon,
    required this.section,
  });
}
