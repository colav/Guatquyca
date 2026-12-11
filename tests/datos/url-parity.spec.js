/*
 * F24 (D-068): the URL of the viewer and the one of the API are the same but for the host. For three views of each
 * theme, the query of the viewer goes as it is to quyca (`API_URL`) and the count must be the one the viewer shows.
 * The API is DATOS_API_URL, or the mock of this folder when DATOS_MOCK=1.
 */
import { test, expect } from "@playwright/test";

import catalog from "../../lib/catalog/catalogo_visor_v1.json";

const MOCK = !!process.env.DATOS_MOCK;
const API = process.env.DATOS_API_URL || (MOCK ? process.env.DATOS_MOCK_URL || "http://127.0.0.1:5099" : "http://127.0.0.1:8090");
const number = (text) => Number(text.replace(/\D/g, ""));

const ask = async (path, query) => {
  const response = await fetch(`${API}/datos/${path}?${query}`);
  return { status: response.status, body: response.ok ? await response.json() : null };
};

/** Values of a column (the ones with most rows) as quyca counts them; null when quyca does not offer them. */
async function topValues(theme, col) {
  const { status, body } = await ask(`${theme}/conteos`, `by=${col}`);
  if (status !== 200) return null;
  const groups = (body.facetas?.[col] ?? body)?.groups ?? [];
  return groups.filter((g) => g.value !== null && g.value !== "__null__").slice(0, 2).map((g) => String(g.value));
}

for (const theme of catalog.temas) {
  test(`URL parity: ${theme.id}`, async ({ page }) => {
    const views = [new URLSearchParams()];

    // A list with two values: one parameter per value.
    for (const column of theme.columnas.filter((c) => c.filtro === "lista" && c.facetas)) {
      const values = await topValues(theme.id, column.col);
      if (values?.length === 2) {
        views.push(new URLSearchParams(values.map((v) => [column.col, v])));
        break;
      }
    }

    // A range or a text filter, with the order and the columns.
    const query = new URLSearchParams();
    const range = theme.columnas.find((c) => c.filtro === "rango" && c.tipo === "entero" && c.facetas);
    if (range) {
      const values = (await topValues(theme.id, range.col)) ?? [];
      if (values.length) query.set(`${range.col}__gte`, [...values].sort((a, b) => a - b)[0]);
    }
    const sortable = theme.columnas.find((c) => c.ordenable);
    if (sortable) query.set("sort", `-${sortable.col}`);
    const shown = theme.columnas.filter((c) => c.visible && c.col !== theme.clave).slice(0, 3).map((c) => c.col);
    if (shown.length) query.set("fields", shown.join(","));
    views.push(query);

    for (const params of views) {
      const query = params.toString();
      const api = await ask(theme.id, `${query}${query ? "&" : ""}max=10`);
      if (api.status !== 200) {
        // Quyca does not take a filter that the local catalog still has: the viewer hides it, so it is not a view to compare.
        console.log(`[parity] ${theme.id}?${query} → quyca ${api.status}: not compared`);
        continue;
      }
      await page.goto(`/datos/${theme.id}${query ? `?${query}` : ""}`);
      await expect(page.getByTestId("total")).toBeVisible();
      expect(number(await page.getByTestId("total").innerText()), `${theme.id}?${query}`).toBe(api.body.meta.count);
      // The address bar keeps the form of the API: no `cols`, no comma lists.
      const search = new URL(page.url()).searchParams;
      expect(search.has("cols")).toBe(false);
      for (const [key] of params) if (!["sort", "fields"].includes(key) && !key.includes("__")) expect(search.getAll(key).length).toBe(params.getAll(key).length);
    }
  });
}

test("URL parity: the old addresses are read and written again in the form of the API", async ({ page }) => {
  const list = catalog.temas.find((t) => t.id === "productos").columnas.find((c) => c.col === "oa_status");
  expect(list).toBeTruthy();
  await page.goto("/datos/productos?oa_status=gold,green&cols=year_published");
  await expect(page.getByTestId("total")).toBeVisible();
  await expect.poll(() => new URL(page.url()).search).toBe("?oa_status=gold&oa_status=green&fields=year_published");
  // The same view the other way gives the same count.
  const first = number(await page.getByTestId("total").innerText());
  await page.goto("/datos/productos?oa_status=gold&oa_status=green&fields=year_published");
  await expect(page.getByTestId("total")).toBeVisible();
  expect(number(await page.getByTestId("total").innerText())).toBe(first);
});
