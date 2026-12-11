/* Next */
import { NextResponse } from "next/server";

/* lib */
import { describeError, visitorIp } from "@/lib/apis/datos.api";
import { parseFilters, parseSort, relatedTables, requestedFields, selectedColumns } from "@/lib/catalog/catalog";
import { loadCatalog } from "@/lib/catalog/loadCatalog";

const STATUS = { validacion: 400, limite: 429, pesada: 503 };
const SEMICOLON = "punto_y_coma"; // separator for Excel in Spanish

const reject = (message, status) => NextResponse.json({ error: { type: "validacion", message } }, { status });

/**
 * View asked to a CSV route: only filters and columns of the catalog reach quyca.
 *
 * @param {NextRequest} request
 * @param {string} tema
 * @returns {Promise<{ theme?: Object, options?: Object, rejection?: NextResponse }>}
 */
export async function readView(request, tema) {
  const query = request.nextUrl.searchParams;
  const searchParams = Object.fromEntries([...new Set(query.keys())].map((key) => [key, query.getAll(key)]));

  const theme = (await loadCatalog()).themes.find((t) => t.id === tema);
  if (!theme) return { rejection: reject("Esta tabla no está disponible.", 404) };

  const { filtros, invalid } = parseFilters(searchParams, theme);
  if (invalid.length) return { rejection: reject(`Revisa estos filtros: ${invalid.join(", ")}.`, 400) };

  // A related table brings the columns of the catalog; only the tables that the catalog lets download.
  const tabla = [].concat(searchParams.tabla ?? [])[0];
  if (tabla && !relatedTables(theme).some((t) => t.tabla === tabla)) return { rejection: reject("Esa tabla no se puede descargar.", 400) };
  const sep = [].concat(searchParams.sep ?? [])[0] === SEMICOLON ? SEMICOLON : undefined;

  const fields = tabla ? undefined : requestedFields(theme, selectedColumns(theme, searchParams.fields ?? searchParams.cols));
  // The order of the table goes with the file of the theme; the related tables have their own.
  const sort = tabla ? undefined : parseSort(searchParams.sort, theme);
  return { theme, options: { filtros, fields, sort, tabla, sep, visitor: visitorIp(request.headers) } };
}

/** A failure of quyca as the browser reads it. */
export function failure(error) {
  const described = describeError(error);
  const headers = described.retryAfter ? { "Retry-After": String(described.retryAfter) } : undefined;
  return NextResponse.json({ error: described }, { status: STATUS[described.type] ?? 502, headers });
}
