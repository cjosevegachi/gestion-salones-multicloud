import { useState, useMemo } from "react";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import {
  getSalones,
  crearSalon,
  generarBloqueSalones,
  eliminarSalon,
  getBloques,
} from "../api/endpoints";

import "../styles/Salones.css";

const FORM_VACIO = {
  nombre: "",
  bloque: "",
  piso: 1,
  capacidad: 30,
};

const BLOQUE_VACIO = {
  nombre_bloque: "",
  num_pisos: 4,
  salones_por_piso: 4,
  capacidad_default: 30,
};

function normalizarIdentificadorBloque(input) {
  const sinAcentos = String(input || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  if (!sinAcentos) {
    return { sufijo: "", nombreCanonico: "" };
  }

  const sufijo = sinAcentos
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\bBLOQUE\b/g, " ")
    .replace(/\s+/g, "")
    .trim();

  if (!sufijo) {
    return { sufijo: "", nombreCanonico: "" };
  }

  return {
    sufijo,
    nombreCanonico: `BLOQUE ${sufijo}`,
  };
}

function normalizarBloqueNombre(valor) {
  const { nombreCanonico } = normalizarIdentificadorBloque(valor);
  return nombreCanonico || String(valor || "").trim().replace(/\s+/g, " ").toUpperCase();
}

const DIAS_BONITOS = {
  lunes: "Lunes",
  martes: "Martes",
  miercoles: "Miércoles",
  jueves: "Jueves",
  viernes: "Viernes",
  sabado: "Sábado",
};

