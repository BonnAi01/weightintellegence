import { NextRequest, NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getQuality } from "@/lib/queries/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const tolRaw = sp.get("tolerancePct");
    const tolParsed = tolRaw !== null && tolRaw.trim() !== "" ? Number(tolRaw) : null;
    const excludeOutliers = sp.get("excludeOutliers") !== "false";

    const data = await getQuality({
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
      empCode: sp.get("empCode") ?? undefined,
      prdCode: sp.get("prdCode") ?? undefined,
      tolerancePct: tolParsed !== null && Number.isFinite(tolParsed) && tolParsed > 0 ? tolParsed : null,
      excludeOutliers,
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
