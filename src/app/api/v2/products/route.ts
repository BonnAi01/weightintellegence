import { NextRequest, NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getServerNowIso } from "@/lib/queries/shared";
import { getProductKPIs, parseDashboardFiltersFromSearchParams } from "@/lib/kpi-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const serverTime = await getServerNowIso();
    const sp = req.nextUrl.searchParams;
    const filters = parseDashboardFiltersFromSearchParams(sp, serverTime.slice(0, 10));
    const detailPrdCode = sp.get("detailPrdCode") ?? undefined;
    const data = await getProductKPIs(filters, detailPrdCode);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
