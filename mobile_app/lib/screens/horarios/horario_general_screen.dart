import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../../config/app_theme.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';

class HorarioGeneralScreen extends StatefulWidget {
  const HorarioGeneralScreen({super.key});

  @override
  State<HorarioGeneralScreen> createState() => _HorarioGeneralScreenState();
}

class _HorarioGeneralScreenState extends State<HorarioGeneralScreen> {
  String _diaSeleccionado = 'LUNES';

  final List<String> _dias = [
    'LUNES',
    'MARTES',
    'MIERCOLES',
    'JUEVES',
    'VIERNES',
    'SABADO',
  ];

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final dash = context.watch<DashboardProvider>();
    final esDocente = auth.usuario?.esDocente ?? false;

    final horariosRaw =
        esDocente ? dash.horariosFijosMios : dash.horarioGeneral;

    // Filter by selected day
    final horarios =
        horariosRaw.where((h) {
          final dia = (h['dia'] ?? '').toString().toUpperCase();
          return dia.contains(_diaSeleccionado) ||
              _normalizarDia(dia) == _normalizarDia(_diaSeleccionado);
        }).toList();

    return Scaffold(
      backgroundColor: AppTheme.bgDashboard,
      body: Column(
        children: [
          // Day selector pills
          Container(
            color: Colors.white,
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                children:
                    _dias.map((d) {
                      final isSelected = _diaSeleccionado == d;
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(
                            d[0] + d.substring(1).toLowerCase(),
                            style: GoogleFonts.dmSans(
                              fontSize: 13,
                              fontWeight:
                                  isSelected
                                      ? FontWeight.bold
                                      : FontWeight.w500,
                              color:
                                  isSelected
                                      ? Colors.white
                                      : const Color(0xFF64748B),
                            ),
                          ),
                          selected: isSelected,
                          selectedColor: AppTheme.primaryGreen,
                          backgroundColor: const Color(0xFFF1F5F9),
                          side: BorderSide.none,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(16),
                          ),
                          onSelected: (_) {
                            setState(() => _diaSeleccionado = d);
                          },
                        ),
                      );
                    }).toList(),
              ),
            ),
          ),

          // Header title
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 6),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  esDocente ? 'Mis Clases Programadas' : 'Agenda de Ocupación',
                  style: GoogleFonts.dmSans(
                    fontSize: 15,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.textPrimary,
                  ),
                ),
                Text(
                  '${horarios.length} bloques',
                  style: GoogleFonts.dmSans(
                    fontSize: 12.5,
                    color: AppTheme.textSecondary,
                  ),
                ),
              ],
            ),
          ),

          // Schedule List
          Expanded(
            child:
                horarios.isEmpty
                    ? Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.event_busy_rounded,
                            size: 52,
                            color: Colors.grey.withValues(alpha: 0.4),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            'No hay clases programadas para este día',
                            style: GoogleFonts.dmSans(
                              fontSize: 15,
                              color: AppTheme.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    )
                    : ListView.builder(
                      padding: const EdgeInsets.all(16),
                      itemCount: horarios.length,
                      itemBuilder: (context, i) {
                        final h = horarios[i];
                        final materia = h['materia'] ?? 'Asignatura';
                        final salon = h['salon'] ?? 'Salón';
                        final bloque = h['bloque'] ?? '';
                        final docente = h['docente'] ?? '';
                        final horaInicio = h['hora_inicio'] ?? '06:00';
                        final horaFin = h['hora_fin'] ?? '08:00';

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
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                // Time Badge
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 8,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AppTheme.primaryGreenBadgeBg,
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: Column(
                                    children: [
                                      Text(
                                        horaInicio.substring(0, 5),
                                        style: GoogleFonts.dmSans(
                                          fontSize: 12,
                                          fontWeight: FontWeight.bold,
                                          color: AppTheme.primaryGreenBadgeText,
                                        ),
                                      ),
                                      const Icon(
                                        Icons.arrow_downward_rounded,
                                        size: 12,
                                        color: AppTheme.primaryGreenBadgeText,
                                      ),
                                      Text(
                                        horaFin.substring(0, 5),
                                        style: GoogleFonts.dmSans(
                                          fontSize: 12,
                                          fontWeight: FontWeight.bold,
                                          color: AppTheme.primaryGreenBadgeText,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 14),
                                // Class Details
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        materia,
                                        style: GoogleFonts.dmSans(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 15.5,
                                          color: AppTheme.textPrimary,
                                        ),
                                      ),
                                      const SizedBox(height: 4),
                                      Row(
                                        children: [
                                          const Icon(
                                            Icons.meeting_room_rounded,
                                            size: 14,
                                            color: AppTheme.primaryGreen,
                                          ),
                                          const SizedBox(width: 4),
                                          Text(
                                            '$salon ($bloque)',
                                            style: GoogleFonts.dmSans(
                                              fontSize: 13,
                                              fontWeight: FontWeight.w600,
                                              color: AppTheme.primaryGreenDark,
                                            ),
                                          ),
                                        ],
                                      ),
                                      if (docente.isNotEmpty) ...[
                                        const SizedBox(height: 2),
                                        Row(
                                          children: [
                                            const Icon(
                                              Icons.person_outline_rounded,
                                              size: 14,
                                              color: Color(0xFF64748B),
                                            ),
                                            const SizedBox(width: 4),
                                            Expanded(
                                              child: Text(
                                                docente,
                                                style: GoogleFonts.dmSans(
                                                  fontSize: 12.5,
                                                  color: const Color(
                                                    0xFF64748B,
                                                  ),
                                                ),
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
          ),
        ],
      ),
    );
  }

  String _normalizarDia(String d) {
    return d
        .replaceAll('Á', 'A')
        .replaceAll('É', 'E')
        .replaceAll('Í', 'I')
        .replaceAll('Ó', 'O')
        .replaceAll('Ú', 'U');
  }
}
