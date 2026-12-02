/*
 * F142: the board «Agendas y capacidades» against a REAL quyca (read-only). Skipped unless E2E_LIVE is set, for example:
 *   E2E_LIVE=1 npx playwright test tests/observatories/f142-agendas-live.spec.js -c playwright.observatories.config.js
 *
 * They read GET /observatories/atlas-udea/boards/agendas/bundle (02 §3.13 v32). The acceptance test of F142: with the real bundle and no
 * filters, the top 10 of every list calculated by the board are the ones of the reference of the backend (out/b189/tablero/S3_v2_fijos,
 * pairs v2 with fixed themes); tab 6 uses the minimum of D-318 (5 products with the sector), which gives the same top 10. The page test
 * needs the dev server of Luis on 3000; as that server can point to a quyca that does not have the route yet, the page asks for the bundle
 * of the board and the test answers it with the one of the local quyca (E2E_API_URL, 8080). With E2E_AGENDAS_REFERENCE=<path of resultado.json> it also compares the
 * top 10 of tabs 1, 2 and gaps inside each of the 167 filters.
 */
import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";

import { createAgendasEngine } from "../../lib/observatories/agendas/engine";

const LIVE = !!process.env.E2E_LIVE;
const API = process.env.E2E_API_URL || "http://localhost:8080";
const BUNDLE = `${API}/observatories/atlas-udea/boards/agendas/bundle`;
const ROUTE = "/observatories/atlas-udea/agendas";
const NO_FILTERS = { unit: "", subunit: "", center: "" };

/* Top 10 of S3_v2_fijos (resultado.json, listas) and the size of each list that meets the criteria. */
const EXPECTED = {
  p1: ["ANT|LAT-11", "CON|D-B09", "CON|NVO-04", "MIS|ME-2", "CON|D-B01", "MED|LAT-07", "IA|IA-23", "MIS|R-1", "DEC|SA-3", "ANT|INN-8"],
  p2: ["ANT|LAT-11", "ANT|SEC-06", "ANT|INN-18", "ANT|SEC-09", "ANT|INN-15", "ANT|LAT-01", "ANT|SEC-08", "ANT|INN-8", "ANT|SEC-03", "ANT|SEC-15"],
  gaps: ["CON|D-B13", "MIS|ME-4", "ECA|ECA-26", "CON|D-B05", "OCDE|STI-21", "ECA|ECA-07", "MED|LAT-02", "DEC|DE-5", "ANT|SEC-16", "ANT|LAT-04"],
  demandsMid: ["IA|IA-09", "IA|IA-15", "ECA|ECA-18", "OCDE|STI-14", "IA|IA-03", "CON|NVO-01", "ECA|ECA-17", "ECA|ECA-24", "OCDE|STI-17", "ECA|ECA-02"],
  p4: [
    "Psychiatry and Mental health", "Infectious Diseases", "Immunology", "Periodontics", "Epidemiology", "Language and Linguistics", "Pharmacology",
    "Endocrinology, Diabetes and Metabolism", "Mechanical Engineering", "Public Health, Environmental and Occupational Health",
  ],
  government: ["CON|D-B09", "DEC|SH-4", "ANT|LAT-11", "MED|SEC-05", "ANT|SEC-06", "CON|NVO-04", "CON|D-B01", "ANT|SEC-09", "MIS|ME-1", "MIS|ME-2"],
  company: ["CON|D-B09", "ANT|LAT-11", "DEC|SH-4", "MED|SEC-05", "ANT|SEC-06", "MIS|ME-1", "CON|D-B01", "MIS|R-2", "ANT|SEC-09", "CON|D-B10"],
  nonprofit: ["CON|D-B09", "ANT|LAT-11", "DEC|SH-4", "MED|SEC-05", "ANT|SEC-06", "ANT|SEC-09", "CON|NVO-04", "MIS|ME-1", "CON|D-B01", "MIS|R-1"],
  healthcare: ["CON|D-B09", "ANT|LAT-11", "DEC|SH-4", "ANT|SEC-06", "MED|SEC-05", "MED|LAT-08", "MED|LAT-07", "MIS|ME-4", "MIS|R-3", "ANT|LAT-14"],
};
const MEET = { p1: 66, p2: 34, gaps: 39, demandsMid: 24, demandsLow: 31, p4: 18 };

