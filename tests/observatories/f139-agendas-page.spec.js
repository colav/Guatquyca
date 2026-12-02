/*
 * F139: minimal tests of the page of the board «Agendas y capacidades» (load, change of tab, «Ver lista completa» and notices).
 * [mock] They need the dev server of Luis on 3000 (D-100), running from the folder that has this board, and the local test data. They
 * are skipped when nothing listens or when the server does not have the route. Updated by F140, F140b, F140c, F141 and F142 (they open the page with `?source=mock`).
 */
import { test, expect } from "@playwright/test";

import { documentName } from "../../app/observatories/atlas-udea/agendas/components/agendaTexts";

const ROUTE = "/observatories/atlas-udea/agendas";

test.beforeAll(async () => {
  let reason = "";
  try {
    const response = await fetch(`http://localhost:3000${ROUTE}/data`, { signal: AbortSignal.timeout(90000) });
    if (!response.ok) reason = `The server on 3000 answers ${response.status} to ${ROUTE}/data: it must run from the folder of this branch, with the test data built.`;
  } catch {
    reason = "Nothing listens on localhost:3000: ask Luis to start `npm run dev`.";
  }
  test.skip(!!reason, reason);
});

/* The test data are read with `?source=mock`: without it the board reads the bundle of quyca (F142). */
async function open(page, query = "") {
  await page.goto(`${ROUTE}${query ? `${query}&source=mock` : "?source=mock"}`);
  await expect(page.getByTestId("mock-tag")).toBeVisible({ timeout: 90000 });
}

test("the page loads with its tab first, the sentence, the top 10 and the graph", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await expect(page.getByRole("tab").first()).toHaveText("Agendas y capacidades");
  await expect(page.getByRole("tab").first()).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Agendas públicas y capacidades de investigación de la UdeA" })).toBeVisible();
  await expect(page.getByTestId("agendas-headline")).toContainText("los ejes donde más coinciden las agendas públicas y las fortalezas de la UdeA son «");
  await expect(page.getByTestId("ranking-p1").getByTestId("axis-name")).toHaveCount(10);
  await expect(page.getByTestId("group-graph").getByTestId("graph-item")).toHaveCount(10);
  await expect(page.getByTestId("method-notes")).toContainText("Universo.");
  await expect(page.getByTestId("method-notes")).not.toContainText("{");
  await expect(page.getByTestId("cut-sources")).toHaveCount(0);
  await expect(page.getByTestId("filters")).not.toContainText("Años");
  expect(errors).toEqual([]);
});

test("changing the inner tab keeps it in the URL; the gaps, the demands, the themes and the sectors are there", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Brechas" }).click();
  await expect(page).toHaveURL(/tab=p3/);
  await expect(page.getByTestId("ranking-gaps").getByTestId("axis-name")).toHaveCount(10);
  await expect(page.getByTestId("demands-note")).toBeVisible();
  await expect(page.getByTestId("ranking-demands-mid").getByTestId("axis-name")).toHaveCount(10);
  await expect(page.getByTestId("demands-low").getByTestId("axis-name")).toHaveCount(34);
  await page.getByRole("tab", { name: "Articulación entre áreas" }).click();
  await expect(page.getByTestId("ranking-p5").getByTestId("theme-name")).toHaveCount(14);
  await expect(page.getByText("Tema de un solo eje: no se calcula articulación entre ejes.")).toBeVisible();
  await page.getByRole("tab", { name: "Gobierno, empresa, ONG y hospitales" }).click();
  for (const name of ["Gobierno", "Empresa", "ONG y sin ánimo de lucro", "Hospitales y clínicas"]) {
    await page.getByRole("tab", { name, exact: true }).click();
    await expect(page.getByTestId("ranking-p6").getByTestId("axis-name")).toHaveCount(10);
  }
});

