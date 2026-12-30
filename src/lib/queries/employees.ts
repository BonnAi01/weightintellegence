import "server-only";
import { getPool, sql } from "@/lib/db";
import { getDbConfig } from "@/lib/env";
import { fmtDurationSec, fmtInt } from "@/lib/format";
import {
  addSecondsToWallClock,
  clampFromTo2026,
  diffSecondsWallClock,
  getSafeMinAidForFrom,
  getServerNowIso,
  MASTER_JOIN_SQL,
  normalizeTo,
} from "@/lib/queries/shared";
import type {
  EmployeeDetailResponse,
  EmployeeListItem,
  InsightItem,
  IntervalsResponse,
  IntervalWindowRow,
} from "@/lib/types";

/**
 * Reusable dynamic time-interval engine using LAG() over employee and event timestamps.
 * Supports any intervalMinutes (15, 30, 60, 120, 180, 240, or custom) and arbitrary start/end
 * times including midnight crossings (e.g. 13:00 -> 01:00 next day).
 */
export async function getIntervals(params: {
  date?: string;
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm (may be <= startTime -> crosses midnight!)
  intervalMinutes?: number;
  empCode?: string;
  prdCode?: string;
  batch?: string;
  sessionGapMinutes?: number;
  tolerancePercent?: number;
}): Promise<IntervalsResponse> {
  const pool = await getPool();
  const cfg = getDbConfig();
  const serverTime = await getServerNowIso();
  const defaultDate = serverTime.slice(0, 10);
  const dateStr = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : defaultDate;
  const startTime = params.startTime && /^\d{2}:\d{2}$/.test(params.startTime) ? params.startTime : "00:00";
  const endTime = params.endTime && /^\d{2}:\d{2}$/.test(params.endTime) ? params.endTime : "23:59";
  const intervalMinutes = Math.min(Math.max(Math.round(params.intervalMinutes ?? 60), 5), 720);
  const sessionGapMinutes = Math.min(
    Math.max(Math.round(params.sessionGapMinutes ?? cfg.DEFAULT_SESSION_GAP_MINUTES), 1),
    180
  );
  const tolerancePercent =
    params.tolerancePercent && Number.isFinite(params.tolerancePercent) && params.tolerancePercent > 0
      ? Math.min(50, params.tolerancePercent)
      : 2.0;
  const tolFrac = tolerancePercent / 100;

  const anchorStart = clampFromTo2026(`${dateStr} ${startTime}:00`, "2026-01-01 00:00:00");
  let endDay = dateStr;
  // Handle midnight crossing (e.g., 13:00 -> 01:00 means next calendar day 01:00)
  if (endTime <= startTime && !(startTime === "00:00" && endTime === "23:59")) {
    endDay = addSecondsToWallClock(`${dateStr} 00:00:00`, 86400).slice(0, 10);
  }
  const anchorEnd =
    endTime === "23:59"
      ? `${endDay} 23:59:59`
      : addSecondsToWallClock(`${endDay} ${endTime}:00`, -1);
  const totalSpanMin = Math.max(
    intervalMinutes,
    Math.ceil((diffSecondsWallClock(anchorStart, anchorEnd) + 1) / 60)
  );
  const cappedSpanMin = Math.min(totalSpanMin, 7 * 1440); // guard max 7 days per interval grid
  const finalEnd =
    cappedSpanMin < totalSpanMin ? addSecondsToWallClock(anchorStart, cappedSpanMin * 60) : anchorEnd;
  const windowCount = Math.max(1, Math.min(96, Math.ceil(cappedSpanMin / intervalMinutes)));

  const minAid = await getSafeMinAidForFrom(anchorStart);
  const req = pool.request();
  req.input("minAid", sql.Int, minAid);
  req.input("anchorStart", sql.VarChar(25), anchorStart);
  req.input("anchorEnd", sql.VarChar(25), finalEnd);
  req.input("intervalMin", sql.Int, intervalMinutes);
  req.input("sessionGapSec", sql.Int, sessionGapMinutes * 60);
  req.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
  req.input("tolFrac", sql.Float, tolFrac);

  const extra: string[] = [];
  const empFilter = params.empCode && params.empCode !== "ALL" ? params.empCode : null;
  const prdFilter = params.prdCode && params.prdCode !== "ALL" ? params.prdCode : null;
  const batchFilter = params.batch && params.batch.trim().length > 0 ? params.batch.trim() : null;

  if (empFilter !== null) {
    req.input("empCode", sql.NVarChar(12), empFilter === "__BLANK__" ? "" : empFilter);
    extra.push(`ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`);
  }
  if (prdFilter !== null) {
    req.input("prdCode", sql.NVarChar(12), prdFilter);
    extra.push(`ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode`);
  }
  if (batchFilter !== null) {
    req.input("batch", sql.VarChar(30), batchFilter);
    extra.push(`ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') LIKE '%' + @batch + '%'`);
  }
  const extraSql = extra.length ? `AND ${extra.join(" AND ")}` : "";

  // Use LAG() over (PARTITION BY EmpCode ORDER BY WgtCreatedOnApp, WgtAid) for exact consecutive-check gaps.
  // Compute active time strictly as sum of consecutive gaps <= sessionGapMinutes (not first-to-last span).
  const res = await req.query<{
    WinIdx: number;
    WinStart: string;
    WinEnd: string;
    Checks: number;
    TotalWeightKg: number;
    UnderCnt: number;
    OverCnt: number;
    WithinCnt: number;
    UnderDeficitKg: number;
    OverExcessKg: number;
    AvgWeight: number | null;
    MinWeight: number | null;
    MaxWeight: number | null;
    AvgStd: number | null;
    AvgDiff: number | null;
    AvgDevPct: number | null;
    UniquePrds: number;
    UniqueBatches: number;
    UniqueEmps: number;
    AvgGapSec: number | null;
    LongestGapSec: number | null;
    ActiveSec: number | null;
    Outliers: number;
  }>(`
    SET NOCOUNT ON;
    DECLARE @aStart datetime = CONVERT(datetime, @anchorStart, 120);
    DECLARE @aEnd   datetime = CONVERT(datetime, @anchorEnd, 120);

    WITH Filtered AS (
      SELECT
        w.WgtAid,
        ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCodeRaw,
        NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS BatchRaw,
        CAST(w.WgtPrdWeight AS float) AS WeightKg,
        CAST(v.ThWeight AS float) AS StdKg,
        w.WgtCreatedOnApp AS AppDt,
        DATEDIFF(MINUTE, @aStart, w.WgtCreatedOnApp) / @intervalMin AS WinIdx
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= @aStart
        AND w.WgtCreatedOnApp <= @aEnd
        ${extraSql}
    ),
    WithLag AS (
      SELECT
        *,
        LAG(AppDt) OVER (PARTITION BY EmpCode ORDER BY AppDt ASC, WgtAid ASC) AS PrevEmpAppDt
      FROM Filtered
    ),
    WithGap AS (
      SELECT
        *,
        CASE
          WHEN PrevEmpAppDt IS NOT NULL AND DATEDIFF(MINUTE, @aStart, PrevEmpAppDt) / @intervalMin = WinIdx
          THEN DATEDIFF_BIG(SECOND, PrevEmpAppDt, AppDt)
          ELSE NULL
        END AS GapSec
      FROM WithLag
    )
    SELECT
      WinIdx,
      CONVERT(varchar(19), DATEADD(MINUTE, WinIdx * @intervalMin, @aStart), 126) AS WinStart,
      CONVERT(varchar(19), CASE WHEN DATEADD(MINUTE, (WinIdx + 1) * @intervalMin, @aStart) > @aEnd THEN @aEnd ELSE DATEADD(MINUTE, (WinIdx + 1) * @intervalMin, @aStart) END, 126) AS WinEnd,
      COUNT(DISTINCT WgtAid) AS Checks,
      ISNULL(SUM(CASE WHEN WeightKg < @outlierKg THEN WeightKg ELSE 0 END), 0) AS TotalWeightKg,
      SUM(CASE WHEN StdKg > 0 AND WeightKg < @outlierKg AND WeightKg < StdKg * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
      SUM(CASE WHEN StdKg > 0 AND WeightKg < @outlierKg AND WeightKg > StdKg * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
      SUM(CASE WHEN StdKg > 0 AND WeightKg < @outlierKg AND WeightKg BETWEEN StdKg * (1.0 - @tolFrac) AND StdKg * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
      ISNULL(SUM(CASE WHEN StdKg > 0 AND WeightKg < @outlierKg AND WeightKg < StdKg * (1.0 - @tolFrac) THEN StdKg - WeightKg ELSE 0 END), 0) AS UnderDeficitKg,
      ISNULL(SUM(CASE WHEN StdKg > 0 AND WeightKg < @outlierKg AND WeightKg > StdKg * (1.0 + @tolFrac) THEN WeightKg - StdKg ELSE 0 END), 0) AS OverExcessKg,
      AVG(CASE WHEN WeightKg < @outlierKg THEN WeightKg END) AS AvgWeight,
      MIN(WeightKg) AS MinWeight,
      MAX(WeightKg) AS MaxWeight,
      AVG(StdKg) AS AvgStd,
      AVG(CASE WHEN StdKg IS NOT NULL AND WeightKg < @outlierKg THEN WeightKg - StdKg END) AS AvgDiff,
      AVG(CASE WHEN StdKg > 0 AND WeightKg < @outlierKg THEN ((WeightKg - StdKg) / StdKg) * 100.0 END) AS AvgDevPct,
      COUNT(DISTINCT PrdCodeRaw) AS UniquePrds,
      COUNT(DISTINCT BatchRaw) AS UniqueBatches,
      COUNT(DISTINCT EmpCode) AS UniqueEmps,
      AVG(CAST(GapSec AS float)) AS AvgGapSec,
      MAX(GapSec) AS LongestGapSec,
      SUM(CASE WHEN GapSec IS NOT NULL AND GapSec <= @sessionGapSec THEN GapSec ELSE 0 END) AS ActiveSec,
      SUM(CASE WHEN WeightKg >= @outlierKg THEN 1 ELSE 0 END) AS Outliers
    FROM WithGap
    GROUP BY WinIdx
    ORDER BY WinIdx ASC;
  `);

  // Overall totals (using true global LAG across the full window, not truncated per bucket)
  const reqTot = pool.request();
  reqTot.input("minAid", sql.Int, minAid);
  reqTot.input("anchorStart", sql.VarChar(25), anchorStart);
  reqTot.input("anchorEnd", sql.VarChar(25), finalEnd);
  reqTot.input("sessionGapSec", sql.Int, sessionGapMinutes * 60);
  reqTot.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
  if (empFilter !== null) reqTot.input("empCode", sql.NVarChar(12), empFilter === "__BLANK__" ? "" : empFilter);
  if (prdFilter !== null) reqTot.input("prdCode", sql.NVarChar(12), prdFilter);
  if (batchFilter !== null) reqTot.input("batch", sql.VarChar(30), batchFilter);

  const totRes = await reqTot.query<{
    Checks: number;
    UniqueEmps: number;
    UniquePrds: number;
    UniqueBatches: number;
    AvgWeight: number | null;
    AvgDiff: number | null;
    AvgGapSec: number | null;
    LongestGapSec: number | null;
    ActiveSec: number | null;
  }>(`
    SET NOCOUNT ON;
    WITH Filtered AS (
      SELECT
        w.WgtAid,
        ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCodeRaw,
        NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS BatchRaw,
        CAST(w.WgtPrdWeight AS float) AS WeightKg,
        CAST(v.ThWeight AS float) AS StdKg,
        w.WgtCreatedOnApp AS AppDt
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @anchorStart, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @anchorEnd, 120)
        ${extraSql}
    ),
    WithGap AS (
      SELECT
        *,
        DATEDIFF_BIG(SECOND, LAG(AppDt) OVER (PARTITION BY EmpCode ORDER BY AppDt ASC, WgtAid ASC), AppDt) AS GapSec
      FROM Filtered
    )
    SELECT
      COUNT(*) AS Checks,
      COUNT(DISTINCT EmpCode) AS UniqueEmps,
      COUNT(DISTINCT PrdCodeRaw) AS UniquePrds,
      COUNT(DISTINCT BatchRaw) AS UniqueBatches,
      AVG(CASE WHEN WeightKg < @outlierKg THEN WeightKg END) AS AvgWeight,
      AVG(CASE WHEN StdKg IS NOT NULL AND WeightKg < @outlierKg THEN WeightKg - StdKg END) AS AvgDiff,
      AVG(CAST(GapSec AS float)) AS AvgGapSec,
      MAX(GapSec) AS LongestGapSec,
      SUM(CASE WHEN GapSec IS NOT NULL AND GapSec <= @sessionGapSec THEN GapSec ELSE 0 END) AS ActiveSec
    FROM WithGap;
  `);

  // Also grab true previous equivalent period count + top employee + top product for real insights
  const prevStart = clampFromTo2026(
    addSecondsToWallClock(anchorStart, -Math.max(60, diffSecondsWallClock(anchorStart, finalEnd))),
    "2026-01-01 00:00:00"
  );
  const prevEnd = addSecondsToWallClock(anchorStart, -1);
  const prevMinAid = await getSafeMinAidForFrom(prevStart);

  const reqPrev = pool.request();
  reqPrev.input("minAid", sql.Int, prevMinAid);
  reqPrev.input("pStart", sql.VarChar(25), prevStart);
  reqPrev.input("pEnd", sql.VarChar(25), prevEnd);
  if (empFilter !== null) reqPrev.input("empCode", sql.NVarChar(12), empFilter === "__BLANK__" ? "" : empFilter);
  if (prdFilter !== null) reqPrev.input("prdCode", sql.NVarChar(12), prdFilter);
  if (batchFilter !== null) reqPrev.input("batch", sql.VarChar(30), batchFilter);

  const reqTopEmp = pool.request();
  reqTopEmp.input("minAid", sql.Int, minAid);
  reqTopEmp.input("anchorStart", sql.VarChar(25), anchorStart);
  reqTopEmp.input("anchorEnd", sql.VarChar(25), finalEnd);
  if (empFilter !== null) reqTopEmp.input("empCode", sql.NVarChar(12), empFilter === "__BLANK__" ? "" : empFilter);
  if (prdFilter !== null) reqTopEmp.input("prdCode", sql.NVarChar(12), prdFilter);
  if (batchFilter !== null) reqTopEmp.input("batch", sql.VarChar(30), batchFilter);

  const reqTopPrd = pool.request();
  reqTopPrd.input("minAid", sql.Int, minAid);
  reqTopPrd.input("anchorStart", sql.VarChar(25), anchorStart);
  reqTopPrd.input("anchorEnd", sql.VarChar(25), finalEnd);
  if (empFilter !== null) reqTopPrd.input("empCode", sql.NVarChar(12), empFilter === "__BLANK__" ? "" : empFilter);
  if (prdFilter !== null) reqTopPrd.input("prdCode", sql.NVarChar(12), prdFilter);
  if (batchFilter !== null) reqTopPrd.input("batch", sql.VarChar(30), batchFilter);

  const [prevRes, topEmpRes, topPrdRes] = await Promise.all([
    prevEnd >= "2026-01-01 00:00:00"
      ? reqPrev.query<{ Cnt: number }>(`
          SELECT COUNT(DISTINCT w.WgtAid) AS Cnt
          FROM dbo.PrdWeightData w
          WHERE w.WgtAid >= @minAid
            AND w.WgtPrdType = 'F'
            AND w.WgtCreatedOnApp >= '20260101'
            AND w.WgtCreatedOnApp >= CONVERT(datetime, @pStart, 120)
            AND w.WgtCreatedOnApp <= CONVERT(datetime, @pEnd, 120)
            ${extraSql};
        `)
      : Promise.resolve({ recordset: [{ Cnt: 0 }] }),
    reqTopEmp.query<{ EmpCode: string; Checks: number }>(`
      SELECT TOP 1
        ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
        COUNT(DISTINCT w.WgtAid) AS Checks
      FROM dbo.PrdWeightData w
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @anchorStart, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @anchorEnd, 120)
        ${extraSql}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '')
      ORDER BY Checks DESC;
    `),
    reqTopPrd.query<{ PrdCode: string; PrdName: string | null; Checks: number }>(`
      SELECT TOP 1
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        MAX(v.PrdName) AS PrdName,
        COUNT(DISTINCT w.WgtAid) AS Checks
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @anchorStart, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @anchorEnd, 120)
        ${extraSql}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
      ORDER BY Checks DESC;
    `),
  ]);

  const byIdx = new Map(res.recordset.map((r) => [r.WinIdx, r]));
  const windows: IntervalWindowRow[] = [];
  for (let i = 0; i < windowCount; i++) {
    const ws = addSecondsToWallClock(anchorStart, i * intervalMinutes * 60);
    const weRaw = addSecondsToWallClock(anchorStart, (i + 1) * intervalMinutes * 60);
    const we = weRaw > finalEnd ? finalEnd : weRaw;
    const row = byIdx.get(i);
    const checks = row?.Checks ?? 0;
    const prevChecks = i > 0 ? windows[i - 1].checks : null;
    const labelEnd = diffSecondsWallClock(we, weRaw) <= 1 ? weRaw : we;
    const label = `${ws.slice(11, 16)} – ${labelEnd.slice(11, 16)}`;

    windows.push({
      windowIndex: i,
      windowStart: ws,
      windowEnd: we,
      label,
      checks,
      prevChecks,
      deltaChecks: prevChecks !== null ? checks - prevChecks : null,
      totalWeightKg: row?.TotalWeightKg !== undefined ? Number(row.TotalWeightKg) : 0,
      underweightCount: row?.UnderCnt ?? 0,
      overweightCount: row?.OverCnt ?? 0,
      withinRangeCount: row?.WithinCnt ?? 0,
      underweightImpactKg: row?.UnderDeficitKg !== undefined ? Number(row.UnderDeficitKg) : 0,
      overweightImpactKg: row?.OverExcessKg !== undefined ? Number(row.OverExcessKg) : 0,
      avgWeight: row?.AvgWeight !== null && row?.AvgWeight !== undefined ? Number(row.AvgWeight) : null,
      minWeight: row?.MinWeight !== null && row?.MinWeight !== undefined ? Number(row.MinWeight) : null,
      maxWeight: row?.MaxWeight !== null && row?.MaxWeight !== undefined ? Number(row.MaxWeight) : null,
      avgStdWeight: row?.AvgStd !== null && row?.AvgStd !== undefined ? Number(row.AvgStd) : null,
      avgDiffKg: row?.AvgDiff !== null && row?.AvgDiff !== undefined ? Number(row.AvgDiff) : null,
      avgDevPct: row?.AvgDevPct !== null && row?.AvgDevPct !== undefined ? Number(row.AvgDevPct) : null,
      uniqueProducts: row?.UniquePrds ?? 0,
      uniqueBatches: row?.UniqueBatches ?? 0,
      uniqueEmployees: row?.UniqueEmps ?? 0,
      avgGapSec: row?.AvgGapSec !== null && row?.AvgGapSec !== undefined ? Number(row.AvgGapSec) : null,
      longestGapSec: row?.LongestGapSec !== null && row?.LongestGapSec !== undefined ? Number(row.LongestGapSec) : null,
      activeMinutesEstimate:
        row?.ActiveSec !== null && row?.ActiveSec !== undefined ? Number(row.ActiveSec) / 60 : null,
      outlierCount: row?.Outliers ?? 0,
    });
  }

  const totalWeightKg = windows.reduce((acc, w) => acc + (w.totalWeightKg ?? 0), 0);
  const underweightCount = windows.reduce((acc, w) => acc + (w.underweightCount ?? 0), 0);
  const overweightCount = windows.reduce((acc, w) => acc + (w.overweightCount ?? 0), 0);
  const withinRangeCount = windows.reduce((acc, w) => acc + (w.withinRangeCount ?? 0), 0);
  const underweightImpactKg = windows.reduce((acc, w) => acc + (w.underweightImpactKg ?? 0), 0);
  const overweightImpactKg = windows.reduce((acc, w) => acc + (w.overweightImpactKg ?? 0), 0);
  const prevPeriodChecks = prevEnd >= "2026-01-01 00:00:00" ? (prevRes.recordset[0]?.Cnt ?? 0) : null;
  const topEmp = topEmpRes.recordset[0] ? { empCode: topEmpRes.recordset[0].EmpCode, checks: topEmpRes.recordset[0].Checks } : null;
  const topPrd = topPrdRes.recordset[0]
    ? { prdCode: topPrdRes.recordset[0].PrdCode, prdName: topPrdRes.recordset[0].PrdName, checks: topPrdRes.recordset[0].Checks }
    : null;

  const t = totRes.recordset[0];
  const insights: InsightItem[] = [];
  const peak = [...windows].sort((a, b) => b.checks - a.checks)[0];
  if (peak && peak.checks > 0) {
    insights.push({
      id: "peak-window",
      kind: "fact",
      title: `Peak interval: ${peak.label} (${fmtInt(peak.checks)} checks)`,
      detail: `${fmtInt(peak.uniqueProducts)} product(s), ${fmtInt(peak.uniqueBatches)} batch(es), longest gap ${fmtDurationSec(peak.longestGapSec)}.`,
      metric: fmtInt(peak.checks),
    });
  }
  if (t?.LongestGapSec && t.LongestGapSec > sessionGapMinutes * 60) {
    insights.push({
      id: "long-gap",
      kind: "observation",
      title: `Longest inactivity gap was ${fmtDurationSec(t.LongestGapSec)}`,
      detail: `Active time estimate excludes gaps exceeding the ${sessionGapMinutes}-minute inactivity threshold.`,
      metric: fmtDurationSec(t.LongestGapSec),
    });
  }

  return {
    serverTime,
    date: dateStr,
    intervalMinutes,
    anchorStart,
    anchorEnd: finalEnd,
    sessionGapMinutes,
    tolerancePercent,
    filters: { empCode: empFilter, prdCode: prdFilter, batch: batchFilter },
    totals: {
      checks: t?.Checks ?? 0,
      prevPeriodChecks,
      totalWeightKg,
      underweightCount,
      overweightCount,
      withinRangeCount,
      underweightImpactKg,
      overweightImpactKg,
      uniqueEmployees: t?.UniqueEmps ?? 0,
      uniqueProducts: t?.UniquePrds ?? 0,
      uniqueBatches: t?.UniqueBatches ?? 0,
      avgWeight: t?.AvgWeight !== null && t?.AvgWeight !== undefined ? Number(t.AvgWeight) : null,
      avgDiffKg: t?.AvgDiff !== null && t?.AvgDiff !== undefined ? Number(t.AvgDiff) : null,
      avgGapSec: t?.AvgGapSec !== null && t?.AvgGapSec !== undefined ? Number(t.AvgGapSec) : null,
      longestGapSec: t?.LongestGapSec !== null && t?.LongestGapSec !== undefined ? Number(t.LongestGapSec) : null,
      activeMinutesEstimate: t?.ActiveSec !== null && t?.ActiveSec !== undefined ? Number(t.ActiveSec) / 60 : null,
      topEmployee: topEmp,
      topProduct: topPrd,
    },
    windows,
    insights,
  };
}

