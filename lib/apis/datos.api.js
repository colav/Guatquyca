/**
 * Single adapter of the table viewer (/datos) to the `/datos/` endpoints of quyca (contract 02 §2
 * and §4). Server only: the browser never calls these endpoints. Every failure becomes a typed
 * `DataError`.
 *
 * Quyca limits the queries per visitor, so every request for data carries the IP of the visitor
 * (`visitor`) in `X-Forwarded-For` and is not cached: quyca has the cache. The version and the catalog
 * are the same for everybody and are cached here; they go without the IP because Next keys its cache
 * by the headers, which would keep one copy per visitor.
 *
 * @module lib/apis/datos.api
 */
import http from "node:http";
import https from "node:https";

import { selectorOption } from "../catalog/selector";

export const MAX_OFFSET = 100000;
export const PAGE_SIZES = [10, 20, 50, 100];
const PREFIX = "/datos";
const SHARED_REVALIDATE_SECONDS = 300;
const TIMEOUT_MS = 35000; // above the 30 s that quyca gives to a query
const DOWNLOADS_TIMEOUT_MS = 90000; // `/descargas` counts by year per file and quyca may queue it (F26: at least 60 s)
const CSV_TIMEOUT_MS = 120000; // until the file starts; a large one then takes what the visitor needs
const ERROR_TYPES = ["validacion", "limite", "pesada", "servidor"];

export class DataError extends Error {
  /**
   * @param {"validacion"|"limite"|"pesada"|"servidor"|"red"} type - `red` means no answer from quyca.
   * @param {string} message
   * @param {{ status?: number, retryAfter?: number, total?: number, max?: number }} [extra] - `total` and `max`:
   *   rows of a CSV that quyca rejects for being too long, and the most it admits.
   */
  constructor(type, message, { status, retryAfter, total, max } = {}) {
    super(message);
    this.name = "DataError";
    this.type = type;
    this.status = status;
    this.retryAfter = retryAfter;
    this.total = total;
    this.max = max;
  }
}

/**
 * Plain object of an error, safe to send to a client component or in a JSON answer.
 *
 * @param {Error} error
 * @returns {{ type: string, message: string, status: number|null, retryAfter: number|null, total: number|null,
 *   max: number|null }}
 */
export function describeError(error) {
  if (!(error instanceof DataError)) {
    console.error("[datos] unexpected error:", error);
    return { type: "servidor", message: "", status: null, retryAfter: null, total: null, max: null };
  }
  const { type, message, status = null, retryAfter = null, total = null, max = null } = error;
  return { type, message, status, retryAfter, total, max };
}

/**
 * IP of the visitor as the request to this site brings it. The whole chain is forwarded: quyca reads
 * it from the right.
 *
 * @param {Headers} headers - Headers of the incoming request.
 * @returns {string|undefined}
 */
export function visitorIp(headers) {
  return headers.get("x-forwarded-for") || headers.get("x-real-ip") || undefined;
}

/**
 * Page and page size of the URL, normalized to what quyca accepts.
 *
 * @param {number|string} [page]
 * @param {number|string} [max] - One of PAGE_SIZES; any other value means 10.
 * @returns {{ page: number, max: number, beyondCap: boolean }}
 */
export function toPaging(page, max) {
  const size = PAGE_SIZES.includes(Number(max)) ? Number(max) : PAGE_SIZES[0];
  const number = Number.parseInt(page, 10) > 0 ? Number.parseInt(page, 10) : 1;
  return { page: number, max: size, beyondCap: (number - 1) * size > MAX_OFFSET };
}

/**
 * Rows that the pagination can reach: quyca rejects `(page - 1) * max` above MAX_OFFSET.
 *
 * @param {number} count - Rows that match the filters.
 * @param {number} max - Page size.
 * @returns {number}
 */
export function reachableRows(count, max) {
  return Math.min(count, (Math.floor(MAX_OFFSET / max) + 1) * max);
}

/**
 * Query string of quyca: an array repeats the parameter (any of the values).
 *
 * @param {Object<string, string|number|string[]>} params
 * @returns {string}
 */
export function buildQuery(params) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of [].concat(value)) {
      if (item !== undefined && item !== null && item !== "") query.append(key, item);
    }
  }
  return query.toString();
}

function urlOf(path, params) {
  const query = buildQuery(params);
  return `${process.env.API_URL}${PREFIX}${path}${query ? `?${query}` : ""}`;
}

function noAnswer(path, cause) {
  console.error(`[datos] no answer from ${path}:`, cause?.name, cause?.cause?.code ?? cause?.code ?? "");
  return new DataError("red", "El servicio de datos no respondió.");
}

