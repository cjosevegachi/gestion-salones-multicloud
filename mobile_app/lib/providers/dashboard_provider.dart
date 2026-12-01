import 'package:flutter/material.dart';
import '../models/salon_model.dart';
import '../models/solicitud_model.dart';
import '../services/dashboard_service.dart';

class DashboardProvider extends ChangeNotifier {
  final DashboardService _service = DashboardService();

  List<Salon> _salones = [];
  List<Solicitud> _solicitudes = [];
  List<dynamic> _docentes = [];
  List<dynamic> _materias = [];
  List<dynamic> _horarioGeneral = [];
  List<dynamic> _horariosFijosMios = [];
  List<dynamic> _historial = [];
  List<dynamic> _usuarios = [];

  bool _cargando = false;
  String? _error;

  List<Salon> get salones => _salones;
  List<Solicitud> get solicitudes => _solicitudes;
  List<dynamic> get docentes => _docentes;
  List<dynamic> get materias => _materias;
  List<dynamic> get horarioGeneral => _horarioGeneral;
  List<dynamic> get horariosFijosMios => _horariosFijosMios;
  List<dynamic> get historial => _historial;
  List<dynamic> get usuarios => _usuarios;

  bool get cargando => _cargando;
  String? get error => _error;

  int get totalSalones => _salones.length;
  int get salonesLibresCount => _salones.where((s) => s.disponible).length;
  int get salonesOcupadosCount => _salones.where((s) => !s.disponible).length;
  int get solicitudesPendientesCount =>
      _solicitudes.where((s) => s.esPendiente).length;

  String? _ultimoRol;

  Future<void> cargarTodo({String? rol}) async {
    if (rol != null && rol.isNotEmpty) {
      _ultimoRol = rol;
    }
    final rolActivo = (_ultimoRol ?? rol ?? '').toLowerCase().trim();
    final esDocente = rolActivo == 'docente' || rolActivo == 'profesor';
    final esAdmin = rolActivo == 'administrador' || rolActivo == 'admin';
    final esMonitor = rolActivo == 'monitor';

    _cargando = true;
    _error = null;
    notifyListeners();

    try {
      // 1. Recursos comunes a todos los usuarios autenticados
      final salonesFuture = _service.getSalones();
      final solicitudesFuture = _service.getSolicitudes();
      final materiasFuture = _service.getMaterias();

      // 2. Recursos específicos por rol para prevenir 403 Forbidden y sobrecarga
      final docentesFuture =
          (esAdmin || esMonitor)
              ? _service.getDocentes()
              : Future.value(<dynamic>[]);

      final horarioGeneralFuture =
          (esAdmin || esMonitor)
              ? _service.getHorarioGeneral()
              : Future.value(<dynamic>[]);

      final horariosFijosMiosFuture =
          esDocente
              ? _service.getHorariosFijosMios()
              : Future.value(<dynamic>[]);

      final historialFuture =
          (esAdmin || esMonitor)
              ? _service.getHistorial()
              : Future.value(<dynamic>[]);

      final usuariosFuture =
          esAdmin ? _service.getUsuarios() : Future.value(<dynamic>[]);

      final results = await Future.wait([
        salonesFuture,
        solicitudesFuture,
        docentesFuture,
        materiasFuture,
        horarioGeneralFuture,
        horariosFijosMiosFuture,
        historialFuture,
        usuariosFuture,
      ]);

      _salones = results[0] as List<Salon>;
      _solicitudes = results[1] as List<Solicitud>;
      _docentes = results[2];
      _materias = results[3];
      _horarioGeneral = results[4];
      _horariosFijosMios = results[5];
      _historial = results[6];
      _usuarios = results[7];
    } catch (e) {
      _error = 'Error al sincronizar datos.';
    } finally {
      _cargando = false;
      notifyListeners();
    }
  }

  // SALONES
  Future<bool> crearSalon({
    required String nombre,
    required String bloque,
    required int capacidad,
  }) async {
    final ok = await _service.crearSalon(
      nombre: nombre,
      bloque: bloque,
      capacidad: capacidad,
    );
    if (ok) await _recargarSalones();
    return ok;
  }

  Future<bool> editarSalon({
    required dynamic id,
    required String nombre,
    required String bloque,
    required int capacidad,
    bool? disponible,
  }) async {
    final ok = await _service.editarSalon(
      id: id,
      nombre: nombre,
      bloque: bloque,
      capacidad: capacidad,
      disponible: disponible,
    );
    if (ok) await _recargarSalones();
    return ok;
  }

  Future<bool> eliminarSalon(dynamic id) async {
    final ok = await _service.eliminarSalon(id);
    if (ok) await _recargarSalones();
    return ok;
  }

  Future<void> _recargarSalones() async {
    _salones = await _service.getSalones();
    notifyListeners();
  }

  // SOLICITUDES
  Future<bool> aprobarSolicitud(dynamic id) async {
    final ok = await _service.aprobarSolicitud(id);
    if (ok) await cargarTodo();
    return ok;
  }

  Future<bool> rechazarSolicitud(dynamic id, {String? motivo}) async {
    final ok = await _service.rechazarSolicitud(id, motivo: motivo);
    if (ok) await cargarTodo();
    return ok;
  }

  Future<bool> finalizarSolicitud(dynamic id) async {
    final ok = await _service.finalizarSolicitud(id);
    if (ok) await cargarTodo();
    return ok;
  }

  Future<Map<String, dynamic>> crearSolicitud({
    required dynamic salonId,
    required dynamic materiaId,
    String? observacion,
  }) async {
    final res = await _service.crearSolicitud(
      salonId: salonId,
      materiaId: materiaId,
      observacion: observacion,
    );
    if (res['success'] == true) {
      await cargarTodo();
    }
    return res;
  }

  // MATERIAS
  Future<bool> crearMateria({
    required String nombre,
    required String codigo,
    int? semestre,
    int? cupos,
  }) async {
    final ok = await _service.crearMateria(
      nombre: nombre,
      codigo: codigo,
      semestre: semestre,
      cupos: cupos,
    );
    if (ok) {
      _materias = await _service.getMaterias();
      notifyListeners();
    }
    return ok;
  }

  Future<bool> editarMateria({
    required dynamic id,
    required String nombre,
    required String codigo,
    String? grupo,
    int? semestre,
    int? cupos,
  }) async {
    final ok = await _service.editarMateria(
      id: id,
      nombre: nombre,
      codigo: codigo,
      grupo: grupo,
      semestre: semestre,
      cupos: cupos,
    );
    if (ok) {
      _materias = await _service.getMaterias();
      notifyListeners();
    }
    return ok;
  }

  Future<bool> eliminarMateria(dynamic id) async {
    final ok = await _service.eliminarMateria(id);
    if (ok) {
      _materias = await _service.getMaterias();
      notifyListeners();
    }
    return ok;
  }

  // USUARIOS
  Future<bool> crearUsuario({
    required String nombre,
    String? apellidos,
    required String email,
    required String password,
    required String rol,
  }) async {
    final ok = await _service.crearUsuario(
      nombre: nombre,
      apellidos: apellidos,
      email: email,
      password: password,
      rol: rol,
    );
    if (ok) {
      _usuarios = await _service.getUsuarios();
      notifyListeners();
    }
    return ok;
  }

  Future<bool> toggleEstadoUsuario(
    dynamic id, {
    required bool nuevoEstado,
  }) async {
    final ok = await _service.toggleEstadoUsuario(id, nuevoEstado: nuevoEstado);
    if (ok) {
      _usuarios = await _service.getUsuarios();
      notifyListeners();
    }
    return ok;
  }
}
