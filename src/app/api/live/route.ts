import { NextRequest, NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getLiveFeed } from "@/lib/queries/overview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const afterAidRaw = sp.get("afterAid");
    const limitRaw = sp.get("limit");
    const data = await getLiveFeed({
      afterAid: afterAidRaw ? Number(afterAidRaw) : undefined,
      limit: limitRaw ? Number(limitRaw) : 40,
      empCode: sp.get("empCode") ?? undefined,
      prdCode: sp.get("prdCode") ?? undefined,
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
