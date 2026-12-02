/**
 * Source of the data of the board «Agendas y capacidades». The components only know this module, `view.js` and `engine.js`.
 *
 * By default it reads the bundle of quyca (`GET /observatories/atlas-udea/boards/agendas/bundle`, 02 §3.13) and calculates the board in the
 * browser (F142, D-313); with `source: "mock"` it reads the local test data built from the CSV files of B187 (F139), which only the tests use.
 *
 * @module lib/observatories/agendas/source
 */
import { OBSERVATORY_SLUG, getBoardBundle } from "@/lib/apis/observatory.api";
import { createAgendasEngine } from "./engine";
import { buildMockView, mockFilterOptions, mockFilterPatch } from "./view";

export const MOCK_SOURCE = "mock";
const MOCK_URL = "/observatories/atlas-udea/agendas/data";

/**
 * @param {{ signal?: AbortSignal, source?: string }} [options]
 * @returns {Promise<{ dataset: Object, mock: boolean, options: Object, filterPatch: Function, view: Function, timing: Object }>} `timing` has the
 *   milliseconds of the download and of the first calculation.
 */
export async function loadAgendas({ signal, source } = {}) {
  if (source === MOCK_SOURCE) {
    const response = await fetch(MOCK_URL, { signal });
    if (!response.ok) {
      const error = new Error(`Agendas test data request failed with ${response.status}`);
      error.status = response.status;
      throw error;
    }
    const dataset = await response.json();
    return { dataset, mock: !!dataset.mock, options: mockFilterOptions(dataset), filterPatch: mockFilterPatch, view: (filters) => buildMockView(dataset, filters), timing: {} };
  }
  const started = performance.now();
  const bundle = await getBoardBundle(OBSERVATORY_SLUG, "agendas", { signal });
  const downloaded = performance.now();
  /* Like the test data, the board has one filter at a time: choosing one clears the other two. */
  const engine = createAgendasEngine(bundle);
  return { ...engine, mock: false, filterPatch: mockFilterPatch, timing: { download: Math.round(downloaded - started), calculation: Math.round(performance.now() - downloaded) } };
}
