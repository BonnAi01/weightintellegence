import { NextRequest, NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getTransactions } from "@/lib/queries/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QUAL = new Set(["all", "unmatched", "outlier", "delayed", "blank_emp", "blank_batch"]);
const SORT = new Set(["latest_app", "latest_db", "weight_desc", "aid_desc"]);

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const qRaw = sp.get("quality") ?? "all";
    const sRaw = sp.get("sort") ?? "latest_app";
    const data = await getTransactions({
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
      empCode: sp.get("empCode") ?? undefined,
      prdCode: sp.get("prdCode") ?? undefined,
      batch: sp.get("batch") ?? undefined,
      wgtAid: sp.get("wgtAid") ?? undefined,
      quality: (QUAL.has(qRaw) ? qRaw : "all") as
        | "all"
        | "unmatched"
        | "outlier"
        | "delayed"
        | "blank_emp"
        | "blank_batch",
      sort: (SORT.has(sRaw) ? sRaw : "latest_app") as
        | "latest_app"
        | "latest_db"
        | "weight_desc"
        | "aid_desc",
      page: sp.get("page") ? Number(sp.get("page")) : 1,
      pageSize: sp.get("pageSize") ? Number(sp.get("pageSize")) : 50,
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
