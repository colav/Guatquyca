/**
 * Selectors with search (catalog 1.7, contract 02 rules 23 and 27): a column of ID with `selector` is filtered by
 * ID, but the visitor looks for the value by its name in another theme (`/sugerir`). Pure functions, with no import of
 * the catalog, so that the browser can use them too.
 *
 * @module lib/catalog/selector
 */

export const SEARCH_MIN = 3; // contract 02 §3.11, same as «contiene»
export const SEARCH_MAX = 100;
export const IDS_MAX = 100; // values of one filter

/** Variants of a selector; without `variantes` there is one, with no restriction. */
export const variantsOf = (selector) => (selector.variantes?.length ? selector.variantes : [{}]);

/**
 * Index of a variant as `/sugerir` numbers them: those of the first selector of the catalog that points to the
 * same theme (in Affiliations: 0 institutions, 1 faculties, 2 departments, 3 groups). The selector of a column
 * may have fewer, such as the one of the groups of Events, which is the 3.
 *
 * @param {Object[]} themes - Themes of the catalog.
 * @param {Object} selector - `selector` of the column.
 * @param {number} index - Index of the variant in that selector.
 * @returns {number|undefined} `undefined` when that selector has no variants: `/sugerir` rejects a `variante` then.
 */
export function suggestVariant(themes, selector, index) {
  const first = themes.flatMap((t) => t.columnas).find((c) => c.selector?.tema === selector.tema)?.selector;
  if (!first?.variantes?.length) return undefined;
  const chosen = variantsOf(selector)[index];
  const same = (a, b) => JSON.stringify([a.filtros ?? null, a.filtros_no ?? null]) === JSON.stringify([b.filtros ?? null, b.filtros_no ?? null]);
  const found = first ? variantsOf(first).findIndex((v) => chosen && same(v, chosen)) : -1;
  return found >= 0 ? found : index;
}

const COUNTS = new Set(["products_count"]);

/**
 * An option of the list: the ID is what the filter keeps, the label is what `mostrar` says, such as
 * «Universidad de Antioquia · 140.310 productos», and `name` is what the chosen value shows.
 *
 * @param {Object} selector
 * @param {Object} row - Row of the other theme.
 * @returns {{ value: string, label: string, name: string }}
 */
export function selectorOption(selector, row) {
  const parts = selector.mostrar
    .map((col) => {
      const value = row[col];
      if (value === null || value === undefined || value === "") return null;
      return COUNTS.has(col) && typeof value === "number" ? `${value.toLocaleString("es-CO")} productos` : String(value);
    })
    .filter(Boolean);
  const value = String(row[selector.valor]);
  let name = row[selector.mostrar[0]] ? String(row[selector.mostrar[0]]) : value;
  // D-056: the institution a faculty, department or group belongs to tells it from another of the same name.
  const root = row.pertenece_a ? String(row.pertenece_a) : "";
  if (root && root !== name && selector.mostrar.includes("pertenece_a")) name = `${name} (${root})`;
  // B28: `/sugerir?ids=` tells the variant of each ID; a search does not.
  const variant = Number.isInteger(row.variante) ? row.variante : undefined;
  return { value, label: parts.join(" · ") || value, name, variant };
}
