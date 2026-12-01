/**
 * Normalización canónica de identificadores de bloque.
 * Ejemplos:
 *   "h", "H", "bloque h", "Bloque H", "H bloque", "BLOQUE - H"
 *   -> { sufijo: "H", nombreCanonico: "BLOQUE H" }
 */
function normalizarIdentificadorBloque(input) {
  const sinAcentos = String(input || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  if (!sinAcentos) {
    return { sufijo: '', nombreCanonico: '' };
  }

  // Reemplazar caracteres no alfanuméricos por espacios, quitar toda ocurrencia de "BLOQUE" y compactar
  const sufijo = sinAcentos
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\bBLOQUE\b/g, ' ')
    .replace(/\s+/g, '')
    .trim();

  if (!sufijo) {
    return { sufijo: '', nombreCanonico: '' };
  }

  return {
    sufijo,
    nombreCanonico: `BLOQUE ${sufijo}`,
  };
}

/**
 * Consulta la tabla `bloques` y los bloques distintos registrados en `salones`
 * para detectar cualquier duplicado canónico sin importar mayúsculas, espacios o prefijos.
 */
async function buscarBloqueDuplicado(db, { sufijo, nombreCanonico }) {
  const [bloquesRes, salonesBloquesRes] = await Promise.all([
    db.query('SELECT id, nombre FROM bloques'),
    db.query("SELECT DISTINCT bloque AS nombre FROM salones WHERE bloque IS NOT NULL AND TRIM(bloque) != ''"),
  ]);

  const existentes = [...bloquesRes.rows, ...salonesBloquesRes.rows];
  for (const row of existentes) {
    const norm = normalizarIdentificadorBloque(row.nombre);
    if (
      norm.sufijo &&
      (norm.sufijo === sufijo || norm.nombreCanonico === nombreCanonico)
    ) {
      return {
        existente: row.nombre,
        sufijo: norm.sufijo,
        nombreCanonico: norm.nombreCanonico,
      };
    }
  }

  return null;
}

module.exports = {
  normalizarIdentificadorBloque,
  buscarBloqueDuplicado,
};
