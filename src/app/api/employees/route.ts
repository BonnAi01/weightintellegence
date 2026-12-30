import { NextRequest, NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getEmployeeDetail } from "@/lib/queries/employees";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const intervalRaw = sp.get("intervalMinutes");
    const gapRaw = sp.get("sessionGapMinutes");
    const data = await getEmployeeDetail({
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
      empCode: sp.get("empCode") ?? "AUTO",
      intervalMinutes: intervalRaw ? Number(intervalRaw) : 60,
      sessionGapMinutes: gapRaw ? Number(gapRaw) : undefined,
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
