import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../../config/app_theme.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';

class UsuariosScreen extends StatefulWidget {
  const UsuariosScreen({super.key});

  @override
  State<UsuariosScreen> createState() => _UsuariosScreenState();
}

class _UsuariosScreenState extends State<UsuariosScreen> {
  final TextEditingController _searchController = TextEditingController();
  String _busqueda = '';
  String _filtroRol = 'Todos';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _abrirModalCrearUsuario() {
    final dash = context.read<DashboardProvider>();
    final nombreCtrl = TextEditingController();
    final apellidosCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final passwordCtrl = TextEditingController();
    String rolSeleccionado = 'docente';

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
                        'Crear Nuevo Usuario',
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
                      labelText: 'Nombres',
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: apellidosCtrl,
                    decoration: InputDecoration(
                      labelText: 'Apellidos',
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: emailCtrl,
                    keyboardType: TextInputType.emailAddress,
                    decoration: InputDecoration(
                      labelText: 'Correo Institucional',
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: passwordCtrl,
                    obscureText: true,
                    decoration: InputDecoration(
                      labelText: 'Contraseña Provisional',
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    value: rolSeleccionado,
                    decoration: InputDecoration(
                      labelText: 'Rol del Usuario',
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    items: const [
                      DropdownMenuItem(
                        value: 'docente',
                        child: Text('Docente / Profesor'),
                      ),
                      DropdownMenuItem(
                        value: 'monitor',
                        child: Text('Monitor de Salones'),
                      ),
                      DropdownMenuItem(
                        value: 'administrador',
                        child: Text('Administrador General'),
                      ),
                    ],
                    onChanged: (val) {
                      setModalState(() {
                        rolSeleccionado = val ?? 'docente';
                      });
                    },
                  ),
                  const SizedBox(height: 24),
                  SizedBox(
                    height: 50,
                    child: ElevatedButton(
                      onPressed: () async {
                        if (nombreCtrl.text.trim().isEmpty ||
                            emailCtrl.text.trim().isEmpty ||
                            passwordCtrl.text.trim().isEmpty) {
                          return;
                        }
                        Navigator.pop(ctx);
                        final rawNombre = nombreCtrl.text.trim();
                        final rawApellidos = apellidosCtrl.text.trim();
                        String nombre = rawNombre;
                        String apellidos = rawApellidos;
                        if (apellidos.isEmpty && rawNombre.contains(' ')) {
                          final parts = rawNombre.split(' ');
                          nombre = parts.first;
                          apellidos = parts.sublist(1).join(' ');
                        }

                        await dash.crearUsuario(
                          nombre: nombre,
                          apellidos: apellidos,
                          email: emailCtrl.text.trim(),
                          password: passwordCtrl.text.trim(),
                          rol: rolSeleccionado,
                        );
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.primaryGreen,
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: Text(
                        'Registrar Usuario',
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
    final esAdmin = auth.usuario?.esAdmin ?? false;

    var usuarios = dash.usuarios;

    if (_filtroRol != 'Todos') {
      usuarios =
          usuarios.where((u) {
            final rol = (u['rol'] ?? '').toString().toLowerCase();
            return rol == _filtroRol.toLowerCase();
          }).toList();
    }

    if (_busqueda.isNotEmpty) {
      final b = _busqueda.toLowerCase();
      usuarios =
          usuarios.where((u) {
            final nombre = (u['nombre'] ?? '').toString().toLowerCase();
            final email = (u['email'] ?? '').toString().toLowerCase();
            return nombre.contains(b) || email.contains(b);
          }).toList();
    }

    return Scaffold(
      backgroundColor: AppTheme.bgDashboard,
      floatingActionButton:
          esAdmin
              ? FloatingActionButton.extended(
                onPressed: _abrirModalCrearUsuario,
                backgroundColor: AppTheme.primaryGreen,
                foregroundColor: Colors.white,
                icon: const Icon(Icons.person_add_rounded),
                label: Text(
                  'Nuevo Usuario',
                  style: GoogleFonts.dmSans(fontWeight: FontWeight.bold),
                ),
              )
              : null,
      body: Column(
        children: [
          // Filter & Search Header
          Container(
            padding: const EdgeInsets.all(16),
            color: Colors.white,
            child: Column(
              children: [
                TextField(
                  controller: _searchController,
                  onChanged: (val) => setState(() => _busqueda = val),
                  decoration: InputDecoration(
                    hintText: 'Buscar usuario por nombre o correo...',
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
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children:
                        ['Todos', 'Docente', 'Monitor', 'Administrador'].map((
                          r,
                        ) {
                          final isSelected = _filtroRol == r;
                          return Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: ChoiceChip(
                              label: Text(
                                r,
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
                                setState(() => _filtroRol = r);
                              },
                            ),
                          );
                        }).toList(),
                  ),
                ),
              ],
            ),
          ),

          // Count Bar
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 20, 4),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  '${usuarios.length} usuarios encontrados',
                  style: GoogleFonts.dmSans(
                    fontSize: 13,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.textSecondary,
                  ),
                ),
                const Icon(
                  Icons.manage_accounts_rounded,
                  size: 20,
                  color: Color(0xFF64748B),
                ),
              ],
            ),
          ),

          // Users List
          Expanded(
            child:
                usuarios.isEmpty
                    ? Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.people_alt_outlined,
                            size: 52,
                            color: Colors.grey.withValues(alpha: 0.4),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            'No se encontraron usuarios',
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
                      itemCount: usuarios.length,
                      itemBuilder: (context, i) {
                        final u = usuarios[i];
                        final nombre = u['nombre'] ?? 'Usuario';
                        final email = u['email'] ?? '';
                        final rol = (u['rol'] ?? 'docente').toString().toLowerCase();
                        final activo = u['activo'] == true || u['activo'] == 1;

                        Color roleColor = const Color(0xFF16A34A);
                        Color roleBg = const Color(0xFFDCFCE7);
                        String roleLabel = 'Docente';

                        if (rol == 'admin' || rol == 'administrador') {
                          roleColor = const Color(0xFF0F7A43);
                          roleBg = const Color(0xFFDCFCE7);
                          roleLabel = 'Admin';
                        } else if (rol == 'monitor') {
                          roleColor = const Color(0xFF0284C7);
                          roleBg = const Color(0xFFE0F2FE);
                          roleLabel = 'Monitor';
                        }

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
                                  width: 46,
                                  height: 46,
                                  decoration: BoxDecoration(
                                    color: roleColor.withValues(alpha: 0.12),
                                    shape: BoxShape.circle,
                                  ),
                                  child: Center(
                                    child: Text(
                                      nombre.isNotEmpty
                                          ? nombre[0].toUpperCase()
                                          : 'U',
                                      style: GoogleFonts.dmSans(
                                        fontSize: 18,
                                        fontWeight: FontWeight.bold,
                                        color: roleColor,
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 14),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        children: [
                                          Flexible(
                                            child: Text(
                                              nombre,
                                              style: GoogleFonts.dmSans(
                                                fontWeight: FontWeight.bold,
                                                fontSize: 15,
                                                color: AppTheme.textPrimary,
                                              ),
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                            ),
                                          ),
                                          const SizedBox(width: 8),
                                          Container(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 8,
                                              vertical: 2,
                                            ),
                                            decoration: BoxDecoration(
                                              color: roleBg,
                                              borderRadius:
                                                  BorderRadius.circular(8),
                                            ),
                                            child: Text(
                                              roleLabel,
                                              style: GoogleFonts.dmSans(
                                                fontSize: 11,
                                                fontWeight: FontWeight.bold,
                                                color: roleColor,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        email,
                                        style: GoogleFonts.dmSans(
                                          fontSize: 12.5,
                                          color: AppTheme.textSecondary,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                if (esAdmin)
                                  Switch(
                                    value: activo,
                                    activeColor: AppTheme.primaryGreen,
                                    onChanged: (val) {
                                      dash.toggleEstadoUsuario(u['id'], nuevoEstado: val);
                                    },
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
