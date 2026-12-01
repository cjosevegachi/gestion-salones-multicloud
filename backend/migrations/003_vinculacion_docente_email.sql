-- ============================================================
-- MIGRACIÓN 003: Vinculación diferida de docentes por email
-- Permite que horarios_fijos admita docente_id NULL cuando el
-- docente aún no se ha registrado, guardando docente_email.
-- ============================================================

-- 1. Permitir docente_id NULL en horarios_fijos
ALTER TABLE horarios_fijos ALTER COLUMN docente_id DROP NOT NULL;

-- 2. Agregar columna docente_email en horarios_fijos si no existe
ALTER TABLE horarios_fijos ADD COLUMN IF NOT EXISTS docente_email VARCHAR(255);

-- 3. Crear índice para acelerar la auto-vinculación por email
CREATE INDEX IF NOT EXISTS idx_horarios_fijos_docente_email_lower
  ON horarios_fijos (LOWER(TRIM(docente_email)));

-- 4. Agregar columna docente_email a carga_academica si no existe
ALTER TABLE carga_academica ADD COLUMN IF NOT EXISTS docente_email VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_carga_academica_docente_email_lower
  ON carga_academica (LOWER(TRIM(docente_email)));

-- 5. Poblar docente_email en horarios_fijos existentes desde usuarios si está disponible
UPDATE horarios_fijos hf
SET docente_email = u.email
FROM usuarios u
WHERE hf.docente_id = u.id AND (hf.docente_email IS NULL OR TRIM(hf.docente_email) = '');
