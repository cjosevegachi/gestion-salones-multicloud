"""
Motor de asignación y optimización de espacios académicos
basado en programación por restricciones (Google OR-Tools CP-SAT).

Reglas de negocio obligatorias (estrictas):
  1. Unicidad horaria del docente (1 clase a la vez por docente_id o docente_email).
  2. Unicidad física del salón (sin solapamiento total ni parcial).
  3. Unicidad de (codigo_materia, grupo) el mismo día en franjas solapadas.
  4. Doble validación: lote actual + horarios_fijos activos.
  5. Clasificación exacta:
     - Solo choque de salón / capacidad (docente y grupo libres): CP-SAT reasigna
       a otro salón libre con capacidad suficiente en la misma franja ('reasignado').
     - Choque de docente o de (codigo_materia, grupo): NO se resuelve cambiando
       de salón -> queda 'sin_solucion' con diagnóstico explícito.
     - Coherencia temporal: hora_fin > hora_inicio dentro de 06:00-22:00 (lunes-sabado).
"""
import unicodedata
from typing import Optional
from ortools.sat.python import cp_model

from models import (
    DIAS_VALIDOS,
    SolicitudOptimizacion,
    ResultadoClase,
    ResumenOptimizacion,
    RespuestaOptimizacion,
)


def _norm_email(valor: Optional[str]) -> str:
    return str(valor or "").strip().lower()


def _norm_dia(valor: Optional[str]) -> str:
    texto = str(valor or "").strip().lower()
    sin_acentos = "".join(
        c for c in unicodedata.normalize("NFD", texto)
        if unicodedata.category(c) != "Mn"
    )
    return sin_acentos


def _norm_texto(valor: Optional[str]) -> str:
    return str(valor or "").strip().lower()


def _a_minutos(hora_str: Optional[str]) -> Optional[int]:
    if not hora_str:
        return None
    try:
        partes = str(hora_str).strip().split(":")
        if len(partes) < 2:
            return None
        horas, minutos = int(partes[0]), int(partes[1])
        if not (0 <= horas <= 23 and 0 <= minutos <= 59):
            return None
        return horas * 60 + minutos
    except (ValueError, TypeError):
        return None


def _a_hora_24(minutos: int) -> str:
    return f"{minutos // 60:02d}:{minutos % 60:02d}"


def _a_hora_12(minutos: int) -> str:
    hh = minutos // 60
    mm = minutos % 60
    periodo = "PM" if hh >= 12 else "AM"
    h12 = 12 if hh % 12 == 0 else hh % 12
    return f"{h12:02d}:{mm:02d} {periodo}"


def _se_solapan(inicio_a: int, fin_a: int, inicio_b: int, fin_b: int) -> bool:
    return inicio_a < fin_b and fin_a > inicio_b


def _clave_materia_grupo(
    codigo_materia: Optional[str],
    materia: Optional[str],
    grupo: Optional[str],
) -> Optional[tuple[str, str]]:
    g = _norm_texto(grupo)
    if not g:
        return None
    cod = _norm_texto(codigo_materia) or _norm_texto(materia)
    if not cod:
        return None
    return (cod, g)


def _mismo_docente(
    id_a: Optional[int],
    email_a: str,
    id_b: Optional[int],
    email_b: str,
) -> bool:
    if id_a is not None and id_b is not None and id_a == id_b:
        return True
    if email_a and email_b and email_a == email_b:
        return True
    return False


def _etiqueta_clase(
    codigo_materia: Optional[str],
    materia: Optional[str],
    grupo: Optional[str],
) -> str:
    base = str(codigo_materia or "").strip() or str(materia or "").strip() or "otra clase"
    g = str(grupo or "").strip()
    return f"{base} (Grupo {g})" if g else base


