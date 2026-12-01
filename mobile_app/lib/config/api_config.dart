class ApiConfig {
  /// URL base configurable mediante inyección en tiempo de compilación:
  /// flutter build apk --dart-define=API_BASE_URL=http://DNS-DEL-ALB/api
  /// Fallback por defecto: emulador local apuntando al backend en puerto 4000
  static const String baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:4000/api',
  );

  static const Duration connectTimeout = Duration(seconds: 20);
  static const Duration receiveTimeout = Duration(seconds: 20);
}
