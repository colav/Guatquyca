/**
 * The catalog is the only source of the table viewer (D-022): themes, columns, filters, facets and
 * detail come from `catalogo_visor_v1.json`, and nothing outside it is asked, shown or filtered. No
 * theme has code of its own. Pure functions, no network.
 *
 * @module lib/catalog/catalog
 */

import catalog from "./catalogo_visor_v1.json";
import { splitValues } from "./values";

export const MAX_VALUES = 100; // contract 02 §3.2: values of one `IN`
export const CONTAINS_MIN = 3; // contract 02 §3.11
export const CONTAINS_MAX = 100;
export const FACETS_PER_CALL = 6; // contract 02 §2

/** @returns {Object[]} Themes of the local catalog. */
export function getThemes() {
  return catalog.temas;
}

/** @returns {Object|undefined} Theme of the catalog. */
export function getTheme(id) {
  return catalog.temas.find((theme) => theme.id === id);
}

/** @returns {{ proximamente: string[], procedencia: string, licencia: Object, documentacion: Object[] }} Texts of the section. */
export function getSectionInfo() {
  const { proximamente, procedencia, licencia, documentacion } = catalog;
  return { proximamente, procedencia, licencia, documentacion: documentacion ?? [] };
}

/** Tables of the detail that can be downloaded by themselves (`descargable`), with the filters of the theme. */
export function relatedTables(theme) {
  return theme.detalle.filter((section) => section.descargable).map(({ tabla, etiqueta }) => ({ tabla, etiqueta }));
}

/**
 * Removes from a theme what the catalog of quyca does not allow: asking for it would be an error.
 * Nothing is ever added to the local catalog.
 *
 * @param {Object} theme - Theme of the local catalog.
 * @param {Object} served - The same theme as `/datos/catalogo` gives it.
 * @returns {{ theme: Object, warnings: string[] }}
 */
export function pruneTheme(theme, served) {
  const warnings = [];
  const keep = (label, columns, others) => {
    const served = new Map((others ?? []).map((c) => [c.col, c]));
    return columns
      .filter((c) => {
        if (!served.has(c.col)) warnings.push(`${label}.${c.col} is not in the catalog of quyca: hidden.`);
        return served.has(c.col);
      })
      // The catalog of quyca is the source of truth for what a column allows: a facet or a filter that it
      // does not offer would be an error.
      .map((c) => {
        const other = served.get(c.col);
        const noFilter = other.filtro === "ninguno" && c.filtro !== "ninguno";
        const noFacets = !!c.facetas && !other.facetas;
        const noSort = !!c.ordenable && !other.ordenable;
        if (!noFilter && !noFacets && !noSort) return c;
        return { ...c, ...(noFilter && { filtro: "ninguno" }), ...(noFacets && { facetas: false }), ...(noSort && { ordenable: false }) };
      });
  };

  const detalle = theme.detalle.flatMap((section) => {
    const other = served.detalle?.find((d) => d.tabla === section.tabla);
    if (!other) {
      warnings.push(`${section.tabla} is not in the catalog of quyca: hidden.`);
      return [];
    }
    const pruned = { ...section, columnas: keep(section.tabla, section.columnas, other.columnas) };
    // Quyca decides what can be downloaded.
    pruned.descargable = !!(section.descargable && other.descargable);
    if (section.enlazar) {
      pruned.enlazar = {
        ...section.enlazar,
        columnas: keep(section.enlazar.tabla, section.enlazar.columnas, other.enlazar?.columnas),
      };
    }
    if (section.fuentes_permitidas) {
      // Quyca may allow fewer sources than the local catalog, never more.
      const others = other.fuentes_permitidas ?? section.fuentes_permitidas;
      pruned.fuentes_permitidas = section.fuentes_permitidas.filter((s) => others.includes(s));
    }
    return [pruned];
  });

  return { theme: { ...theme, columnas: keep(theme.tabla, theme.columnas, served.columnas), detalle }, warnings };
}

