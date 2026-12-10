/* Next */
import { NextResponse } from "next/server";

/* lib */
import { openCsv } from "@/lib/apis/datos.api";
import { failure, readView } from "./readView";

export const dynamic = "force-dynamic";

/**
 * CSV of the filtered view (contract 02 §2): it relays by parts the file of quyca, compressed as quyca
 * sends it. Quyca names the file, limits the rows and the downloads at the same time.
 */
export async function GET(request, { params }) {
  const { theme, options, rejection } = await readView(request, params.tema);
  if (rejection) return rejection;

  try {
    const upstream = await openCsv(theme.id, {
      ...options,
      gzip: /\bgzip\b/.test(request.headers.get("accept-encoding") ?? ""),
      signal: request.signal,
    });
    const encoding = upstream.headers.get("content-encoding");
    return new NextResponse(upstream.body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          upstream.headers.get("content-disposition") ?? `attachment; filename="impactu_${theme.id}.csv"`,
        ...(encoding && { "Content-Encoding": encoding }),
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
        Vary: "Accept-Encoding",
      },
    });
  } catch (error) {
    return failure(error);
  }
}
