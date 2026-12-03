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
import { CATEGORY_LABELS } from "../../lib/observatories/capacity/constants";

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

  test("F143: the complete list starts with the top 10, the demands do not change with the filters and the filters combine", async () => {
    const engine = createAgendasEngine(bundle);
    const base = engine.view(NO_FILTERS);
    /* (1) The ten first rows of every complete list are the top 10, in its order, and the rank is the place in the list. */
    const lists = { p1: base.p1, p2: base.p2, gaps: base.p3.gaps, demandsMid: base.p3.demandsMid, ...Object.fromEntries(["government", "company", "nonprofit", "healthcare"].map((k) => [k, base.p6[k]])) };
    for (const [name, list] of Object.entries(lists)) {
      expect(ids(list.full.slice(0, 10)), name).toEqual(ids(list.top));
      expect(list.full.map((r) => r.rank), name).toEqual(list.full.map((_, i) => i + 1));
      expect(new Set(ids(list.full)).size, name).toBe(list.full.length);
      expect(list.full.slice(0, 10).some((r) => r.cappedOut), name).toBe(false);
    }
    expect(base.p1.full.slice(10).some((r) => r.cappedOut)).toBe(true);
    /* (2) The demands are over the whole University whatever the filter. */
    const unit = "Facultad de Medicina";
    const unitIndex = bundle.facs.indexOf(unit);
    const filtered = engine.view({ ...NO_FILTERS, unit });
    expect(filtered.filtered).toBe(true);
    expect(filtered.p3.demandsMid).toEqual(base.p3.demandsMid);
    expect(filtered.p3.demandsLow).toEqual(base.p3.demandsLow);
    /* (3) Filters combine: the works kept are the ones that meet all of them. */
    const subunits = bundle.deps.map((_, i) => i).filter((i) => bundle.deps_fac[i] === unitIndex);
    const depIndex = subunits.find((i) => bundle.facts.some((f) => f[5].includes(unitIndex) && f[6].includes(i)));
    const both = engine.view({ unit, subunit: bundle.deps[depIndex], center: "" });
    expect(both.selection.products).toBe(bundle.facts.filter((f) => f[5].includes(unitIndex) && f[6].includes(depIndex)).length);
    expect(both.selection.products).toBeLessThan(filtered.selection.products);
    const centerIndex = bundle.cens.findIndex((_, c) => bundle.facts.some((f) => f[5].includes(unitIndex) && f[7].includes(c)));
    const withCenter = engine.view({ unit, subunit: "", center: bundle.cens[centerIndex] });
    expect(withCenter.selection.products).toBe(bundle.facts.filter((f) => f[5].includes(unitIndex) && f[7].includes(centerIndex)).length);
    const all3 = engine.view({ unit, subunit: bundle.deps[depIndex], center: bundle.cens[centerIndex] });
    expect(all3.selection.products).toBe(bundle.facts.filter((f) => f[5].includes(unitIndex) && f[6].includes(depIndex) && f[7].includes(centerIndex)).length);
    expect(both.selection.name).toContain(unit);
    /* A subunit of another unit is ignored. */
    const foreign = bundle.deps.findIndex((_, i) => bundle.deps_fac[i] !== unitIndex);
    const ignored = engine.view({ unit, subunit: bundle.deps[foreign], center: "" });
    expect(ignored.selection.products).toBe(filtered.selection.products);
    expect(ids(ignored.p1.top)).toEqual(ids(filtered.p1.top));
    /* The options and the change of each filter. */
    expect(engine.optionsFor({ unit, subunit: "", center: "" }).subunit.map((o) => o.value).sort()).toEqual(subunits.map((i) => bundle.deps[i]).sort());
    expect(engine.optionsFor(NO_FILTERS).subunit.every((g) => Array.isArray(g.options))).toBe(true);
    const other = bundle.facs.find((f) => f !== unit);
    expect(engine.filterPatch("unit", other, { unit, subunit: bundle.deps[depIndex], center: "" })).toEqual({ unit: other, subunit: "" });
    expect(engine.filterPatch("unit", unit, { unit, subunit: bundle.deps[depIndex], center: "" })).toEqual({ unit });
    expect(engine.filterPatch("center", "", { unit })).toEqual({ center: "" });
  });

  test("F143: the page combines the filters, keeps the demands and the complete list starts with the top 10", async ({ page }) => {
    test.setTimeout(240000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await useLocalBundle(page, raw);
    const unit = "Facultad de Medicina";
    const unitIndex = bundle.facs.indexOf(unit);
    const dep = bundle.deps.find((_, i) => bundle.deps_fac[i] === unitIndex && bundle.facts.some((f) => f[5].includes(unitIndex) && f[6].includes(i)));
    await page.goto(`${ROUTE}?tab=p3&unit=${encodeURIComponent(unit)}&subunit=${encodeURIComponent(dep)}`);
    await expect(page.getByTestId("ranking-demands-mid").getByTestId("axis-name")).toHaveCount(10, { timeout: 120000 });
    await expect(page.getByTestId("filter-unit")).toContainText(unit);
    /* The subunit of the URL is ignored: there is no such filter (D-339). */
    await expect(page.getByTestId("filter-subunit")).toHaveCount(0);
    await expect(page.getByTestId("demands-filter-note")).toContainText("no cambia con los filtros");
    const shown = (testId) => page.getByTestId(testId).getByTestId("axis-name").evaluateAll((els) => els.map((e) => e.getAttribute("data-axis")));
    expect(await shown("ranking-demands-mid")).toEqual(EXPECTED.demandsMid);
    /* «Quitar filtros» clears all of them. */
    await page.getByTestId("filters-reset").click();
    await expect(page.getByTestId("demands-filter-note")).toHaveCount(0);
    await page.getByRole("tab", { name: "Agendas × fortalezas" }).click();
    const full = page.getByTestId("ranking-p1");
    await full.getByRole("button", { name: /Ver todos los ejes/ }).click();
    expect((await shown("ranking-p1")).slice(0, 10)).toEqual(EXPECTED.p1);
    expect(errors).toEqual([]);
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

  test("F145: the Atlas opens in «Agendas y capacidades», the tabs are cards and the notes are the 10 of 23 v11", async ({ page }) => {
    test.setTimeout(240000);
    await useLocalBundle(page, raw);
    await page.goto("/observatories/atlas-udea");
    await expect(page).toHaveURL(/\/observatories\/atlas-udea\/agendas$/, { timeout: 120000 });
    await expect(page.getByRole("tab", { name: "Agendas y capacidades" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("ranking-p1").getByTestId("axis-name")).toHaveCount(10, { timeout: 120000 });
    await expect(page.locator("[data-testid=agenda-tabs].ant-tabs-card")).toBeVisible();
    const notes = page.getByTestId("method-notes");
    await expect(notes).toContainText("Universo.");
    await expect(notes).not.toContainText("Temas transversales");
    await expect(notes).not.toContainText("Límite de la clasificación");
    await expect(notes).not.toContainText("Reglas configurables");
    await expect(notes).not.toContainText("con corte al");
    expect(await notes.locator("ol > li:not([data-testid=cut-sources])").count()).toBe(10);
    /* The boards 1 to 3 keep their routes. */
    await page.getByRole("tab", { name: "Masa crítica temática" }).click();
    await expect(page).toHaveURL(/\/masa-critica$/);
  });

  for (const width of [1440, 1280]) {
    test(`F145: at ${width} px the two cards have the same height, the card of the axis is above the filters and the (?) is on the line of the header`, async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width, height: 800 });
      await useLocalBundle(page, raw);
      await page.goto(ROUTE);
      const names = page.getByTestId("ranking-p1").getByTestId("axis-name");
      await expect(names).toHaveCount(10, { timeout: 120000 });
      for (const tab of ["Agendas × fortalezas", "Fortaleza en Antioquia", "Brechas", "Subcampos reconocidos"]) {
        await page.getByRole("tab", { name: tab, exact: true }).click();
        await expect(page.getByTestId("group-graph")).toBeVisible();
        const [graph, table] = await page.evaluate(() => {
          const card = (el) => Math.round(el.closest('[data-testid="chart-card"]').getBoundingClientRect().height);
          return [card(document.querySelector('[data-testid="group-graph"]')), card(document.querySelector('[data-testid^="ranking-"]'))];
        });
        expect(graph, tab).toBe(table);
      }
      await page.getByRole("tab", { name: "Agendas × fortalezas", exact: true }).click();
      /* The (?) of every header shares the vertical band of its text. */
      const aligned = await page.getByTestId("ranking-p1").evaluate((root) => [...root.querySelectorAll("th")].filter((th) => th.getBoundingClientRect().height > 0).every((th) => {
        const help = th.querySelector('[data-testid="filter-help"]');
        if (!help) return true;
        const h = help.getBoundingClientRect();
        const text = th.getBoundingClientRect();
        return h.top >= text.top - 1 && h.bottom <= text.bottom + 1 && th.querySelectorAll('[data-testid="filter-help"]').length === 1;
      }));
      expect(aligned).toBe(true);
      /* The card of an axis opens above the panel of filters (z-index 1040), also when they overlap. */
      const y = await page.getByTestId("ranking-p1").evaluate((e) => e.getBoundingClientRect().top + window.scrollY);
      await page.evaluate((v) => window.scrollTo(0, v - 130), y);
      await names.nth(4).hover();
      await expect(page.locator(".ant-popover:not(.ant-popover-hidden)")).toBeVisible();
      const over = await page.evaluate(() => {
        const pop = document.querySelector(".ant-popover:not(.ant-popover-hidden)");
        const box = pop.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + 40, Math.max(box.top, 100) + 5);
        return { overlapsFilters: box.top < 150, onTop: !!hit.closest(".ant-popover"), z: Number(getComputedStyle(pop).zIndex) };
      });
      expect(over.z).toBeGreaterThan(1040);
      expect(over.onTop).toBe(true);
    });
  }

  test("F146b: no catalog of the bundle has an empty name, and the names reach the rows of every list", async () => {
    const empty = (v) => typeof v !== "string" || !v.trim() || /undefined|null|\[object/.test(v);
    const bad = [];
    const check = (label, values) => values.forEach((v, i) => { if (empty(v)) bad.push(`${label}[${i}]=${JSON.stringify(v)}`); });
    /* Real shape of the catalogs: subregiones are objects { sub, ... }; the others are texts or tuples whose first items are texts. */
    check("subregiones", bundle.subregiones.map((r) => r.sub));
    check("facs", bundle.facs);
    check("deps", bundle.deps);
    check("cens", bundle.cens);
    check("areas", bundle.areas);
    check("docs.key", bundle.docs.map((d) => d[0]));
    check("docs.name", bundle.docs.map((d) => d[1]));
    check("temas.code", bundle.temas.map((t) => t[0]));
    check("temas.name", bundle.temas.map((t) => t[1]));
    check("groups", bundle.groups.map((g) => g[0]));
    check("ejes.name", bundle.ejes.map((e) => e[4]));
    check("ejes.short", bundle.ejes.map((e) => e[5]));
    check("ejes.location", bundle.ejes.map((e) => e[6]));
    expect(bad).toEqual([]);
    expect(bundle.subregiones).toHaveLength(9);
    const engine = createAgendasEngine(bundle);
    const view = engine.view(NO_FILTERS);
    const rows = [...view.p1.full, ...view.p2.full, ...view.p3.gaps.full, ...view.p3.demandsMid.full, ...view.p3.demandsLow.flatMap((g) => g.rows), ...Object.values(view.p6).flatMap((l) => l.full)];
    expect(view.p5.filter((r) => empty(r.name) || r.areas.some((x) => empty(x[0]))).map((r) => r.id)).toEqual([]);
    const missing = rows.filter((r) => empty(r.name) || empty(r.themeName) || (r.doc !== undefined && empty(r.doc)));
    expect(missing.map((r) => r.id)).toEqual([]);
    /* The nine names reach the table of the subregions of every axis of the tab 2, in the order of the catalog. */
    for (const row of view.p2.full) {
      expect(row.subregions.map((r) => r[0]), row.id).toEqual(bundle.subregiones.map((r) => r.sub));
      expect(row.subregions.every((r) => typeof r[1] === "number")).toBe(true);
    }
    for (const g of Object.values(engine.dataset.groups)) expect(empty(g.name) || empty(g.area)).toBe(false);
    for (const kind of ["unit", "subunit", "center"]) expect(engine.options[kind].every((o) => !empty(o.label))).toBe(true);
  });

  test("F146c: the categories of the subfields are the Spanish labels of the board 1, in the data and on the page", async ({ page }) => {
    test.setTimeout(240000);
    const engine = createAgendasEngine(bundle);
    const view = engine.view(NO_FILTERS);
    const valid = new Set(Object.keys(CATEGORY_LABELS));
    for (const r of [...view.p4.full]) expect(valid.has(r.category), `${r.id}: ${r.category}`).toBe(true);
    const english = /\b(leader|consolidated|consolidating|emerging|at ?risk|low ?capacity|punctual|uncategorized)\b/i;
    const spanish = new Set(Object.values(CATEGORY_LABELS).map((l) => l.charAt(0).toUpperCase() + l.slice(1)));
    await useLocalBundle(page, raw);
    await page.goto(ROUTE);
    await expect(page.getByTestId("ranking-p1").getByTestId("axis-name")).toHaveCount(10, { timeout: 120000 });
    await page.getByRole("tab", { name: "Subcampos reconocidos" }).click();
    const cells = page.getByTestId("ranking-p4").getByTestId("category-cell");
    await expect(cells).toHaveCount(10);
    await page.getByTestId("ranking-p4").getByRole("button", { name: /Ver todos los subcampos/ }).click();
    const texts = (await cells.allInnerTexts()).map((t) => t.trim());
    expect(texts).toHaveLength(view.p4.full.length);
    for (const t of texts) {
      expect(english.test(t), t).toBe(false);
      expect(spanish.has(t), t).toBe(true);
    }
    /* No category in English in any tab of the board. */
    for (const tab of ["Agendas × fortalezas", "Fortaleza en Antioquia", "Brechas", "Subcampos reconocidos", "Articulación entre áreas", "Gobierno, empresa, ONG y hospitales"]) {
      await page.getByRole("tab", { name: tab, exact: true }).click();
      await page.waitForTimeout(400);
      const text = await page.getByTestId("agendas-board").innerText();
      expect(text, tab).not.toMatch(/\b(Leader|Consolidated|Consolidating|Emerging|AtRisk|LowCapacity|Punctual)\b/);
      expect(text, tab).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  test("F146b: the table of the subregions of the tab 2 has the nine names, fills its window and ends with the total", async ({ page }) => {
    test.setTimeout(240000);
    await useLocalBundle(page, raw);
    await page.goto(`${ROUTE}?tab=p2`);
    const rowsOfTable = page.getByTestId("ranking-p2").getByTestId("axis-name");
    await expect(rowsOfTable.first()).toBeVisible({ timeout: 120000 });
    await page.getByTestId("ranking-p2").getByRole("button", { name: /^Menciones[^:]*: \d/ }).first().click();
    const table = page.getByTestId("subregion-table");
    await expect(table).toBeVisible();
    const names = (await table.locator("tbody tr:not(.ant-table-measure-row):not([data-testid=subregion-total]) td:first-child").allInnerTexts()).map((t) => t.trim());
    expect(names).toEqual(bundle.subregiones.map((r) => r.sub));
    const figures = (await table.locator("tbody tr:not(.ant-table-measure-row):not([data-testid=subregion-total]) td:nth-child(2)").allInnerTexts()).map((t) => Number(t.replace(/\D/g, "")));
    const total = (await table.getByTestId("subregion-total").innerText()).replace(/\s+/g, " ").trim();
    expect(total.startsWith("Total")).toBe(true);
    expect(Number(total.replace(/\D/g, ""))).toBe(figures.reduce((a, b) => a + b, 0));
    const [outer, inner] = await table.evaluate((el) => [el.getBoundingClientRect().width, el.querySelector("table").getBoundingClientRect().width]);
    expect(inner).toBeGreaterThanOrEqual(outer - 2);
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