/** Typed error of an answer of quyca that is not a success. */
function rejected(path, status, body, retryAfterHeader) {
  const detail = typeof body?.error === "string" ? body.error : "";
  console.error(`[datos] ${status} on ${path} ${detail}`);
  // Without `tipo` the answer is not of the contract (a proxy, or a quyca without these endpoints).
  let type = ERROR_TYPES.includes(body?.tipo) ? body.tipo : "servidor";
  if (status === 429) type = "limite";
  const retryAfter = Number.parseInt(retryAfterHeader, 10);
  const total = Number.isInteger(body?.total) ? body.total : undefined;
  const max = Number.isInteger(body?.max) ? body.max : undefined;
  return new DataError(type, detail, { status, retryAfter: retryAfter > 0 ? retryAfter : undefined, total, max });
}

/** Codes of a connection that quyca closed while it was idle: the same GET can be asked again on a new one. */
const CLOSED_CONNECTION = ["UND_ERR_SOCKET", "ECONNRESET"];

/** GET with one retry when the kept-alive connection had been closed by quyca (F29: seen as «no answer» in the tests). */
async function fetchOnce(url, init, timeout) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
  } catch (cause) {
    if (!CLOSED_CONNECTION.includes(cause?.cause?.code ?? cause?.code)) throw cause;
    return fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
  }
}

async function request(path, params = {}, { visitor, timeout = TIMEOUT_MS, ...options } = {}) {
  const url = urlOf(path, params);
  const headers = visitor ? { "X-Forwarded-For": visitor } : undefined;
  let response;
  try {
    response = await fetchOnce(url, { ...options, headers }, timeout);
  } catch (cause) {
    throw noAnswer(path, cause);
  }
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  throw rejected(path, response.status, body, response.headers.get("retry-after"));
}

async function requestJson(path, params, options) {
  const response = await request(path, params, options);
  try {
    return await response.json();
  } catch {
    throw new DataError("red", "La respuesta del servicio de datos llegó incompleta.");
  }
}

/** The same answer for every visitor: cached for a short time. */
const requestShared = (path, params) => requestJson(path, params, { next: { revalidate: SHARED_REVALIDATE_SECONDS } });

/** An answer for one visitor: never cached here. */
const requestData = (path, params, visitor) => requestJson(path, params, { cache: "no-store", visitor });

/**
 * Current load of the data.
 *
 * @returns {Promise<{ load_id: string, fecha_corte: string, fecha_publicacion: string }>}
 */
export function getVersion() {
  return requestShared("/version");
}

/** Catalog that quyca enforces. */
export function getCatalog() {
  return requestShared("/catalogo");
}

/**
 * One page of a theme; each row brings the key and its `title`. Without `sort` quyca uses the order of the
 * theme, which may have more columns than a `sort` admits.
 *
 * @param {string} theme
 * @param {{ filtros?: Object, fields?: string[], sort?: string, page?: number|string, max?: number|string,
 *   visitor?: string }} [options] - `fields`: columns of the catalog to bring.
 * @returns {Promise<{ data: Object[], meta: { count: number, page: number, max: number, load_id: string } }>}
 */
export function listRows(theme, { filtros = {}, fields, sort, page, max, visitor } = {}) {
  const paging = toPaging(page, max);
  const params = { ...filtros, fields: fields?.join(","), sort, page: paging.page, max: paging.max };
  return requestData(`/${theme}`, params, visitor);
}

/**
 * Options of a selector: `/sugerir` of the other theme (contract 02 rule 27), by name or by ID. One query, with no
 * total and no pages.
 *
 * @param {Object} selector - `selector` of the column of the catalog.
 * @param {{ text?: string, ids?: string[], variant?: number, visitor?: string }} search - `variant`: index as
 *   `/sugerir` numbers it (`suggestVariant`). `/sugerir` does not tell the variant of an ID either.
 * @returns {Promise<{ value: string, label: string, name: string }[]>}
 */
export async function findSelectorOptions(selector, { text, ids, variant, visitor } = {}) {
  const params = ids ? { ids: ids.join(",") } : { q: text, variante: variant };
  const { data } = await requestData(`/${selector.tema}/sugerir`, params, visitor);
  return data.map((row) => selectorOption(selector, { ...row, [selector.valor]: row[selector.valor] ?? row.id }));
}

/**
 * Rows per value of several columns in one call, also of list columns.
 *
 * @param {string} theme
 * @param {string[]} columns - Up to 6.
 * @returns {Promise<Object<string, { groups: { value: *, count: number }[], truncado: boolean }>>} By column.
 */
export async function countBy(theme, columns, filtros = {}, { visitor } = {}) {
  const body = await requestData(`/${theme}/conteos`, { ...filtros, by: columns.join(",") }, visitor);
  return byColumn(body);
}

/** With one column quyca answers without the `facetas` level. */
const byColumn = (body) => body.facetas ?? { [body.by]: { groups: body.groups, truncado: body.truncado } };

