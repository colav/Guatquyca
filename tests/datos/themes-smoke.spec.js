/*
 * F4: smoke tests of every theme against a running server. The data comes from the quyca that the
 * server has in API_URL; with the mock of this folder set DATOS_MOCK=1 to also check what needs known
 * data. It saves the screenshots in DATOS_SCREENSHOTS when that folder is given, and prints the time
 * each view takes.
 */
import { test, expect } from "@playwright/test";
import fs from "fs";
import path from "path";

import catalog from "../../lib/catalog/catalogo_visor_v1.json";

const SHOTS = process.env.DATOS_SCREENSHOTS;
const MOCK = !!process.env.DATOS_MOCK;
const MOCK_URL = process.env.DATOS_MOCK_URL || "http://127.0.0.1:5099";

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), animations: "disabled" });
}

const rowsOf = (page) => page.locator("#list .ant-table-tbody tr.ant-table-row");
const number = (text) => Number(text.replace(/\D/g, ""));
const total = async (page) => number(await page.getByTestId("total").innerText());

async function open(page, url, label) {
  const start = Date.now();
  await page.goto(url);
  await expect(page.getByTestId("total")).toBeVisible();
  if (label) console.log(`[time] ${label}: ${Date.now() - start} ms`);
}

/** Chooses the first option of a filter. */
async function pickOption(page, label) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  const option = page.locator(".ant-select-dropdown:visible .ant-select-item-option").first();
  await option.click();
  await page.keyboard.press("Escape");
}

test("entrance: one card per theme, nothing coming soon and the cut-off date", async ({ page }) => {
  await page.goto("/datos");
  await expect(page.getByRole("heading", { name: "Datos abiertos de ImpactU" })).toBeVisible();
  for (const theme of catalog.temas) await expect(page.getByTestId(`theme-${theme.id}`)).toBeVisible();
  await expect(page.getByText("Próximamente")).toHaveCount(0);
  await expect(page.getByTestId("data-version")).toContainText("Datos al ");
  await shot(page, "00-entrada");
});

for (const theme of catalog.temas) {
  test(`${theme.id}: table, pages, columns, facets, detail and CSV`, async ({ page, baseURL }) => {
    const outside = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/datos") && url.origin !== new URL(baseURL).origin) outside.push(url.href);
    });

    await open(page, `/datos/${theme.id}`, `${theme.id} first page`);
    const rows = rowsOf(page);
    await expect(rows).toHaveCount(10);
    const all = await total(page);
    await shot(page, `${theme.id}-1-tabla`);

    // Pages.
    const firstId = await rows.first().getAttribute("data-row-key");
    await page.locator(".ant-pagination-item-2").click();
    await expect(page).toHaveURL(/page=2/);
    await expect(rows.first()).not.toHaveAttribute("data-row-key", firstId);

    // The columns of a child table are never offered; the others can be added.
    const hidden = theme.columnas.find((c) => !c.visible && !c.origen && c.col !== theme.clave);
    if (hidden) {
      await page.getByRole("button", { name: "Columnas" }).click();
      for (const child of theme.columnas.filter((c) => c.origen)) {
        await expect(page.getByRole("checkbox", { name: child.etiqueta, exact: true })).toHaveCount(0);
      }
      // The box is ticked when the server answers with the new columns, so `check()` would fail.
      await page.getByRole("checkbox", { name: hidden.etiqueta, exact: true }).click();
      await expect(page.getByRole("columnheader", { name: hidden.etiqueta })).toBeVisible();
      await page.keyboard.press("Escape");
    }

    // One facet: the total goes down and another value can still be chosen.
    const facet = theme.columnas.find((c) => c.facetas && c.filtro === "lista");
    if (facet) {
      await open(page, `/datos/${theme.id}`);
      await pickOption(page, facet.etiqueta);
      await page.getByRole("button", { name: "Aplicar filtros" }).click();
      await expect(page).toHaveURL(new RegExp(`${facet.col}=`));
      await expect(page.getByTestId("total")).toBeVisible();
      await expect.poll(() => total(page)).toBeLessThanOrEqual(all);
      await page.getByRole("combobox", { name: facet.etiqueta, exact: true }).click();
      await expect
        .poll(() => page.locator(".ant-select-dropdown:visible .ant-select-item-option").count())
        .toBeGreaterThan(1);
      await page.keyboard.press("Escape");
      await shot(page, `${theme.id}-2-faceta`);
    }

    // Detail, opened from the title.
    await open(page, `/datos/${theme.id}`);
    const start = Date.now();
    await rows.first().getByRole("button").first().click();
    await expect(page.getByTestId("detail-main")).toBeVisible();
    for (const section of theme.detalle) await expect(page.getByTestId(`detail-${section.tabla}`)).toBeVisible();
    console.log(`[time] ${theme.id} detail: ${Date.now() - start} ms`);
    if (MOCK) await expect(page.getByText("fuente-no-permitida")).toHaveCount(0);
    await shot(page, `${theme.id}-3-detalle`);
    await page.locator(".ant-drawer-close").click();

    // CSV: over the maximum it is explained, a large one asks to confirm, a small one downloads.
    // F29: with every column the file of a large table passes the bytes allowed even when its rows fit.
    const visible = theme.columnas.filter((c) => c.visible && !c.origen).map((c) => c.col).join(",");
    const estimated = await (await page.request.get(`/datos/${theme.id}/csv/estimar?fields=${theme.clave},${visible}`)).json();
    const button = page.getByRole("button", { name: "Descargar CSV" });
    if (estimated.total > estimated.max || estimated.bytes_estimados > estimated.max_bytes) {
      await button.click();
      await expect(page.getByTestId("csv-limit")).toContainText("el máximo por descarga es");
      if (estimated.total > estimated.max) {
        const response = await page.request.get(`/datos/${theme.id}/csv`);
        expect(response.status()).toBe(400);
        expect((await response.json()).error.total).toBeGreaterThan(estimated.max);
      }
    } else if (estimated.grande) {
      await button.click();
      await expect(page.getByTestId("csv-confirm")).toContainText(/unos [\d.]+ MB; puede tardar/);
      await shot(page, `${theme.id}-4-aviso-descarga`);
      await page.getByRole("button", { name: "Cancelar" }).click();
      await expect(page.getByTestId("csv-confirm")).toHaveCount(0);
    } else {
      const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
      expect(download.suggestedFilename()).toMatch(new RegExp(`^impactu_${theme.id}_.*\\.csv$`));
      const header = fs.readFileSync(await download.path(), "utf8").split("\n")[0].replace(/["\r\uFEFF]/g, "");
      expect(header.split(",")).toContain(theme.clave);
      expect(header.split(",")).toContain("title");
      for (const child of theme.columnas.filter((c) => c.origen)) expect(header.split(",")).not.toContain(child.col);
    }
    expect(outside).toEqual([]);
  });
}

