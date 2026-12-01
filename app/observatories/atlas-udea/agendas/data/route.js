/* Node */
import { promises as fs } from "fs";
import path from "path";

/* Next */
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/* Constants */
const MOCK_FILE = path.join(process.cwd(), "mock-data", "observatories", "atlas-udea-agendas.json");

/**
 * [mock] Serves the test data of the board «Agendas y capacidades» (F139), built by tools/observatories/build-agendas-mock.mjs from
 * the CSV files of B187, from a folder that git ignores. The API of the bundle will replace this route; without the file it answers 404.
 */
export async function GET() {
  try {
    const body = await fs.readFile(MOCK_FILE, "utf8");
    return new NextResponse(body, {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Agendas test data not found." }, { status: 404 });
  }
}
