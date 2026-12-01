import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../../config/app_theme.dart';
import '../../models/salon_model.dart';
import '../../models/solicitud_model.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';

class SalonesScreen extends StatefulWidget {
  const SalonesScreen({super.key});

  @override
  State<SalonesScreen> createState() => _SalonesScreenState();
}

class _SalonesScreenState extends State<SalonesScreen> {
  final TextEditingController _searchController = TextEditingController();
  String _busqueda = '';
  String _bloqueFiltro = 'Todos';
  String _estadoFiltro = 'Todos';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _abrirModalCrearEditarSalon({Salon? salon}) {
    final dash = context.read<DashboardProvider>();

    final List<String> bloquesDisponibles = ['Bloque I', 'Bloque P'];
    final List<String> salonesDisponibles = [
      // Piso 1
      '101', '102', '103', '104',
      // Piso 2
      '201', '202', '203', '204',
      // Piso 3
      '301', '302', '303', '304',
      // Piso 4
      '401', '402', '403', '404',
    ];

    // Normalize initial block value
    String bloqueSeleccionado = bloquesDisponibles.first;
    if (salon != null && salon.bloque.isNotEmpty) {
      if (salon.bloque.toUpperCase().contains('P')) {
        bloqueSeleccionado = 'Bloque P';
      } else {
        bloqueSeleccionado = 'Bloque I';
      }
    }

    // Normalize initial salon value
    String salonSeleccionado = salonesDisponibles.first;
    if (salon != null && salon.nombre.isNotEmpty) {
      final cleanNombre =
          salon.nombre.replaceAll(RegExp(r'[^0-9]'), '').trim();
      if (salonesDisponibles.contains(cleanNombre)) {
        salonSeleccionado = cleanNombre;
      } else if (salonesDisponibles.contains(salon.nombre)) {
        salonSeleccionado = salon.nombre;
      }
    }

    final capacidadCtrl = TextEditingController(
      text: salon != null ? '${salon.capacidad}' : '35',
    );

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (modalCtx, setModalState) {
            return Container(
              padding: EdgeInsets.only(
                top: 24,
                left: 24,
                right: 24,
                bottom: MediaQuery.of(modalCtx).viewInsets.bottom + 24,
              ),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.only(
                  topLeft: Radius.circular(28),
                  topRight: Radius.circular(28),
                ),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        salon == null ? 'Nuevo Salón' : 'Editar Salón',
                        style: GoogleFonts.dmSans(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: const Color(0xFF0F172A),
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () => Navigator.pop(ctx),
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),

                  // 1. PRIMERA OPCIÓN: BLOQUE (I o P)
                  Text(
                    '1. Seleccionar Bloque con Monitores:',
                    style: GoogleFonts.dmSans(
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: const Color(0xFF334155),
                    ),
                  ),
                  const SizedBox(height: 6),
                  DropdownButtonFormField<String>(
                    value: bloqueSeleccionado,
                    decoration: InputDecoration(
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      prefixIcon: const Icon(
                        Icons.apartment_rounded,
                        color: Color(0xFF16A34A),
                      ),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: const BorderSide(
                          color: Color(0xFF16A34A),
                          width: 1.5,
                        ),
                      ),
                    ),
                    items: bloquesDisponibles.map((b) {
                      return DropdownMenuItem<String>(
                        value: b,
                        child: Text(
                          b,
                          style: GoogleFonts.dmSans(
                            fontSize: 14.5,
                            fontWeight: FontWeight.w600,
                            color: const Color(0xFF1E293B),
                          ),
                        ),
                      );
                    }).toList(),
                    onChanged: (val) {
                      if (val != null) {
                        setModalState(() {
                          bloqueSeleccionado = val;
                        });
                      }
                    },
                  ),
                  const SizedBox(height: 16),

                  // 2. SEGUNDA OPCIÓN: SALÓN (101..104, 201..204, 301..304, 401..404)
                  Text(
                    '2. Seleccionar Salón (4 por piso):',
                    style: GoogleFonts.dmSans(
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: const Color(0xFF334155),
                    ),
                  ),
                  const SizedBox(height: 6),
                  DropdownButtonFormField<String>(
                    value: salonSeleccionado,
                    decoration: InputDecoration(
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      prefixIcon: const Icon(
                        Icons.meeting_room_outlined,
                        color: Color(0xFF16A34A),
                      ),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: const BorderSide(
                          color: Color(0xFF16A34A),
                          width: 1.5,
                        ),
                      ),
                    ),
                    items: salonesDisponibles.map((s) {
                      final piso = s.substring(0, 1);
                      return DropdownMenuItem<String>(
                        value: s,
                        child: Row(
                          children: [
                            Text(
                              'Salón $s',
                              style: GoogleFonts.dmSans(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w600,
                                color: const Color(0xFF1E293B),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              '(Piso $piso)',
                              style: GoogleFonts.dmSans(
                                fontSize: 12,
                                color: const Color(0xFF64748B),
                              ),
                            ),
                          ],
                        ),
                      );
                    }).toList(),
                    onChanged: (val) {
                      if (val != null) {
                        setModalState(() {
                          salonSeleccionado = val;
                        });
                      }
                    },
                  ),
                  const SizedBox(height: 16),

                  // 3. TERCERA OPCIÓN: CAPACIDAD (SOLO NÚMEROS)
                  Text(
                    '3. Capacidad de Estudiantes (Solo números):',
                    style: GoogleFonts.dmSans(
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: const Color(0xFF334155),
                    ),
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: capacidadCtrl,
                    keyboardType: TextInputType.number,
                    inputFormatters: [
                      FilteringTextInputFormatter.digitsOnly,
                    ],
                    decoration: InputDecoration(
                      hintText: 'Ej. 35',
                      prefixIcon: const Icon(
                        Icons.people_alt_outlined,
                        color: Color(0xFF16A34A),
                      ),
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: const BorderSide(
                          color: Color(0xFF16A34A),
                          width: 1.5,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),

                  // BOTÓN CREAR / GUARDAR
                  SizedBox(
                    height: 50,
                    child: ElevatedButton(
                      onPressed: () async {
                        final cap =
                            int.tryParse(capacidadCtrl.text.trim()) ?? 35;
                        if (cap <= 0) return;

                        Navigator.pop(ctx);

                        if (salon == null) {
                          await dash.crearSalon(
                            nombre: salonSeleccionado,
                            bloque: bloqueSeleccionado,
                            capacidad: cap,
                          );
                        } else {
                          await dash.editarSalon(
                            id: salon.id,
                            nombre: salonSeleccionado,
                            bloque: bloqueSeleccionado,
                            capacidad: cap,
                          );
                        }
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF0F7A43),
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                        elevation: 0,
                      ),
                      child: Text(
                        salon == null ? 'Crear Salón' : 'Guardar Cambios',
                        style: GoogleFonts.dmSans(
                          fontSize: 15,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  void _abrirModalSolicitarSalon(Salon salon) {
    final dash = context.read<DashboardProvider>();
    final materias = dash.materias;
    dynamic materiaSeleccionada =
        materias.isNotEmpty ? materias.first['id'] : null;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (modalCtx, setModalState) {
            return Container(
              padding: EdgeInsets.only(
                top: 24,
                left: 24,
                right: 24,
                bottom: MediaQuery.of(modalCtx).viewInsets.bottom + 24,
              ),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.only(
                  topLeft: Radius.circular(28),
                  topRight: Radius.circular(28),
                ),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Abrir / Solicitar ${salon.nombre}',
                        style: GoogleFonts.dmSans(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.textPrimary,
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () => Navigator.pop(ctx),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '${salon.bloque} • Capacidad: ${salon.capacidad} estudiantes',
                    style: GoogleFonts.dmSans(
                      fontSize: 13,
                      color: AppTheme.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'Selecciona la Materia:',
                    style: GoogleFonts.dmSans(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppTheme.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  if (materias.isEmpty)
                    const Text('No hay materias registradas')
                  else
                    DropdownButtonFormField<dynamic>(
                      value: materiaSeleccionada,
                      decoration: InputDecoration(
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                        ),
                      ),
                      items: materias.map((m) {
                        return DropdownMenuItem<dynamic>(
                          value: m['id'],
                          child: Text(
                            m['nombre'] ?? '',
                            style: GoogleFonts.dmSans(fontSize: 14),
                          ),
                        );
                      }).toList(),
                      onChanged: (val) {
                        setModalState(() {
                          materiaSeleccionada = val;
                        });
                      },
                    ),
                  const SizedBox(height: 24),
                  SizedBox(
                    height: 50,
                    child: ElevatedButton.icon(
                      onPressed: () async {
                        final messenger = ScaffoldMessenger.of(context);
                        Navigator.pop(ctx);
                        final res = await dash.crearSolicitud(
                          salonId: salon.id,
                          materiaId: materiaSeleccionada,
                        );
                        if (mounted) {
                          messenger.showSnackBar(
                            SnackBar(
                              content: Text(
                                res['success'] == true
                                    ? 'Solicitud de apertura enviada con éxito.'
                                    : (res['message'] ?? 'Error al solicitar salón'),
                              ),
                              backgroundColor: res['success'] == true
                                  ? AppTheme.primaryGreen
                                  : AppTheme.colorOcupado,
                            ),
                          );
                        }
                      },
                      icon: const Icon(Icons.notifications_active_rounded, size: 18),
                      label: const Text('Confirmar Apertura'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF1D4ED8),
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final dash = context.watch<DashboardProvider>();
    final esAdmin = auth.usuario?.esAdmin ?? false;

    // Filter logic
    var salones = dash.salones;

    final bloques = [
      'Todos',
      ...salones.map((s) => s.bloque).where((b) => b.isNotEmpty).toSet(),
    ];

    if (_bloqueFiltro != 'Todos') {
      salones = salones.where((s) => s.bloque == _bloqueFiltro).toList();
    }

    if (_estadoFiltro == 'Libres') {
      salones = salones.where((s) => s.disponible).toList();
    } else if (_estadoFiltro == 'Ocupados') {
      salones = salones.where((s) => !s.disponible).toList();
    }

    if (_busqueda.isNotEmpty) {
      final b = _busqueda.toLowerCase();
      salones =
          salones
              .where(
                (s) =>
                    s.nombre.toLowerCase().contains(b) ||
                    s.bloque.toLowerCase().contains(b),
              )
              .toList();
    }

    return Scaffold(
      backgroundColor: AppTheme.bgDashboard,
      floatingActionButton:
          esAdmin
              ? FloatingActionButton.extended(
                onPressed: () => _abrirModalCrearEditarSalon(),
                backgroundColor: AppTheme.primaryGreen,
                foregroundColor: Colors.white,
                icon: const Icon(Icons.add_rounded),
                label: Text(
                  'Nuevo Salón',
                  style: GoogleFonts.dmSans(fontWeight: FontWeight.bold),
                ),
              )
              : null,
      body: Column(
        children: [
          // Filter & Search bar
          Container(
            padding: const EdgeInsets.all(16),
            color: Colors.white,
            child: Column(
              children: [
                TextField(
                  controller: _searchController,
                  onChanged: (val) => setState(() => _busqueda = val),
                  decoration: InputDecoration(
                    hintText: 'Buscar salón por nombre o bloque...',
                    hintStyle: GoogleFonts.dmSans(
                      color: AppTheme.textMuted,
                      fontSize: 14,
                    ),
                    prefixIcon: const Icon(
                      Icons.search_rounded,
                      color: Color(0xFF64748B),
                    ),
                    suffixIcon:
                        _busqueda.isNotEmpty
                            ? IconButton(
                              icon: const Icon(Icons.clear_rounded, size: 18),
                              onPressed: () {
                                _searchController.clear();
                                setState(() => _busqueda = '');
                              },
                            )
                            : null,
                    filled: true,
                    fillColor: const Color(0xFFF1F5F9),
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 12,
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(16),
                      borderSide: BorderSide.none,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    // Bloque filter
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8FAFC),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
                        ),
                        child: DropdownButtonHideUnderline(
                          child: DropdownButton<String>(
                            value:
                                bloques.contains(_bloqueFiltro)
                                    ? _bloqueFiltro
                                    : 'Todos',
                            isExpanded: true,
                            items:
                                bloques.map((b) {
                                  return DropdownMenuItem(
                                    value: b,
                                    child: Text(
                                      b == 'Todos' ? 'Todos los bloques' : b,
                                      style: GoogleFonts.dmSans(fontSize: 13),
                                    ),
                                  );
                                }).toList(),
                            onChanged:
                                (val) => setState(
                                  () => _bloqueFiltro = val ?? 'Todos',
                                ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    // Estado filter
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8FAFC),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
                        ),
                        child: DropdownButtonHideUnderline(
                          child: DropdownButton<String>(
                            value: _estadoFiltro,
                            isExpanded: true,
                            items: const [
                              DropdownMenuItem(
                                value: 'Todos',
                                child: Text('Todos los estados'),
                              ),
                              DropdownMenuItem(
                                value: 'Libres',
                                child: Text('Solo Libres'),
                              ),
                              DropdownMenuItem(
                                value: 'Ocupados',
                                child: Text('Solo Ocupados'),
                              ),
                            ],
                            onChanged:
                                (val) => setState(
                                  () => _estadoFiltro = val ?? 'Todos',
                                ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          // Count bar
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 20, 8),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  '${salones.length} salones encontrados',
                  style: GoogleFonts.dmSans(
                    fontSize: 13,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.textSecondary,
                  ),
                ),
                Row(
                  children: [
                    _buildDot(const Color(0xFF10B981), 'Disponible'),
                    const SizedBox(width: 12),
                    _buildDot(const Color(0xFFDC2626), 'Ocupado'),
                  ],
                ),
              ],
            ),
          ),

          // SALONES GRID CARDS (Exact design from reference image)
          Expanded(
            child:
                salones.isEmpty
                    ? Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.meeting_room_outlined,
                            size: 52,
                            color: Colors.grey.withValues(alpha: 0.4),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            'No se encontraron salones',
                            style: GoogleFonts.dmSans(
                              fontSize: 15,
                              color: AppTheme.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    )
                    : LayoutBuilder(
                      builder: (context, constraints) {
                        final crossAxisCount = constraints.maxWidth > 580
                            ? (constraints.maxWidth > 880 ? 3 : 2)
                            : (constraints.maxWidth > 350 ? 2 : 1);

                        return GridView.builder(
                          physics: const BouncingScrollPhysics(
                            parent: AlwaysScrollableScrollPhysics(),
                          ),
                          padding: const EdgeInsets.all(16),
                          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                            crossAxisCount: crossAxisCount,
                            crossAxisSpacing: 14,
                            mainAxisSpacing: 14,
                            mainAxisExtent: 185,
                          ),
                          itemCount: salones.length,
                          itemBuilder: (context, i) {
                            final s = salones[i];
                            return _buildSalonCardFormat(
                              context,
                              s,
                              dash,
                              esAdmin,
                            );
                          },
                        );
                      },
                    ),
          ),
        ],
      ),
    );
  }

  Widget _buildSalonCardFormat(
    BuildContext context,
    Salon s,
    DashboardProvider dash,
    bool esAdmin,
  ) {
    final bool disponible = s.disponible;

    // Search for active loan data if occupied
    Solicitud? prestamoActivo;
    try {
      prestamoActivo = dash.solicitudes.firstWhere(
        (sol) =>
            sol.salonId.toString() == s.id.toString() &&
            sol.esAprobado,
      );
    } catch (_) {
      prestamoActivo = null;
    }

    final docente = prestamoActivo?.docente ?? 'Prof. Asignado';
    final materia = prestamoActivo?.materia ?? 'Clase Magistral';
    final horaFin = prestamoActivo?.horaFinalizacion ?? '10:30 AM';

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(
          color: disponible
              ? const Color(0xFFA7F3D0)
              : const Color(0xFFFECACA),
          width: 1.5,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          // HEADER ROW: Door icon, Salon Name, Status Badge
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              const Icon(
                Icons.meeting_room_outlined,
                color: Color(0xFF1D4ED8),
                size: 26,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  s.nombre.startsWith('Salón') || s.nombre.startsWith('Salon')
                      ? s.nombre
                      : 'Salón ${s.nombre}',
                  style: GoogleFonts.dmSans(
                    fontWeight: FontWeight.bold,
                    fontSize: 16,
                    color: const Color(0xFF0F172A),
                    letterSpacing: -0.2,
                  ),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              const SizedBox(width: 6),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: disponible
                      ? const Color(0xFF16A34A)
                      : const Color(0xFFDC2626),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  disponible ? 'Disponible' : 'Ocupado',
                  style: GoogleFonts.dmSans(
                    fontSize: 11,
                    fontWeight: FontWeight.bold,
                    color: Colors.white,
                  ),
                ),
              ),
            ],
          ),

          // MIDDLE SECTION: Capacity, Teacher & Subject if occupied
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(
                    Icons.people_outline_rounded,
                    size: 16,
                    color: Color(0xFF64748B),
                  ),
                  const SizedBox(width: 6),
                  Text(
                    'Capacidad: ${s.capacidad}',
                    style: GoogleFonts.dmSans(
                      fontSize: 13,
                      color: const Color(0xFF475569),
                    ),
                  ),
                ],
              ),
              if (!disponible) ...[
                const SizedBox(height: 6),
                Text(
                  docente,
                  style: GoogleFonts.dmSans(
                    fontSize: 13.5,
                    fontWeight: FontWeight.bold,
                    color: const Color(0xFF1E293B),
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                Text(
                  materia,
                  style: GoogleFonts.dmSans(
                    fontSize: 12,
                    color: const Color(0xFF64748B),
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ],
          ),

          // BOTTOM SECTION:
          // If Occupied: "Hasta: 10:30 AM"
          // If Available: "Abrir Salón" Blue Pill Button
          if (!disponible)
            Row(
              children: [
                const Icon(
                  Icons.access_time_rounded,
                  size: 15,
                  color: Color(0xFF64748B),
                ),
                const SizedBox(width: 6),
                Text(
                  'Hasta: $horaFin',
                  style: GoogleFonts.dmSans(
                    fontSize: 12,
                    color: const Color(0xFF64748B),
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            )
          else
            SizedBox(
              width: double.infinity,
              height: 38,
              child: ElevatedButton.icon(
                onPressed: () => _abrirModalSolicitarSalon(s),
                icon: const Icon(
                  Icons.notifications_none_rounded,
                  size: 17,
                ),
                label: Text(
                  'Abrir Salón',
                  style: GoogleFonts.dmSans(
                    fontSize: 13,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF1D4ED8),
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildDot(Color color, String label) {
    return Row(
      children: [
        Container(
          width: 8,
          height: 8,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle),
        ),
        const SizedBox(width: 4),
        Text(
          label,
          style: GoogleFonts.dmSans(
            fontSize: 12,
            color: AppTheme.textSecondary,
          ),
        ),
      ],
    );
  }
}