test("«contiene» waits, needs 3 letters and keeps the focus", async ({ page }) => {
  await open(page, "/datos/personas");
  const input = page.getByRole("textbox", { name: "Nombre" });
  const all = await total(page);

  await input.pressSequentially("an", { delay: 50 });
  await page.waitForTimeout(900);
  expect(page.url()).not.toContain("__contiene");

  await input.pressSequentially("tio", { delay: 120 });
  await expect(page).toHaveURL(/full_name__contiene=antio/);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("antio");
  await expect.poll(() => total(page)).toBeLessThan(all);
  await shot(page, "contiene");

  // Emptying it removes the filter.
  await input.fill("");
  await expect(page).not.toHaveURL(/__contiene/);
});

test("columns menu: select all and remove all", async ({ page }) => {
  const theme = catalog.temas.find((t) => t.id === "productos");
  const listed = theme.columnas.filter((c) => !c.origen && c.col !== "title");
  const headers = page.locator("#list .ant-table-thead th:not(.ant-table-selection-column)");
  const checked = page.getByRole("checkbox", { checked: true });
  // F21: the menu stays open when the page brings the new columns; it is opened only if it is not.
  const menu = async () => {
    if (!(await page.getByRole("button", { name: "Seleccionar todas" }).isVisible())) await page.getByRole("button", { name: "Columnas" }).click();
    await expect(page.getByRole("button", { name: "Seleccionar todas" })).toBeVisible();
  };
  await open(page, "/datos/productos");
  await menu();

  await page.getByRole("button", { name: "Seleccionar todas" }).click();
  await expect(page).toHaveURL(/fields=/);
  await expect(headers).toHaveCount(listed.length + 1); // and the title
  await expect(page.getByTestId("data-error-validacion")).toHaveCount(0);
  await expect(rowsOf(page)).toHaveCount(10);
  await menu();
  await expect(checked).toHaveCount(listed.length);
  await shot(page, "columnas-todas");

  await page.getByRole("button", { name: "Quitar todas" }).click();
  await expect(headers).toHaveCount(2); // the title and the key
  await expect(rowsOf(page)).toHaveCount(10);
  await menu();
  await expect(checked).toHaveCount(1);
  await shot(page, "columnas-ninguna");

  await menu();
  await page.getByRole("button", { name: "Seleccionar todas" }).click();
  await expect(headers).toHaveCount(listed.length + 1);
});

