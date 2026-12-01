/**
 * Source of the data of the board «Agendas y capacidades» (F139). The components only know this module and `view.js`: when the
 * contract of the bundle exists (02, D-313), the real source replaces these two files and the components stay as they are.
 *
 * [mock] Today the only source is the local test data built from the CSV files of B187 (`tools/observatories/build-agendas-mock.mjs`).
 *
 * @module lib/observatories/agendas/source
 */
import { buildMockView, mockFilterOptions, mockFilterPatch } from "./view";

const MOCK_URL = "/observatories/atlas-udea/agendas/data";

/**
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<{ dataset: Object, mock: boolean, options: Object, filterPatch: Function, view: Function }>}
 */
export async function loadAgendas({ signal } = {}) {
  const response = await fetch(MOCK_URL, { signal });
  if (!response.ok) {
    const error = new Error(`Agendas test data request failed with ${response.status}`);
    error.status = response.status;
    throw error;
  }
  const dataset = await response.json();
  return {
    dataset,
    mock: !!dataset.mock,
    options: mockFilterOptions(dataset),
    filterPatch: mockFilterPatch,
    view: (filters) => buildMockView(dataset, filters),
  };
}
