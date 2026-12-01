import 'package:dio/dio.dart';
import '../models/salon_model.dart';
import '../models/solicitud_model.dart';
import 'api_client.dart';

class DashboardService {
  final Dio _dio = ApiClient().dio;

  // ─────────────────────────────
  // SALONES
  // ─────────────────────────────
  Future<List<Salon>> getSalones() async {
    try {
      final response = await _dio.get('/salones');
      if (response.statusCode == 200 && response.data is List) {
        return (response.data as List)
            .map((item) => Salon.fromJson(item))
            .toList();
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Future<List<Salon>> getSalonesDisponibles() async {
    try {
      final response = await _dio.get('/salones/disponibles');
      if (response.statusCode == 200 && response.data is List) {
        return (response.data as List)
            .map((item) => Salon.fromJson(item))
            .toList();
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Future<bool> crearSalon({
    required String nombre,
    required String bloque,
    required int capacidad,
  }) async {
    try {
      final response = await _dio.post(
        '/salones',
        data: {'nombre': nombre, 'bloque': bloque, 'capacidad': capacidad},
      );
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (e) {
      return false;
    }
  }

  Future<bool> editarSalon({
    required dynamic id,
    required String nombre,
    required String bloque,
    required int capacidad,
    bool? disponible,
  }) async {
    try {
      final response = await _dio.put(
        '/salones/$id',
        data: {
          'nombre': nombre,
          'bloque': bloque,
          'capacidad': capacidad,
          if (disponible != null) 'disponible': disponible,
        },
      );
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  Future<bool> eliminarSalon(dynamic id) async {
    try {
      final response = await _dio.delete('/salones/$id');
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  // ─────────────────────────────
  // SOLICITUDES
  // ─────────────────────────────
  Future<List<Solicitud>> getSolicitudes() async {
    try {
      final response = await _dio.get('/solicitudes');
      if (response.statusCode == 200 && response.data is List) {
        return (response.data as List)
            .map((item) => Solicitud.fromJson(item))
            .toList();
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Future<bool> aprobarSolicitud(dynamic id) async {
    try {
      final response = await _dio.patch('/solicitudes/$id/aprobar');
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  Future<bool> rechazarSolicitud(dynamic id, {String? motivo}) async {
    try {
      final response = await _dio.patch(
        '/solicitudes/$id/rechazar',
        data: {if (motivo != null) 'motivo': motivo},
      );
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  Future<bool> finalizarSolicitud(dynamic id) async {
    try {
      final response = await _dio.patch('/solicitudes/$id/finalizar');
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  Future<Map<String, dynamic>> crearSolicitud({
    required dynamic salonId,
    required dynamic materiaId,
    String? observacion,
  }) async {
    try {
      final response = await _dio.post(
        '/solicitudes',
        data: {
          'salon_id': salonId,
          'materia_id': materiaId,
          'observacion': observacion,
        },
      );
      return {
        'success': response.statusCode == 200 || response.statusCode == 201,
        'data': response.data,
      };
    } on DioException catch (e) {
      return {
        'success': false,
        'message': e.response?.data?['error'] ?? 'Error al crear solicitud.',
      };
    }
  }

  // ─────────────────────────────
  // DOCENTES
  // ─────────────────────────────
  Future<List<dynamic>> getDocentes() async {
    try {
      final response = await _dio.get('/usuarios/docentes');
      if (response.statusCode == 200 && response.data is List) {
        return response.data;
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  // ─────────────────────────────
  // MATERIAS
  // ─────────────────────────────
  Future<List<dynamic>> getMaterias() async {
    try {
      final response = await _dio.get('/materias');
      if (response.statusCode == 200 && response.data is List) {
        return response.data;
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Future<bool> crearMateria({
    required String nombre,
    required String codigo,
    int? semestre,
    int? cupos,
  }) async {
    try {
      final response = await _dio.post(
        '/materias',
        data: {
          'nombre': nombre,
          'codigo': codigo,
          'semestre': semestre ?? 1,
          'cupos': cupos ?? 30,
        },
      );
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (e) {
      return false;
    }
  }

  Future<bool> editarMateria({
    required dynamic id,
    required String nombre,
    required String codigo,
    String? grupo,
    int? semestre,
    int? cupos,
  }) async {
    try {
      final response = await _dio.put(
        '/materias/$id',
        data: {
          'nombre': nombre,
          'codigo': codigo,
          'grupo': grupo ?? 'Grupo 01',
        },
      );
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  Future<bool> eliminarMateria(dynamic id) async {
    try {
      final response = await _dio.delete('/materias/$id');
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  // ─────────────────────────────
  // HORARIO GENERAL & MI HORARIO
  // ─────────────────────────────
  Future<List<dynamic>> getHorarioGeneral() async {
    try {
      final response = await _dio.get('/horario-general/general');
      if (response.statusCode == 200 && response.data is List) {
        return response.data;
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Future<List<dynamic>> getHorariosFijosMios() async {
    try {
      final response = await _dio.get('/horarios-fijos/mios');
      if (response.statusCode == 200 && response.data is List) {
        return response.data;
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  // ─────────────────────────────
  // HISTORIAL
  // ─────────────────────────────
  Future<List<dynamic>> getHistorial() async {
    try {
      final response = await _dio.get('/historial');
      if (response.statusCode == 200 && response.data is List) {
        return response.data;
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Future<List<dynamic>> getHistorialDocente(dynamic docenteId) async {
    try {
      final response = await _dio.get('/historial/docente/$docenteId');
      if (response.statusCode == 200 && response.data is List) {
        return response.data;
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  // ─────────────────────────────
  // USUARIOS (ADMIN)
  // ─────────────────────────────
  Future<List<dynamic>> getUsuarios() async {
    try {
      final response = await _dio.get('/usuarios');
      if (response.statusCode == 200 && response.data is List) {
        return response.data;
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Future<bool> crearUsuario({
    required String nombre,
    String? apellidos,
    required String email,
    required String password,
    required String rol,
  }) async {
    try {
      final rolLower = rol.toLowerCase().trim();
      int rolId = 2; // Default docente
      if (rolLower == 'administrador' || rolLower == 'admin') {
        rolId = 1;
      } else if (rolLower == 'monitor') {
        rolId = 3;
      }

      final response = await _dio.post(
        '/usuarios',
        data: {
          'nombre': nombre,
          'apellidos': apellidos ?? '',
          'email': email,
          'password': password,
          'rol_id': rolId,
        },
      );
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (e) {
      return false;
    }
  }

  Future<bool> toggleEstadoUsuario(
    dynamic id, {
    required bool nuevoEstado,
  }) async {
    try {
      final response = await _dio.put(
        '/usuarios/$id',
        data: {'activo': nuevoEstado},
      );
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }
}