/**
 * Values of the filters that take their options from another theme (contract 02 rule 15). They are the
 * same for everybody, so they are cached like the catalog. Places are asked for Colombia only: the
 * whole list passes the 1.000 values that quyca returns.
 *
 * @param {string} theme
 * @param {string[]} columns
 * @returns {Promise<Object<string, { groups: { value: *, count: number }[], truncado: boolean }>>} By column.
 */
export async function getOptions(theme, columns) {
  const places = columns.every((column) => column === "state" || column === "city");
  const params = { ...(places && { country_code: "CO" }), by: columns.join(",") };
  return byColumn(await requestShared(`/${theme}/conteos`, params));
}
/**
 * One row with its `detalle` sections.
 *
 * @param {string} theme
 * @param {string} id - It travels as a parameter: some ids have slashes.
 * @param {{ visitor?: string }} [options]
 * @returns {Promise<{ data: Object, detalle: Object<string, Object[]>, meta: { load_id: string } }>}
 */
export function getDetail(theme, id, { visitor } = {}) {
  return requestData(`/${theme}/detalle`, { id }, visitor);
}

/**
 * Size of the CSV of a view, to warn before a large download.
 *
 * @param {string} theme
 * @param {{ filtros?: Object, fields?: string[], sort?: string, tabla?: string, sep?: string, visitor?: string }} [options]
 *   `tabla`: a related table of the detail instead of the theme. `sep`: `punto_y_coma` for Excel in Spanish.
 * @returns {Promise<{ total: number, max: number, grande: boolean, bytes_estimados: number, max_bytes: number }>}
 */
export function estimateCsv(theme, { filtros = {}, fields, sort, tabla, sep, visitor } = {}) {
  return requestData(`/${theme}/csv/estimar`, { ...filtros, fields: fields?.join(","), sort, tabla, sep }, visitor);
}

/**
 * Files of a view with their parts, relations and scripts for Excel and Power BI (contract 02 rule 32). The URLs come
 * absolute, with the public host of the API.
 *
 * @param {string} theme
 * @param {{ filtros?: Object, fields?: string[], sort?: string, tablas?: string[], visitor?: string }} [options] - `tablas`: only these
 *   files (F30); without it, all.
 * @returns {Promise<{ tema: string, archivos: Object[], relaciones: Object[], power_query: string, python: string,
 *   sugerencia?: string }>}
 */
export function getDownloads(theme, { filtros = {}, fields, sort, tablas, visitor } = {}) {
  return requestJson(`/${theme}/descargas`, { ...filtros, fields: fields?.join(","), sort, tablas: tablas?.join(",") }, { cache: "no-store", visitor, timeout: DOWNLOADS_TIMEOUT_MS });
}

/** Body of an answer as it arrives, read only as fast as it is sent on. */
function relay(incoming) {
  const parts = incoming[Symbol.asyncIterator]();
  return new ReadableStream({
    async pull(controller) {
      const { value, done } = await parts.next();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    // The visitor left: quyca frees the download.
    cancel() {
      incoming.destroy();
    },
  });
}

/**
 * CSV of a view, relayed by parts with the compression of quyca. It uses `node:http` because `fetch`
 * decompresses the answer.
 *
 * @param {string} theme
 * @param {{ filtros?: Object, fields?: string[], sort?: string, tabla?: string, sep?: string, visitor?: string,
 *   gzip?: boolean, signal?: AbortSignal }} [options] - `gzip`: the visitor accepts it; the others as `estimateCsv`.
 * @returns {Promise<Response>}
 */
export function openCsv(theme, { filtros = {}, fields, sort, tabla, sep, visitor, gzip = false, signal } = {}) {
  const path = `/${theme}/csv`;
  const url = new URL(urlOf(path, { ...filtros, fields: fields?.join(","), sort, tabla, sep }));
  const headers = { "Accept-Encoding": gzip ? "gzip" : "identity", ...(visitor && { "X-Forwarded-For": visitor }) };

  return new Promise((resolve, reject) => {
    const outgoing = (url.protocol === "https:" ? https : http).get(url, { headers, signal });
    const timer = setTimeout(() => outgoing.destroy(new Error("timeout")), CSV_TIMEOUT_MS);
    outgoing.on("error", (cause) => {
      clearTimeout(timer);
      reject(noAnswer(path, cause));
    });
    outgoing.on("response", async (incoming) => {
      clearTimeout(timer);
      const status = incoming.statusCode;
      if (status >= 200 && status < 300) {
        resolve(new Response(relay(incoming), { status, headers: incoming.headers }));
        return;
      }
      let text = "";
      try {
        for await (const part of incoming) text += part;
      } catch {}
      let body = null;
      try {
        body = JSON.parse(text);
      } catch {}
      reject(rejected(path, status, body, incoming.headers["retry-after"]));
    });
  });
}
