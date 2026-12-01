-- ============================================================
--  MIGRACIÓN: Módulo de asignación y optimización de espacios
--  No modifica ni elimina ninguna tabla existente.
--  Ejecutar después de database.sql
-- ============================================================

-- ============================================================
-- 1. CARGA ACADÉMICA
--    Registro crudo de lo importado desde el Excel de carga
--    académica. Es la fuente de verdad antes de procesar.
-- ============================================================
CREATE TABLE IF NOT EXISTS carga_academica (
  id                      SERIAL PRIMARY KEY,
  lote_id                 UUID NOT NULL,            -- agrupa una importación completa
  codigo_materia          VARCHAR(20),
  nombre_materia          VARCHAR(150) NOT NULL,
  docente_id              INT REFERENCES usuarios(id),
  docente_nombre_original VARCHAR(150),             -- para auditoría si no hubo match por email
  grupo                   VARCHAR(50),
  estudiantes             INT,                       -- tamaño del grupo (para validar capacidad)
  dia                     VARCHAR(15) NOT NULL,      -- 'lunes'..'sabado'
  hora_inicio             TIME NOT NULL,
  hora_fin                TIME NOT NULL,
  salon_id                INT REFERENCES salones(id),
  salon_nombre_original   VARCHAR(100),
  estado                  VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    -- 'pendiente' | 'sin_conflicto' | 'reasignado' | 'sin_solucion' | 'aprobado' | 'rechazado'
  creado_en               TIMESTAMP NOT NULL DEFAULT NOW(),

  CONSTRAINT estado_carga_valido CHECK (
    estado IN ('pendiente','sin_conflicto','reasignado','sin_solucion','aprobado','rechazado')
  )
);

CREATE INDEX IF NOT EXISTS idx_carga_lote ON carga_academica(lote_id);
CREATE INDEX IF NOT EXISTS idx_carga_docente ON carga_academica(docente_id);

-- ============================================================
-- 2. ASIGNACIONES PROPUESTAS
--    Resultado del motor de optimización, ANTES de aprobar.
--    Nada de esto toca la agenda real hasta que el admin aprueba.
-- ============================================================
CREATE TABLE IF NOT EXISTS asignaciones_propuestas (
  id                    SERIAL PRIMARY KEY,
  carga_academica_id    INT NOT NULL REFERENCES carga_academica(id) ON DELETE CASCADE,

  salon_original_id     INT REFERENCES salones(id),
  dia_original          VARCHAR(15),
  hora_inicio_original  TIME,
  hora_fin_original     TIME,

  salon_propuesto_id    INT REFERENCES salones(id),
  dia_propuesto         VARCHAR(15),
  hora_inicio_propuesta TIME,
  hora_fin_propuesta    TIME,

  tuvo_conflicto        BOOLEAN NOT NULL DEFAULT FALSE,
  motivo_cambio         TEXT,             -- explicación auditable
  tiene_solucion        BOOLEAN NOT NULL DEFAULT TRUE,
  razon_sin_solucion    TEXT,

  estado_aprobacion     VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  aprobado_por          INT REFERENCES usuarios(id),
  aprobado_en           TIMESTAMP,

  creado_en             TIMESTAMP NOT NULL DEFAULT NOW(),

  CONSTRAINT estado_aprobacion_valido CHECK (
    estado_aprobacion IN ('pendiente','aprobado','rechazado')
  )
);

CREATE INDEX IF NOT EXISTS idx_asignaciones_carga ON asignaciones_propuestas(carga_academica_id);
CREATE INDEX IF NOT EXISTS idx_asignaciones_estado ON asignaciones_propuestas(estado_aprobacion);

-- ============================================================
-- 3. HORARIOS FIJOS
--    La agenda semanal definitiva ya aprobada. Esto es lo que
--    consulta la app móvil y lo que el motor usa como
--    "ocupación comprometida" al procesar futuras cargas.
-- ============================================================
CREATE TABLE IF NOT EXISTS horarios_fijos (
  id                    SERIAL PRIMARY KEY,
  materia_id            INT REFERENCES materias(id),
  docente_id            INT NOT NULL REFERENCES usuarios(id),
  salon_id              INT NOT NULL REFERENCES salones(id),
  grupo                 VARCHAR(50),
  dia                   VARCHAR(15) NOT NULL,
  hora_inicio           TIME NOT NULL,
  hora_fin              TIME NOT NULL,
  activo                BOOLEAN NOT NULL DEFAULT TRUE,
  origen_asignacion_id  INT REFERENCES asignaciones_propuestas(id),
  creado_en             TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Evita que dos horarios activos compartan salón + día + mismo rango exacto.
-- (El solapamiento parcial de horas lo valida el motor antes de insertar,
--  porque una UNIQUE constraint no puede expresar "rangos que se cruzan".)
CREATE UNIQUE INDEX IF NOT EXISTS no_duplicar_horario
  ON horarios_fijos (salon_id, dia, hora_inicio, hora_fin)
  WHERE activo = TRUE;

CREATE INDEX IF NOT EXISTS idx_horarios_docente ON horarios_fijos(docente_id);
CREATE INDEX IF NOT EXISTS idx_horarios_salon ON horarios_fijos(salon_id);
CREATE INDEX IF NOT EXISTS idx_horarios_dia ON horarios_fijos(dia);

-- ============================================================
-- 4. AUDITORÍA DE ASIGNACIONES
--    Trazabilidad completa e inmutable de cada decisión del motor.
-- ============================================================
CREATE TABLE IF NOT EXISTS auditoria_asignaciones (
  id                    SERIAL PRIMARY KEY,
  asignacion_id         INT REFERENCES asignaciones_propuestas(id),
  materia               VARCHAR(150),
  docente               VARCHAR(150),
  salon_anterior        VARCHAR(100),
  salon_nuevo           VARCHAR(100),
  dia_anterior          VARCHAR(15),
  dia_nuevo             VARCHAR(15),
  hora_anterior         VARCHAR(20),
  hora_nueva            VARCHAR(20),
  motivo                TEXT,
  fecha_procesamiento   TIMESTAMP NOT NULL DEFAULT NOW(),
  usuario_aprobo        INT REFERENCES usuarios(id)
);

-- ============================================================
-- VISTA: resumen de un lote de carga académica para el panel admin
-- ============================================================
CREATE OR REPLACE VIEW vista_resultado_carga AS
SELECT
  ca.id                     AS carga_id,
  ca.lote_id,
  ca.codigo_materia,
  ca.nombre_materia,
  u.nombre                  AS docente,
  ca.grupo,
  ca.estudiantes,
  ca.dia                    AS dia_original,
  ca.hora_inicio            AS hora_inicio_original,
  ca.hora_fin               AS hora_fin_original,
  so.nombre                 AS salon_original,
  ap.dia_propuesto,
  ap.hora_inicio_propuesta,
  ap.hora_fin_propuesta,
  sp.nombre                 AS salon_propuesto,
  ap.tuvo_conflicto,
  ap.motivo_cambio,
  ap.tiene_solucion,
  ap.razon_sin_solucion,
  ap.estado_aprobacion,
  ca.estado
FROM carga_academica ca
LEFT JOIN usuarios u  ON u.id = ca.docente_id
LEFT JOIN salones so  ON so.id = ca.salon_id
LEFT JOIN asignaciones_propuestas ap ON ap.carga_academica_id = ca.id
LEFT JOIN salones sp  ON sp.id = ap.salon_propuesto_id
ORDER BY ca.lote_id, ca.dia, ca.hora_inicio;