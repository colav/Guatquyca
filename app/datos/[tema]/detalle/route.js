/* Next */
import { NextResponse } from "next/server";

/* lib */
import { describeError, getDetail, visitorIp } from "@/lib/apis/datos.api";
import { detailSection, listColumns, pickFields } from "@/lib/catalog/catalog";
import { loadCatalog } from "@/lib/catalog/loadCatalog";

export const dynamic = "force-dynamic";

const STATUS = { validacion: 400, limite: 429, pesada: 503 };

const reject = (message, status) => NextResponse.json({ error: { type: "validacion", message } }, { status });

/** Detail of one element of a theme (contract 02 §2): `?id=<id>`, one single request to quyca. */
export async function GET(request, { params }) {
  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) return reject("Falta el id.", 400);

  const theme = (await loadCatalog()).themes.find((t) => t.id === params.tema);
  if (!theme) return reject("Esta tabla no está disponible.", 404);

  try {
    const { data = {}, detalle = {} } = await getDetail(theme.id, id, { visitor: visitorIp(request.headers) });
    const columns = listColumns(theme);
    const row = pickFields(data, columns.map((c) => c.col));
    const title = data.title ?? data[theme.titulo.col] ?? null;
    const sections = theme.detalle.map((section) => detailSection(section, detalle[section.tabla]));
    return NextResponse.json({ title, main: { columns, row }, sections }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const described = describeError(error);
    return NextResponse.json({ error: described }, { status: STATUS[described.type] ?? 502 });
  }
}
