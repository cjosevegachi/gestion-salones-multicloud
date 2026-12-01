import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../config/app_theme.dart';
import '../models/usuario_model.dart';
import '../providers/auth_provider.dart';

class AppDrawer extends StatefulWidget {
  final int selectedIndex;
  final Function(int) onItemSelected;

  const AppDrawer({
    super.key,
    required this.selectedIndex,
    required this.onItemSelected,
  });

  @override
  State<AppDrawer> createState() => _AppDrawerState();
}

class _AppDrawerState extends State<AppDrawer>
    with SingleTickerProviderStateMixin {
  late AnimationController _animController;

  @override
  void initState() {
    super.initState();
    _animController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 650),
    )..forward();
  }

  @override
  void dispose() {
    _animController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final Usuario? usuario = auth.usuario;

    final esAdmin = usuario?.esAdmin ?? false;
    final esMonitor = usuario?.esMonitor ?? false;
    final esDocente = usuario?.esDocente ?? false;

    // Define items according to role
    final List<_DrawerItemData> items = [];

    // Principal
    items.add(
      _DrawerItemData(
        index: 0,
        title: 'Dashboard',
        icon: Icons.dashboard_rounded,
        section: 'Principal',
      ),
    );

    if (esAdmin || esMonitor) {
      items.add(
        _DrawerItemData(
          index: 1,
          title: 'Solicitudes',
          icon: Icons.assignment_rounded,
          section: 'Principal',
        ),
      );
    } else if (esDocente) {
      items.add(
        _DrawerItemData(
          index: 1,
          title: 'Mis Solicitudes',
          icon: Icons.assignment_rounded,
          section: 'Principal',
        ),
      );
    }

    items.add(
      _DrawerItemData(
        index: 2,
        title: 'Salones',
        icon: Icons.meeting_room_rounded,
        section: 'Principal',
      ),
    );

    // Gestión Académica
    if (esAdmin) {
      items.add(
        _DrawerItemData(
          index: 3,
          title: 'Docentes',
          icon: Icons.people_alt_rounded,
          section: 'Gestión Académica',
        ),
      );
    }

    items.add(
      _DrawerItemData(
        index: 4,
        title: esDocente ? 'Mi Horario' : 'Horario General',
        icon: Icons.calendar_month_rounded,
        section: 'Gestión Académica',
      ),
    );

    if (esAdmin) {
      items.add(
        _DrawerItemData(
          index: 5,
          title: 'Materias',
          icon: Icons.menu_book_rounded,
          section: 'Gestión Académica',
        ),
      );
    }

    if (esAdmin || esMonitor) {
      items.add(
        _DrawerItemData(
          index: 6,
          title: 'Historial',
          icon: Icons.history_rounded,
          section: 'Gestión Académica',
        ),
      );
    }

    // Administración
    if (esAdmin) {
      items.add(
        _DrawerItemData(
          index: 7,
          title: 'Gestión de Usuarios',
          icon: Icons.manage_accounts_rounded,
          section: 'Administración',
        ),
      );
    }

    return ClipPath(
      clipper: const TeardropDrawerClipper(),
      child: Drawer(
        backgroundColor: Colors.white,
        elevation: 20,
        width: 320,
        child: Column(
          children: [
            // TEARDROP HEADER WITH GRADIENT, LOGO & DECORATIVE WATER DROP ACCENTS
            ClipPath(
              clipper: const TeardropHeaderClipper(),
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(22, 46, 26, 36),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [
                      Color(0xFF0F7A43),
                      Color(0xFF085C30),
                      Color(0xFF054222),
                    ],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
                child: Stack(
                  children: [
                    // Droplet bubble shape top-right
                    Positioned(
                      top: -15,
                      right: -10,
                      child: Container(
                        width: 90,
                        height: 90,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: Colors.white.withValues(alpha: 0.08),
                        ),
                      ),
                    ),
                    // Droplet bubble shape mid-left
                    Positioned(
                      bottom: 0,
                      left: 100,
                      child: Container(
                        width: 60,
                        height: 60,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: Colors.white.withValues(alpha: 0.05),
                        ),
                      ),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Logo Click
                        Image.asset(
                          'assets/images/image_transparent.png',
                          height: 36,
                          fit: BoxFit.contain,
                          errorBuilder: (context, error, stackTrace) =>
                              Image.asset(
                            'assets/images/image.png',
                            height: 36,
                            fit: BoxFit.contain,
                          ),
                        ),
                        const SizedBox(height: 18),
                        Row(
                          children: [
                            // Teardrop Avatar
                            Container(
                              width: 52,
                              height: 52,
                              decoration: BoxDecoration(
                                borderRadius: const BorderRadius.only(
                                  topLeft: Radius.circular(22),
                                  topRight: Radius.circular(22),
                                  bottomRight: Radius.circular(22),
                                  bottomLeft: Radius.circular(6),
                                ),
                                color: Colors.white,
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black.withValues(alpha: 0.2),
                                    blurRadius: 10,
                                    offset: const Offset(0, 4),
                                  ),
                                ],
                              ),
                              child: Center(
                                child: Text(
                                  (usuario?.nombre.isNotEmpty ?? false)
                                      ? usuario!.nombre[0].toUpperCase()
                                      : 'U',
                                  style: GoogleFonts.dmSans(
                                    fontSize: 22,
                                    fontWeight: FontWeight.bold,
                                    color: AppTheme.primaryGreen,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 14),
                            // Role Badge (Droplet pill)
                            Expanded(
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 6,
                                ),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.2),
                                  borderRadius: const BorderRadius.only(
                                    topLeft: Radius.circular(16),
                                    topRight: Radius.circular(16),
                                    bottomRight: Radius.circular(16),
                                    bottomLeft: Radius.circular(4),
                                  ),
                                  border: Border.all(
                                    color: Colors.white.withValues(alpha: 0.35),
                                    width: 1,
                                  ),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      usuario?.rolIcon ?? Icons.person_rounded,
                                      color: Colors.white,
                                      size: 15,
                                    ),
                                    const SizedBox(width: 6),
                                    Flexible(
                                      child: Text(
                                        usuario?.rolDisplay ?? 'Usuario',
                                        style: GoogleFonts.dmSans(
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.bold,
                                          color: Colors.white,
                                        ),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                        Text(
                          usuario?.nombre ?? 'Usuario',
                          style: GoogleFonts.dmSans(
                            fontSize: 16.5,
                            fontWeight: FontWeight.bold,
                            color: Colors.white,
                            letterSpacing: -0.2,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        const SizedBox(height: 2),
                        Text(
                          usuario?.email ?? 'correo@unicesar.edu.co',
                          style: GoogleFonts.dmSans(
                            fontSize: 12,
                            color: Colors.white.withValues(alpha: 0.85),
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),

            // ROLLING FLUID NAVIGATION ITEMS
            Expanded(
              child: ListView(
                physics: const BouncingScrollPhysics(
                  parent: AlwaysScrollableScrollPhysics(),
                ),
                padding: const EdgeInsets.fromLTRB(14, 8, 22, 14),
                children: _buildAnimatedMenuItems(context, items),
              ),
            ),

            // LOGOUT TEARDROP BUTTON
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 26, 24),
              child: Material(
                color: Colors.transparent,
                child: InkWell(
                  borderRadius: const BorderRadius.only(
                    topLeft: Radius.circular(20),
                    topRight: Radius.circular(20),
                    bottomRight: Radius.circular(20),
                    bottomLeft: Radius.circular(6),
                  ),
                  onTap: () => _confirmarCerrarSesion(context, auth),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 12,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFEF2F2),
                      borderRadius: const BorderRadius.only(
                        topLeft: Radius.circular(20),
                        topRight: Radius.circular(20),
                        bottomRight: Radius.circular(20),
                        bottomLeft: Radius.circular(6),
                      ),
                      border: Border.all(
                        color: const Color(0xFFFEE2E2),
                        width: 1,
                      ),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.logout_rounded,
                          color: Color(0xFFDC2626),
                          size: 20,
                        ),
                        const SizedBox(width: 12),
                        Text(
                          'Cerrar Sesión',
                          style: GoogleFonts.dmSans(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: const Color(0xFFDC2626),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _buildAnimatedMenuItems(
    BuildContext context,
    List<_DrawerItemData> items,
  ) {
    final List<Widget> widgets = [];
    String? currentSection;
    int itemCounter = 0;

    for (final item in items) {
      if (item.section != currentSection) {
        currentSection = item.section;
        widgets.add(
          Padding(
            padding: const EdgeInsets.only(left: 12, top: 14, bottom: 6),
            child: Text(
              currentSection.toUpperCase(),
              style: GoogleFonts.dmSans(
                fontSize: 10.5,
                fontWeight: FontWeight.bold,
                color: const Color(0xFF94A3B8),
                letterSpacing: 1.2,
              ),
            ),
          ),
        );
      }

      final isSelected = widget.selectedIndex == item.index;
      final delay = (itemCounter * 0.08).clamp(0.0, 0.7);
      final itemAnim = CurvedAnimation(
        parent: _animController,
        curve: Interval(delay, (delay + 0.35).clamp(0.0, 1.0),
            curve: Curves.easeOutCubic),
      );

      itemCounter++;

      widgets.add(
        AnimatedBuilder(
          animation: itemAnim,
          builder: (ctx, child) {
            final double slideX = (1.0 - itemAnim.value) * 35.0;
            final double opacity = itemAnim.value.clamp(0.0, 1.0);

            return Transform.translate(
              offset: Offset(-slideX, 0),
              child: Opacity(
                opacity: opacity,
                child: child,
              ),
            );
          },
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 250),
            curve: Curves.easeOutCubic,
            margin: const EdgeInsets.symmetric(vertical: 3),
            decoration: BoxDecoration(
              color: isSelected ? const Color(0xFFDCFCE7) : Colors.transparent,
              borderRadius: isSelected
                  ? const BorderRadius.only(
                      topLeft: Radius.circular(24),
                      topRight: Radius.circular(8),
                      bottomRight: Radius.circular(24),
                      bottomLeft: Radius.circular(24),
                    )
                  : BorderRadius.circular(16),
              boxShadow: isSelected
                  ? [
                      BoxShadow(
                        color: AppTheme.primaryGreen.withValues(alpha: 0.12),
                        blurRadius: 10,
                        offset: const Offset(0, 3),
                      ),
                    ]
                  : null,
            ),
            child: Material(
              color: Colors.transparent,
              child: InkWell(
                borderRadius: BorderRadius.circular(20),
                onTap: () {
                  Navigator.pop(context); // Close drawer
                  widget.onItemSelected(item.index);
                },
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 11,
                  ),
                  child: Row(
                    children: [
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 200),
                        padding: const EdgeInsets.all(7),
                        decoration: BoxDecoration(
                          color: isSelected
                              ? AppTheme.primaryGreen.withValues(alpha: 0.15)
                              : const Color(0xFFF1F5F9),
                          borderRadius: const BorderRadius.only(
                            topLeft: Radius.circular(12),
                            topRight: Radius.circular(12),
                            bottomRight: Radius.circular(12),
                            bottomLeft: Radius.circular(4),
                          ),
                        ),
                        child: Icon(
                          item.icon,
                          size: 19,
                          color: isSelected
                              ? AppTheme.primaryGreen
                              : const Color(0xFF64748B),
                        ),
                      ),
                      const SizedBox(width: 13),
                      Expanded(
                        child: Text(
                          item.title,
                          style: GoogleFonts.dmSans(
                            fontSize: 13.8,
                            fontWeight:
                                isSelected ? FontWeight.bold : FontWeight.w500,
                            color: isSelected
                                ? AppTheme.primaryGreenDark
                                : const Color(0xFF334155),
                          ),
                        ),
                      ),
                      if (isSelected)
                        Container(
                          width: 8,
                          height: 8,
                          decoration: const BoxDecoration(
                            shape: BoxShape.circle,
                            color: AppTheme.primaryGreen,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }

    return widgets;
  }

  void _confirmarCerrarSesion(BuildContext context, AuthProvider auth) {
    showDialog(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(24),
          ),
          title: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEE2E2),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(
                  Icons.logout_rounded,
                  color: Color(0xFFDC2626),
                  size: 20,
                ),
              ),
              const SizedBox(width: 10),
              Text(
                '¿Cerrar Sesión?',
                style: GoogleFonts.dmSans(fontWeight: FontWeight.bold),
              ),
            ],
          ),
          content: Text(
            '¿Estás seguro de que deseas salir del sistema?',
            style: GoogleFonts.dmSans(color: const Color(0xFF64748B)),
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
              ),
              child: Text(
                'Salir',
                style: GoogleFonts.dmSans(fontWeight: FontWeight.bold),
              ),
            ),
          ],
        );
      },
    );
  }
}

/// Organic Teardrop / Water Droplet Clipper for the Drawer border
class TeardropDrawerClipper extends CustomClipper<Path> {
  const TeardropDrawerClipper();

  @override
  Path getClip(Size size) {
    final path = Path();
    path.lineTo(0, 0);
    // Top right teardrop curve
    path.lineTo(size.width - 45, 0);
    path.quadraticBezierTo(
      size.width,
      30,
      size.width - 8,
      120,
    );
    // Organic bulging droplet curve in the middle
    path.cubicTo(
      size.width + 16,
      size.height * 0.35,
      size.width + 12,
      size.height * 0.65,
      size.width - 15,
      size.height - 90,
    );
    // Bottom right teardrop curve
    path.quadraticBezierTo(
      size.width - 35,
      size.height,
      size.width - 80,
      size.height,
    );
    path.lineTo(0, size.height);
    path.close();
    return path;
  }

  @override
  bool shouldReclip(CustomClipper<Path> oldClipper) => false;
}

/// Organic Teardrop curve for the Drawer Header
class TeardropHeaderClipper extends CustomClipper<Path> {
  const TeardropHeaderClipper();

  @override
  Path getClip(Size size) {
    final path = Path();
    path.lineTo(0, 0);
    path.lineTo(size.width, 0);
    path.lineTo(size.width, size.height - 35);
    // Smooth teardrop wave
    path.quadraticBezierTo(
      size.width * 0.65,
      size.height,
      0,
      size.height - 18,
    );
    path.close();
    return path;
  }

  @override
  bool shouldReclip(CustomClipper<Path> oldClipper) => false;
}

class _DrawerItemData {
  final int index;
  final String title;
  final IconData icon;
  final String section;

  _DrawerItemData({
    required this.index,
    required this.title,
    required this.icon,
    required this.section,
  });
}
