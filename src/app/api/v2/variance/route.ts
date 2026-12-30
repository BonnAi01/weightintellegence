import { NextRequest, NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getServerNowIso } from "@/lib/queries/shared";
import { getWeightVariance, parseDashboardFiltersFromSearchParams } from "@/lib/kpi-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const serverTime = await getServerNowIso();
    const filters = parseDashboardFiltersFromSearchParams(req.nextUrl.searchParams, serverTime.slice(0, 10));
    const data = await getWeightVariance(filters);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
