/* Next */
import { NextResponse } from "next/server";

/* lib */
import catalog from "@/lib/catalog/catalogo_visor_v1.json";

const THEMES = new Set([...catalog.temas.map((t) => t.id)]);

/**
 * F21: `/datos/<tema>` with a theme that does not exist answers a real 404. From the page `notFound()` cannot do it:
 * the site streams its pages and the status 200 is already sent. Only the path `/datos/<one segment>` is looked at:
 * the home of `/datos`, the themes and the routes under them go on as they were.
 *
 * F29: the answer is a small page in Spanish with the way back to the tables. It is made here, and not as a page of the
 * site, because only the middleware can set the status 404 before the page streams; the rest of the site keeps its own 404.
 */
const NOT_FOUND_PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tabla no encontrada - Datos abiertos - ImpactU</title></head><body style="font-family:system-ui,sans-serif;margin:48px 24px"><h1>No encontramos esta tabla de datos.</h1><p><a href="/datos">Ver las tablas disponibles</a></p></body></html>`;

export function middleware(request) {
  const parts = request.nextUrl.pathname.split("/").filter(Boolean); // ["datos", <tema>]
  if (parts.length !== 2 || THEMES.has(parts[1])) return NextResponse.next();
  return new NextResponse(NOT_FOUND_PAGE, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export const config = { matcher: ["/datos/:path*"] };
