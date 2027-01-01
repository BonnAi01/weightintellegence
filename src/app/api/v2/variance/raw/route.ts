import { NextRequest, NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getServerNowIso } from "@/lib/queries/shared";
import {
  getVarianceRawTransactions,
  parseDashboardFiltersFromSearchParams,
  type VarianceRawSort,
} from "@/lib/kpi-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_SORTS = new Set<VarianceRawSort>([
  "latest_app",
  "oldest_app",
  "impact_desc",
  "var_desc",
  "var_asc",
  "weight_desc",
  "weight_asc",
]);

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const prdCode = (sp.get("prdCode") ?? sp.get("products") ?? "").trim();
    if (!prdCode || prdCode === "ALL") {
      return NextResponse.json(
        { error: "A specific product code (prdCode) is required for raw verification." },
        { status: 400 }
      );
    }

    const serverTime = await getServerNowIso();
    const filters = parseDashboardFiltersFromSearchParams(sp, serverTime.slice(0, 10));
    filters.productCodes = [prdCode];

    const sortRaw = (sp.get("sort") ?? "latest_app") as VarianceRawSort;
    const sort: VarianceRawSort = ALLOWED_SORTS.has(sortRaw) ? sortRaw : "latest_app";
    const exportAll = sp.get("exportAll") === "true";
    const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
    const pageSize = exportAll
      ? 5000
      : Math.max(10, Math.min(500, Number(sp.get("pageSize") ?? 100) || 100));
    const search = (sp.get("search") ?? "").trim() || undefined;

    const data = await getVarianceRawTransactions(filters, {
      search,
      sort,
      page: exportAll ? 1 : page,
      pageSize,
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
