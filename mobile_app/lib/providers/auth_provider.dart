import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/usuario_model.dart';
import '../services/auth_service.dart';

class AuthProvider extends ChangeNotifier {
  final AuthService _authService = AuthService();

  Usuario? _usuario;
  String? _token;
  bool _cargando = true;
  String? _error;

  Usuario? get usuario => _usuario;
  String? get token => _token;
  bool get estaAutenticado => _token != null && _usuario != null;
  bool get cargando => _cargando;
  String? get error => _error;

  AuthProvider() {
    verificarSesionExistente();
  }

  Future<void> verificarSesionExistente() async {
    _cargando = true;
    notifyListeners();

    try {
      final prefs = await SharedPreferences.getInstance();
      final savedToken = prefs.getString('auth_token');
      final savedUserJson = prefs.getString('auth_usuario');

      if (savedToken != null && savedUserJson != null) {
        _token = savedToken;
        _usuario = Usuario.fromJson(jsonDecode(savedUserJson));

        final perfilActualizado = await _authService.obtenerPerfilActual();
        if (perfilActualizado != null) {
          _usuario = perfilActualizado;
          await prefs.setString('auth_usuario', jsonEncode(perfilActualizado.toJson()));
        }
      }
    } catch (e) {
      _token = null;
      _usuario = null;
    } finally {
      _cargando = false;
      notifyListeners();
    }
  }

  Future<bool> login(String email, String password) async {
    _cargando = true;
    _error = null;
    notifyListeners();

    final resultado = await _authService.login(email, password);

    if (resultado['success'] == true) {
      _token = resultado['token'];
      _usuario = resultado['usuario'] as Usuario;

      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('auth_token', _token!);
      await prefs.setString('auth_usuario', jsonEncode(_usuario!.toJson()));

      _cargando = false;
      notifyListeners();
      return true;
    } else {
      _error = resultado['message'];
      _cargando = false;
      notifyListeners();
      return false;
    }
  }

  Future<void> logout() async {
    _token = null;
    _usuario = null;
    _error = null;

    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('auth_token');
    await prefs.remove('auth_usuario');

    notifyListeners();
  }
}