test("the complete list only has the axes that meet the criteria and goes back to the top 10 (D-315)", async ({ page }) => {
  await open(page);
  const ranking = page.getByTestId("ranking-p1");
  await ranking.getByRole("button", { name: "Ver todos los ejes que cumplen los criterios (64)" }).click();
  await expect(ranking.getByTestId("axis-name")).toHaveCount(64);
  await expect(ranking.getByTestId("capped-out")).toHaveCount(39);
  await expect(ranking.getByTestId("capped-out").first()).toHaveText("Fuera del top por el tope de 2 ejes por tema");
  await expect(ranking).not.toContainText("Estado en la regla");
  /* D-318: «Top 10» has the number of the top 10 and of the graph; it is empty for the rest. */
  await expect(ranking.locator("thead th").nth(1)).toHaveText("Top 10");
  const numbers = await ranking.locator("tbody tr.ant-table-row td:nth-child(2)").allTextContents();
  expect(numbers.filter(Boolean)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
  const left = ranking.locator("tbody tr.ant-table-row").filter({ has: page.getByTestId("capped-out") });
  expect((await left.locator("td:nth-child(2)").allTextContents()).every((t) => t === "")).toBe(true);
  await expect(ranking).not.toContainText("PDD dptal");
  await expect(page.getByRole("switch")).toHaveCount(0);
  await ranking.getByRole("button", { name: "Ver los diez primeros" }).click();
  await expect(ranking.getByTestId("axis-name")).toHaveCount(10);
  await page.getByRole("tab", { name: "Subcampos reconocidos" }).click();
  await expect(ranking.locator("thead")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ver todos los subcampos reconocidos (18)" })).toBeVisible();
  await page.getByTestId("ranking-p4").getByRole("button", { name: "Ayuda de la lista completa" }).focus();
  await expect(page.getByRole("tooltip").filter({ hasText: "en categoría líder, consolidado o en consolidación" })).toBeVisible();
});

test("a click on a row or a square focuses the graph; another click or the background goes back (D-314)", async ({ page }) => {
  await open(page);
  const graph = page.getByTestId("group-graph");
  const circles = graph.getByTestId("graph-group");
  await expect(circles.first()).toBeVisible();
  const all = await circles.count();
  const row = page.getByTestId("ranking-p1").getByTestId("focus-row").first();
  /* Keyboard from the table. */
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await expect(graph).not.toHaveAttribute("data-focus", "");
  expect(await circles.count()).toBeLessThan(all);
  await page.keyboard.press("Enter");
  await expect(circles).toHaveCount(all);
  /* A cell of the row, outside the name. */
  await page.getByTestId("ranking-p1").locator("tbody tr.ant-table-row").nth(1).locator("td").nth(3).click();
  await expect(graph.locator('[data-testid="graph-item"][aria-pressed="true"]')).toHaveCount(1);
  await graph.click({ position: { x: 4, y: 4 } });
  await expect(graph).toHaveAttribute("data-focus", "");
  /* The square of the graph. */
  const square = graph.getByTestId("graph-item").nth(2).locator("rect");
  await square.click();
  await expect(graph).not.toHaveAttribute("data-focus", "");
  await square.click();
  await expect(circles).toHaveCount(all);
  await expect(graph.locator('[data-testid="graph-edge"][data-international="1"]').first()).toBeVisible();
});

test("tab 5: the same focus by theme, no button, and the production by area in each row", async ({ page }) => {
  await open(page, "?tab=p5");
  const ranking = page.getByTestId("ranking-p5");
  const graph = page.getByTestId("group-graph");
  await ranking.getByTestId("focus-row").first().click();
  await expect(graph).not.toHaveAttribute("data-focus", "");
  await expect(ranking.getByRole("button", { name: /Ver todos/ })).toHaveCount(0);
  await ranking.locator(".ant-table-row-expand-icon").first().click();
  await expect(ranking.getByTestId("theme-areas")).toContainText("Humanidades (incluye artes)");
  await expect(page.getByTestId("graph-legend")).toContainText("Ciencias médicas y de la salud");
});

test("the card of an axis opens with the pointer, the keyboard and the square of the graph (D-317)", async ({ page }) => {
  await open(page);
  const data = await (await page.request.get(`${ROUTE}/data`)).json();
  const name = page.getByTestId("ranking-p1").getByTestId("axis-name").first();
  const axis = data.axes[await name.getAttribute("data-axis")];
  await expect(name).toHaveText(axis.shortName);
  const card = page.getByTestId("axis-card").filter({ visible: true });
  const check = async () => {
    for (const text of [axis.name, `${documentName(axis.doc)} · ${axis.level}`, axis.code, "Ubicación en el documento", data.themes[axis.theme]]) {
      await expect(card).toContainText(text);
    }
  };
  const away = async () => {
    await page.mouse.move(2, 2);
    await page.evaluate(() => document.activeElement?.blur());
    await expect(card).toHaveCount(0);
  };
  await name.hover();
  await check();
  await away();
  await page.getByTestId("ranking-p1").getByTestId("focus-row").first().focus();
  await check();
  await away();
  await page.getByTestId("group-graph").getByTestId("graph-item").first().focus();
  await check();
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 820, height: 1000 } });
  test("a tap on the name opens the card", async ({ page }) => {
    await open(page);
    await page.getByTestId("ranking-p1").getByTestId("axis-name").first().tap();
    await expect(page.getByTestId("axis-card").filter({ visible: true })).toContainText("Ubicación en el documento");
  });
  test("a tap opens the card of a square of the graph and of an axis that is not in the graph", async ({ page }) => {
    await open(page);
    const card = page.getByTestId("axis-card").filter({ visible: true });
    await page.getByTestId("group-graph").getByTestId("graph-item").nth(1).locator("rect").tap();
    await expect(card).toContainText("Código");
    await open(page, "?tab=p3");
    const name = page.getByTestId("demands-low").getByTestId("axis-name").first();
    await name.tap();
    await expect(card).toContainText("Código");
  });
});

test("with a filter, the two notices of the gaps are told apart; «Quitar filtros» goes back", async ({ page }) => {
  await open(page, "?tab=p3");
  const data = await (await page.request.get(`${ROUTE}/data`)).json();
  for (const [notice, text] of [["noEvidence", "Con este filtro no hay datos suficientes para evaluar brechas"], ["noGaps", "Con este filtro hay datos, pero ningún eje cumple los criterios de brecha."]]) {
    const unit = Object.entries(data.filters.unit).find(([, v]) => v.gapNotice === notice)[0];
    await page.goto(`${ROUTE}?tab=p3&source=mock&unit=${encodeURIComponent(unit)}`);
    await expect(page.getByTestId(`notice-${notice}`)).toContainText(text, { timeout: 60000 });
    await expect(page.getByTestId("mock-filtered")).toContainText(unit);
  }
  await page.getByTestId("filters-reset").click();
  await expect(page.getByTestId("mock-filtered")).toHaveCount(0);
  await expect(page.getByTestId("ranking-gaps").getByTestId("axis-name")).toHaveCount(10);
});