const ids = (rows) => rows.map((r) => r.id);

/** The page asks for the bundle of the board at the address of its own backend: it receives the one of the local quyca. */
async function useLocalBundle(page, body) {
  await page.route("**/observatories/atlas-udea/boards/agendas/bundle", (route) =>
    route.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "no-cache" }, body }));
}

test.describe("Agendas against a real quyca (read-only)", () => {
  test.skip(!LIVE, "Set E2E_LIVE=1 to read the real quyca.");
  test.describe.configure({ mode: "serial" });

  let bundle;
  let raw;
  let etag;

  test("the bundle answers 200 with ETag and gzip, and has the shape of 02 §3.13", async () => {
    const started = Date.now();
    const response = await fetch(BUNDLE, { headers: { "Accept-Encoding": "gzip" } });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-cache");
    etag = response.headers.get("etag");
    expect(etag).toMatch(/^"\d+-[0-9a-f]+"$/);
    raw = Buffer.from(await response.arrayBuffer());
    bundle = JSON.parse(raw.toString("utf8"));
    console.log(`[live] bundle agendas: ${Date.now() - started} ms, ETag ${etag}`);
    expect(Object.keys(bundle)).toEqual([
      "meta", "rules", "docs", "temas", "ejes", "facts", "topics", "facs", "deps", "deps_fac", "cens", "subregiones", "ref_1025", "inst_lider", "ref_nacional", "areas", "groups",
    ]);
    expect([bundle.ejes.length, bundle.docs.length, bundle.temas.length, bundle.areas.length]).toEqual([246, 8, 14, 6]);
    expect(Object.keys(bundle.rules)).toHaveLength(35);
    expect(bundle.facts[0]).toHaveLength(13);
    expect(bundle.meta.pares_version).toBe("v2");
  });

  test("If-None-Match answers 304 and the board 4 is a 404", async () => {
    expect((await fetch(BUNDLE, { headers: { "If-None-Match": etag } })).status).toBe(304);
    expect((await fetch(`${API}/observatories/atlas-udea/boards/4/bundle`)).status).toBe(404);
  });

  test("the top 10 without filters are the ones of S3_v2_fijos, and the lists that meet the criteria have their size", async () => {
    const started = Date.now();
    const engine = createAgendasEngine(bundle);
    console.log(`[live] calculation of the board from the bundle: ${Date.now() - started} ms`);
    const view = engine.view(NO_FILTERS);
    expect(ids(view.p1.top)).toEqual(EXPECTED.p1);
    expect(ids(view.p2.top)).toEqual(EXPECTED.p2);
    expect(ids(view.p3.gaps.top)).toEqual(EXPECTED.gaps);
    expect(ids(view.p3.demandsMid.top)).toEqual(EXPECTED.demandsMid);
    expect(ids(view.p4.top)).toEqual(EXPECTED.p4);
    for (const sector of ["government", "company", "nonprofit", "healthcare"]) expect(ids(view.p6[sector].top), sector).toEqual(EXPECTED[sector]);
    expect([
      view.p1.full.length, view.p2.full.length, view.p3.gaps.full.length, view.p3.demandsMid.full.length,
      view.p3.demandsLow.reduce((n, g) => n + g.rows.length, 0), view.p4.full.length,
    ]).toEqual([MEET.p1, MEET.p2, MEET.gaps, MEET.demandsMid, MEET.demandsLow, MEET.p4]);
    expect(view.p5).toHaveLength(14);
    expect(engine.dataset.meta.n_fuera_listas).toBe(65);
    /* The graphs: at most `max_grupos_item` groups per item. */
    for (const graph of Object.values(view.graphs)) {
      const perItem = new Map();
      for (const link of graph.links) perItem.set(link[0], (perItem.get(link[0]) || 0) + 1);
      expect(Math.max(0, ...perItem.values())).toBeLessThanOrEqual(bundle.rules.max_grupos_item);
    }
  });

  test("the 167 filters give the top 10 of the reference (tabs 1, 2 and gaps)", async () => {
    const path = process.env.E2E_AGENDAS_REFERENCE;
    test.skip(!path, "Set E2E_AGENDAS_REFERENCE to the resultado.json of S3_v2_fijos.");
    test.setTimeout(240000);
    const reference = JSON.parse(readFileSync(path, "utf8")).filtros;
    const engine = createAgendasEngine(bundle);
    const kinds = { facultad: "unit", subunidad: "subunit", centro: "center" };
    let compared = 0;
    for (const [key, expected] of Object.entries(reference)) {
      const at = key.indexOf("|");
      const view = engine.view({ ...NO_FILTERS, [kinds[key.slice(0, at)]]: key.slice(at + 1) });
      expect([ids(view.p1.top), ids(view.p2.top), ids(view.p3.gaps.top)], key).toEqual([expected["1"], expected["2"], expected["3"]]);
      compared++;
    }
    expect(compared).toBe(167);
  });

  test("the page shows the same top 10 in every tab and no sign of test data", async ({ page }) => {
    test.setTimeout(240000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await useLocalBundle(page, raw);
    await page.goto(ROUTE);
    await expect(page.getByTestId("ranking-p1").getByTestId("axis-name")).toHaveCount(10, { timeout: 120000 });
    await expect(page.getByTestId("mock-tag")).toHaveCount(0);
    const shown = (testId) => page.getByTestId(testId).getByTestId("axis-name").evaluateAll((els) => els.map((e) => e.getAttribute("data-axis")));
    expect(await shown("ranking-p1")).toEqual(EXPECTED.p1);
    await page.getByRole("tab", { name: "Fortaleza en Antioquia" }).click();
    expect(await shown("ranking-p2")).toEqual(EXPECTED.p2);
    await page.getByRole("tab", { name: "Brechas" }).click();
    expect(await shown("ranking-gaps")).toEqual(EXPECTED.gaps);
    expect(await shown("ranking-demands-mid")).toEqual(EXPECTED.demandsMid);
    await page.getByRole("tab", { name: "Subcampos reconocidos" }).click();
    expect(await page.getByTestId("ranking-p4").getByTestId("subfield-name").allInnerTexts()).toEqual(EXPECTED.p4);
    await page.getByRole("tab", { name: "Articulación entre áreas" }).click();
    await expect(page.getByTestId("ranking-p5").getByTestId("theme-name")).toHaveCount(14);
    await expect(page.getByTestId("mock-tab5")).toHaveCount(0);
    await page.getByRole("tab", { name: "Gobierno, empresa, ONG y hospitales" }).click();
    for (const [name, key] of [["Gobierno", "government"], ["Empresa", "company"], ["ONG y sin ánimo de lucro", "nonprofit"], ["Hospitales y clínicas", "healthcare"]]) {
      await page.getByRole("tab", { name, exact: true }).click();
      await expect(page.getByTestId("ranking-p6").getByTestId("axis-name")).toHaveCount(10);
      expect(await shown("ranking-p6"), key).toEqual(EXPECTED[key]);
    }
    await expect(page.getByTestId("method-notes")).not.toContainText("{");
    expect(errors).toEqual([]);
  });

  test.describe("at 1.440 px", () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    test("changing the filter recalculates the board in less than a second", async ({ page }) => {
      test.setTimeout(240000);
      await useLocalBundle(page, raw);
      await page.goto(ROUTE);
      const board = page.getByTestId("agendas-board");
      await expect(page.getByTestId("ranking-p1").getByTestId("axis-name")).toHaveCount(10, { timeout: 120000 });
      console.log(`[live] download ${await board.getAttribute("data-download-ms")} ms, first calculation ${await board.getAttribute("data-engine-ms")} ms`);
      const times = [];
      for (const unit of ["Facultad de Medicina", "Facultad de Ingeniería", "Facultad Nacional de Salud Pública"]) {
        await page.getByTestId("filter-unit").click();
        await page.locator(`.ant-select-item-option[title="${unit}"]`).click();
        await expect(page.getByTestId("filter-unit")).toContainText(unit, { timeout: 30000 });
        await expect.poll(async () => page.url(), { timeout: 30000 }).toContain("unit=");
        await expect(page.getByTestId("ranking-p1").getByTestId("axis-name").first()).toBeVisible();
        times.push(Number(await board.getAttribute("data-calc-ms")));
      }
      console.log(`[live] calculation when the filter changes (ms): ${times.join(", ")}`);
      for (const ms of times) expect(ms).toBeLessThan(1000);
      await page.getByTestId("filters-reset").click();
      await expect(page.getByTestId("ranking-p1").getByTestId("axis-name")).toHaveCount(10);
    });
  });
});