/**
 * Themes that can be used: those of the local catalog that quyca publishes. The ones it leaves out are
 * shown as «próximamente».
 *
 * @param {Object|null} served - Catalog of quyca; null when it could not be read.
 * @returns {{ themes: Object[], soon: string[], warnings: string[] }}
 */
export function publishedThemes(served) {
  if (!served) return { themes: catalog.temas, soon: catalog.proximamente, warnings: [] };
  const themes = [];
  const soon = [];
  const warnings = [];
  for (const theme of catalog.temas) {
    const other = served.temas?.find((t) => t.id === theme.id);
    if (!other) {
      soon.push(theme.etiqueta);
      continue;
    }
    const pruned = pruneTheme(theme, other);
    themes.push(pruned.theme);
    warnings.push(...pruned.warnings);
  }
  return { themes, soon: [...new Set([...soon, ...catalog.proximamente])], warnings };
}

/** Columns that can be shown: not the ones of a child table (`origen`) nor the one that is the title. */
export function listColumns(theme) {
  return theme.columnas.filter((c) => !c.origen && !(theme.titulo.de === "raiz" && c.col === theme.titulo.col));
}

/** Header of the title column. */
export function titleLabel(theme) {
  const own = theme.titulo.de === "raiz" ? theme.columnas : theme.enriquecer;
  return own?.find((c) => c.col === theme.titulo.col)?.etiqueta ?? "Título";
}

const VALID = {
  entero: (v) => /^\d{1,9}$/.test(v),
  decimal: (v) => /^\d{1,12}(\.\d+)?$/.test(v),
  fecha: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v),
  booleano: (v) => v === "true" || v === "false",
};

const first = (value) => [].concat(value ?? "")[0].trim();


/**
 * Values of a list filter: one parameter per value (as quyca reads them, D-068) or one with commas (the old form, the
 * links of the site).
 */
const listValues = (raw) => {
  const given = [].concat(raw ?? []);
  return given.length > 1 ? given.map((v) => v.trim()).filter(Boolean) : given.flatMap(splitValues);
};

/**
 * Filters of the URL that the catalog allows; anything else is ignored and never reaches quyca.
 * List filters travel in the URL as one parameter per value (D-068); the old form, one value with commas,
 * is read as well (`PaginationController` and `URLBuilder` write it).
 *
 * @param {Object} searchParams
 * @param {Object} theme
 * @returns {{ filtros: Object, invalid: string[] }} `filtros` uses the parameter names of quyca.
 */
export function parseFilters(searchParams, theme) {
  const filtros = {};
  const invalid = [];
  const add = (key, raw, column) => {
    if (!raw) return;
    if (VALID[column.tipo] && raw !== "__null__" && !VALID[column.tipo](raw)) invalid.push(`${column.etiqueta}: «${raw}»`);
    else filtros[key] = raw;
  };

  for (const column of theme.columnas) {
    const { col, etiqueta, filtro } = column;
    // D-053: quyca includes the dependencies by default, so only the opt out travels.
    if (column.incluir_dependencias && first(searchParams[`${col}__dependencias`]) === "false") filtros[`${col}__dependencias`] = "false";
    if (column.selector) {
      // Catalog 1.7: several values chosen by name, kept by ID; the variants of the selector write all here.
      const values = listValues(searchParams[col]);
      if (values.length > MAX_VALUES) invalid.push(`${etiqueta}: más de ${MAX_VALUES} valores`);
      else if (values.length) filtros[col] = values;
      continue;
    }
    if (filtro === "rango") {
      add(`${col}__gte`, first(searchParams[`${col}__gte`]), column);
      add(`${col}__lte`, first(searchParams[`${col}__lte`]), column);
    } else if (filtro === "igual") {
      const raw = first(searchParams[col]);
      add(col, col === "doi" ? raw.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "") : raw, column);
    } else if (filtro === "contiene") {
      const raw = first(searchParams[`${col}__contiene`]);
      if (!raw) continue;
      if (raw.length < CONTAINS_MIN || raw.length > CONTAINS_MAX) {
        invalid.push(`${etiqueta}: escribe entre ${CONTAINS_MIN} y ${CONTAINS_MAX} caracteres`);
      } else filtros[`${col}__contiene`] = raw;
    } else if (filtro === "lista") {
      const values = listValues(searchParams[col]);
      if (values.length > MAX_VALUES) invalid.push(`${etiqueta}: más de ${MAX_VALUES} valores`);
      else if (values.length) filtros[col] = values;
    }
  }
  return { filtros, invalid };
}

