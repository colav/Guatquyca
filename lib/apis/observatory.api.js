/**
 * API helpers for the observatories (Atlas UdeA boards).
 *
 * The endpoints live in quyca under /observatories (02 §3.11 and §3.12). They are public, so the
 * requests send no credentials. The bundle is served with `Cache-Control: no-cache` and an ETag:
 * the browser revalidates it by itself (If-None-Match) and a 304 is transparent for this code.
 *
 * @module lib/apis/observatory.api
 */

const API = process.env.NEXT_PUBLIC_CLIENT_API;

/** Slug of the observatory in the API routes (B171, D-285): `atlas-udea`; the backend keeps `vri-udea` as an alias. Single source for every call. */
export const OBSERVATORY_SLUG = "atlas-udea";

const ENDPOINTS = {
  bundle: (slug, board) => `/observatories/${slug}/boards/${board}/bundle`,
  cut: (slug) => `/observatories/${slug}/cut`,
};

/**
 * Reads the error of a failed response and builds an Error with `status` and, when the body has
 * one, the stable `code` (observatory_not_loaded, observatory_not_configured).
 *
 * @param {Response} response
 * @returns {Promise<Error>}
 */
async function apiError(response) {
  let body = {};
  try {
    body = await response.json();
  } catch {
    /* The body is not JSON: only the status is known. */
  }
  const error = new Error(body.error || `Observatory request failed with ${response.status}`);
  error.status = response.status;
  if (body.code) error.code = body.code;
  return error;
}

/**
 * Runs fetch and marks the failures that never got a response (offline, DNS, CORS, backend down).
 *
 * @param {string} url
 * @param {RequestInit} [options]
 * @returns {Promise<Response>}
 */
async function request(url, options) {
  try {
    return await fetch(url, options);
  } catch (cause) {
    if (cause && cause.name === "AbortError") throw cause;
    const error = new Error("The observatory service did not answer.");
    error.isNetwork = true;
    throw error;
  }
}

/**
 * Reads the JSON body. A body that is cut halfway (the connection closes while the 2.5 to 10 MB
 * package is downloading) is a network failure, not a server error: it is marked `isNetwork`.
 *
 * @param {Response} response
 * @returns {Promise<Object>}
 */
async function readJson(response) {
  try {
    return await response.json();
  } catch (cause) {
    if (cause && cause.name === "AbortError") throw cause;
    const error = new Error("The download of the observatory data was interrupted.");
    error.isNetwork = true;
    throw error;
  }
}

/**
 * Data package of a board (02 §3.11): one JSON without envelope, in the shape of the artifacts.
 * A failure of the network (no answer, or the body cut halfway) is tried once more before it is
 * reported; HTTP errors are not retried.
 *
 * @param {string} slug - Observatory (`OBSERVATORY_SLUG`; `vri-udea` is still accepted by the backend as an alias).
 * @param {number|string} board - 1, 2 or 3; `"agendas"` is the board «Agendas y capacidades» (02 §3.13).
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<Object>} bundle
 * @throws {Error} With `status` (404, 503, 500…) and `code` when the server sends one.
 */
export async function getBoardBundle(slug, board, { signal } = {}) {
  const url = `${API}${ENDPOINTS.bundle(slug, board)}`;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await request(url, { signal });
      if (!response.ok) throw await apiError(response);
      return await readJson(response);
    } catch (error) {
      if (!error.isNetwork || attempt >= 1) throw error;
    }
  }
}

/**
 * Cut-off of the loaded data (02 §3.12); `texto` is the footer of the three boards.
 *
 * @param {string} slug
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<Object>} the `data` object ({ load_id, texto, … }).
 * @throws {Error} With `status` and `code`.
 */
export async function getCutoff(slug, { signal } = {}) {
  const response = await request(`${API}${ENDPOINTS.cut(slug)}`, { signal });
  if (!response.ok) throw await apiError(response);
  const body = await response.json();
  return body.data;
}
