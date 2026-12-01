import 'package:flutter/material.dart';

class Usuario {
  final dynamic id;
  final String nombre;
  final String email;
  final String rol;

  Usuario({
    required this.id,
    required this.nombre,
    required this.email,
    required this.rol,
  });

  bool get esDocente =>
      rol.toLowerCase() == 'docente' || rol.toLowerCase() == 'profesor';

  bool get esAdmin =>
      rol.toLowerCase() == 'admin' || rol.toLowerCase() == 'administrador';

  bool get esMonitor => rol.toLowerCase() == 'monitor';

  String get rolDisplay {
    if (esAdmin) return 'Administrador';
    if (esMonitor) return 'Monitor de Salones';
    return 'Docente';
  }

  Color get rolColor {
    if (esAdmin) return const Color(0xFF0F7A43);
    if (esMonitor) return const Color(0xFF0284C7);
    return const Color(0xFF16A34A);
  }

  Color get rolBadgeBg {
    if (esAdmin) return const Color(0xFFDCFCE7);
    if (esMonitor) return const Color(0xFFE0F2FE);
    return const Color(0xFFDCFCE7);
  }

  IconData get rolIcon {
    if (esAdmin) return Icons.admin_panel_settings_rounded;
    if (esMonitor) return Icons.badge_rounded;
    return Icons.school_rounded;
  }

  factory Usuario.fromJson(Map<String, dynamic> json) {
    return Usuario(
      id: json['id'],
      nombre: json['nombre'] ?? '',
      email: json['email'] ?? '',
      rol: json['rol'] ?? 'docente',
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'nombre': nombre,
      'email': email,
      'rol': rol,
    };
  }
}
