/*
 * F146 (D-329): the boards of the Atlas have a name in the URL (masa-critica, colaboracion, capacidades-de-base, agendas); the old routes
 * (board-1 to board-3, also under vri-udea) redirect keeping the query; the entry page shows the title and presentation of the Atlas above
 * the tabs; the home has the link to «Agendas y capacidades» first. Needs the server of Luis on 3000 (or another one in E2E_BASE_URL, for
 * example the local mode of the 3002); no bundle is read by the redirections.
 */
import { test, expect } from "@playwright/test";

if (process.env.E2E_BASE_URL) test.use({ baseURL: process.env.E2E_BASE_URL });

const TITLE = "Atlas de las ciencias, las tecnologías, las humanidades y las artes de la Universidad de Antioquia";
const BOARDS = [
  ["board-1", "masa-critica", "Masa crítica temática"],
  ["board-2", "colaboracion", "Colaboración, redes y hélices"],
  ["board-3", "capacidades-de-base", "Capacidades de base UdeA"],
];

test.describe("F146 URLs with a name", () => {
  for (const slug of ["atlas-udea", "vri-udea"]) {
    for (const [old, name] of BOARDS) {
      test(`/observatories/${slug}/${old} redirects to ${name} and keeps the query`, async ({ request }) => {
        const response = await request.get(`/observatories/${slug}/${old}?unit=Facultad+de+Medicina&source=mock`, { maxRedirects: 0 });
        expect([307, 308]).toContain(response.status());
        const location = new URL(response.headers().location, "http://x");
        expect(location.pathname).toBe(`/observatories/atlas-udea/${name}`);
        expect(Object.fromEntries(location.searchParams)).toEqual({ unit: "Facultad de Medicina", source: "mock" });
      });
    }
  }

  test("the Atlas and the old Atlas open in the agendas", async ({ request }) => {
    for (const path of ["/observatories/atlas-udea", "/observatories/vri-udea"]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(307);
      expect(new URL(response.headers().location, "http://x").pathname).toMatch(/^\/observatories\/(atlas|vri)-udea(\/agendas)?$/);
    }
    const final = await request.get("/observatories/atlas-udea");
    expect(final.url()).toMatch(/\/observatories\/atlas-udea\/agendas$/);
  });

  test("the entry page shows the title and presentation of the Atlas above the tabs, and the four tabs go to their names", async ({ page }) => {
    test.setTimeout(120000);
    await page.goto("/observatories/atlas-udea");
    await expect(page).toHaveURL(/\/observatories\/atlas-udea\/agendas$/);
    const title = page.getByRole("heading", { name: TITLE });
    await expect(title).toBeVisible();
    await expect(page.getByText("Universidad de Antioquia · Atlas de Capacidades 2026.")).toBeVisible();
    const tabs = page.getByRole("tab", { name: "Agendas y capacidades" });
    await expect(tabs).toHaveAttribute("aria-selected", "true");
    expect((await title.boundingBox()).y).toBeLessThan((await tabs.boundingBox()).y);
    for (const [, name, label] of BOARDS) {
      await page.getByRole("tab", { name: label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/observatories/atlas-udea/${name}$`), { timeout: 60000 });
      await expect(page.getByRole("tab", { name: label, exact: true })).toHaveAttribute("aria-selected", "true");
    }
    await page.getByRole("tab", { name: "Agendas y capacidades", exact: true }).click();
    await expect(page).toHaveURL(/\/observatories\/atlas-udea\/agendas$/, { timeout: 60000 });
  });

  test("the card of the Atlas in the observatories has the link to the agendas first", async ({ page }) => {
    await page.goto("/observatories");
    const links = page.getByRole("navigation", { name: /Tableros de/ }).getByRole("link");
    await expect(links).toHaveCount(4);
    await expect(links.first()).toHaveAttribute("href", "/observatories/atlas-udea/agendas");
    await expect(links.first()).toContainText("Agendas y capacidades");
    await expect(links.nth(1)).toHaveAttribute("href", "/observatories/atlas-udea/masa-critica");
  });
});
