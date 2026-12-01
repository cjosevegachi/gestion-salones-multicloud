class Salon {
  final dynamic id;
  final String nombre;
  final String bloque;
  final int capacidad;
  final bool disponible;

  Salon({
    required this.id,
    required this.nombre,
    required this.bloque,
    required this.capacidad,
    required this.disponible,
  });

  factory Salon.fromJson(Map<String, dynamic> json) {
    return Salon(
      id: json['id'],
      nombre: json['nombre'] ?? json['salon'] ?? '',
      bloque: json['bloque'] ?? '',
      capacidad: json['capacidad'] != null
          ? int.tryParse(json['capacidad'].toString()) ?? 0
          : 0,
      disponible: json['disponible'] == true || json['disponible'] == 1 || json['disponible'] == 'true',
    );
  }
}
