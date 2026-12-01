import 'package:dio/dio.dart';
import '../models/usuario_model.dart';
import 'api_client.dart';

class AuthService {
  final Dio _dio = ApiClient().dio;

  Future<Map<String, dynamic>> login(String email, String password) async {
    try {
      final response = await _dio.post('/auth/login', data: {
        'email': email.trim(),
        'password': password.trim(),
      });

      if (response.statusCode == 200) {
        final data = response.data;
        final token = data['token'] as String;
        final usuario = Usuario.fromJson(data['usuario']);
        return {
          'success': true,
          'token': token,
          'usuario': usuario,
        };
      }
      return {
        'success': false,
        'message': 'Error inesperado del servidor.',
      };
    } on DioException catch (e) {
      final mensaje = e.response?.data?['error'] ?? 'Error de conexión con el servidor.';
      return {
        'success': false,
        'message': mensaje,
      };
    } catch (e) {
      return {
        'success': false,
        'message': 'Error inesperado: $e',
      };
    }
  }

  Future<Usuario?> obtenerPerfilActual() async {
    try {
      final response = await _dio.get('/auth/yo');
      if (response.statusCode == 200 && response.data != null) {
        return Usuario.fromJson(response.data);
      }
      return null;
    } catch (e) {
      return null;
    }
  }
}
