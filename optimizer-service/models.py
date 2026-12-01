"""
Modelos de entrada/salida del motor de asignación.
Este es el CONTRATO exacto que Node.js debe enviar y recibir.
Node.js nunca decide asignaciones — solo junta los datos de
PostgreSQL y se los pasa a este servicio, luego persiste el
resultado tal como viene.
"""
from pydantic import BaseModel
from typing import Optional, List

DIAS_VALIDOS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado"]


class Salon(BaseModel):
    id: int
    nombre: str
    bloque: str
    capacidad: int
    piso: Optional[int] = 1


class ClaseInput(BaseModel):
    """Una fila de la carga académica a procesar."""
    carga_id: int                         # id en la tabla carga_academica
    codigo_materia: Optional[str] = None  # código de materia (ej. SIS301)
    materia: str
    docente_id: Optional[int] = None
    docente_email: Optional[str] = None
    docente_nombre: Optional[str] = None
    grupo: Optional[str] = None
    estudiantes: Optional[int] = 0
    dia: str                              # 'lunes'..'sabado'
    hora_inicio: str                      # 'HH:MM' o 'HH:MM:SS'
    hora_fin: str                         # 'HH:MM' o 'HH:MM:SS'
    salon_id: Optional[int] = None        # salón propuesto originalmente (puede no existir)


class HorarioComprometido(BaseModel):
    """
    Una franja ya aprobada y guardada en horarios_fijos.
    El motor la trata como ocupación FIJA — nunca la mueve ni la pisa,
    solo evita chocar contra ella.
    """
    salon_id: int
    docente_id: Optional[int] = None
    docente_email: Optional[str] = None
    codigo_materia: Optional[str] = None
    materia: Optional[str] = None
    grupo: Optional[str] = None
    dia: str
    hora_inicio: str
    hora_fin: str


class ConfiguracionOptimizacion(BaseModel):
    """
    Ventana horaria institucional y granularidad de la búsqueda.
    Jornada válida institucional: 06:00 a 22:00, lunes a sábado.
    """
    hora_apertura: str = "06:00"
    hora_cierre: str = "22:00"
    paso_minutos: int = 30
    dias_permitidos: List[str] = DIAS_VALIDOS


class SolicitudOptimizacion(BaseModel):
    lote_id: str
    clases: List[ClaseInput]
    salones: List[Salon]
    horarios_comprometidos: List[HorarioComprometido] = []
    configuracion: ConfiguracionOptimizacion = ConfiguracionOptimizacion()


class ResultadoClase(BaseModel):
    carga_id: int
    estado: str                           # 'sin_conflicto' | 'reasignado' | 'sin_solucion'
    tuvo_conflicto: bool
    salon_original_id: Optional[int]
    dia_original: str
    hora_inicio_original: str
    hora_fin_original: str
    salon_propuesto_id: Optional[int] = None
    dia_propuesto: Optional[str] = None
    hora_inicio_propuesta: Optional[str] = None
    hora_fin_propuesta: Optional[str] = None
    motivo_cambio: Optional[str] = None
    razon_sin_solucion: Optional[str] = None


class ResumenOptimizacion(BaseModel):
    total_procesadas: int
    sin_conflicto: int
    reasignadas: int
    sin_solucion: int


class RespuestaOptimizacion(BaseModel):
    lote_id: str
    resumen: ResumenOptimizacion
    resultados: List[ResultadoClase]
