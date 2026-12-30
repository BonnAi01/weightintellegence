import { NextRequest, NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getOverview } from "@/lib/queries/overview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_RANGES = new Set(["15m", "30m", "1h", "today", "custom"]);

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const rawRange = sp.get("range") ?? "today";
    const range = (ALLOWED_RANGES.has(rawRange) ? rawRange : "today") as
      | "15m"
      | "30m"
      | "1h"
      | "today"
      | "custom";
    const data = await getOverview({
      range,
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
      empCode: sp.get("empCode") ?? undefined,
      prdCode: sp.get("prdCode") ?? undefined,
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
