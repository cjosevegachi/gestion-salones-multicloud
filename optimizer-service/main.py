"""
Microservicio de optimización de espacios académicos.
Se comunica con el backend Node.js por HTTP REST — Node nunca
importa código Python, solo hace peticiones a este servicio y
persiste la respuesta tal cual llega.

Ejecutar:
    pip install -r requirements.txt
    uvicorn main:app --host 0.0.0.0 --port 8000

Variable de entorno recomendada en el backend Node:
    OPTIMIZER_SERVICE_URL=http://localhost:8000
"""
import os
import uvicorn
from fastapi import FastAPI, HTTPException
from models import SolicitudOptimizacion, RespuestaOptimizacion
from motor_asignacion import optimizar

app = FastAPI(
    title="Motor de asignación y optimización de espacios académicos",
    description=(
        "Servicio de programación por restricciones (OR-Tools CP-SAT) "
        "para detectar conflictos de horario/salón y proponer "
        "reasignaciones válidas. No usa IA generativa: cada decisión "
        "es determinística y auditable."
    ),
    version="1.0.0",
)


@app.get("/health")
def health():
    return {"status": "ok", "service": "click-optimizer"}


@app.post("/optimizar", response_model=RespuestaOptimizacion)
def endpoint_optimizar(solicitud: SolicitudOptimizacion):
    if not solicitud.clases:
        raise HTTPException(status_code=400, detail="No se recibieron clases para procesar.")

    try:
        return optimizar(solicitud)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error en el motor de asignación: {e}")


if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)