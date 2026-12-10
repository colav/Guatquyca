// @ts-check
const { defineConfig } = require("@playwright/test");

/**
 * Configuration of the tests of the open data viewer (/datos). Like the one of the observatories, it
 * does not start a server: the unit tests need none and the smoke test uses the one already running
 * on DATOS_BASE_URL (localhost:3000 by default).
 */
module.exports = defineConfig({
  testDir: "./tests/datos",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 120 * 1000,
  expect: { timeout: 30 * 1000 },
  use: { baseURL: process.env.DATOS_BASE_URL || "http://localhost:3000", trace: "off" },
  projects: [{ name: "chromium", use: { browserName: "chromium", viewport: { width: 1440, height: 900 } } }],
});
