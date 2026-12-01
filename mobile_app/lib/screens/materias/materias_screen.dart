import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../../config/app_theme.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';

class MateriasScreen extends StatefulWidget {
  const MateriasScreen({super.key});

  @override
  State<MateriasScreen> createState() => _MateriasScreenState();
}

class _MateriasScreenState extends State<MateriasScreen> {
  final TextEditingController _searchController = TextEditingController();
  String _busqueda = '';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _abrirModalCrearEditarMateria({dynamic materia}) {
    final dash = context.read<DashboardProvider>();
    final nombreCtrl =
        TextEditingController(text: materia != null ? (materia['nombre'] ?? '') : '');
    final codigoCtrl =
        TextEditingController(text: materia != null ? (materia['codigo'] ?? '') : '');
    final semestreCtrl = TextEditingController(
      text: materia != null ? '${materia['semestre'] ?? 1}' : '1',
    );
    final cuposCtrl = TextEditingController(
      text: materia != null ? '${materia['cupos'] ?? 30}' : '30',
    );

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        return Container(
          padding: EdgeInsets.only(
            top: 24,
            left: 24,
            right: 24,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 24,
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
                    materia == null ? 'Nueva Materia' : 'Editar Materia',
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
              TextField(
                controller: nombreCtrl,
                decoration: InputDecoration(
                  labelText: 'Nombre de la Materia (Ej. Cálculo I)',
                  filled: true,
                  fillColor: const Color(0xFFF8FAFC),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: codigoCtrl,
                decoration: InputDecoration(
                  labelText: 'Código de la Materia (Ej. MAT101)',
                  filled: true,
                  fillColor: const Color(0xFFF8FAFC),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: semestreCtrl,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: 'Semestre',
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: cuposCtrl,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: 'Cupos',
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 24),
              SizedBox(
                height: 50,
                child: ElevatedButton(
                  onPressed: () async {
                    if (nombreCtrl.text.trim().isEmpty ||
                        codigoCtrl.text.trim().isEmpty) {
                      return;
                    }
                    Navigator.pop(ctx);
                    final sem = int.tryParse(semestreCtrl.text.trim()) ?? 1;
                    final cup = int.tryParse(cuposCtrl.text.trim()) ?? 30;

                    if (materia == null) {
                      await dash.crearMateria(
                        nombre: nombreCtrl.text.trim(),
                        codigo: codigoCtrl.text.trim(),
                        semestre: sem,
                        cupos: cup,
                      );
                    } else {
                      await dash.editarMateria(
                        id: materia['id'],
                        nombre: nombreCtrl.text.trim(),
                        codigo: codigoCtrl.text.trim(),
                        semestre: sem,
                        cupos: cup,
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
                    materia == null ? 'Crear Materia' : 'Guardar Cambios',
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
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final dash = context.watch<DashboardProvider>();
    final esAdmin = auth.usuario?.esAdmin ?? false;

    var materias = dash.materias;
    if (_busqueda.isNotEmpty) {
      final b = _busqueda.toLowerCase();
      materias =
          materias.where((m) {
            final nombre = (m['nombre'] ?? '').toString().toLowerCase();
            final codigo = (m['codigo'] ?? '').toString().toLowerCase();
            return nombre.contains(b) || codigo.contains(b);
          }).toList();
    }

    return Scaffold(
      backgroundColor: AppTheme.bgDashboard,
      floatingActionButton:
          esAdmin
              ? FloatingActionButton.extended(
                onPressed: () => _abrirModalCrearEditarMateria(),
                backgroundColor: AppTheme.primaryGreen,
                foregroundColor: Colors.white,
                icon: const Icon(Icons.add_rounded),
                label: Text(
                  'Nueva Materia',
                  style: GoogleFonts.dmSans(fontWeight: FontWeight.bold),
                ),
              )
              : null,
      body: Column(
        children: [
          // Search Header
          Container(
            padding: const EdgeInsets.all(16),
            color: Colors.white,
            child: TextField(
              controller: _searchController,
              onChanged: (val) => setState(() => _busqueda = val),
              decoration: InputDecoration(
                hintText: 'Buscar materia por nombre o código...',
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
          ),

          // Count Bar
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 20, 4),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  '${materias.length} materias registradas',
                  style: GoogleFonts.dmSans(
                    fontSize: 13,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.textSecondary,
                  ),
                ),
                const Icon(
                  Icons.menu_book_rounded,
                  size: 20,
                  color: Color(0xFF64748B),
                ),
              ],
            ),
          ),

          // List
          Expanded(
            child:
                materias.isEmpty
                    ? Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.menu_book_outlined,
                            size: 52,
                            color: Colors.grey.withValues(alpha: 0.4),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            'No se encontraron materias',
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
                      itemCount: materias.length,
                      itemBuilder: (context, i) {
                        final m = materias[i];
                        final nombre = m['nombre'] ?? 'Materia';
                        final codigo = m['codigo'] ?? '';
                        final semestre = m['semestre'] ?? 1;
                        final cupos = m['cupos'] ?? 30;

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
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(12),
                                  decoration: BoxDecoration(
                                    color: AppTheme.primaryGreenBadgeBg,
                                    borderRadius: BorderRadius.circular(14),
                                  ),
                                  child: const Icon(
                                    Icons.menu_book_rounded,
                                    color: AppTheme.primaryGreen,
                                    size: 22,
                                  ),
                                ),
                                const SizedBox(width: 14),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        nombre,
                                        style: GoogleFonts.dmSans(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 15.5,
                                          color: AppTheme.textPrimary,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        'Código: $codigo • Semestre: $semestre • Cupos: $cupos',
                                        style: GoogleFonts.dmSans(
                                          fontSize: 12.5,
                                          color: AppTheme.textSecondary,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                if (esAdmin)
                                  PopupMenuButton<String>(
                                    icon: const Icon(
                                      Icons.more_vert_rounded,
                                      color: Color(0xFF94A3B8),
                                    ),
                                    onSelected: (val) {
                                      if (val == 'editar') {
                                        _abrirModalCrearEditarMateria(
                                          materia: m,
                                        );
                                      } else if (val == 'eliminar') {
                                        dash.eliminarMateria(m['id']);
                                      }
                                    },
                                    itemBuilder:
                                        (ctx) => [
                                          const PopupMenuItem(
                                            value: 'editar',
                                            child: Text('Editar'),
                                          ),
                                          const PopupMenuItem(
                                            value: 'eliminar',
                                            child: Text(
                                              'Eliminar',
                                              style: TextStyle(
                                                color: Colors.red,
                                              ),
                                            ),
                                          ),
                                        ],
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
}
