/* Next */
import { NextResponse } from "next/server";

/* lib */
import { findSelectorOptions, visitorIp } from "@/lib/apis/datos.api";
import { loadCatalog } from "@/lib/catalog/loadCatalog";
import { IDS_MAX, SEARCH_MAX, SEARCH_MIN, suggestVariant, variantsOf } from "@/lib/catalog/selector";
import { failure } from "../csv/readView";

export const dynamic = "force-dynamic";

const reject = (message) => NextResponse.json({ error: { type: "validacion", message } }, { status: 400 });

/**
 * Options of a selector of the catalog: `?col=<columna>&variante=<n>&q=<texto>` looks by name, and
 * `?col=<columna>&ids=<id>&ids=<id>` brings the names of the values of the URL. Both ask `/sugerir`. Only the
 * selectors of the catalog are answered; nothing else is asked to quyca.
 */
export async function GET(request, { params }) {
  const query = request.nextUrl.searchParams;
  const { themes } = await loadCatalog();
  const theme = themes.find((t) => t.id === params.tema);
  const selector = theme?.columnas.find((c) => c.col === query.get("col"))?.selector;
  if (!selector) return NextResponse.json({ error: { type: "validacion", message: "Este filtro no tiene selector." } }, { status: 404 });

  const variant = query.has("variante") ? Number(query.get("variante")) : 0;
  if (!Number.isInteger(variant) || variant < 0 || variant >= variantsOf(selector).length) return reject("Esa variante no existe.");

  const ids = query.getAll("ids").filter(Boolean);
  const text = (query.get("q") ?? "").trim();
  if (ids.length > IDS_MAX) return reject(`Más de ${IDS_MAX} valores.`);
  if (!ids.length && (text.length < SEARCH_MIN || text.length > SEARCH_MAX)) return reject(`Escribe entre ${SEARCH_MIN} y ${SEARCH_MAX} caracteres.`);

  try {
    const options = await findSelectorOptions(selector, { text, ids: ids.length ? ids : undefined, variant: suggestVariant(themes, selector, variant), visitor: visitorIp(request.headers) });
    return NextResponse.json({ options }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
