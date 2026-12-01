/*
 * F139: minimal tests of the page of the board «Agendas y capacidades» (load, change of tab, «Ver lista completa» and notices).
 * [mock] They need the dev server of Luis on 3000 (D-100), running from the folder that has this board, and the local test data. They
 * are skipped when nothing listens or when the server does not have the route.
 */
import { test, expect } from "@playwright/test";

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

async function open(page, query = "") {
  await page.goto(`${ROUTE}${query}`);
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
  await expect(page.getByTestId("method-notes")).toContainText("{fecha_corte}");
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

test("«Ver lista completa» shows every item and goes back to the top 10", async ({ page }) => {
  await open(page);
  const ranking = page.getByTestId("ranking-p1");
  await ranking.getByRole("button", { name: "Ver lista completa (246)" }).click();
  await expect(ranking.getByTestId("axis-name")).toHaveCount(246);
  await expect(ranking).toContainText("Cumple; fuera por el tope del tema");
  await ranking.getByRole("button", { name: "Ver los diez primeros" }).click();
  await expect(ranking.getByTestId("axis-name")).toHaveCount(10);
});

test("with a filter, the two notices of the gaps are told apart; «Quitar filtros» goes back", async ({ page }) => {
  await open(page, "?tab=p3");
  const data = await (await page.request.get(`${ROUTE}/data`)).json();
  for (const [notice, text] of [["noEvidence", "Con este filtro no hay datos suficientes para evaluar brechas"], ["noGaps", "Con este filtro hay datos, pero ningún eje cumple los criterios de brecha."]]) {
    const unit = Object.entries(data.filters.unit).find(([, v]) => v.gapNotice === notice)[0];
    await page.goto(`${ROUTE}?tab=p3&unit=${encodeURIComponent(unit)}`);
    await expect(page.getByTestId(`notice-${notice}`)).toContainText(text, { timeout: 60000 });
    await expect(page.getByTestId("mock-filtered")).toContainText(unit);
  }
  await page.getByTestId("filters-reset").click();
  await expect(page.getByTestId("mock-filtered")).toHaveCount(0);
  await expect(page.getByTestId("ranking-gaps").getByTestId("axis-name")).toHaveCount(10);
});