export async function getEmployeeDetail(params: {
  from?: string;
  to?: string;
  empCode?: string;
  intervalMinutes?: number;
  sessionGapMinutes?: number;
}): Promise<EmployeeDetailResponse> {
  const pool = await getPool();
  const cfg = getDbConfig();
  const serverTime = await getServerNowIso();
  const today = serverTime.slice(0, 10);
  const from = clampFromTo2026(params.from, `${today} 00:00:00`);
  const to = normalizeTo(params.to, `${today} 23:59:59`);
  const intervalMinutes = Math.min(Math.max(Math.round(params.intervalMinutes ?? 60), 15), 240);
  const sessionGapMinutes = Math.min(
    Math.max(Math.round(params.sessionGapMinutes ?? cfg.DEFAULT_SESSION_GAP_MINUTES), 1),
    180
  );

  const minAid = await getSafeMinAidForFrom(from);

  // Employee directory for the selected range
  const listReq = pool.request();
  listReq.input("minAid", sql.Int, minAid);
  listReq.input("from", sql.VarChar(25), from);
  listReq.input("to", sql.VarChar(25), to);
  const listRes = await listReq.query<{
    EmpCode: string;
    Checks: number;
    Prds: number;
    Batches: number;
    LastApp: string | null;
  }>(`
    SET NOCOUNT ON;
    SELECT
      ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
      COUNT(*) AS Checks,
      COUNT(DISTINCT ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')) AS Prds,
      COUNT(DISTINCT NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '')) AS Batches,
      CONVERT(varchar(23), MAX(w.WgtCreatedOnApp), 126) AS LastApp
    FROM dbo.PrdWeightData w
    WHERE w.WgtAid >= @minAid
      AND w.WgtPrdType = 'F'
      AND w.WgtCreatedOnApp >= '20260101'
      AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
      AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
    GROUP BY ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '')
    ORDER BY Checks DESC;
  `);

  const employees: EmployeeListItem[] = listRes.recordset.map((r) => ({
    empCode: r.EmpCode,
    totalChecks: r.Checks,
    uniqueProducts: r.Prds,
    uniqueBatches: r.Batches,
    lastAppTime: r.LastApp,
  }));

  const selectedEmp =
    params.empCode && params.empCode !== "AUTO"
      ? params.empCode
      : employees[0]?.empCode ?? "ALL";

  const bindEmp = (r: sql.Request) => {
    r.input("minAid", sql.Int, minAid);
    r.input("from", sql.VarChar(25), from);
    r.input("to", sql.VarChar(25), to);
    r.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
    r.input("sessionGapSec", sql.Int, sessionGapMinutes * 60);
    if (selectedEmp !== "ALL") {
      r.input("empCode", sql.NVarChar(12), selectedEmp === "__BLANK__" ? "" : selectedEmp);
      return `AND ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`;
    }
    return "";
  };

  const sumReq = pool.request();
  const fSum = bindEmp(sumReq);
  const hourReq = pool.request();
  const fHour = bindEmp(hourReq);
  const prdReq = pool.request();
  const fPrd = bindEmp(prdReq);
  const batchReq = pool.request();
  const fBatch = bindEmp(batchReq);
  const tlReq = pool.request();
  const fTl = bindEmp(tlReq);

  const [sumRes, hourRes, prdRes, batchRes, tlRes, intervalsData] = await Promise.all([
    sumReq.query<{
      TotalChecks: number;
      UniquePrds: number;
      UniqueBatches: number;
      AvgWeight: number | null;
      AvgWeightClean: number | null;
      AvgStd: number | null;
      AvgDiff: number | null;
      AvgDevPct: number | null;
      FirstApp: string | null;
      LastApp: string | null;
      AvgGapSec: number | null;
      LongestGapSec: number | null;
      ActiveSec: number | null;
      SessionCount: number;
      Outliers: number;
      BlankBatches: number;
    }>(`
      SET NOCOUNT ON;
      WITH Filtered AS (
        SELECT
          w.WgtAid,
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCodeRaw,
          NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS BatchRaw,
          CAST(w.WgtPrdWeight AS float) AS WeightKg,
          CAST(v.ThWeight AS float) AS StdKg,
          w.WgtCreatedOnApp AS AppDt
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
          AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
          ${fSum}
      ),
      WithGap AS (
        SELECT
          *,
          DATEDIFF_BIG(SECOND, LAG(AppDt) OVER (PARTITION BY EmpCode ORDER BY AppDt ASC, WgtAid ASC), AppDt) AS GapSec
        FROM Filtered
      )
      SELECT
        COUNT(*) AS TotalChecks,
        COUNT(DISTINCT PrdCodeRaw) AS UniquePrds,
        COUNT(DISTINCT BatchRaw) AS UniqueBatches,
        AVG(WeightKg) AS AvgWeight,
        AVG(CASE WHEN WeightKg < @outlierKg THEN WeightKg END) AS AvgWeightClean,
        AVG(StdKg) AS AvgStd,
        AVG(CASE WHEN StdKg IS NOT NULL AND WeightKg < @outlierKg THEN WeightKg - StdKg END) AS AvgDiff,
        AVG(CASE WHEN StdKg > 0 AND WeightKg < @outlierKg THEN ((WeightKg - StdKg) / StdKg) * 100.0 END) AS AvgDevPct,
        CONVERT(varchar(23), MIN(AppDt), 126) AS FirstApp,
        CONVERT(varchar(23), MAX(AppDt), 126) AS LastApp,
        AVG(CAST(GapSec AS float)) AS AvgGapSec,
        MAX(GapSec) AS LongestGapSec,
        SUM(CASE WHEN GapSec IS NOT NULL AND GapSec <= @sessionGapSec THEN GapSec ELSE 0 END) AS ActiveSec,
        SUM(CASE WHEN GapSec IS NULL OR GapSec > @sessionGapSec THEN 1 ELSE 0 END) AS SessionCount,
        SUM(CASE WHEN WeightKg >= @outlierKg THEN 1 ELSE 0 END) AS Outliers,
        SUM(CASE WHEN BatchRaw IS NULL THEN 1 ELSE 0 END) AS BlankBatches
      FROM WithGap;
    `),
    hourReq.query<{
      Hr: number;
      Checks: number;
      AvgWeight: number | null;
      AvgDiff: number | null;
      Prds: number;
    }>(`
      SET NOCOUNT ON;
      SELECT
        DATEPART(HOUR, w.WgtCreatedOnApp) AS Hr,
        COUNT(*) AS Checks,
        AVG(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS AvgWeight,
        AVG(CASE WHEN v.ThWeight IS NOT NULL AND w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff,
        COUNT(DISTINCT ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')) AS Prds
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        ${fHour}
      GROUP BY DATEPART(HOUR, w.WgtCreatedOnApp)
      ORDER BY Hr ASC;
    `),
    prdReq.query<{
      PrdCode: string;
      PrdName: string | null;
      Checks: number;
      AvgWeight: number | null;
      StdWeight: number | null;
      AvgDiff: number | null;
    }>(`
      SET NOCOUNT ON;
      SELECT TOP 15
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        MAX(v.PrdName) AS PrdName,
        COUNT(*) AS Checks,
        AVG(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS AvgWeight,
        MAX(CAST(v.ThWeight AS float)) AS StdWeight,
        AVG(CASE WHEN v.ThWeight IS NOT NULL AND w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        ${fPrd}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
      ORDER BY Checks DESC;
    `),
    batchReq.query<{
      Batch: string;
      PrdCode: string;
      PrdName: string | null;
      Checks: number;
      AvgWeight: number | null;
      FirstApp: string;
      LastApp: string;
    }>(`
      SET NOCOUNT ON;
      SELECT TOP 15
        ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
        MAX(ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')) AS PrdCode,
        MAX(v.PrdName) AS PrdName,
        COUNT(*) AS Checks,
        AVG(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS AvgWeight,
        CONVERT(varchar(23), MIN(w.WgtCreatedOnApp), 126) AS FirstApp,
        CONVERT(varchar(23), MAX(w.WgtCreatedOnApp), 126) AS LastApp
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        ${fBatch}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '')
      ORDER BY Checks DESC;
    `),
    tlReq.query<{
      WgtAid: number;
      AppTime: string;
      DbTime: string;
      PrdCode: string;
      PrdName: string | null;
      Batch: string;
      ActualWeight: number;
      StdWeight: number | null;
      GapSec: number | null;
    }>(`
      SET NOCOUNT ON;
      WITH Ordered AS (
        SELECT
          w.WgtAid,
          w.WgtCreatedOnApp AS AppDt,
          w.WgtCreatedOn AS DbDt,
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          v.PrdName,
          ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
          CAST(w.WgtPrdWeight AS float) AS ActualWeight,
          CAST(v.ThWeight AS float) AS StdWeight,
          DATEDIFF_BIG(SECOND, LAG(w.WgtCreatedOnApp) OVER (PARTITION BY ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') ORDER BY w.WgtCreatedOnApp ASC, w.WgtAid ASC), w.WgtCreatedOnApp) AS GapSec
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
          AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
          ${fTl}
      )
      SELECT TOP 60
        WgtAid,
        CONVERT(varchar(23), AppDt, 126) AS AppTime,
        CONVERT(varchar(23), DbDt, 126) AS DbTime,
        PrdCode,
        PrdName,
        Batch,
        ActualWeight,
        StdWeight,
        GapSec
      FROM Ordered
      ORDER BY AppDt DESC, WgtAid DESC;
    `),
    getIntervals({
      date: from.slice(0, 10),
      startTime: from.slice(11, 16),
      endTime: to.slice(11, 16),
      intervalMinutes,
      empCode: selectedEmp,
      sessionGapMinutes,
    }),
  ]);

  const s = sumRes.recordset[0];
  const spanHours =
    s?.FirstApp && s?.LastApp ? Math.max(1 / 60, diffSecondsWallClock(s.FirstApp, s.LastApp) / 3600) : null;
  const activeHours = s?.ActiveSec && s.ActiveSec > 0 ? s.ActiveSec / 3600 : null;

  const hourMap = new Map(hourRes.recordset.map((h) => [h.Hr, h]));
  const byHour = Array.from({ length: 24 }, (_, hr) => {
    const h = hourMap.get(hr);
    return {
      hour: hr,
      label: `${String(hr).padStart(2, "0")}:00`,
      checks: h?.Checks ?? 0,
      avgWeight: h?.AvgWeight !== null && h?.AvgWeight !== undefined ? Number(h.AvgWeight) : null,
      avgDiff: h?.AvgDiff !== null && h?.AvgDiff !== undefined ? Number(h.AvgDiff) : null,
      products: h?.Prds ?? 0,
    };
  });

  return {
    serverTime,
    from,
    to,
    empCode: selectedEmp,
    employees,
    summary: {
      totalChecks: s?.TotalChecks ?? 0,
      uniqueProducts: s?.UniquePrds ?? 0,
      uniqueBatches: s?.UniqueBatches ?? 0,
      checksPerSpanHour: spanHours ? (s?.TotalChecks ?? 0) / spanHours : null,
      checksPerActiveHour: activeHours ? (s?.TotalChecks ?? 0) / activeHours : null,
      avgWeight: s?.AvgWeight !== null && s?.AvgWeight !== undefined ? Number(s.AvgWeight) : null,
      avgWeightExclOutliers:
        s?.AvgWeightClean !== null && s?.AvgWeightClean !== undefined ? Number(s.AvgWeightClean) : null,
      avgStdWeight: s?.AvgStd !== null && s?.AvgStd !== undefined ? Number(s.AvgStd) : null,
      avgDiffKg: s?.AvgDiff !== null && s?.AvgDiff !== undefined ? Number(s.AvgDiff) : null,
      avgDevPct: s?.AvgDevPct !== null && s?.AvgDevPct !== undefined ? Number(s.AvgDevPct) : null,
      firstAppTime: s?.FirstApp ?? null,
      lastAppTime: s?.LastApp ?? null,
      avgGapSec: s?.AvgGapSec !== null && s?.AvgGapSec !== undefined ? Number(s.AvgGapSec) : null,
      longestGapSec: s?.LongestGapSec !== null && s?.LongestGapSec !== undefined ? Number(s.LongestGapSec) : null,
      activeMinutesEstimate: s?.ActiveSec !== null && s?.ActiveSec !== undefined ? Number(s.ActiveSec) / 60 : null,
      sessionCount: s?.SessionCount ?? 0,
      sessionGapMinutes,
      outlierCount: s?.Outliers ?? 0,
      blankBatchCount: s?.BlankBatches ?? 0,
    },
    byHour,
    byInterval: intervalsData.windows,
    productDist: prdRes.recordset.map((p) => ({
      prdCode: p.PrdCode,
      prdName: p.PrdName,
      checks: p.Checks,
      avgWeight: p.AvgWeight !== null ? Number(p.AvgWeight) : null,
      stdWeight: p.StdWeight !== null ? Number(p.StdWeight) : null,
      avgDiff: p.AvgDiff !== null ? Number(p.AvgDiff) : null,
    })),
    batchDist: batchRes.recordset.map((b) => ({
      batch: b.Batch,
      prdCode: b.PrdCode,
      prdName: b.PrdName,
      checks: b.Checks,
      avgWeight: b.AvgWeight !== null ? Number(b.AvgWeight) : null,
      firstAppTime: b.FirstApp,
      lastAppTime: b.LastApp,
    })),
    recentTimeline: tlRes.recordset.map((t) => ({
      wgtAid: t.WgtAid,
      appTime: t.AppTime,
      dbTime: t.DbTime,
      prdCode: t.PrdCode,
      prdName: t.PrdName,
      batch: t.Batch,
      actualWeight: Number(t.ActualWeight),
      stdWeight: t.StdWeight !== null ? Number(t.StdWeight) : null,
      gapFromPrevSec: t.GapSec !== null ? Number(t.GapSec) : null,
    })),
  };
}
