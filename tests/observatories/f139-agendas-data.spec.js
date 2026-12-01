/*
 * F139: data layer, texts and graph layout of the board «Agendas y capacidades». No server. [mock] The blocks that read the data need
 * the local file built by tools/observatories/build-agendas-mock.mjs (git ignores it) and are skipped without it. Updated by F140,
 * F140b and F140c.
 */
import { test, expect } from "@playwright/test";
import fs from "fs";
import path from "path";

import { SECTOR_KEYS, buildMockView, mockFilterOptions, mockFilterPatch } from "../../lib/observatories/agendas/view";
import { layoutGroupGraph, legibility } from "../../lib/observatories/agendas/graphLayout";
import { METHOD_NOTES, NOTICES, documentName, fill } from "../../app/observatories/atlas-udea/agendas/components/agendaTexts";

const GRAPH_WIDTHS = [603, 530];
const FILE = path.join(__dirname, "..", "..", "mock-data", "observatories", "atlas-udea-agendas.json");
const dataset = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : null;

test("a key without value stays visible and the numbers are written in Spanish", () => {
  expect(fill("corte al {fecha_corte}, {rules.w}", { rules: { w: 0.35 } })).toBe("corte al {fecha_corte}, 0,35");
  expect(fill(NOTICES.empty, { rules: { min_productos_filtro: 20 } })).toBe("Con este filtro ningún eje alcanza el mínimo de 20 productos.");
});

