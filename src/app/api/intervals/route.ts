import { NextRequest, NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getIntervals } from "@/lib/queries/employees";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const data = await getIntervals({
      date: sp.get("date") ?? undefined,
      startTime: sp.get("startTime") ?? undefined,
      endTime: sp.get("endTime") ?? undefined,
      intervalMinutes: sp.get("intervalMinutes") ? Number(sp.get("intervalMinutes")) : 60,
      empCode: sp.get("empCode") ?? undefined,
      prdCode: sp.get("prdCode") ?? undefined,
      batch: sp.get("batch") ?? undefined,
      sessionGapMinutes: sp.get("sessionGapMinutes") ? Number(sp.get("sessionGapMinutes")) : undefined,
      tolerancePercent: sp.get("tolerancePercent") ? Number(sp.get("tolerancePercent")) : undefined,
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