test("a theme that does not exist answers 404; the home and the themes go on (F21)", async ({ page }) => {
  expect((await page.goto("/datos/tema-inexistente"))?.status()).toBe(404);
  expect((await page.goto("/datos/tema-inexistente/csv/estimar"))?.status()).toBe(404);
  expect((await page.goto("/datos"))?.status()).toBe(200);
  expect((await page.goto("/datos/productos"))?.status()).toBe(200);
});

test("a filter of a child table and a range filter", async ({ page }) => {
  await open(page, "/datos/afiliaciones");
  const all = await total(page);
  await pickOption(page, "Tipo");
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/type=/);
  await expect.poll(() => total(page)).toBeLessThan(all);
  await expect(page.getByRole("columnheader", { name: "Tipo", exact: true })).toHaveCount(0);

  await open(page, "/datos/productos?year_published__gte=2024&year_published__lte=2024");
  for (const row of await rowsOf(page).all()) await expect(row).toContainText("2024");
});

test("places: search without accents, a value with a comma stays whole, list and CSV", async ({ page }) => {
  const label = catalog.temas.find((t) => t.id === "productos").columnas.find((c) => c.col === "state").etiqueta;
  await open(page, "/datos/productos");
  const all = await total(page);
  const select = page.getByRole("combobox", { name: label, exact: true });
  await select.click();
  await select.fill("bogota");
  await expect(page.locator(".ant-select-dropdown:visible .ant-select-item-option").first()).toHaveText("Bogotá, D.C.");
  await select.press("Enter");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/state=/);
  expect(new URL(page.url()).searchParams.get("state")).toBe("Bogotá\\, D.C.");
  await expect.poll(() => total(page)).toBeLessThan(all);
  await page.reload();
  await expect(page.locator(".ant-select-multiple .ant-select-selection-item")).toHaveText(["Bogotá, D.C."]);
  console.log(`[count] productos in Bogotá: ${await total(page)}`);
  await shot(page, "lugar-bogota");

  // What is not in the list can still be used.
  await select.click();
  await select.fill("lugar inexistente");
  await expect(page.locator(".ant-select-dropdown:visible .ant-select-item-option")).toHaveText(["Usar «lugar inexistente»"]);
  await page.keyboard.press("Escape");

  if (MOCK) {
    const asked = await (await fetch(`${MOCK_URL}/__log`)).json();
    const list = asked.filter((r) => r.path === "/datos/productos" && r.query.includes("state=")).at(-1);
    expect(new URLSearchParams(list.query).getAll("state")).toEqual(["Bogotá, D.C."]);
    await page.request.get(`/datos/productos/csv?year_published__gte=2024&state=${encodeURIComponent("Bogotá\\, D.C.")}`);
    const csv = (await (await fetch(`${MOCK_URL}/__log`)).json()).filter((r) => r.path === "/datos/productos/csv").at(-1);
    expect(new URLSearchParams(csv.query).getAll("state")).toEqual(["Bogotá, D.C."]);
    for (const r of asked.filter((r) => r.path === "/datos/afiliaciones/conteos" && r.query.includes("country_code=CO"))) {
      expect(r.forwardedFor).toBeNull();
    }
  }
});

test("dependencies switch: on by default, off goes to the list, the facets, the estimate and the CSV (D-053)", async ({ page }) => {
  test.skip(!MOCK, "It needs the mock: the real counts are checked apart.");
  const id = "afi-3"; // the mock gives it as the first value of some rows and as the second of others
  await open(page, `/datos/productos?affiliation_id=${id}`);
  const withDeps = await total(page);
  const toggle = page.getByTestId("affiliation_id-dependencias");
  await expect(toggle).toBeChecked();
  await expect(page.getByText("Incluir grupos, facultades y departamentos")).toBeVisible();
  await shot(page, "dependencias-activado");

  await toggle.click();
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/affiliation_id__dependencias=false/);
  await expect.poll(() => total(page)).toBeLessThan(withDeps);
  await expect(page.getByTestId("affiliation_id-dependencias")).not.toBeChecked();
  await shot(page, "dependencias-desactivado");

  // The same view downloads with the same switch.
  const estimate = page.waitForRequest((r) => r.url().includes("/csv/estimar") && r.url().includes("affiliation_id__dependencias=false"));
  const file = page.waitForRequest((r) => /\/csv\?/.test(r.url()) && r.url().includes("affiliation_id__dependencias=false"));
  await page.getByRole("button", { name: /Descargar CSV/ }).click();
  await estimate;
  await file;
});

