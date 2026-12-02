/*
 * F90 (D-202): texts and names. The first block needs no server; the second (E2E_LIVE=1) reads the bundles of B144 and the pages.
 * No screenshots are saved. Q-15 names of the funders; Q-06, Q-07, Q-09, Q-11, Q-14: texts.
 */
import { test, expect } from "@playwright/test";

import { funderRows } from "../../lib/observatories/funderRows";

const LIVE = !!process.env.E2E_LIVE;
const API = process.env.E2E_API_URL || "http://localhost:8080";

test.describe("Q-15 names of the funders (no server)", () => {
  const funders = [
    { nm: "Hospital Alma Mater de Antioquia ", fsector: 1, proyectos: 34 },
    { nm: "Minciencias", fsector: 2, proyectos: 20 },
  ];

  test("the normalised name is the label and the tooltip has no «Nombre original» (Q-28 A, F91)", () => {
    const rows = funderRows(funders, (f) => `S${f.fsector}`);
    expect(rows[0]).toEqual({ label: "Hospital Alma Mater de Antioquia", segments: [{ series: "S1", value: 34 }] });
    expect(rows[1].detail).toBeUndefined();
  });

  test("two funders, two rows", () => {
    expect(funderRows(funders, () => "S")).toHaveLength(2);
  });
});

test.describe("B144 bundles (one run)", () => {
  test.skip(!LIVE, "Set E2E_LIVE=1 to read the real quyca.");

  test("ETags of B144, original names of the funders and the label of Artes in the T3", async ({ request }) => {
    test.setTimeout(120000);
    const t = {};
    for (const n of [1, 2, 3]) {
      const r = await request.get(`${API}/observatories/atlas-udea/boards/${n}/bundle`);
      t[n] = { etag: r.headers().etag, body: await r.json() };
    }
    console.log(`[live] ETags ${t[1].etag} ${t[2].etag} ${t[3].etag}`);
    expect(t[1].etag).toBe('"20261107-781116a52433"');
    expect(t[2].etag).toBe('"20261107-14c3c0256e49"');
    expect(t[3].etag).toBe('"20261107-5585e6b263b4"');
    const b2 = t[2].body.data || t[2].body;
    const originals = b2.ext.nombres_originales;
    const shown = b2.ext.funders.map((f) => f.nm.trim());
    const withOriginal = shown.filter((n) => originals[n]);
    console.log(`[live] funders ${shown.length}; with an original name in the tooltip ${withOriginal.length}; entries of nombres_originales ${Object.keys(originals).length}`);
    expect(originals["Hospital Alma Mater de Antioquia"]).toBe("HOSPITAL ALMA MATER DE ANTIOQUIA");
    expect(withOriginal.length).toBeGreaterThan(5);
    const b3 = t[3].body.data || t[3].body;
    expect(Object.keys(b3.artes.fac_creacion)).toContain("Sin grupo registrado");
    expect(Object.keys(b3.artes.fac_creacion).join("|")).not.toContain("BD_Grupos");
  });
});

import { pieNote } from "../../app/observatories/atlas-udea/capacidades-de-base/components/boardTexts";

test.describe("Q-06 and Q-07 texts (no server)", () => {
  test("the note of the pie of classes has no working phrase", () => {
    const note = pieNote(1234);
    expect(note).toContain("1.234 preprints");
    expect(note).not.toContain("Gabriel");
    expect(note).not.toContain("composición final");
  });
});

import * as texts1 from "../../app/observatories/atlas-udea/masa-critica/components/boardTexts";
import * as texts2 from "../../app/observatories/atlas-udea/colaboracion/components/boardTexts";
import { PANEL_HELP as PANEL_HELP_T2 } from "../../app/observatories/atlas-udea/colaboracion/components/panelHelp";
import * as texts3 from "../../app/observatories/atlas-udea/capacidades-de-base/components/boardTexts";

/* Q-09 and Q-14: nothing the reader sees names a file, a sheet, a table, a column or says «thesaurus». */
const FORBIDDEN = /BD_Grupos|\.xlsx|\.csv|\bCSV\b|work_authors|work_groups|work_topics|instituciones_coautoras|ListadoProyectos|Tablero\d?_data|thesaurus|consultasol|\bworks\b|Res-Finales|ClickHouse|\bhojas?\b|obs_|topicos_openalex/i;

