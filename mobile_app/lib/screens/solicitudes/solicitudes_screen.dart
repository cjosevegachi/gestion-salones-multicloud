import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../../config/app_theme.dart';
import '../../models/solicitud_model.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';

class SolicitudesScreen extends StatefulWidget {
  const SolicitudesScreen({super.key});

  @override
  State<SolicitudesScreen> createState() => _SolicitudesScreenState();
}

class _SolicitudesScreenState extends State<SolicitudesScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final TextEditingController _searchController = TextEditingController();
  String _filtro = '';

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 4, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  void _abrirModalNuevaSolicitud() {
    final dash = context.read<DashboardProvider>();
    final salonesLibres = dash.salones.where((s) => s.disponible).toList();
    final materias = dash.materias;

    dynamic salonSeleccionado =
        salonesLibres.isNotEmpty ? salonesLibres.first.id : null;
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
                        'Nueva Solicitud de Salón',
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
                  const SizedBox(height: 16),
                  Text(
                    'Salón Disponible',
                    style: GoogleFonts.dmSans(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppTheme.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  if (salonesLibres.isEmpty)
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFEF2F2),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        'No hay salones disponibles en este momento.',
                        style: GoogleFonts.dmSans(
                          color: AppTheme.colorOcupado,
                          fontSize: 13,
                        ),
                      ),
                    )
                  else
                    DropdownButtonFormField<dynamic>(
                      value: salonSeleccionado,
                      decoration: InputDecoration(
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                        ),
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                      ),
                      items: salonesLibres.map((s) {
                        return DropdownMenuItem<dynamic>(
                          value: s.id,
                          child: Text(
                            '${s.nombre} (${s.bloque}) - Cap: ${s.capacidad}',
                            style: GoogleFonts.dmSans(fontSize: 14),
                          ),
                        );
                      }).toList(),
                      onChanged: (val) {
                        setModalState(() {
                          salonSeleccionado = val;
                        });
                      },
                    ),
                  const SizedBox(height: 16),
                  Text(
                    'Materia / Asignatura',
                    style: GoogleFonts.dmSans(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppTheme.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  if (materias.isEmpty)
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF1F5F9),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        'Cargando materias...',
                        style: GoogleFonts.dmSans(
                          color: AppTheme.textSecondary,
                          fontSize: 13,
                        ),
                      ),
                    )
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
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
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
                    child: ElevatedButton(
                      onPressed:
                          salonesLibres.isEmpty || salonSeleccionado == null
                              ? null
                              : () async {
                                final messenger = ScaffoldMessenger.of(context);
                                Navigator.pop(ctx);
                                final res = await dash.crearSolicitud(
                                  salonId: salonSeleccionado,
                                  materiaId: materiaSeleccionada,
                                );
                                if (mounted) {
                                  messenger.showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        res['success'] == true
                                            ? 'Solicitud enviada exitosamente.'
                                            : (res['message'] ??
                                                'Error al enviar solicitud'),
                                      ),
                                      backgroundColor:
                                          res['success'] == true
                                              ? AppTheme.primaryGreen
                                              : AppTheme.colorOcupado,
                                    ),
                                  );
                                }
                              },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.primaryGreen,
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: Text(
                        'Enviar Solicitud',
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

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final dash = context.watch<DashboardProvider>();
    final esDocente = auth.usuario?.esDocente ?? false;

    var lista = dash.solicitudes;
    if (_filtro.isNotEmpty) {
      final f = _filtro.toLowerCase();
      lista =
          lista
              .where(
                (s) =>
                    s.salon.toLowerCase().contains(f) ||
                    s.materia.toLowerCase().contains(f) ||
                    s.docente.toLowerCase().contains(f) ||
                    s.bloque.toLowerCase().contains(f),
              )
              .toList();
    }

    final pendientes = lista.where((s) => s.esPendiente).toList();
    final aprobadas = lista.where((s) => s.esAprobado).toList();
    final finalizadas =
        lista
            .where(
              (s) =>
                  s.estado.toLowerCase() == 'finalizado' ||
                  s.estado.toLowerCase() == 'finalizada',
            )
            .toList();
    final rechazadas = lista.where((s) => s.esRechazado).toList();

    return Scaffold(
      backgroundColor: AppTheme.bgDashboard,
      floatingActionButton:
          esDocente
              ? FloatingActionButton.extended(
                onPressed: _abrirModalNuevaSolicitud,
                backgroundColor: AppTheme.primaryGreen,
                foregroundColor: Colors.white,
                icon: const Icon(Icons.add_rounded),
                label: Text(
                  'Solicitar Salón',
                  style: GoogleFonts.dmSans(fontWeight: FontWeight.bold),
                ),
              )
              : null,
      body: Column(
        children: [
          // Search & Filters Header
          Container(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
            color: Colors.white,
            child: Column(
              children: [
                TextField(
                  controller: _searchController,
                  onChanged: (val) => setState(() => _filtro = val),
                  decoration: InputDecoration(
                    hintText: 'Buscar por salón, materia o docente...',
                    hintStyle: GoogleFonts.dmSans(
                      color: AppTheme.textMuted,
                      fontSize: 14,
                    ),
                    prefixIcon: const Icon(
                      Icons.search_rounded,
                      color: Color(0xFF64748B),
                    ),
                    suffixIcon:
                        _filtro.isNotEmpty
                            ? IconButton(
                              icon: const Icon(Icons.clear_rounded, size: 18),
                              onPressed: () {
                                _searchController.clear();
                                setState(() => _filtro = '');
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
                TabBar(
                  controller: _tabController,
                  isScrollable: true,
                  labelColor: AppTheme.primaryGreen,
                  unselectedLabelColor: const Color(0xFF64748B),
                  indicatorColor: AppTheme.primaryGreen,
                  labelStyle: GoogleFonts.dmSans(
                    fontWeight: FontWeight.bold,
                    fontSize: 13.5,
                  ),
                  unselectedLabelStyle: GoogleFonts.dmSans(fontSize: 13.5),
                  tabAlignment: TabAlignment.start,
                  tabs: [
                    Tab(text: 'Pendientes (${pendientes.length})'),
                    Tab(text: 'Aprobadas (${aprobadas.length})'),
                    Tab(text: 'Finalizadas (${finalizadas.length})'),
                    Tab(text: 'Rechazadas (${rechazadas.length})'),
                  ],
                ),
              ],
            ),
          ),

          // Tab views
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                _buildList(pendientes, 'pendientes', dash, auth),
                _buildList(aprobadas, 'aprobadas', dash, auth),
                _buildList(finalizadas, 'finalizadas', dash, auth),
                _buildList(rechazadas, 'rechazadas', dash, auth),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildList(
    List<Solicitud> items,
    String tipo,
    DashboardProvider dash,
    AuthProvider auth,
  ) {
    if (items.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.inbox_rounded,
              size: 52,
              color: Colors.grey.withValues(alpha: 0.4),
            ),
            const SizedBox(height: 12),
            Text(
              'No hay solicitudes $tipo',
              style: GoogleFonts.dmSans(
                fontSize: 15,
                color: AppTheme.textSecondary,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ),
      );
    }

    final esAdminOMonitor =
        (auth.usuario?.esAdmin ?? false) || (auth.usuario?.esMonitor ?? false);
    final esDocente = auth.usuario?.esDocente ?? false;

    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: items.length,
      itemBuilder: (context, i) {
        final s = items[i];
        return Card(
          margin: const EdgeInsets.only(bottom: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: const BorderSide(color: Color(0xFFE2E8F0)),
          ),
          elevation: 0,
          color: Colors.white,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: AppTheme.primaryGreenBadgeBg,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(
                            Icons.meeting_room_rounded,
                            color: AppTheme.primaryGreen,
                            size: 20,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              s.salon,
                              style: GoogleFonts.dmSans(
                                fontWeight: FontWeight.bold,
                                fontSize: 16,
                                color: AppTheme.textPrimary,
                              ),
                            ),
                            Text(
                              s.bloque,
                              style: GoogleFonts.dmSans(
                                fontSize: 12,
                                color: AppTheme.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                    _buildStatusBadge(s.estado),
                  ],
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF8FAFC),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _buildInfoRow(Icons.book_rounded, 'Materia:', s.materia),
                      const SizedBox(height: 4),
                      _buildInfoRow(Icons.person_rounded, 'Docente:', s.docente),
                      if (s.fecha.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        _buildInfoRow(Icons.access_time_rounded, 'Fecha:', s.fecha),
                      ],
                    ],
                  ),
                ),
                if (esAdminOMonitor && s.esPendiente) ...[
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => _rechazarConMotivo(s.id, dash),
                          icon: const Icon(Icons.close_rounded, size: 16),
                          label: const Text('Rechazar'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: const Color(0xFFDC2626),
                            side: const BorderSide(color: Color(0xFFFECACA)),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: ElevatedButton.icon(
                          onPressed: () => dash.aprobarSolicitud(s.id),
                          icon: const Icon(Icons.check_rounded, size: 16),
                          label: const Text('Aprobar'),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.primaryGreen,
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
                if (esDocente && s.esAprobado) ...[
                  const SizedBox(height: 14),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      onPressed: () async {
                        final messenger = ScaffoldMessenger.of(context);
                        final ok = await dash.finalizarSolicitud(s.id);
                        if (mounted && ok) {
                          messenger.showSnackBar(
                            const SnackBar(
                              content: Text('Salón entregado/finalizado con éxito.'),
                            ),
                          );
                        }
                      },
                      icon: const Icon(Icons.done_all_rounded, size: 16),
                      label: const Text('Finalizar / Entregar Salón'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.colorOcupado,
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  void _rechazarConMotivo(dynamic id, DashboardProvider dash) {
    final motivoCtrl = TextEditingController();
    showDialog(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: Text(
            'Rechazar Solicitud',
            style: GoogleFonts.dmSans(fontWeight: FontWeight.bold),
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                'Indica el motivo del rechazo para notificar al docente:',
                style: GoogleFonts.dmSans(fontSize: 13.5, color: const Color(0xFF64748B)),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: motivoCtrl,
                decoration: InputDecoration(
                  hintText: 'Ej. Salón reservado para evento...',
                  filled: true,
                  fillColor: const Color(0xFFF8FAFC),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                  ),
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancelar'),
            ),
            ElevatedButton(
              onPressed: () {
                Navigator.pop(ctx);
                dash.rechazarSolicitud(id, motivo: motivoCtrl.text.trim());
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFFDC2626),
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
              ),
              child: const Text('Rechazar'),
            ),
          ],
        );
      },
    );
  }

  Widget _buildStatusBadge(String estado) {
    final e = estado.toLowerCase();
    Color bg = const Color(0xFFFEF3C7);
    Color fg = const Color(0xFFD97706);
    String label = 'Pendiente';

    if (e == 'aprobada' || e == 'aprobado') {
      bg = const Color(0xFFDCFCE7);
      fg = const Color(0xFF16A34A);
      label = 'Aprobada';
    } else if (e == 'rechazada' || e == 'rechazado') {
      bg = const Color(0xFFFEE2E2);
      fg = const Color(0xFFDC2626);
      label = 'Rechazada';
    } else if (e == 'finalizada' || e == 'finalizado') {
      bg = const Color(0xFFF1F5F9);
      fg = const Color(0xFF64748B);
      label = 'Finalizada';
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Text(
        label,
        style: GoogleFonts.dmSans(
          fontSize: 11.5,
          fontWeight: FontWeight.bold,
          color: fg,
        ),
      ),
    );
  }

  Widget _buildInfoRow(IconData icon, String label, String value) {
    return Row(
      children: [
        Icon(icon, size: 14, color: const Color(0xFF94A3B8)),
        const SizedBox(width: 6),
        Text(
          label,
          style: GoogleFonts.dmSans(fontSize: 12.5, color: const Color(0xFF64748B)),
        ),
        const SizedBox(width: 4),
        Expanded(
          child: Text(
            value,
            style: GoogleFonts.dmSans(
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              color: AppTheme.textPrimary,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ],
    );
  }
}