test("selectors: search by name from 3 letters, the URL keeps the ID, the name is shown again on load (D-054)", async ({ page }) => {
  test.skip(!MOCK, "It needs the mock: the real names are tried apart.");
  const calls = [];
  page.on("request", (r) => r.url().includes("/selector?") && calls.push(r.url()));
  await open(page, "/datos/productos");
  // The fields that asked for an ID by hand are gone.
  await expect(page.getByRole("textbox", { name: /\(ID\)/ })).toHaveCount(0);

  const faculties = page.getByRole("combobox", { name: "Institución, facultad, departamento o grupo: Facultades (unidades académicas)" });
  await faculties.click(); // the field is editable once it has the focus
  await faculties.fill("In");
  await expect(page.getByText("Escribe al menos 3 letras")).toBeVisible();
  await page.waitForTimeout(700);
  expect(calls).toHaveLength(0); // nothing below three letters
  await faculties.fill("Instituciones 1");
  const option = page.locator(".ant-select-dropdown:visible .ant-select-item-option").first();
  await expect(option).toContainText(/productos/);
  await expect(option).toContainText("[mock] Universidad Mock"); // the institution it belongs to (D-056)
  const label = `${(await option.innerText()).split(" · ")[0]} ([mock] Universidad Mock)`;
  await shot(page, "selector-opciones");
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.length).toBeLessThan(3); // waits for the typing to stop
  expect(calls.at(-1)).toContain("variante=1");
  await option.click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/affiliation_id=afi-\d+/);
  await expect.poll(() => total(page)).toBeLessThan(12500);

  // Loading the URL again: the ID in the URL, the name in the field.
  await page.reload();
  await expect(page.getByTestId("affiliation_id-selector").getByText(label, { exact: true })).toBeVisible();
  await shot(page, "selector-nombre");
});

test("selectors: 250 ms, the same word is not asked twice, 429 waits and tries once, a server error is said (F19)", async ({ page, request }) => {
  test.skip(!MOCK, "It needs the mock: it asks what reached /sugerir.");
  const asked = async () => (await (await request.get(`${MOCK_URL}/datos/_sugerencias`)).json()).log;
  await open(page, "/datos/productos");
  const topic = page.getByRole("combobox", { name: /Tópico principal/ });
  await topic.click();

  // Writing fast asks once: the first letters are not asked.
  await topic.pressSequentially("Tópicos", { delay: 40 });
  await expect(page.locator(".ant-select-dropdown:visible .ant-select-item-option").first()).toBeVisible();
  const first = (await asked()).filter((q) => q.startsWith("Tóp"));
  expect(first).toEqual(["Tópicos"]);

  // The same word again, even with other capitals, comes from the memory of the browser.
  await topic.fill("");
  await topic.fill("tópicos");
  await expect(page.locator(".ant-select-dropdown:visible .ant-select-item-option").first()).toBeVisible();
  expect((await asked()).filter((q) => q.toLowerCase() === "tópicos")).toHaveLength(1);

  // 429: «Espera un momento…», one more try after Retry-After and no error.
  await topic.fill("mock-429");
  await expect(page.getByTestId("selector-busy")).toContainText("Espera un momento");
  await expect(page.getByText("Sin resultados")).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("No se pudo buscar")).toHaveCount(0);
  expect((await asked()).filter((q) => q === "mock-429")).toHaveLength(2);

  // Only a failure of the server is said.
  await topic.fill("mock-500");
  await expect(page.getByText("No se pudo buscar. Intenta de nuevo.")).toBeVisible();
  await shot(page, "selector-error-servidor");
});

