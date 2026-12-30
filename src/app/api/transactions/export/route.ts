import { NextRequest, NextResponse } from "next/server";
import { getPool, sanitizeDbError, sql } from "@/lib/db";
import { getSafeMinAidForFrom, getServerNowIso, MASTER_JOIN_SQL } from "@/lib/queries/shared";
import { buildFilterSql, parseDashboardFiltersFromSearchParams } from "@/lib/kpi-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(val: string | number | boolean | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  const isNumeric = /^-?\d+(\.\d+)?$/.test(s);
  const safe = !isNumeric && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\n\r]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`;
  return safe;
}

export async function GET(req: NextRequest) {
  try {
    const pool = await getPool();
    const serverTime = await getServerNowIso();
    const sp = req.nextUrl.searchParams;
    const filters = parseDashboardFiltersFromSearchParams(sp, serverTime.slice(0, 10));
    const maxExport = Math.min(Math.max(Number(sp.get("limit") ?? 500), 10), 2000);
    const minAid = await getSafeMinAidForFrom(filters.startDate);

    const r = pool.request();
    const b = buildFilterSql(r, filters, minAid);
    r.input("limit", sql.Int, maxExport);

    const res = await r.query<{
      WgtAid: number;
      AppTime: string;
      DbTime: string;
      DelaySec: number;
      EmpCode: string;
      PrdCode: string;
      PrdName: string | null;
      LocInfo: string | null;
      Batch: string;
      ActualWt: number;
      TargetWt: number | null;
      VarPct: number | null;
      Status: string;
      ShiftId: string;
      BtryPer: number | null;
    }>(`
      SELECT TOP (@limit)
        w.WgtAid,
        CONVERT(varchar(23), w.WgtCreatedOnApp, 126) AS AppTime,
        CONVERT(varchar(23), w.WgtCreatedOn, 126) AS DbTime,
        DATEDIFF_BIG(SECOND, w.WgtCreatedOnApp, w.WgtCreatedOn) AS DelaySec,
        ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        v.PrdName,
        v.LocInfo,
        ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
        CAST(w.WgtPrdWeight AS float) AS ActualWt,
        CAST(v.ThWeight AS float) AS TargetWt,
        CASE WHEN v.ThWeight > 0 THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END AS VarPct,
        ${b.statusExpr} AS Status,
        ${b.shiftExpr} AS ShiftId,
        w.BtryPer
      FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
      WHERE ${b.whereSql}
      ORDER BY w.WgtAid DESC;
    `);

    const header = [
      "WgtAid",
      "AppTime",
      "DbTime",
      "IngestionDelaySec",
      "Shift",
      "EmpCode",
      "PrdCode",
      "PrdName",
      "Location",
      "Batch",
      "ActualKG",
      "TargetKG",
      "VariationPct",
      "Status",
      "BatteryPct",
    ].join(",");

    const lines = [
      header,
      ...res.recordset.map((row) =>
        [
          csvCell(row.WgtAid),
          csvCell(row.AppTime),
          csvCell(row.DbTime),
          csvCell(row.DelaySec),
          csvCell(row.ShiftId),
          csvCell(row.EmpCode),
          csvCell(row.PrdCode),
          csvCell(row.PrdName),
          csvCell(row.LocInfo),
          csvCell(row.Batch),
          csvCell(row.ActualWt.toFixed(3)),
          csvCell(row.TargetWt !== null ? row.TargetWt.toFixed(3) : ""),
          csvCell(row.VarPct !== null ? row.VarPct.toFixed(2) : ""),
          csvCell(row.Status),
          csvCell(row.BtryPer),
        ].join(",")
      ),
    ];

    return new NextResponse(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="bonn-weights-${filters.startDate.slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