def _reasignar_salon_misma_franja(
    clase,
    salones,
    ocupacion_confirmada,
    dia_norm: str,
    inicio_min: int,
    fin_min: int,
):
    """
    Resuelve un choque EXCLUSIVAMENTE de salón o capacidad eligiendo mediante
    CP-SAT el mejor salón libre en la MISMA franja horaria (dia, inicio, fin).
    Nunca mueve una clase a otra franja cuando el conflicto es de salón.
    """
    estudiantes = clase.estudiantes or 0
    salones_con_cupo = [s for s in salones if s.capacidad >= estudiantes]
    if not salones_con_cupo:
        return None, f"Capacidad insuficiente: ningún salón tiene cupo para {estudiantes} estudiantes."

    salones_ocupados_ids = {
        o["salon_id"]
        for o in ocupacion_confirmada
        if o["salon_id"] is not None
        and o["dia"] == dia_norm
        and _se_solapan(inicio_min, fin_min, o["inicio"], o["fin"])
    }

    candidatos = [s for s in salones_con_cupo if s.id not in salones_ocupados_ids]
    if not candidatos:
        return None, (
            f"No hay ningún salón disponible con capacidad suficiente ({estudiantes} est.) "
            f"el {dia_norm} ({_a_hora_12(inicio_min)} – {_a_hora_12(fin_min)})."
        )

    salon_original = next((s for s in salones if s.id == clase.salon_id), None)

    modelo = cp_model.CpModel()
    variables = []

    for salon in candidatos:
        var = modelo.NewBoolVar(f"s_{salon.id}")
        costo = abs(salon.capacidad - estudiantes) * 10
        if salon_original:
            if _norm_texto(salon.bloque) != _norm_texto(salon_original.bloque):
                costo += 50
            if (salon.piso or 1) != (salon_original.piso or 1):
                costo += 15
        variables.append((var, salon, costo))

    modelo.Add(sum(v[0] for v in variables) == 1)
    modelo.Minimize(sum(v[0] * v[2] for v in variables))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 3.0
    estado = solver.Solve(modelo)

    if estado not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None, "El optimizador no encontró un salón alternativo dentro del tiempo límite."

    for (var, salon, _) in variables:
        if solver.Value(var) == 1:
            return salon, None

    return None, "No se pudo seleccionar un salón alternativo disponible."