test("catalog 1.10: product type with its facets, every ID in its own list, the message of quyca when it rejects a search (F20, D-061)", async ({ page }) => {
  test.skip(!MOCK, "It needs the mock: the real data is tried apart.");
  await open(page, "/datos/productos");
  // «Tipo de producto» is a filter with facets and the last option is the empty value; «Es tesis» is not a filter.
  await expect(page.getByText("Tipo de producto", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Es tesis", { exact: true })).toHaveCount(0);

  // The ID of a faculty goes to the list of faculties, not to the first one (variant of /sugerir?ids=).
  await open(page, "/datos/productos?affiliation_id=afi-2");
  const lists = page.getByTestId("affiliation_id-selector");
  await expect(lists.nth(1).locator(".ant-select-selection-item")).toHaveCount(1);
  await expect(lists.nth(0).locator(".ant-select-selection-item")).toHaveCount(0);
  await shot(page, "id-en-su-casilla");

  // A search that quyca rejects says why under the search, not «Sin resultados».
  const topic = page.getByRole("combobox", { name: /Tópico principal/ });
  await topic.click();
  await topic.fill("mock-400");
  await expect(page.getByTestId("selector-rejected")).toContainText("no se pueden buscar");
  await expect(page.getByText("Sin resultados")).toHaveCount(0);
  await shot(page, "selector-rechazado");
});

test("order by header: ascending, descending, back to the order of the theme; the URL, the pages, the filters and the CSV keep it (D-059)", async ({ page }) => {
  test.skip(!MOCK, "It needs the mock: the real order is tried apart.");
  await open(page, "/datos/productos?fields=year_published,author_count");
  const year = page.getByRole("columnheader", { name: /Año de publicación/ });
  await expect(page.getByRole("columnheader", { name: "Número de autores" })).toBeVisible();
  // A column that the catalog does not mark ordenable has no control.
  await expect(page.getByRole("columnheader", { name: "Título" }).locator(".ant-table-column-sorters")).toHaveCount(0);
  await year.click();
  await expect(page).toHaveURL(/sort=year_published(&|$)/);
  await expect(rowsOf(page).first()).toContainText("2019");
  await year.click();
  await expect(page).toHaveURL(/sort=-year_published/);
  await expect(rowsOf(page).first()).toContainText("2026");
  await shot(page, "orden-descendente");

  // Pages and filters keep it, and go back to the first page.
  await page.getByRole("listitem", { name: "2" }).click().catch(() => page.locator(".ant-pagination-item-2").click());
  await expect(page).toHaveURL(/sort=-year_published/);
  await expect(page).toHaveURL(/page=2/);
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/sort=-year_published/);

  // The CSV asks quyca with the same order.
  const estimate = page.waitForRequest((r) => r.url().includes("/csv/estimar") && r.url().includes("sort=-year_published"));
  await page.getByRole("button", { name: /Descargar CSV/ }).click();
  await estimate;

  // The third click removes it: the order of the theme.
  await year.click();
  await expect(page).not.toHaveURL(/sort=/);
  // An order that the catalog does not allow is ignored, not an error.
  await open(page, "/datos/productos?sort=-abstract");
  await expect(page.getByTestId("data-error-validacion")).toHaveCount(0);
});

test("values with label and the empty value: Acceso abierto in Spanish, «Sin información» filters (D-057, D-058)", async ({ page }) => {
  test.skip(!MOCK, "It needs the mock: the real counts are checked apart.");
  await open(page, "/datos/productos");
  const all = await total(page);
  const box = page.getByRole("combobox", { name: "Acceso abierto", exact: true });
  await box.click();
  const options = page.locator(".ant-select-dropdown:visible .ant-select-item-option");
  // The list fills while the dropdown opens: wait for the last option, the empty one.
  await expect(options.filter({ hasText: "Sin información" })).toHaveCount(1);
  await expect.poll(async () => (await options.allInnerTexts()).length).toBeGreaterThanOrEqual(6);
  await page.waitForTimeout(300); // the animation of the dropdown
  const texts = await options.allInnerTexts();
  expect(texts.some((t) => /^Dorado \(/.test(t))).toBe(true);
  expect(texts.some((t) => /^gold/.test(t))).toBe(false); // the code of the base is not shown
  expect(texts.at(-1)).toMatch(/^Sin información \(/);
  // The options add up to the whole.
  const sum = texts.reduce((n, t) => n + number(t.match(/\(([\d.]+)\)$/)[1]), 0);
  expect(sum).toBe(all);
  await options.last().click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/oa_status=__null__/);
  await expect.poll(() => total(page)).toBe(number(texts.at(-1).match(/\(([\d.]+)\)$/)[1]));

  // The table shows the label and not the code.
  await open(page, "/datos/productos?fields=oa_status&oa_status=gold");
  await expect(rowsOf(page).first()).toContainText("Dorado");
  await shot(page, "valores-etiquetas");
  // The ID of the record is not a filter any more.
  await open(page, "/datos/productos");
  await expect(page.getByText("ID ImpactU", { exact: true })).toHaveCount(0);
});

test("a large download: confirm, the whole file arrives, and a second one at the same time waits", async ({ page }) => {
  test.skip(!MOCK, "With real data it is tried apart: it moves a large file.");
  await open(page, "/datos/personas");
  const all = await total(page);
  const confirm = async () => {
    await page.getByRole("button", { name: "Descargar CSV" }).click();
    await page.getByRole("button", { name: "Confirmar descarga" }).click();
  };
  const first = page.waitForEvent("download");
  await confirm();
  await expect(page.getByTestId("csv-started")).toBeVisible();
  const download = await first;

  await confirm();
  await expect(page.getByTestId("data-error-limite")).toContainText("Hay otras descargas en curso; intenta en 60 segundos.");
  await shot(page, "descarga-en-espera");
  // The viewer goes on working, and the download survives the change of view.
  await page.getByRole("tab", { name: "Tópicos" }).or(page.getByRole("link", { name: "Tópicos" })).first().click();
  await expect(page).toHaveURL(/\/datos\/topicos/);

  const lines = fs.readFileSync(await download.path(), "utf8").trim().split("\n");
  expect(lines).toHaveLength(all + 1);
  await expect(page.locator("iframe")).toHaveCount(1); // the one of the file; the rejected one is removed
});

test("home: license, documentation and data dictionary", async ({ page }) => {
  const license = catalog.licencia;
  await page.goto("/datos");
  await expect(page.getByTestId("license")).toContainText("Datos abiertos bajo licencia CC BY 4.0");
  await expect(page.getByTestId("license")).toContainText("Cítalos como: Datos de ImpactU, CoLaV – Universidad de Antioquia");
  await expect(page.getByTestId("license")).toContainText(license.aviso_sensibles);
  await expect(page.getByTestId("license")).toContainText(/versión de los datos \d{4}-\d{2}-\d{2}\. ImpactU no publica/);
  await expect(page.getByTestId("license").getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute("href", license.url);

  // The documents of the catalog open in another tab. Nothing is said of the complete downloads while there are none.
  const links = page.getByTestId("docs").getByRole("link");
  await expect(links).toHaveCount(catalog.documentacion.length);
  for (const [i, doc] of catalog.documentacion.entries()) {
    await expect(links.nth(i)).toHaveText(doc.titulo);
    await expect(links.nth(i)).toHaveAttribute("href", doc.url);
    await expect(links.nth(i)).toHaveAttribute("target", "_blank");
    await expect(links.nth(i)).toHaveAttribute("rel", /noopener/);
  }
  await expect(page.getByText(/descargas completas/i)).toHaveCount(0);
  await shot(page, "inicio-documentacion");

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("dictionary").click()]);
  expect(download.suggestedFilename()).toMatch(/^impactu_diccionario_\d{4}-\d{2}-\d{2}\.csv$/);
  const bytes = fs.readFileSync(await download.path());
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM, so that Excel reads the accents
  const lines = bytes.toString("utf8").slice(1).split("\r\n");
  expect(lines[0]).toContain("# Licencia CC BY 4.0");
  expect(lines[0]).toContain("Cítalos como: Datos de ImpactU");
  expect(lines[1]).toContain("Cómo relacionar los archivos");
  expect(lines[2]).toBe("archivo,columna,etiqueta,tipo,descripcion,relacion");
  expect(lines).toContain("work_authors,work_id,ID del registro de Productos,id,,productos.work_id");
  expect(lines.some((l) => l.startsWith("productos,work_id,"))).toBe(true);
  expect(lines.some((l) => l.startsWith("topicos,topic_id,"))).toBe(true);
});

test("every theme ends with the license", async ({ page }) => {
  await open(page, "/datos/topicos");
  await expect(page.getByTestId("license")).toContainText("Datos abiertos bajo licencia CC BY 4.0");
  await expect(page.getByTestId("license")).toContainText("no publica datos personales sensibles");
  await expect(page.getByTestId("license").getByRole("link", { name: /Fuentes, cobertura y limitaciones/ })).toHaveAttribute("target", "_blank");
});

test("the semicolon for Excel in Spanish is remembered and goes to the files", async ({ page }) => {
  await open(page, "/datos/topicos?max=10");
  const option = page.getByRole("checkbox", { name: "Para Excel en español (punto y coma)" });
  await expect(option).not.toBeChecked();
  await option.check();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descargar CSV" }).click()]);
  const first = fs.readFileSync(await download.path(), "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)[0];
  expect(first.split(";").length).toBeGreaterThan(2);
  expect(first).not.toContain(",\"");

  await page.reload();
  await expect(page.getByTestId("total")).toBeVisible();
  await expect(option).toBeChecked();
  await option.uncheck();
  await page.reload();
  await expect(option).not.toBeChecked();
});

test("related tables: choose, estimate, download one by one and wait for the turn", async ({ page }) => {
  test.skip(!MOCK, "With real data it is tried apart: it moves large files.");
  // A small view: both tables are small files.
  await open(page, "/datos/productos?year_published__gte=2025&year_published__lte=2025");
  await page.getByTestId("related-open").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("calculando…")).toHaveCount(0, { timeout: 30000 });
  await shot(page, "relacionadas-estimadas");
  const authors = dialog.getByRole("checkbox", { name: /^Autores \(work_authors\)/ });
  const types = dialog.getByRole("checkbox", { name: /^Tipos de producto/ });
  await authors.click();
  await expect(authors).toBeChecked();
  await types.click();
  await expect(types).toBeChecked();
  const files = [];
  page.on("download", (d) => files.push(d));
  await dialog.getByTestId("related-run").click();
  await expect(dialog.getByTestId("related-progress")).toContainText("Autores: descargada");
  await expect(dialog.getByTestId("related-progress")).toContainText("Tipos de producto: descargada");
  expect(files.map((f) => f.suggestedFilename())).toEqual([
    expect.stringMatching(/^impactu_productos_work_authors_.*\.csv$/),
    expect.stringMatching(/^impactu_productos_work_types_.*\.csv$/),
  ]);
  const text = fs.readFileSync(await files[0].path(), "utf8");
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text.split("\r\n")[0]).toContain("work_id"); // the key of the record goes first
  await dialog.getByRole("button", { name: "Cerrar" }).click();

  // Without filters: one table does not fit, and two large ones go one after the other.
  await open(page, "/datos/personas");
  await page.getByTestId("related-open").click();
  await expect(dialog.getByText("calculando…")).toHaveCount(0, { timeout: 30000 });
  await expect(dialog.getByRole("checkbox", { name: /^Afiliaciones \(person_affiliations\)/ })).toBeEnabled();
  await open(page, "/datos/productos");
  await page.getByTestId("related-open").click();
  await expect(dialog.getByText("calculando…")).toHaveCount(0, { timeout: 30000 });
  const tooLarge = dialog.getByRole("checkbox", { name: /^Afiliaciones de los autores/ });
  await expect(tooLarge).toBeDisabled();
  await expect(dialog).toContainText("no cabe");
  await expect(dialog).toContainText("por año, y descarga varios archivos");
  await shot(page, "relacionadas-no-cabe");
  await dialog.getByRole("button", { name: "Cerrar" }).click();

  await open(page, "/datos/personas");
  await page.getByTestId("related-open").click();
  await expect(dialog.getByText("calculando…")).toHaveCount(0, { timeout: 30000 });
  for (const name of [/^Afiliaciones \(person_affiliations\)/, /^Tópicos \(person_topics\)/]) {
    const box = dialog.getByRole("checkbox", { name });
    await box.click();
    await expect(box).toBeChecked();
  }
  files.length = 0;
  await dialog.getByTestId("related-run").click();
  await expect(dialog.getByTestId("related-progress")).toContainText("hay otras descargas en curso", { timeout: 30000 });
  await shot(page, "relacionadas-espera");
  await expect(dialog.getByTestId("related-progress")).toContainText("Tópicos: iniciada", { timeout: 60000 });
  await expect.poll(() => files.length, { timeout: 30000 }).toBe(2);
});
test("links between themes and back", async ({ page }) => {
  await open(page, "/datos/productos");
  await rowsOf(page).first().getByRole("button").first().click();
  const authors = page.getByTestId("detail-work_authors");
  await expect(authors).toBeVisible();
  const title = await page.locator(".ant-drawer-title").innerText();

  await authors.locator(".ant-table-tbody button").first().click();
  await expect(page.getByTestId("detail-person_affiliations")).toBeVisible();
  await shot(page, "enlace-persona");

  await page.getByTestId("detail-person_topics").locator(".ant-table-tbody button").first().click();
  await expect(page.locator(".ant-drawer-body").getByText("Dominio", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Volver" }).click();
  await page.getByRole("button", { name: "Volver" }).click();
  await expect(page.locator(".ant-drawer-title")).toHaveText(title);
});

test("states: invalid filter, empty result, beyond the offset cap and unknown theme", async ({ page }) => {
  await page.goto("/datos/personas?full_name__contiene=ab");
  await expect(page.getByTestId("data-error-validacion")).toBeVisible();

  await page.goto("/datos/productos?source_id=no-existe-f4");
  await expect(page.getByText("No hay resultados con estos filtros.")).toBeVisible();

  await page.goto("/datos/productos?page=1002&max=100");
  await expect(page.getByText("No es posible avanzar más en esta consulta.")).toBeVisible();
  await shot(page, "tope-offset");

  // The status is 200: the loading.js of the site starts the answer before the page decides.
  // One row: the total is in singular.
  await open(page, "/datos/topicos");
  // The key is not a filter since catalog 1.9.1: the whole name of the first one is.
  const name = (await rowsOf(page).first().locator("td").first().innerText()).trim();
  await page.goto(`/datos/topicos?name__contiene=${encodeURIComponent(name)}`);
  await expect(page.getByTestId("total")).toHaveText("1 resultado");

  await page.goto("/datos/no-existe");
  await expect(page.getByText("No encontramos esta tabla de datos.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver las tablas disponibles" })).toHaveAttribute("href", "/datos");
});

test("errors by type", async ({ page }) => {
  test.skip(!MOCK, "Only the mock can force these answers.");
  for (const [id, type, text] of [
    ["mock-limite", "limite", "30 segundos"],
    ["mock-pesada", "pesada", "Agrega filtros"],
    ["mock-servidor", "servidor", "Intenta de nuevo"],
  ]) {
    await page.goto(`/datos/personas?affiliation_id=${id}`);
    await expect(page.getByTestId(`data-error-${type}`).first()).toContainText(text);
    await shot(page, `error-${type}`);
  }
});

test("what reaches quyca: prefix, IP, one call for the facets and cache only for version and catalog", async ({ browser }) => {
  test.skip(!MOCK, "Only the mock keeps a log.");
  const log = async () => (await fetch(`${MOCK_URL}/__log`)).json();
  const visitor = "203.0.113.7";
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": visitor } });
  const page = await context.newPage();
  // With a filtered facet: it is still a single call for the counts.
  const url = "/datos/productos?fields=doi,publisher_name&oa_status=gold";

  await open(page, url);
  const before = (await log()).length;
  await page.reload();
  await expect(page.getByTestId("total")).toBeVisible();
  await rowsOf(page).first().getByRole("button").first().click();
  await expect(page.getByTestId("detail-work_titles")).toBeVisible();
  await page.request.get("/datos/productos/csv?year_published__gte=2024&year_published__lte=2024&fields=doi,publisher_name");
  const asked = (await log()).slice(before);
  await context.close();

  expect(asked.filter((r) => /\/(version|catalogo)$/.test(r.path))).toEqual([]);
  expect(asked.map((r) => r.path).sort()).toEqual([
    "/datos/productos",
    "/datos/productos/conteos",
    "/datos/productos/csv",
    "/datos/productos/detalle",
  ]);
  expect(asked.every((r) => r.forwardedFor === visitor)).toBe(true);
  expect(new URLSearchParams(asked.find((r) => r.path.endsWith("/conteos")).query).get("oa_status")).toBe("gold");
  for (const path of ["/datos/productos", "/datos/productos/csv"]) {
    const query = new URLSearchParams(asked.find((r) => r.path === path).query);
    expect(query.get("fields")).toBe("work_id,doi,publisher_name");
    expect(query.has("sort")).toBe(false);
  }
});

test("F23: «Conectar por API» opens the files of the view with their URLs and scripts", async ({ page, context }) => {
  test.skip(!MOCK, "needs the mock (/descargas of known data)");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "/datos/productos?year_published__gte=2020&sort=-year_published");
  await page.getByTestId("connect").click();
  await expect(page).toHaveURL(/\/datos\/productos\/descargas\?/);
  const query = new URL(page.url()).searchParams;
  expect(query.get("year_published__gte")).toBe("2020");
  expect(query.get("sort")).toBe("-year_published");

  const panel = page.getByTestId("downloads-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId("relations")).toContainText("work_id");
  const copyOf = (table) => panel.getByTestId(`copy-${table}`).first();
  await copyOf("works").click();
  const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(url.pathname).toBe("/datos/productos/csv");
  expect(url.searchParams.get("year_published__gte")).toBe("2020");
  expect(url.searchParams.has("sep")).toBe(false);

  await page.getByRole("checkbox", { name: "Para Excel en español (punto y coma)" }).check();
  await copyOf("works").click();
  expect(new URL(await page.evaluate(() => navigator.clipboard.readText())).searchParams.get("sep")).toBe("punto_y_coma");
  await page.getByRole("checkbox", { name: "Para Excel en español (punto y coma)" }).uncheck();

  await panel.getByTestId("copy-powerquery").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Power Query");
  await panel.getByTestId("copy-view").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("/datos/productos/descargas?");
});

test("F30: one box per file, all ticked; unticking asks `tablas` and the scripts follow", async ({ page }) => {
  test.skip(!MOCK, "needs the mock (/descargas of known data)");
  await page.goto("/datos/productos/descargas?year_published__gte=2020");
  const choice = page.getByTestId("file-choice");
  await expect(choice).toBeVisible();
  const boxes = choice.getByRole("checkbox");
  const count = await boxes.count();
  expect(count).toBeGreaterThan(2);
  for (let i = 0; i < count; i += 1) await expect(boxes.nth(i)).toBeChecked();
  await expect(page.getByTestId("downloads-panel")).toBeVisible();
  await expect(page.getByTestId("copy-works").first()).toBeVisible();

  await choice.getByText("Autores", { exact: true }).click();
  await expect(page).toHaveURL(/tablas=/);
  expect(new URL(page.url()).searchParams.get("tablas")).not.toContain("work_authors");
  await expect(page.getByTestId("downloads-panel")).toBeVisible();
  await expect(page.getByTestId("copy-work_authors")).toHaveCount(0);

  // The last box cannot be unticked, and ticking all again drops the parameter.
  await choice.getByText("Autores", { exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.has("tablas")).toBe(false);
});