/**
 * Order of the URL (`sort=col` or `sort=-col`): only one column that the catalog marks `ordenable` (D-059);
 * anything else is ignored, so that quyca keeps the order of the theme.
 *
 * @param {string|string[]} raw
 * @param {Object} theme
 * @returns {string|undefined}
 */
export function parseSort(raw, theme) {
  const value = first(raw);
  const match = /^(-?)([A-Za-z0-9_]+)$/.exec(value);
  return match && theme.columnas.some((c) => c.col === match[2] && c.ordenable) ? value : undefined;
}

/** Filters whose values come from a facet of another theme (`opciones`), grouped by that theme. */
export function optionSources(theme) {
  const sources = {};
  for (const { col, opciones } of theme.columnas) {
    if (opciones) (sources[opciones.tema] ??= []).push({ col, from: opciones.col });
  }
  return Object.entries(sources).map(([tema, columns]) => ({ tema, columns }));
}

/**
 * Columns with facets, grouped as `/conteos` takes them: all in one call unless there are more than
 * `FACETS_PER_CALL`. quyca counts each column ignoring its own filter.
 *
 * @param {Object} theme
 * @returns {string[][]}
 */
export function facetBatches(theme) {
  const columns = theme.columnas.filter((c) => c.facetas && c.filtro !== "ninguno").map((c) => c.col);
  const batches = [];
  for (let i = 0; i < columns.length; i += FACETS_PER_CALL) batches.push(columns.slice(i, i + FACETS_PER_CALL));
  return batches;
}

/**
 * Columns of the table on screen: the ones of `cols` that can be shown, or the visible ones.
 *
 * @param {Object} theme
 * @param {string} [cols] - Comma separated column names.
 * @returns {Object[]} In the order of the catalog.
 */
export function selectedColumns(theme, cols) {
  const wanted = new Set([].concat(cols ?? []).flatMap((v) => v.split(",")));
  const columns = listColumns(theme);
  const chosen = columns.filter((c) => wanted.has(c.col));
  return chosen.length ? chosen : columns.filter((c) => c.visible);
}

/**
 * `fields` of a request: the key, which identifies each row, and the columns on screen. The title
 * always comes.
 *
 * @param {Object} theme
 * @param {Object[]} columns - Columns on screen.
 * @returns {string[]}
 */
export function requestedFields(theme, columns) {
  return [...new Set([theme.clave, ...columns.map((c) => c.col)])];
}

/**
 * The given fields of a row and nothing else, so that a column outside the catalog never reaches the
 * browser.
 *
 * @param {Object} row
 * @param {string[]} names
 * @returns {Object}
 */
export function pickFields(row, names) {
  return Object.fromEntries(names.filter((name) => name in row).map((name) => [name, row[name]]));
}

/**
 * Section of a detail with its rows: the columns of a linked table go first, and only the allowed
 * sources are kept (contract 02 §3.10).
 *
 * @param {Object} section - Section of `detalle` of a theme.
 * @param {Object[]} [rows] - Rows that quyca sent.
 * @returns {{ tabla: string, etiqueta: string, columns: Object[], rows: Object[], max: number|null }}
 */
export function detailSection({ tabla, etiqueta, columnas, enlazar, fuentes_permitidas, max_filas }, rows = []) {
  const columns = [...(enlazar?.columnas ?? []), ...columnas];
  const names = columns.map((c) => c.col);
  const allowed = fuentes_permitidas ? rows.filter((row) => fuentes_permitidas.includes(row.source)) : rows;
  const limited = max_filas ? allowed.slice(0, max_filas) : allowed;
  return { tabla, etiqueta, columns, rows: limited.map((row) => pickFields(row, names)), max: max_filas ?? null };
}
