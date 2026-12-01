const pool = require('../config/db');
const { registrarMovimiento } = require('./auditoria.service');

const COLOMBIA_OFFSET_MS = 5 * 60 * 60 * 1000; // America/Bogota (UTC-5, sin DST)

const DIA_A_DOW = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

function normalizarDiaExp(dia) {
  return String(dia || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizarHoraExp(hora) {
  const m = String(hora || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return { hh, mm, str: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` };
}

/**
 * Calcula la marca de tiempo exacta (UTC Date) en la que finaliza una solicitud
 * aprobada para el día de la semana y hora de fin solicitados (en hora de Colombia).
 */
function calcularExpiracionSolicitud(diaSolicitado, horaFinSolicitada, fechaBase = new Date()) {
  const diaNorm = normalizarDiaExp(diaSolicitado);
  const targetDow = DIA_A_DOW[diaNorm];
  const horaFin = normalizarHoraExp(horaFinSolicitada);

  if (targetDow === undefined || !horaFin) return null;

  const baseDate = fechaBase instanceof Date && !Number.isNaN(fechaBase.getTime())
    ? fechaBase
    : new Date();

  const col = new Date(baseDate.getTime() - COLOMBIA_OFFSET_MS);
  const baseDow = col.getUTCDay();
  const baseMin = col.getUTCHours() * 60 + col.getUTCMinutes();
  const finMin = horaFin.hh * 60 + horaFin.mm;

  let diffDias = (targetDow - baseDow + 7) % 7;
  if (diffDias === 0 && finMin <= baseMin) {
    diffDias = 7;
  }

  const targetColMs = Date.UTC(
    col.getUTCFullYear(),
    col.getUTCMonth(),
    col.getUTCDate() + diffDias,
    horaFin.hh,
    horaFin.mm,
    0,
    0
  );

  return new Date(targetColMs + COLOMBIA_OFFSET_MS);
}

let columnaListaPromise = null;
function asegurarColumnaExpiraEn() {
  if (!columnaListaPromise) {
    columnaListaPromise = pool
      .query('ALTER TABLE solicitudes ADD COLUMN IF NOT EXISTS expira_en TIMESTAMPTZ;')
      .catch((err) => {
        columnaListaPromise = null;
        console.error('Error asegurando columna expira_en en solicitudes:', err.message);
      });
  }
  return columnaListaPromise;
}

let ultimaEjecucionMs = 0;
let ejecucionEnCurso = null;

/**
 * Finaliza automáticamente todas las solicitudes aprobadas cuya franja horaria
 * ya terminó (expira_en <= NOW()), liberando sus salones si no tienen otras
 * ocupaciones activas y dejando trazabilidad en historial y auditoría.
 */
async function expirarSolicitudesVencidas({ force = false } = {}) {
  const ahoraMs = Date.now();
  if (!force && ahoraMs - ultimaEjecucionMs < 10_000) {
    return 0;
  }
  if (ejecucionEnCurso) {
    return ejecucionEnCurso;
  }

  ejecucionEnCurso = (async () => {
    try {
      await asegurarColumnaExpiraEn();
      ultimaEjecucionMs = Date.now();

      // 1. Backfill de expira_en para solicitudes aprobadas antiguas sin marca de expiración
      const sinExp = await pool.query(
        `SELECT id,
                dia_solicitado,
                TO_CHAR(hora_fin_solicitada, 'HH24:MI') AS h_fin,
                COALESCE(hora_inicio, hora_solicitud, NOW()) AS base_ts
         FROM solicitudes
         WHERE estado = 'aprobada'
           AND expira_en IS NULL
           AND dia_solicitado IS NOT NULL
           AND hora_fin_solicitada IS NOT NULL`
      );

      for (const row of sinExp.rows) {
        const expDate = calcularExpiracionSolicitud(row.dia_solicitado, row.h_fin, new Date(row.base_ts));
        if (expDate) {
          await pool.query(
            'UPDATE solicitudes SET expira_en = $1::timestamptz WHERE id = $2::int AND expira_en IS NULL',
            [expDate.toISOString(), row.id]
          );
        }
      }

      // 2. Finalizar solicitudes aprobadas vencidas
      const vencidasRes = await pool.query(
        `SELECT s.id,
                s.docente_id,
                s.salon_id,
                s.materia_id,
                s.hora_inicio,
                s.expira_en,
                s.dia_solicitado,
                TO_CHAR(s.hora_inicio_solicitada, 'HH24:MI') AS h_ini,
                TO_CHAR(s.hora_fin_solicitada, 'HH24:MI') AS h_fin,
                sa.nombre AS salon_nombre,
                sa.bloque AS salon_bloque,
                COALESCE(m.nombre, 'Asignatura') AS materia_nombre,
                TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellidos, ''))) AS docente_nombre
         FROM solicitudes s
         JOIN salones sa ON sa.id = s.salon_id
         LEFT JOIN materias m ON m.id = s.materia_id
         LEFT JOIN usuarios u ON u.id = s.docente_id
         WHERE s.estado = 'aprobada'
           AND s.expira_en IS NOT NULL
           AND s.expira_en <= NOW()`
      );

      let finalizadas = 0;

      for (const s of vencidasRes.rows) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');

          const upd = await client.query(
            `UPDATE solicitudes
             SET estado = 'finalizada',
                 hora_fin = COALESCE(expira_en, NOW())
             WHERE id = $1::int AND estado = 'aprobada'
             RETURNING id`,
            [s.id]
          );

          if (!upd.rows[0]) {
            await client.query('ROLLBACK');
            continue;
          }

          const ocupRest = await client.query(
            `SELECT
               (SELECT COUNT(*)::int FROM horarios_fijos WHERE salon_id = $1::int AND activo = TRUE) +
               (SELECT COUNT(*)::int FROM solicitudes WHERE salon_id = $1::int AND estado = 'aprobada') AS total`,
            [s.salon_id]
          );

          if ((ocupRest.rows[0]?.total || 0) === 0) {
            await client.query('UPDATE salones SET disponible = TRUE WHERE id = $1::int', [s.salon_id]);
          }

          await client.query(
            `INSERT INTO historial (solicitud_id, docente_id, salon_id, materia_id, hora_inicio, hora_fin)
             VALUES ($1::int, $2::int, $3::int, $4::int, COALESCE($5::timestamptz, NOW()), COALESCE($6::timestamptz, NOW()))`,
            [s.id, s.docente_id, s.salon_id, s.materia_id, s.hora_inicio, s.expira_en]
          );

          await client.query('COMMIT');
          finalizadas++;

          await registrarMovimiento({
            usuario_id: s.docente_id,
            usuario_nombre: s.docente_nombre || 'Docente',
            usuario_rol: 'docente',
            tipo_accion: 'LIBERAR_SALON_AUTOMATICO',
            descripcion: `Salón ${s.salon_nombre} (${s.salon_bloque || 'Bloque'}) liberado automáticamente al finalizar el horario solicitado (${s.materia_nombre} · ${s.h_ini || ''} - ${s.h_fin || ''})`,
            detalles: {
              solicitud_id: s.id,
              salon_id: s.salon_id,
              salon: s.salon_nombre,
              materia: s.materia_nombre,
              dia: s.dia_solicitado,
              hora_inicio: s.h_ini,
              hora_fin: s.h_fin,
            },
          });
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          console.error(`Error expirando solicitud ${s.id}:`, err.message);
        } finally {
          client.release();
        }
      }

      return finalizadas;
    } catch (err) {
      console.error('Error en expirarSolicitudesVencidas:', err.message);
      return 0;
    } finally {
      ejecucionEnCurso = null;
    }
  })();

  return ejecucionEnCurso;
}

// Barrido periódico cada 30 segundos en segundo plano
const intervaloExpiracion = setInterval(() => {
  expirarSolicitudesVencidas({ force: true }).catch(() => {});
}, 30_000);
if (typeof intervaloExpiracion.unref === 'function') {
  intervaloExpiracion.unref();
}

module.exports = {
  calcularExpiracionSolicitud,
  expirarSolicitudesVencidas,
  asegurarColumnaExpiraEn,
};
