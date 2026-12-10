/* Next */
import { headers } from "next/headers";

/* Components */
import ErrorNotice from "./ErrorNotice";
import FiltersForm from "./FiltersForm";

/* lib */
import { countBy, describeError, findSelectorOptions, getOptions, visitorIp } from "@/lib/apis/datos.api";
import { facetBatches, optionSources, parseFilters } from "@/lib/catalog/catalog";

/** Counts per value of the columns with `facetas`, and the values of the ones with `opciones`. */
async function getFacets(theme, filtros, visitor) {
  const options = optionSources(theme).map(async ({ tema, columns }) => {
    const values = await getOptions(tema, columns.map((c) => c.from));
    return Object.fromEntries(columns.map(({ col, from }) => [col, values[from]]));
  });
  // A batch that fails is asked again column by column: one column without counts must not hide the others.
  const batch = async (by) => {
    try {
      return await countBy(theme.id, by, filtros, { visitor });
    } catch (error) {
      if (by.length === 1 || error.type === "red" || error.type === "limite") throw error;
      const each = await Promise.allSettled(by.map((col) => countBy(theme.id, [col], filtros, { visitor })));
      const done = each.filter((r) => r.status === "fulfilled").map((r) => r.value);
      if (!done.length) throw error;
      return Object.assign({}, ...done);
    }
  };
  const results = await Promise.allSettled([...facetBatches(theme).map(batch), ...options]);
  const facets = {};
  let error = null;
  for (const result of results) {
    if (result.status === "fulfilled") Object.assign(facets, result.value);
    else error = describeError(result.reason);
  }
  return { facets, error };
}

/**
 * Names of the IDs that the URL has in the selectors. `/sugerir?ids=` tells the variant of each ID (B28), so it
 * goes to its own list; one with no variant goes to the first. What cannot be found stays out and the form shows its ID.
 */
async function getSelected(theme, filtros, visitor) {
  const selected = {};
  await Promise.all(
    theme.columnas
      .filter((c) => c.selector && filtros[c.col]?.length)
      .map(async (c) => {
        const found = await findSelectorOptions(c.selector, { ids: filtros[c.col], visitor }).catch(() => []);
        selected[c.col] = Object.fromEntries(found.map(({ value, name, variant }) => [value, { name, variant: variant ?? 0 }]));
      }),
  );
  return selected;
}

/** `URLBuilder` writes one value per parameter, so repeated ones are joined with commas. */
export function toUrlParams(searchParams) {
  return Object.fromEntries(Object.entries(searchParams).map(([k, v]) => [k, [].concat(v).join(",")]));
}

/**
 * Filters is the server component that asks the counts and shows the form of the theme.
 *
 * @param {Object} theme
 * @param {Object} searchParams
 * @returns {Promise<JSX.Element>}
 */
export default async function Filters({ theme, searchParams }) {
  const { filtros } = parseFilters(searchParams, theme);
  const visitor = visitorIp(headers());
  const [{ facets, error }, selected] = await Promise.all([getFacets(theme, filtros, visitor), getSelected(theme, filtros, visitor)]);

  return (
    <>
      <FiltersForm
        columns={theme.columnas.filter((c) => c.filtro !== "ninguno")}
        facets={facets}
        filtros={filtros}
        selected={selected}
        urlParams={toUrlParams(searchParams)}
      />
      {error && <ErrorNotice error={error} context="No se pudieron cargar los conteos de los filtros." />}
    </>
  );
}