function formatearDiaBonito(dia) {
  const key = String(dia || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return DIAS_BONITOS[key] || String(dia || "");
}

function formatearHora12h(hora) {
  if (!hora) return "";
  const match = String(hora).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return String(hora);
  const hh = parseInt(match[1], 10);
  const mm = match[2];
  const periodo = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(h12).padStart(2, "0")}:${mm} ${periodo}`;
}

function esSalonDisponibleReal(s) {
  const totalClases = Number(s?.total_clases_asignadas) || 0;
  return s?.disponible === true && totalClases === 0;
}

export default function Salones() {
  const queryClient = useQueryClient();

  const [mostrarForm, setMostrarForm] = useState(false);
  const [mostrarBloque, setMostrarBloque] = useState(false);
  const [form, setForm] = useState(FORM_VACIO);
  const [nuevoBloque, setNuevoBloque] = useState(BLOQUE_VACIO);

  // Filtros combinados: Bloque + Piso (del bloque) + Estado
  const [bloqueFiltro, setBloqueFiltro] = useState("TODOS");
  const [pisoFiltro, setPisoFiltro] = useState("TODOS");
  const [estadoFiltro, setEstadoFiltro] = useState("TODOS");

  const [aviso, setAviso] = useState(null);

  // SALONES
  const { data: salones = [], isLoading } = useQuery({
    queryKey: ["salones"],
    queryFn: () => getSalones().then((r) => r.data),
    refetchInterval: 10000,
  });

  // BLOQUES
  const { data: bloques = [] } = useQuery({
    queryKey: ["bloques"],
    queryFn: () => getBloques().then((r) => r.data),
  });

  // 1. Bloques únicos normalizados en mayúsculas con su contador de salones
  const bloquesConConteo = useMemo(() => {
    const mapa = new Map();

    for (const b of bloques) {
      const norm = normalizarBloqueNombre(b.nombre);
      if (norm && !mapa.has(norm)) {
        mapa.set(norm, 0);
      }
    }

    for (const s of salones) {
      const norm = normalizarBloqueNombre(s.bloque);
      if (norm) {
        mapa.set(norm, (mapa.get(norm) || 0) + 1);
      }
    }

    return Array.from(mapa.entries())
      .map(([nombre, total]) => ({ nombre, total }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
  }, [salones, bloques]);

  // 2. Salones filtrados por el bloque seleccionado
  const salonesPorBloque = useMemo(() => {
    if (bloqueFiltro === "TODOS") return salones;
    return salones.filter(
      (s) => normalizarBloqueNombre(s.bloque) === bloqueFiltro
    );
  }, [salones, bloqueFiltro]);

  // 3. Pisos dinámicos únicamente de los salones del bloque seleccionado
  const pisosDelBloque = useMemo(() => {
    const conjunto = new Set();
    for (const s of salonesPorBloque) {
      conjunto.add(Number(s.piso) || 1);
    }
    return Array.from(conjunto).sort((a, b) => a - b);
  }, [salonesPorBloque]);

  // Si cambia el bloque y el piso actual no existe en el nuevo bloque, derivar "TODOS" automáticamente
  const pisoFiltroActivo =
    pisoFiltro !== "TODOS" && !pisosDelBloque.includes(Number(pisoFiltro))
      ? "TODOS"
      : pisoFiltro;

  // 4. Salones filtrados por bloque + piso (base para conteos de disponibilidad)
  const salonesPorBloqueYPiso = useMemo(() => {
    if (pisoFiltroActivo === "TODOS") return salonesPorBloque;
    return salonesPorBloque.filter(
      (s) => String(s.piso || 1) === pisoFiltroActivo
    );
  }, [salonesPorBloque, pisoFiltroActivo]);

  const conteoDisponibles = useMemo(
    () => salonesPorBloqueYPiso.filter(esSalonDisponibleReal).length,
    [salonesPorBloqueYPiso]
  );

  const conteoOcupados = useMemo(
    () => salonesPorBloqueYPiso.filter((s) => !esSalonDisponibleReal(s)).length,
    [salonesPorBloqueYPiso]
  );

  // 5. Resultado final filtrado por bloque + piso + estado real
  const salonesFiltrados = useMemo(() => {
    if (estadoFiltro === "DISPONIBLES") {
      return salonesPorBloqueYPiso.filter(esSalonDisponibleReal);
    }
    if (estadoFiltro === "OCUPADOS") {
      return salonesPorBloqueYPiso.filter((s) => !esSalonDisponibleReal(s));
    }
    return salonesPorBloqueYPiso;
  }, [salonesPorBloqueYPiso, estadoFiltro]);

  // Pisos para el <select> de "Nuevo salón" (dinámico según todos los salones)
  const pisosSelectNuevoSalon = useMemo(() => {
    const maxPiso = salones.reduce(
      (max, s) => Math.max(max, Number(s.piso) || 1),
      4
    );
    return Array.from({ length: maxPiso }, (_, i) => i + 1);
  }, [salones]);

  // Conjunto canónico de bloques existentes en memoria (tabla bloques + salones cargados)
  const bloquesExistentesSet = useMemo(() => {
    const set = new Set();
    for (const b of bloques) {
      const { sufijo, nombreCanonico } = normalizarIdentificadorBloque(b.nombre);
      if (sufijo) {
        set.add(sufijo);
        set.add(nombreCanonico);
      }
    }
    for (const s of salones) {
      const { sufijo, nombreCanonico } = normalizarIdentificadorBloque(s.bloque);
      if (sufijo) {
        set.add(sufijo);
        set.add(nombreCanonico);
      }
    }
    return set;
  }, [bloques, salones]);

  // Validación preventiva en vivo y vista previa dinámica del bloque a generar
  const analisisBloque = useMemo(() => {
    const { sufijo, nombreCanonico } = normalizarIdentificadorBloque(
      nuevoBloque.nombre_bloque
    );
    const numPisos = Math.min(10, Math.max(1, parseInt(nuevoBloque.num_pisos, 10) || 1));
    const salonesPorPiso = Math.min(
      20,
      Math.max(1, parseInt(nuevoBloque.salones_por_piso, 10) || 1)
    );
    const capacidad = Math.max(1, parseInt(nuevoBloque.capacidad_default, 10) || 30);

    if (!sufijo || !nombreCanonico) {
      return { valido: false, duplicado: false, sufijo: "", nombreCanonico: "", texto: "" };
    }

    const esDuplicado =
      bloquesExistentesSet.has(sufijo) || bloquesExistentesSet.has(nombreCanonico);

    if (esDuplicado) {
      return {
        valido: false,
        duplicado: true,
        sufijo,
        nombreCanonico,
        texto: `✕ El ${nombreCanonico} ya existe en el sistema. No se puede crear otro bloque con este identificador.`,
      };
    }

    const codigos = [];
    for (let piso = 1; piso <= numPisos; piso++) {
      for (let num = 1; num <= salonesPorPiso; num++) {
        codigos.push(`${piso}${String(num).padStart(2, "0")}${sufijo}`);
      }
    }

    const total = codigos.length;
    const muestra =
      total <= 6
        ? codigos.join(", ")
        : `${codigos.slice(0, 4).join(", ")} ... hasta ${codigos[total - 1]}`;

    return {
      valido: true,
      duplicado: false,
      sufijo,
      nombreCanonico,
      total,
      capacidad,
      texto: `Se crearán ${total} salones en ${nombreCanonico}: ${muestra} (Cap. ${capacidad})`,
    };
  }, [nuevoBloque, bloquesExistentesSet]);

  // CREAR SALÓN INDIVIDUAL
  const crear = useMutation({
    mutationFn: (datos) =>
      crearSalon({
        ...datos,
        piso: Number(datos.piso) || 1,
        capacidad: Number(datos.capacidad) || 30,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["salones"] });
      setMostrarForm(false);
      setForm(FORM_VACIO);
      setAviso({ tipo: "exito", texto: "Salón creado correctamente en estado Disponible." });
    },
    onError: (err) => {
      setAviso({
        tipo: "error",
        texto: err.response?.data?.error || "Error al crear el salón.",
      });
    },
  });

  // ELIMINAR SALÓN
  const eliminar = useMutation({
    mutationFn: eliminarSalon,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["salones"] });
    },
    onError: (err) => {
      setAviso({
        tipo: "error",
        texto: err.response?.data?.error || "No se pudo eliminar el salón.",
      });
    },
  });

  // CREAR BLOQUE + GENERAR SALONES MASIVAMENTE
  const generarBloqueMutation = useMutation({
    mutationFn: generarBloqueSalones,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["salones"] });
      queryClient.invalidateQueries({ queryKey: ["bloques"] });
      queryClient.invalidateQueries({ queryKey: ["salones-disponibles-carga"] });
      setMostrarBloque(false);
      setNuevoBloque(BLOQUE_VACIO);
      setBloqueFiltro("TODOS");
      setPisoFiltro("TODOS");
      setEstadoFiltro("TODOS");
      setAviso({
        tipo: "exito",
        texto: res.data?.mensaje || "Bloque y salones generados correctamente.",
      });
    },
    onError: (err) => {
      setAviso({
        tipo: "error",
        texto: err.response?.data?.error || "Error al generar el bloque y sus salones.",
      });
    },
  });

  function handleChange(e) {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  }

  function handleBloqueChange(e) {
    const { name, value } = e.target;
    setNuevoBloque((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  function handleGenerarBloque(e) {
    e.preventDefault();
    if (!analisisBloque.valido || analisisBloque.duplicado) return;
    setAviso(null);
    generarBloqueMutation.mutate({
      nombre_bloque: analisisBloque.nombreCanonico,
      num_pisos: Math.min(10, Math.max(1, parseInt(nuevoBloque.num_pisos, 10) || 4)),
      salones_por_piso: Math.min(20, Math.max(1, parseInt(nuevoBloque.salones_por_piso, 10) || 4)),
      capacidad_default: Math.max(1, parseInt(nuevoBloque.capacidad_default, 10) || 30),
    });
  }

  function limpiarFiltros() {
    setBloqueFiltro("TODOS");
    setPisoFiltro("TODOS");
    setEstadoFiltro("TODOS");
  }

  const hayFiltrosActivos =
    bloqueFiltro !== "TODOS" ||
    pisoFiltro !== "TODOS" ||
    estadoFiltro !== "TODOS";

  return (
    <div className="salones-container">
      {/* HEADER */}
      <div className="salones-header">
        <div>
          <h2 className="salones-title">Gestión de Salones</h2>
          <p className="salones-subtitle">
            Administración de bloques, pisos y disponibilidad en tiempo real
          </p>
        </div>

        <div className="acciones-header">
          <button
            type="button"
            className="btn-bloque"
            onClick={() => {
              setMostrarBloque(!mostrarBloque);
              setMostrarForm(false);
            }}
          >
            {mostrarBloque ? "Cancelar" : "+ Nuevo bloque"}
          </button>

          <button
            type="button"
            className="btn-nuevo"
            onClick={() => {
              setMostrarForm(!mostrarForm);
              setMostrarBloque(false);
            }}
          >
            {mostrarForm ? "Cancelar" : "+ Nuevo salón"}
          </button>
        </div>
      </div>

      {aviso && (
        <div className={`salones-aviso ${aviso.tipo}`} role="status">
          <span>{aviso.texto}</span>
          <button
            type="button"
            className="salones-aviso-cerrar"
            onClick={() => setAviso(null)}
            aria-label="Cerrar aviso"
          >
            ✕
          </button>
        </div>
      )}

      {/* BARRA DE FILTROS COMBINADOS */}
      <section className="filtros-panel" aria-label="Filtros de salones">
        {/* FILA 1: BLOQUE */}
        <div className="filtros-fila">
          <span className="filtros-etiqueta">Bloque</span>
          <div
            className="filtros-pills"
            role="group"
            aria-label="Filtrar por bloque"
          >
            <button
              type="button"
              aria-pressed={bloqueFiltro === "TODOS"}
              onClick={() => setBloqueFiltro("TODOS")}
              className={`filtro-pill bloque ${
                bloqueFiltro === "TODOS" ? "activo" : ""
              }`}
            >
              <span>Todos los bloques</span>
              <span className="filtro-pill-count">{salones.length}</span>
            </button>

            {bloquesConConteo.map((b) => (
              <button
                type="button"
                key={b.nombre}
                aria-pressed={bloqueFiltro === b.nombre}
                onClick={() => setBloqueFiltro(b.nombre)}
                className={`filtro-pill bloque ${
                  bloqueFiltro === b.nombre ? "activo" : ""
                }`}
              >
                <span>{b.nombre}</span>
                <span className="filtro-pill-count">{b.total}</span>
              </button>
            ))}
          </div>
        </div>

        {/* FILA 2: PISO (DEL BLOQUE SELECCIONADO) Y DISPONIBILIDAD */}
        <div className="filtros-fila-doble">
          <div className="filtros-grupo">
            <span className="filtros-etiqueta">
              {bloqueFiltro === "TODOS" ? "Piso" : `Pisos de ${bloqueFiltro}`}
            </span>
            <div
              className="filtros-pills"
              role="group"
              aria-label="Filtrar por piso"
            >
              <button
                type="button"
                aria-pressed={pisoFiltroActivo === "TODOS"}
                onClick={() => setPisoFiltro("TODOS")}
                className={`filtro-pill piso ${
                  pisoFiltroActivo === "TODOS" ? "activo" : ""
                }`}
              >
                Todos los pisos
              </button>

              {pisosDelBloque.map((piso) => {
                const valor = String(piso);
                return (
                  <button
                    type="button"
                    key={valor}
                    aria-pressed={pisoFiltroActivo === valor}
                    onClick={() => setPisoFiltro(valor)}
                    className={`filtro-pill piso ${
                      pisoFiltroActivo === valor ? "activo" : ""
                    }`}
                  >
                    Piso {piso}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="filtros-grupo filtros-grupo-estado">
            <span className="filtros-etiqueta">Disponibilidad</span>
            <div
              className="filtros-pills"
              role="group"
              aria-label="Filtrar por disponibilidad"
            >
              <button
                type="button"
                aria-pressed={estadoFiltro === "TODOS"}
                onClick={() => setEstadoFiltro("TODOS")}
                className={`filtro-pill estado-todos ${
                  estadoFiltro === "TODOS" ? "activo" : ""
                }`}
              >
                <span>Todos</span>
                <span className="filtro-pill-count">
                  {salonesPorBloqueYPiso.length}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={estadoFiltro === "DISPONIBLES"}
                onClick={() => setEstadoFiltro("DISPONIBLES")}
                className={`filtro-pill estado-disponible ${
                  estadoFiltro === "DISPONIBLES" ? "activo" : ""
                }`}
              >
                <span>✓ Disponibles</span>
                <span className="filtro-pill-count">{conteoDisponibles}</span>
              </button>

              <button
                type="button"
                aria-pressed={estadoFiltro === "OCUPADOS"}
                onClick={() => setEstadoFiltro("OCUPADOS")}
                className={`filtro-pill estado-ocupado-pill ${
                  estadoFiltro === "OCUPADOS" ? "activo" : ""
                }`}
              >
                <span>✕ Ocupados</span>
                <span className="filtro-pill-count">{conteoOcupados}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* CREAR BLOQUE + GENERACIÓN AUTOMÁTICA DE SALONES */}
      {mostrarBloque && (
        <form className="bloque-form" onSubmit={handleGenerarBloque}>
          <h3>Crear bloque</h3>

          <div className="form-grid">
            <div>
              <label htmlFor="bloque-nombre">Nombre / Identificador del bloque</label>
              <input
                id="bloque-nombre"
                name="nombre_bloque"
                type="text"
                placeholder="Ej. I o Bloque I"
                value={nuevoBloque.nombre_bloque}
                onChange={handleBloqueChange}
                required
              />
            </div>

            <div>
              <label htmlFor="bloque-pisos">Número de pisos (1–10)</label>
              <input
                id="bloque-pisos"
                name="num_pisos"
                type="number"
                min={1}
                max={10}
                value={nuevoBloque.num_pisos}
                onChange={handleBloqueChange}
                required
              />
            </div>

            <div>
              <label htmlFor="bloque-salones-piso">Salones por piso (1–20)</label>
              <input
                id="bloque-salones-piso"
                name="salones_por_piso"
                type="number"
                min={1}
                max={20}
                value={nuevoBloque.salones_por_piso}
                onChange={handleBloqueChange}
                required
              />
            </div>

            <div>
              <label htmlFor="bloque-capacidad">Capacidad por defecto</label>
              <input
                id="bloque-capacidad"
                name="capacidad_default"
                type="number"
                min={1}
                max={500}
                value={nuevoBloque.capacidad_default}
                onChange={handleBloqueChange}
                required
              />
            </div>
          </div>

          {analisisBloque.duplicado ? (
            <div className="bloque-duplicado-alerta" role="alert">
              {analisisBloque.texto}
            </div>
          ) : analisisBloque.valido ? (
            <div className="bloque-preview" role="status">
              <strong>Vista previa:</strong> {analisisBloque.texto}
            </div>
          ) : null}

          <div className="form-actions">
            <button
              type="submit"
              className="btn-crear"
              disabled={
                !analisisBloque.valido ||
                analisisBloque.duplicado ||
                generarBloqueMutation.isPending
              }
            >
              {generarBloqueMutation.isPending
                ? "Generando salones..."
                : "Crear bloque y generar salones"}
            </button>
          </div>
        </form>
      )}

      {/* FORM NUEVO SALÓN INDIVIDUAL */}
      {mostrarForm && (
        <div className="form-container">
          <h3>Nuevo salón</h3>
          <div className="form-grid">
            <div>
              <label htmlFor="salon-nombre">Nombre</label>
              <input
                id="salon-nombre"
                name="nombre"
                value={form.nombre}
                onChange={handleChange}
                placeholder="Ej. 101I"
              />
            </div>

            <div>
              <label htmlFor="salon-bloque">Bloque</label>
              <select
                id="salon-bloque"
                name="bloque"
                value={form.bloque}
                onChange={handleChange}
              >
                <option value="">Seleccione</option>
                {bloquesConConteo.map((b) => (
                  <option key={b.nombre} value={b.nombre}>
                    {b.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="salon-piso">Piso</label>
              <select
                id="salon-piso"
                name="piso"
                value={form.piso}
                onChange={handleChange}
              >
                {pisosSelectNuevoSalon.map((piso) => (
                  <option key={piso} value={piso}>
                    Piso {piso}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="salon-capacidad">Capacidad</label>
              <input
                id="salon-capacidad"
                type="number"
                min={1}
                name="capacidad"
                value={form.capacidad}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="btn-crear"
              disabled={crear.isPending}
              onClick={() => crear.mutate(form)}
            >
              {crear.isPending ? "Creando..." : "Crear salón"}
            </button>
          </div>
        </div>
      )}

      {/* GRID */}
      {isLoading ? (
        <p className="loading">Cargando...</p>
      ) : salonesFiltrados.length === 0 ? (
        <div className="salones-vacio">
          <p>No se encontraron salones con los filtros seleccionados.</p>
          {hayFiltrosActivos && (
            <button
              type="button"
              className="btn-limpiar-filtros"
              onClick={limpiarFiltros}
            >
              Mostrar todos los salones
            </button>
          )}
        </div>
      ) : (
        <div className="salones-grid">
          {salonesFiltrados.map((s) => {
            const asignaciones = Array.isArray(s.asignaciones) ? s.asignaciones : [];
            const totalClases = Number(s.total_clases_asignadas) || asignaciones.length;
            const disponibleReal = esSalonDisponibleReal(s);
            const tieneClases = totalClases > 0;

            return (
              <div
                key={s.id}
                className={`salon-card piso-${s.piso || 1} ${
                  disponibleReal ? "" : "salon-card-ocupado"
                }`}
              >
                <div className="salon-top">
                  <div>
                    <h3>{s.nombre}</h3>
                    <p>{normalizarBloqueNombre(s.bloque)}</p>
                  </div>

                  <span
                    className={`estado ${
                      disponibleReal ? "estado-libre" : "estado-ocupado"
                    }`}
                  >
                    {disponibleReal
                      ? "Disponible"
                      : tieneClases
                        ? `Ocupado · ${totalClases} ${totalClases === 1 ? "clase" : "clases"}`
                        : "Ocupado"}
                  </span>
                </div>

                <div className="salon-info">
                  <p>
                    <strong>Piso:</strong> {s.piso || 1}
                  </p>
                  <p>
                    <strong>Capacidad:</strong> {s.capacidad}
                  </p>
                </div>

                {!disponibleReal && asignaciones.length > 0 && (
                  <div className="salon-asignaciones">
                    <p className="salon-asignaciones-titulo">Clases asignadas</p>
                    <ul className="salon-asignaciones-lista">
                      {asignaciones.map((asig, idx) => {
                        const etiquetaMateria =
                          asig.materia_codigo || asig.materia_nombre || "Clase";
                        return (
                          <li
                            key={asig.horario_id || `${s.id}-${idx}`}
                            className="salon-asignacion-item"
                          >
                            <span className="salon-asignacion-linea">
                              <strong>{etiquetaMateria}</strong> ·{" "}
                              {formatearDiaBonito(asig.dia)}{" "}
                              {formatearHora12h(asig.hora_inicio)} -{" "}
                              {formatearHora12h(asig.hora_fin)}
                            </span>
                            {asig.materia_nombre && asig.materia_codigo && (
                              <span className="salon-asignacion-meta">
                                {asig.materia_nombre}
                                {asig.grupo ? ` · G${asig.grupo}` : ""}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <div className="salon-actions">
                  <button
                    type="button"
                    className="btn-eliminar"
                    disabled={tieneClases || eliminar.isPending}
                    title={
                      tieneClases
                        ? "No se puede eliminar un salón con horarios asignados"
                        : `Eliminar salón ${s.nombre}`
                    }
                    onClick={() => {
                      if (tieneClases) return;
                      if (confirm(`¿Eliminar ${s.nombre}?`)) {
                        eliminar.mutate(s.id);
                      }
                    }}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
