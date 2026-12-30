import { NextRequest, NextResponse } from "next/server";
import { getPool, sanitizeDbError, sql } from "@/lib/db";
import { getSafeMinAidForFrom, getServerNowIso, MASTER_JOIN_SQL } from "@/lib/queries/shared";
import { buildFilterSql, parseDashboardFiltersFromSearchParams } from "@/lib/kpi-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const pool = await getPool();
    const serverTime = await getServerNowIso();
    const today = serverTime.slice(0, 10);
    const sp = req.nextUrl.searchParams;
    const filters = parseDashboardFiltersFromSearchParams(sp, today);

    const page = Math.max(1, Math.floor(Number(sp.get("page") ?? 1)));
    const pageSize = Math.min(Math.max(Math.floor(Number(sp.get("pageSize") ?? 50)), 10), 200);
    const offset = (page - 1) * pageSize;
    const wgtAidSearch = sp.get("wgtAid")?.trim();
    const exactAid = wgtAidSearch && /^\d+$/.test(wgtAidSearch) ? Number(wgtAidSearch) : null;

    const todayStart = `${today} 00:00:00`;
    const minAidToday = await getSafeMinAidForFrom(todayStart);

    // 1. Live strip (always anchored on today's app date or latest inserted reading)
    const [latestRes, stripRes] = await Promise.all([
      pool.request().query<{
        WgtAid: number;
        EmpCode: string;
        PrdCode: string;
        PrdName: string | null;
        Batch: string;
        ActualWt: number;
        TargetWt: number | null;
        AppTime: string;
        DbTime: string;
        SecSinceInsert: number | null;
        BtryPer: number | null;
      }>(`
        SELECT TOP 1
          w.WgtAid,
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          v.PrdName,
          ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
          CAST(w.WgtPrdWeight AS float) AS ActualWt,
          CAST(v.ThWeight AS float) AS TargetWt,
          CONVERT(varchar(23), w.WgtCreatedOnApp, 126) AS AppTime,
          CONVERT(varchar(23), w.WgtCreatedOn, 126) AS DbTime,
          DATEDIFF(SECOND, w.WgtCreatedOn, GETDATE()) AS SecSinceInsert,
          w.BtryPer
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE w.WgtPrdType = 'F'
        ORDER BY w.WgtAid DESC;
      `),
      (() => {
        const sr = pool.request();
        const sb = buildFilterSql(
          sr,
          { ...filters, startDate: todayStart, endDate: `${today} 23:59:59`, weightStatus: "all" },
          minAidToday,
          { skipWeightStatus: true }
        );
        return sr.query<{
          TotalWeighings: number;
          TotalWtKg: number;
          UnderCnt: number;
          OverCnt: number;
          WithinCnt: number;
        }>(`
          SELECT
            COUNT(DISTINCT w.WgtAid) AS TotalWeighings,
            ISNULL(SUM(CASE WHEN v.ThWeight > 0 ${sb.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""} THEN CAST(w.WgtPrdWeight AS float) ELSE 0 END), 0) AS TotalWtKg,
            SUM(CASE WHEN v.ThWeight > 0 ${sb.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""} AND CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
            SUM(CASE WHEN v.ThWeight > 0 ${sb.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""} AND CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
            SUM(CASE WHEN v.ThWeight > 0 ${sb.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""} AND CAST(w.WgtPrdWeight AS float) BETWEEN CAST(v.ThWeight AS float) * (1.0 - @tolFrac) AND CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt
          FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
          WHERE ${sb.whereSql};
        `);
      })(),
    ]);

    // 2. Paginated transaction feed (newest inserted or exact WgtAid lookup)
    const minAidRows = exactAid !== null ? exactAid : await getSafeMinAidForFrom(filters.startDate);
    const rr = pool.request();
    const rb = buildFilterSql(rr, filters, minAidRows);
    rr.input("offset", sql.Int, offset);
    rr.input("pageSize", sql.Int, pageSize);

    let whereSql = rb.whereSql;
    if (exactAid !== null) {
      rr.input("exactAid", sql.Int, exactAid);
      whereSql = `w.WgtAid = @exactAid AND w.WgtPrdType = 'F' AND w.WgtCreatedOnApp >= '20260101'`;
    }

    const rowsRes = await rr.query<{
      TotalCnt: number;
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
      SET NOCOUNT ON;
      WITH Filtered AS (
        SELECT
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
          ${rb.statusExpr} AS Status,
          ${rb.shiftExpr} AS ShiftId,
          w.BtryPer
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${whereSql}
      )
      SELECT
        COUNT(*) OVER () AS TotalCnt,
        *
      FROM Filtered
      ORDER BY WgtAid DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
    `);

    return NextResponse.json(
      {
        serverTime,
        latest: latestRes.recordset[0] ?? null,
        todayStrip: stripRes.recordset[0] ?? { TotalWeighings: 0, TotalWtKg: 0, UnderCnt: 0, OverCnt: 0, WithinCnt: 0 },
        total: rowsRes.recordset[0]?.TotalCnt ?? 0,
        page,
        pageSize,
        rows: rowsRes.recordset,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