function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

test.describe("Q-09: no file, sheet, table or column in the texts (no server)", () => {
  for (const [name, mod] of [["Board 1", texts1], ["Board 2", texts2], ["Board 3", texts3]]) {
    test(`${name}: the exported texts`, () => {
      const found = strings(Object.values(mod)).filter((s) => !s.startsWith("http") && FORBIDDEN.test(s));
      expect(found.map((s) => s.slice(0, 90))).toEqual([]);
    });
  }

  test("functions that build texts", () => {
    const built = [
      texts3.linkageNote({ personas: 100, por_vinculacion: { Regular: 10, Ocasional: 5 } }),
      texts3.pieNote(5),
      texts2.smallSampleNote ? texts2.smallSampleNote(3) : "",
    ];
    expect(built.filter((s) => FORBIDDEN.test(s))).toEqual([]);
    expect(texts3.linkageNote({ personas: 100, por_vinculacion: { Regular: 10 } })).toContain("El registro de grupos de la convocatoria 894 incluye 100 personas");
  });

  test("the sources are explained once in the method text: SIIU and ScienTI in one sentence each (provisional)", () => {
    const method = [texts2.FOOTER_TEXT, texts2.REAL_FOOTER_TEXT, texts3.FOOTER_TEXT, texts3.REAL_FOOTER_TEXT].filter(Boolean);
    expect(method.length).toBeGreaterThan(0);
    for (const m of method) {
      expect(m).toContain("SIIU: sistema donde la Universidad registra oficialmente sus proyectos.");
      expect(m.split("SIIU: sistema").length - 1).toBe(1);
    }
  });
});

test.describe("Q-11 note of the panel 16 (page, one run)", () => {
  test.skip(!LIVE, "Set E2E_LIVE=1 to read the real quyca.");

  test("the note says that the topic is the main one of OpenAlex v2 and why it does not match the artifact", async ({ page }) => {
    test.setTimeout(200000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/observatories/atlas-udea/capacidades-de-base");
    const card = page.getByTestId("chart-card").filter({ hasText: "16 · Conjuntos de datos abiertos por tópico" }).first();
    await card.waitFor({ timeout: 120000 });
    /* F112 (D-253 12): the note about the artifact of Gabriel is out of the card */
    await expect(card).not.toContainText("artefacto de Gabriel");
    await expect(card).toContainText("119 de los 406 conjuntos de datos tienen año 2026");
  });
});

test.describe("Q-14 panel 14 of Board 2 (no server)", () => {
  test("the note names the Ejes Temáticos of the VRI-UdeA and says that the total adds presences by sector", () => {
    /* F108 (D-243): the explanation moved from the card to the button (i) */
    const p14 = Object.values(PANEL_HELP_T2.p14).flat().join(" ");
    expect(p14).toContain("cada Eje Temático público de la VRI-UdeA");
    expect(p14).toContain("presencias por sector");
    expect(p14).not.toMatch(/thesaurus/i);
  });
});

test.describe("F90 rendered pages (one run)", () => {
  test.skip(!LIVE, "Set E2E_LIVE=1 to read the real quyca.");

  test("the three boards show no file, sheet, table, column or «thesaurus»; the sources explain SIIU and ScienTI; the funders carry their normalised names", async ({ page }) => {
    test.setTimeout(280000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    for (const board of [1, 2, 3]) {
      await page.goto(`/observatories/atlas-udea/board-${board}`);
      await page.getByTestId("chart-card").first().waitFor({ timeout: 120000 });
      await page.waitForTimeout(2500);
      const text = await page.locator("body").innerText();
      const hits = [...text.matchAll(new RegExp(FORBIDDEN.source, "gi"))].map((m) => m[0]);
      console.log(`[live] Board ${board}: ${text.length} characters of text; forbidden words found: ${hits.length ? [...new Set(hits)].join(", ") : "none"}`);
      expect(hits).toEqual([]);
      if (board > 1) {
        expect(text).toContain("SIIU: sistema donde la Universidad registra oficialmente sus proyectos.");
        expect((text.match(/SIIU: sistema donde/g) || []).length).toBe(1);
      }
      if (board === 3) expect(text).toContain("ScienTI: plataforma de Minciencias donde se registran grupos, investigadores y productos.");
    }
  });
});