def optimizar(solicitud: SolicitudOptimizacion) -> RespuestaOptimizacion:
    clases = solicitud.clases
    salones = solicitud.salones
    comprometidos = solicitud.horarios_comprometidos
    config = solicitud.configuracion

    apertura_min = _a_minutos(config.hora_apertura)
    cierre_min = _a_minutos(config.hora_cierre)
    if apertura_min is None:
        apertura_min = 6 * 60
    if cierre_min is None:
        cierre_min = 22 * 60
    dias_permitidos = {_norm_dia(d) for d in (config.dias_permitidos or DIAS_VALIDOS)}

    salones_por_id = {s.id: s for s in salones}

    # Ocupación confirmada: inicia con TODOS los horarios_fijos activos (inmutables)
    ocupacion_confirmada = []
    for h in comprometidos:
        h_dia = _norm_dia(h.dia)
        h_ini = _a_minutos(h.hora_inicio)
        h_fin = _a_minutos(h.hora_fin)
        if h_ini is None or h_fin is None or h_fin <= h_ini:
            continue
        ocupacion_confirmada.append({
            "origen": "oficial",
            "salon_id": h.salon_id,
            "docente_id": h.docente_id,
            "docente_email": _norm_email(h.docente_email),
            "clave_mg": _clave_materia_grupo(h.codigo_materia, h.materia, h.grupo),
            "dia": h_dia,
            "inicio": h_ini,
            "fin": h_fin,
            "etiqueta": _etiqueta_clase(h.codigo_materia, h.materia, h.grupo),
        })

    resultados: list[ResultadoClase] = []

    for c in clases:
        dia_norm = _norm_dia(c.dia)
        ini_min = _a_minutos(c.hora_inicio)
        fin_min = _a_minutos(c.hora_fin)
        docente_email = _norm_email(c.docente_email or c.docente_nombre)
        clave_mg = _clave_materia_grupo(c.codigo_materia, c.materia, c.grupo)
        etiqueta_actual = _etiqueta_clase(c.codigo_materia, c.materia, c.grupo)
        estudiantes = c.estudiantes or 0

        # ── Regla 5c: Coherencia temporal y jornada institucional (06:00–22:00, Lunes–Sábado)
        if (
            dia_norm not in dias_permitidos
            or ini_min is None
            or fin_min is None
            or fin_min <= ini_min
            or ini_min < apertura_min
            or fin_min > cierre_min
        ):
            resultados.append(ResultadoClase(
                carga_id=c.carga_id,
                estado="sin_solucion",
                tuvo_conflicto=True,
                salon_original_id=c.salon_id,
                dia_original=dia_norm or c.dia,
                hora_inicio_original=c.hora_inicio,
                hora_fin_original=c.hora_fin,
                razon_sin_solucion=(
                    f"Horario fuera de jornada válida: debe estar entre {_a_hora_12(apertura_min)} "
                    f"y {_a_hora_12(cierre_min)} de lunes a sábado con hora fin mayor a hora inicio."
                ),
            ))
            continue

        h_ini_str = _a_hora_24(ini_min)
        h_fin_str = _a_hora_24(fin_min)

        solapadas = [
            o for o in ocupacion_confirmada
            if o["dia"] == dia_norm and _se_solapan(ini_min, fin_min, o["inicio"], o["fin"])
        ]

        # ── Regla 3: Unicidad de (codigo_materia, grupo) — NO se resuelve cambiando de salón
        conflicto_grupo = None
        if clave_mg is not None:
            conflicto_grupo = next(
                (o for o in solapadas if o["clave_mg"] == clave_mg),
                None,
            )

        if conflicto_grupo is not None:
            resultados.append(ResultadoClase(
                carga_id=c.carga_id,
                estado="sin_solucion",
                tuvo_conflicto=True,
                salon_original_id=c.salon_id,
                dia_original=dia_norm,
                hora_inicio_original=h_ini_str,
                hora_fin_original=h_fin_str,
                razon_sin_solucion=(
                    f"Grupo duplicado: {conflicto_grupo['etiqueta']} ya está programado el {dia_norm} "
                    f"({_a_hora_12(conflicto_grupo['inicio'])} – {_a_hora_12(conflicto_grupo['fin'])}). "
                    f"Cambia la franja horaria o descarta la fila duplicada."
                ),
            ))
            continue

        # ── Regla 1: Unicidad horaria del docente — NO se resuelve cambiando de salón
        conflicto_docente = next(
            (
                o for o in solapadas
                if _mismo_docente(c.docente_id, docente_email, o["docente_id"], o["docente_email"])
            ),
            None,
        )

        if conflicto_docente is not None:
            resultados.append(ResultadoClase(
                carga_id=c.carga_id,
                estado="sin_solucion",
                tuvo_conflicto=True,
                salon_original_id=c.salon_id,
                dia_original=dia_norm,
                hora_inicio_original=h_ini_str,
                hora_fin_original=h_fin_str,
                razon_sin_solucion=(
                    f"Cruce de docente: ya dicta {conflicto_docente['etiqueta']} el {dia_norm} "
                    f"({_a_hora_12(conflicto_docente['inicio'])} – {_a_hora_12(conflicto_docente['fin'])}). "
                    f"Cambia el día o la franja horaria."
                ),
            ))
            continue

        # ── Regla 2 y 5d: Unicidad física del salón + Capacidad
        salon_orig = salones_por_id.get(c.salon_id) if c.salon_id is not None else None
        conflicto_salon = (
            next((o for o in solapadas if o["salon_id"] == salon_orig.id), None)
            if salon_orig is not None
            else None
        )
        conflicto_capacidad = (
            salon_orig is not None and estudiantes > 0 and estudiantes > salon_orig.capacidad
        )

        if salon_orig is not None and conflicto_salon is None and not conflicto_capacidad:
            # Sin conflictos: conserva su asignación original
            resultados.append(ResultadoClase(
                carga_id=c.carga_id,
                estado="sin_conflicto",
                tuvo_conflicto=False,
                salon_original_id=salon_orig.id,
                dia_original=dia_norm,
                hora_inicio_original=h_ini_str,
                hora_fin_original=h_fin_str,
                salon_propuesto_id=salon_orig.id,
                dia_propuesto=dia_norm,
                hora_inicio_propuesta=h_ini_str,
                hora_fin_propuesta=h_fin_str,
            ))
            ocupacion_confirmada.append({
                "origen": "lote",
                "salon_id": salon_orig.id,
                "docente_id": c.docente_id,
                "docente_email": docente_email,
                "clave_mg": clave_mg,
                "dia": dia_norm,
                "inicio": ini_min,
                "fin": fin_min,
                "etiqueta": etiqueta_actual,
            })
            continue

        # Solo conflicto de salón o capacidad (docente y grupo están libres): intentar reasignar salón en misma franja
        salon_alt, razon_fallo = _reasignar_salon_misma_franja(
            c, salones, ocupacion_confirmada, dia_norm, ini_min, fin_min
        )

        if salon_alt is None:
            if conflicto_salon is not None and salon_orig is not None:
                detalle = (
                    f"Choque en {salon_orig.nombre} con {conflicto_salon['etiqueta']} "
                    f"({_a_hora_12(conflicto_salon['inicio'])} – {_a_hora_12(conflicto_salon['fin'])}). "
                    f"{razon_fallo}"
                )
            elif conflicto_capacidad and salon_orig is not None:
                detalle = (
                    f"Capacidad insuficiente en {salon_orig.nombre} ({estudiantes}/{salon_orig.capacidad}). "
                    f"{razon_fallo}"
                )
            else:
                detalle = razon_fallo or "No hay salón disponible para esta franja."

            resultados.append(ResultadoClase(
                carga_id=c.carga_id,
                estado="sin_solucion",
                tuvo_conflicto=True,
                salon_original_id=c.salon_id,
                dia_original=dia_norm,
                hora_inicio_original=h_ini_str,
                hora_fin_original=h_fin_str,
                razon_sin_solucion=detalle,
            ))
            continue

        if conflicto_salon is not None and salon_orig is not None:
            motivo = (
                f"Choque en {salon_orig.nombre} con {conflicto_salon['etiqueta']} "
                f"({_a_hora_12(conflicto_salon['inicio'])} – {_a_hora_12(conflicto_salon['fin'])}). "
                f"Reasignada a {salon_alt.nombre} (Cap. {salon_alt.capacidad})."
            )
        elif conflicto_capacidad and salon_orig is not None:
            motivo = (
                f"Capacidad insuficiente en {salon_orig.nombre} ({estudiantes}/{salon_orig.capacidad}). "
                f"Reasignada a {salon_alt.nombre} (Cap. {salon_alt.capacidad})."
            )
        else:
            motivo = f"Salón original no registrado. Asignada a {salon_alt.nombre} (Cap. {salon_alt.capacidad})."

        resultados.append(ResultadoClase(
            carga_id=c.carga_id,
            estado="reasignado",
            tuvo_conflicto=True,
            salon_original_id=c.salon_id,
            dia_original=dia_norm,
            hora_inicio_original=h_ini_str,
            hora_fin_original=h_fin_str,
            salon_propuesto_id=salon_alt.id,
            dia_propuesto=dia_norm,
            hora_inicio_propuesta=h_ini_str,
            hora_fin_propuesta=h_fin_str,
            motivo_cambio=motivo,
        ))

        ocupacion_confirmada.append({
            "origen": "lote",
            "salon_id": salon_alt.id,
            "docente_id": c.docente_id,
            "docente_email": docente_email,
            "clave_mg": clave_mg,
            "dia": dia_norm,
            "inicio": ini_min,
            "fin": fin_min,
            "etiqueta": etiqueta_actual,
        })

    resumen = ResumenOptimizacion(
        total_procesadas=len(clases),
        sin_conflicto=sum(1 for r in resultados if r.estado == "sin_conflicto"),
        reasignadas=sum(1 for r in resultados if r.estado == "reasignado"),
        sin_solucion=sum(1 for r in resultados if r.estado == "sin_solucion"),
    )

    return RespuestaOptimizacion(
        lote_id=solicitud.lote_id,
        resumen=resumen,
        resultados=resultados,
    )
