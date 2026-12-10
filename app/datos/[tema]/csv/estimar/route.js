/* Next */
import { NextResponse } from "next/server";

/* lib */
import { estimateCsv } from "@/lib/apis/datos.api";
import { failure, readView } from "../readView";

export const dynamic = "force-dynamic";

/** Rows and size of the CSV of the filtered view, and the most rows a download admits. */
export async function GET(request, { params }) {
  const { theme, options, rejection } = await readView(request, params.tema);
  if (rejection) return rejection;

  try {
    return NextResponse.json(await estimateCsv(theme.id, options), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
