class Solicitud {
  final dynamic id;
  final dynamic docenteId;
  final String docente;
  final dynamic salonId;
  final String salon;
  final String bloque;
  final dynamic materiaId;
  final String materia;
  final String estado;
  final String? horaSolicitud;
  final String? horaAprobacion;
  final String? horaFinalizacion;

  Solicitud({
    required this.id,
    this.docenteId,
    required this.docente,
    this.salonId,
    required this.salon,
    required this.bloque,
    this.materiaId,
    required this.materia,
    required this.estado,
    this.horaSolicitud,
    this.horaAprobacion,
    this.horaFinalizacion,
  });

  bool get esPendiente => estado.toLowerCase() == 'pendiente';
  bool get esAprobado => ['aprobada', 'aprobado'].contains(estado.toLowerCase());
  bool get esRechazado => ['rechazada', 'rechazado'].contains(estado.toLowerCase());
  bool get esFinalizado => ['finalizada', 'finalizado'].contains(estado.toLowerCase());
  String get fecha => horaSolicitud ?? '';

  factory Solicitud.fromJson(Map<String, dynamic> json) {
    return Solicitud(
      id: json['id'],
      docenteId: json['docente_id'],
      docente: json['docente'] ?? '',
      salonId: json['salon_id'],
      salon: json['salon'] ?? '',
      bloque: json['bloque'] ?? '',
      materiaId: json['materia_id'],
      materia: json['materia'] ?? '',
      estado: json['estado'] ?? 'pendiente',
      horaSolicitud: json['hora_solicitud']?.toString(),
      horaAprobacion: (json['hora_inicio'] ?? json['hora_aprobacion'])?.toString(),
      horaFinalizacion: (json['hora_fin'] ?? json['hora_finalizacion'])?.toString(),
    );
  }
}