test.describe("test data", () => {
  test.skip(!dataset, "Build the test data first: node tools/observatories/build-agendas-mock.mjs <folder with b181, b187 and b188> <Tableros_thesaurus_6.xlsx>.");

  test("the only keys of the notes without value are the date of cut and the limit of the candidates (B186)", () => {
    const text = METHOD_NOTES.map((n) => fill(n, { rules: dataset.rules, ...dataset.meta })).join(" ");
    expect(text.match(/\{[a-z0-9_.]+\}/gi)).toEqual(["{fecha_corte}", "{texto_limite_candidatura_extra}"]);
  });

  test("lists: top 10, caps per theme, the 14 themes and the four sectors", () => {
    const view = buildMockView(dataset);
    expect(view.p1.top).toHaveLength(10);
    /* D-315: the complete lists only have the items that meet the criteria. */
    expect(view.p1.full).toHaveLength(64);
    expect(view.p2.full).toHaveLength(33);
    expect(view.p3.gaps.full).toHaveLength(40);
    expect(view.p3.demandsMid.full).toHaveLength(24);
    expect(view.p4.full).toHaveLength(18);
    for (const list of [view.p1, view.p2, view.p3.gaps, view.p3.demandsMid, view.p4]) {
      expect(list.full.every((r) => r.passes !== false)).toBe(true);
      expect(list.full.map((r) => r.rank)).toEqual(list.full.map((_, i) => i + 1));
    }
    expect(view.p1.full.filter((r) => r.cappedOut)).toHaveLength(39);
    expect(view.p5).toHaveLength(14);
    expect(view.p5.filter((r) => r.single).map((r) => r.id)).toEqual(["SME"]);
    /* D-318: tab 6 needs `min_productos_sector` products with the sector, and the top 10 meets it. */
    expect(dataset.rules.min_productos_sector).toBe(5);
    expect(SECTOR_KEYS.map((k) => view.p6[k].full.length)).toEqual([131, 73, 112, 74]);
    for (const k of SECTOR_KEYS) expect([...view.p6[k].top, ...view.p6[k].full].every((r) => r.withSector >= 5)).toBe(true);
    const caps = [[view.p1.top, 2], [view.p3.gaps.top, 3], [view.p3.demandsMid.top, 3]];
    for (const [rows, cap] of caps) {
      const count = {};
      rows.filter((r) => r.theme).forEach((r) => { count[r.theme] = (count[r.theme] || 0) + 1; });
      expect(Math.max(...Object.values(count))).toBeLessThanOrEqual(cap);
    }
  });

  test("demanda_max is exclusive: the middle section ends one below it (D-314)", () => {
    const { demandsMid, demandsLow } = buildMockView(dataset).p3;
    const { demanda_min: min, demanda_max: max } = dataset.rules;
    expect(demandsMid.full.every((r) => r.products >= min && r.products < max)).toBe(true);
    expect(demandsLow.flatMap((g) => g.rows).every((r) => r.products < min)).toBe(true);
  });

  test("D-318: every document of the data has its visible name", () => {
    const shown = [...new Set(Object.values(dataset.axes).map((a) => documentName(a.doc)))].sort();
    expect(shown).toEqual(["CONPES 4069", "CONPES 4144", "Marco UNESCO ECA 2025", "Misión de Sabios", "OCDE STI Outlook 2025", "PDD Antioquia", "PDD Medellín", "Plan Decenal CTI Medellín"]);
  });

  test("D-317: short name, code and place of each axis; the two changes and the code of Misión de sabios", () => {
    const axes = Object.entries(dataset.axes);
    expect(axes.every(([id, a]) => a.shortName && a.code === id.split("|")[1])).toBe(true);
    expect(dataset.axes["CON|D-B13"].shortName).toBe("Inclusión en la CTI de grupos excluidos y con discapacidad");
    expect(dataset.axes["ECA|ECA-02"].shortName).toBe("Principios y objetivos del Marco UNESCO");
    for (const [id, a] of axes) {
      const plain = id.startsWith("MIS|") ? a.shortName.replace(`${a.code} · `, "") : a.shortName;
      if (id.startsWith("MIS|")) expect(a.shortName.startsWith(`${a.code} · `), id).toBe(true);
      expect(plain.length, id).toBeLessThanOrEqual(60);
    }
    /* The sheet has no row for the challenges and missions of «Misión de sabios»: their card has no place. */
    expect(axes.filter(([, a]) => !a.location).map(([id]) => id).sort()).toEqual(
      ["MIS|ME-1", "MIS|ME-2", "MIS|ME-3", "MIS|ME-4", "MIS|ME-5", "MIS|R-1", "MIS|R-2", "MIS|R-3"],
    );
  });

  test("D-312: the three changes of theme, and the section of 0–19 complete and grouped by theme", () => {
    expect(dataset.axes["OCDE|STI-37"].theme).toBe("CIE");
    expect(dataset.axes["OCDE|STI-06"].theme).toBe("PRO");
    expect(dataset.axes["ECA|ECA-02"].theme).toBe("EDU");
    const view = buildMockView(dataset);
    expect(view.p3.demandsMid.top.map((r) => r.id)).toContain("OCDE|STI-37");
    expect(view.p3.demandsMid.top.map((r) => r.id)).not.toContain("OCDE|STI-27");
    const low = view.p3.demandsLow.flatMap((g) => g.rows);
    expect(low).toHaveLength(34);
    for (const g of view.p3.demandsLow) expect(g.rows.every((r) => (r.theme || "") === g.theme)).toBe(true);
    expect(dataset.meta.n_fuera_listas).toBe(61);
  });

  test("filters: one at a time, no figures, and the two notices of the gaps", () => {
    expect(mockFilterPatch("center", "X")).toEqual({ unit: "", subunit: "", center: "X" });
    const options = mockFilterOptions(dataset);
    expect([options.unit.length, options.subunit.length, options.center.length]).toEqual([24, 118, 25]);
    const withNotice = (notice) => Object.entries(dataset.filters.unit).find(([, v]) => v.gapNotice === notice)[0];
    for (const notice of ["noEvidence", "noGaps"]) {
      const view = buildMockView(dataset, mockFilterPatch("unit", withNotice(notice)));
      expect(view.p3.gapNotice).toBe(notice);
      expect(view.p3.gaps.full).toHaveLength(0);
      expect(view.p5).toBeNull();
      expect(view.graphs).toBeNull();
      expect(view.p1.full.every((r) => r.products === null)).toBe(true);
    }
    expect(buildMockView(dataset, { unit: "No existe", subunit: "", center: "" }).filtered).toBe(false);
  });

  test("the international collaboration marks the line, not the circle (D-314)", () => {
    const drawing = layoutGroupGraph(dataset.graphs.p1, dataset.groups, { width: 640, height: 680 });
    expect(drawing.edges.filter((e) => e.highlighted)).toHaveLength(dataset.graphs.p1.links.filter((l) => l[4]).length);
    expect(drawing.nodes.some((n) => "ring" in n)).toBe(false);
  });

  test("graphs: at most 15 groups per item and a drawing without overlaps at the widths of 1.440 and 1.280 px", () => {
    for (const [key, graph] of Object.entries(dataset.graphs)) {
      for (const it of graph.items) {
        const own = graph.links.filter((l) => l[0] === it.id);
        expect(own.length, `${key} ${it.id}`).toBeLessThanOrEqual(15);
        expect(it.hidden).toBe(it.total - own.length);
      }
      /* Widths of the graph at 1.440 and 1.280 px with the compact tables (F140). */
      for (const width of [GRAPH_WIDTHS[0], GRAPH_WIDTHS[1]]) {
        const circles = new Set(graph.links.map((l) => l[1])).size;
        const height = Math.round(Math.min(760, 520 + Math.max(0, circles - 40) * 3));
        const drawing = layoutGroupGraph(graph, dataset.groups, { width, height });
        const figures = legibility(drawing);
        expect([figures.nodePairs, figures.nodeItem], `${key} ${width}`).toEqual([0, 0]);
        expect(layoutGroupGraph(graph, dataset.groups, { width, height }).nodes.map((n) => [n.x, n.y])).toEqual(drawing.nodes.map((n) => [n.x, n.y]));
      }
    }
  });
});
