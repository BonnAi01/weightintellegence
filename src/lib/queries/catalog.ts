import "server-only";
import { getPool, sql } from "@/lib/db";
import { getDbConfig } from "@/lib/env";
import {
  clampFromTo2026,
  getProductMasterCached,
  getSafeMinAidForFrom,
  getServerNowIso,
  mapRawTransaction,
  MASTER_JOIN_SQL,
  normalizeTo,
  RAW_TX_SELECT_COLS,
  type RawTransactionDbRow,
} from "@/lib/queries/shared";
import type {
  BatchesResponse,
  ProductsResponse,
  QualityResponse,
  TransactionsResponse,
} from "@/lib/types";

export async function getProducts(params: {
  from?: string;
  to?: string;
  prdCode?: string;
}): Promise<ProductsResponse> {
  const pool = await getPool();
  const cfg = getDbConfig();
  const serverTime = await getServerNowIso();
  const today = serverTime.slice(0, 10);
  const from = clampFromTo2026(params.from, `${today} 00:00:00`);
  const to = normalizeTo(params.to, `${today} 23:59:59`);
  const minAid = await getSafeMinAidForFrom(from);

  const [master, aggRes] = await Promise.all([
    getProductMasterCached(),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAid);
      r.input("from", sql.VarChar(25), from);
      r.input("to", sql.VarChar(25), to);
      r.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
      return r.query<{
        PrdCode: string;
        PrdName: string | null;
        PrdAsgnCode: string | null;
        LocInfo: string | null;
        StdWeight: number | null;
        TotalChecks: number;
        AvgActual: number | null;
        AvgActualClean: number | null;
        MinWeight: number | null;
        MaxWeight: number | null;
        StdDevWeight: number | null;
        AvgDiff: number | null;
        AvgDevPct: number | null;
        UniqueEmps: number;
        UniqueBatches: number;
        Outliers: number;
        Matched: number;
        LastApp: string | null;
      }>(`
        SET NOCOUNT ON;
        SELECT
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          MAX(v.PrdName) AS PrdName,
          MAX(v.PrdAsgnCode) AS PrdAsgnCode,
          MAX(v.LocInfo) AS LocInfo,
          MAX(CAST(v.ThWeight AS float)) AS StdWeight,
          COUNT(*) AS TotalChecks,
          AVG(CAST(w.WgtPrdWeight AS float)) AS AvgActual,
          AVG(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS AvgActualClean,
          MIN(CAST(w.WgtPrdWeight AS float)) AS MinWeight,
          MAX(CAST(w.WgtPrdWeight AS float)) AS MaxWeight,
          STDEV(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS StdDevWeight,
          AVG(CASE WHEN v.ThWeight IS NOT NULL AND w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff,
          AVG(CASE WHEN v.ThWeight > 0 AND w.WgtPrdWeight < @outlierKg THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END) AS AvgDevPct,
          COUNT(DISTINCT ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '')) AS UniqueEmps,
          COUNT(DISTINCT NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '')) AS UniqueBatches,
          SUM(CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END) AS Outliers,
          MAX(CASE WHEN v.PrdCode IS NOT NULL THEN 1 ELSE 0 END) AS Matched,
          CONVERT(varchar(23), MAX(w.WgtCreatedOnApp), 126) AS LastApp
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
          AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
        ORDER BY TotalChecks DESC;
      `);
    })(),
  ]);

  const dupByCode = new Map(master.items.map((m) => [String(m.prdCode), m.duplicateCount > 1]));
  const products = aggRes.recordset.map((p) => ({
    prdCode: p.PrdCode,
    prdName: p.PrdName,
    prdAsgnCode: p.PrdAsgnCode,
    locInfo: p.LocInfo,
    stdWeight: p.StdWeight !== null ? Number(p.StdWeight) : null,
    totalChecks: p.TotalChecks,
    avgActual: p.AvgActual !== null ? Number(p.AvgActual) : null,
    avgActualExclOutliers: p.AvgActualClean !== null ? Number(p.AvgActualClean) : null,
    minWeight: p.MinWeight !== null ? Number(p.MinWeight) : null,
    maxWeight: p.MaxWeight !== null ? Number(p.MaxWeight) : null,
    stdDevWeight: p.StdDevWeight !== null ? Number(p.StdDevWeight) : null,
    avgDiffKg: p.AvgDiff !== null ? Number(p.AvgDiff) : null,
    avgDevPct: p.AvgDevPct !== null ? Number(p.AvgDevPct) : null,
    uniqueEmployees: p.UniqueEmps,
    uniqueBatches: p.UniqueBatches,
    outlierCount: p.Outliers,
    matched: p.Matched === 1,
    ambiguousMaster: dupByCode.get(p.PrdCode) ?? false,
    lastAppTime: p.LastApp,
  }));

  const selected = params.prdCode && params.prdCode !== "ALL" ? params.prdCode : products[0]?.prdCode ?? null;
  let dailyTrend: ProductsResponse["dailyTrend"] = [];

  if (selected) {
    // Show up to last 30 days ending at `to` for the selected product trend
    const trendFrom = clampFromTo2026(
      from.slice(0, 10) === to.slice(0, 10)
        ? `${new Date(Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)) - 29))
            .toISOString()
            .slice(0, 10)} 00:00:00`
        : from,
      "2026-01-01 00:00:00"
    );
    const tMinAid = await getSafeMinAidForFrom(trendFrom);
    const tr = pool.request();
    tr.input("minAid", sql.Int, tMinAid);
    tr.input("from", sql.VarChar(25), trendFrom);
    tr.input("to", sql.VarChar(25), to);
    tr.input("prdCode", sql.NVarChar(12), selected);
    tr.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);

    const trendRes = await tr.query<{
      DayStr: string;
      Checks: number;
      AvgActual: number | null;
      AvgActualClean: number | null;
      StdWeight: number | null;
      AvgDiff: number | null;
      MinWeight: number | null;
      MaxWeight: number | null;
      Outliers: number;
    }>(`
      SET NOCOUNT ON;
      SELECT
        CONVERT(varchar(10), w.WgtCreatedOnApp, 120) AS DayStr,
        COUNT(*) AS Checks,
        AVG(CAST(w.WgtPrdWeight AS float)) AS AvgActual,
        AVG(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS AvgActualClean,
        MAX(CAST(v.ThWeight AS float)) AS StdWeight,
        AVG(CASE WHEN v.ThWeight IS NOT NULL AND w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff,
        MIN(CAST(w.WgtPrdWeight AS float)) AS MinWeight,
        MAX(CAST(w.WgtPrdWeight AS float)) AS MaxWeight,
        SUM(CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END) AS Outliers
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        AND ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode
      GROUP BY CONVERT(varchar(10), w.WgtCreatedOnApp, 120)
      ORDER BY DayStr ASC;
    `);
    dailyTrend = trendRes.recordset.map((d) => ({
      day: d.DayStr,
      checks: d.Checks,
      avgActual: d.AvgActual !== null ? Number(d.AvgActual) : null,
      avgActualExclOutliers: d.AvgActualClean !== null ? Number(d.AvgActualClean) : null,
      stdWeight: d.StdWeight !== null ? Number(d.StdWeight) : null,
      avgDiffKg: d.AvgDiff !== null ? Number(d.AvgDiff) : null,
      minWeight: d.MinWeight !== null ? Number(d.MinWeight) : null,
      maxWeight: d.MaxWeight !== null ? Number(d.MaxWeight) : null,
      outliers: d.Outliers,
    }));
  }

  return {
    serverTime,
    from,
    to,
    selectedPrdCode: selected,
    products,
    dailyTrend,
    masterCount: master.items.length,
    duplicateMasterCount: master.duplicateCodes,
  };
}

export async function getQuality(params: {
  from?: string;
  to?: string;
  empCode?: string;
  prdCode?: string;
  tolerancePct?: number | null;
  excludeOutliers?: boolean;
}): Promise<QualityResponse> {
  const pool = await getPool();
  const cfg = getDbConfig();
  const serverTime = await getServerNowIso();
  const today = serverTime.slice(0, 10);
  const from = clampFromTo2026(params.from, `${today} 00:00:00`);
  const to = normalizeTo(params.to, `${today} 23:59:59`);
  const excludeOutliers = params.excludeOutliers !== false;
  const tol =
    params.tolerancePct !== null &&
    params.tolerancePct !== undefined &&
    Number.isFinite(params.tolerancePct) &&
    params.tolerancePct > 0
      ? Math.min(params.tolerancePct, 100)
      : null;

  const minAid = await getSafeMinAidForFrom(from);

  const mkReq = () => {
    const r = pool.request();
    r.input("minAid", sql.Int, minAid);
    r.input("from", sql.VarChar(25), from);
    r.input("to", sql.VarChar(25), to);
    r.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
    r.input("excludeOutliers", sql.Bit, excludeOutliers ? 1 : 0);
    r.input("tolPct", sql.Float, tol ?? -1);
    let extra = "";
    if (params.empCode && params.empCode !== "ALL") {
      r.input("empCode", sql.NVarChar(12), params.empCode === "__BLANK__" ? "" : params.empCode);
      extra += ` AND ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`;
    }
    if (params.prdCode && params.prdCode !== "ALL") {
      r.input("prdCode", sql.NVarChar(12), params.prdCode);
      extra += ` AND ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode`;
    }
    return { r, extra };
  };

  const s1 = mkReq();
  const s2 = mkReq();
  const s3 = mkReq();
  const s4 = mkReq();
  const s5 = mkReq();

  const [sumRes, histRes, prdRes, empRes, batchRes] = await Promise.all([
    s1.r.query<{
      TotalEval: number;
      Unmatched: number;
      AvgDiff: number | null;
      AvgDevPct: number | null;
      MaxPosDiff: number | null;
      MaxNegDiff: number | null;
      MaxPosPct: number | null;
      MaxNegPct: number | null;
      UnderCnt: number;
      OverCnt: number;
      ExactCnt: number;
      WithinTol: number | null;
      OutsideTol: number | null;
      Outliers: number;
    }>(`
      SET NOCOUNT ON;
      WITH Base AS (
        SELECT
          CAST(w.WgtPrdWeight AS float) AS Wt,
          CAST(v.ThWeight AS float) AS StdWt,
          CASE WHEN v.ThWeight IS NOT NULL THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END AS DiffKg,
          CASE WHEN v.ThWeight > 0 THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END AS DevPct,
          CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END AS IsOut
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
          AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
          ${s1.extra}
      ),
      EvalRows AS (
        SELECT * FROM Base WHERE StdWt IS NOT NULL AND (@excludeOutliers = 0 OR IsOut = 0)
      )
      SELECT
        (SELECT COUNT(*) FROM EvalRows) AS TotalEval,
        (SELECT COUNT(*) FROM Base WHERE StdWt IS NULL) AS Unmatched,
        (SELECT AVG(DiffKg) FROM EvalRows) AS AvgDiff,
        (SELECT AVG(DevPct) FROM EvalRows) AS AvgDevPct,
        (SELECT MAX(DiffKg) FROM EvalRows) AS MaxPosDiff,
        (SELECT MIN(DiffKg) FROM EvalRows) AS MaxNegDiff,
        (SELECT MAX(DevPct) FROM EvalRows) AS MaxPosPct,
        (SELECT MIN(DevPct) FROM EvalRows) AS MaxNegPct,
        (SELECT SUM(CASE WHEN DiffKg < -0.0001 THEN 1 ELSE 0 END) FROM EvalRows) AS UnderCnt,
        (SELECT SUM(CASE WHEN DiffKg > 0.0001 THEN 1 ELSE 0 END) FROM EvalRows) AS OverCnt,
        (SELECT SUM(CASE WHEN ABS(DiffKg) <= 0.0001 THEN 1 ELSE 0 END) FROM EvalRows) AS ExactCnt,
        (SELECT CASE WHEN @tolPct > 0 THEN SUM(CASE WHEN ABS(DevPct) <= @tolPct THEN 1 ELSE 0 END) END FROM EvalRows) AS WithinTol,
        (SELECT CASE WHEN @tolPct > 0 THEN SUM(CASE WHEN ABS(DevPct) > @tolPct THEN 1 ELSE 0 END) END FROM EvalRows) AS OutsideTol,
        (SELECT COUNT(*) FROM Base WHERE IsOut = 1) AS Outliers;
    `),
    s2.r.query<{ Bucket: string; MinPct: number; MaxPct: number; Cnt: number }>(`
      SET NOCOUNT ON;
      WITH Base AS (
        SELECT
          ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 AS DevPct
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
          AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
          AND v.ThWeight > 0
          AND (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg)
          ${s2.extra}
      ),
      Binned AS (
        SELECT
          CASE
            WHEN DevPct < -10 THEN -15
            WHEN DevPct < -5 THEN -10
            WHEN DevPct < -2 THEN -5
            WHEN DevPct < -1 THEN -2
            WHEN DevPct < 0 THEN -1
            WHEN DevPct < 1 THEN 0
            WHEN DevPct < 2 THEN 1
            WHEN DevPct < 5 THEN 2
            WHEN DevPct < 10 THEN 5
            ELSE 10
          END AS MinPct,
          CASE
            WHEN DevPct < -10 THEN -10
            WHEN DevPct < -5 THEN -5
            WHEN DevPct < -2 THEN -2
            WHEN DevPct < -1 THEN -1
            WHEN DevPct < 0 THEN 0
            WHEN DevPct < 1 THEN 1
            WHEN DevPct < 2 THEN 2
            WHEN DevPct < 5 THEN 5
            WHEN DevPct < 10 THEN 10
            ELSE 15
          END AS MaxPct,
          CASE
            WHEN DevPct < -10 THEN '< -10%'
            WHEN DevPct < -5 THEN '-10% to -5%'
            WHEN DevPct < -2 THEN '-5% to -2%'
            WHEN DevPct < -1 THEN '-2% to -1%'
            WHEN DevPct < 0 THEN '-1% to 0%'
            WHEN DevPct < 1 THEN '0% to +1%'
            WHEN DevPct < 2 THEN '+1% to +2%'
            WHEN DevPct < 5 THEN '+2% to +5%'
            WHEN DevPct < 10 THEN '+5% to +10%'
            ELSE '> +10%'
          END AS Bucket
        FROM Base
      )
      SELECT Bucket, MinPct, MaxPct, COUNT(*) AS Cnt
      FROM Binned
      GROUP BY Bucket, MinPct, MaxPct
      ORDER BY MinPct ASC;
    `),
    s3.r.query<{
      PrdCode: string;
      PrdName: string | null;
      StdWeight: number | null;
      Checks: number;
      AvgActual: number | null;
      AvgDiff: number | null;
      AvgDevPct: number | null;
      MaxPosPct: number | null;
      MaxNegPct: number | null;
      StdDevKg: number | null;
      UnderCnt: number;
      OverCnt: number;
      Outliers: number;
    }>(`
      SET NOCOUNT ON;
      SELECT TOP 20
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        MAX(v.PrdName) AS PrdName,
        MAX(CAST(v.ThWeight AS float)) AS StdWeight,
        COUNT(*) AS Checks,
        AVG(CASE WHEN @excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS AvgActual,
        AVG(CASE WHEN @excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff,
        AVG(CASE WHEN v.ThWeight > 0 AND (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END) AS AvgDevPct,
        MAX(CASE WHEN v.ThWeight > 0 AND (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END) AS MaxPosPct,
        MIN(CASE WHEN v.ThWeight > 0 AND (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END) AS MaxNegPct,
        STDEV(CASE WHEN @excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS StdDevKg,
        SUM(CASE WHEN v.ThWeight IS NOT NULL AND (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) AND (w.WgtPrdWeight - v.ThWeight) < -0.0001 THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN v.ThWeight IS NOT NULL AND (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) AND (w.WgtPrdWeight - v.ThWeight) > 0.0001 THEN 1 ELSE 0 END) AS OverCnt,
        SUM(CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END) AS Outliers
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        AND v.ThWeight IS NOT NULL
        ${s3.extra}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
      ORDER BY ABS(AVG(CASE WHEN v.ThWeight > 0 AND (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END)) DESC;
    `),
    s4.r.query<{
      EmpCode: string;
      Checks: number;
      AvgDiff: number | null;
      AvgDevPct: number | null;
      UnderCnt: number;
      OverCnt: number;
      Outliers: number;
    }>(`
      SET NOCOUNT ON;
      SELECT
        ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
        COUNT(*) AS Checks,
        AVG(CASE WHEN @excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff,
        AVG(CASE WHEN v.ThWeight > 0 AND (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END) AS AvgDevPct,
        SUM(CASE WHEN (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) AND (w.WgtPrdWeight - v.ThWeight) < -0.0001 THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) AND (w.WgtPrdWeight - v.ThWeight) > 0.0001 THEN 1 ELSE 0 END) AS OverCnt,
        SUM(CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END) AS Outliers
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        AND v.ThWeight IS NOT NULL
        ${s4.extra}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '')
      ORDER BY Checks DESC;
    `),
    s5.r.query<{
      Batch: string;
      PrdCode: string;
      PrdName: string | null;
      StdWeight: number | null;
      Checks: number;
      AvgDiff: number | null;
      AvgDevPct: number | null;
      StdDevKg: number | null;
      Outliers: number;
    }>(`
      SET NOCOUNT ON;
      SELECT TOP 20
        ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
        MAX(ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')) AS PrdCode,
        MAX(v.PrdName) AS PrdName,
        MAX(CAST(v.ThWeight AS float)) AS StdWeight,
        COUNT(*) AS Checks,
        AVG(CASE WHEN @excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff,
        AVG(CASE WHEN v.ThWeight > 0 AND (@excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg) THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END) AS AvgDevPct,
        STDEV(CASE WHEN @excludeOutliers = 0 OR w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS StdDevKg,
        SUM(CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END) AS Outliers
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        AND v.ThWeight IS NOT NULL
        ${s5.extra}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '')
      ORDER BY Checks DESC;
    `),
  ]);

  const sm = sumRes.recordset[0];
  return {
    serverTime,
    from,
    to,
    tolerancePct: tol,
    toleranceSource: tol !== null ? "user_supplied" : "none",
    outlierThresholdKg: cfg.OUTLIER_WEIGHT_THRESHOLD_KG,
    excludeOutliers,
    summary: {
      totalEvaluated: sm.TotalEval ?? 0,
      unmatchedNoStd: sm.Unmatched ?? 0,
      avgDiffKg: sm.AvgDiff !== null ? Number(sm.AvgDiff) : null,
      avgDevPct: sm.AvgDevPct !== null ? Number(sm.AvgDevPct) : null,
      maxPosDiffKg: sm.MaxPosDiff !== null ? Number(sm.MaxPosDiff) : null,
      maxNegDiffKg: sm.MaxNegDiff !== null ? Number(sm.MaxNegDiff) : null,
      maxPosDevPct: sm.MaxPosPct !== null ? Number(sm.MaxPosPct) : null,
      maxNegDevPct: sm.MaxNegPct !== null ? Number(sm.MaxNegPct) : null,
      underweightCount: sm.UnderCnt ?? 0,
      overweightCount: sm.OverCnt ?? 0,
      exactMatchCount: sm.ExactCnt ?? 0,
      withinToleranceCount: tol !== null ? sm.WithinTol ?? 0 : null,
      outsideToleranceCount: tol !== null ? sm.OutsideTol ?? 0 : null,
      outlierCount: sm.Outliers ?? 0,
    },
    deviationHistogram: histRes.recordset.map((h) => ({
      bucket: h.Bucket,
      minPct: h.MinPct,
      maxPct: h.MaxPct,
      count: h.Cnt,
    })),
    byProduct: prdRes.recordset.map((p) => ({
      prdCode: p.PrdCode,
      prdName: p.PrdName,
      stdWeight: p.StdWeight !== null ? Number(p.StdWeight) : null,
      checks: p.Checks,
      avgActual: p.AvgActual !== null ? Number(p.AvgActual) : null,
      avgDiffKg: p.AvgDiff !== null ? Number(p.AvgDiff) : null,
      avgDevPct: p.AvgDevPct !== null ? Number(p.AvgDevPct) : null,
      maxPosDevPct: p.MaxPosPct !== null ? Number(p.MaxPosPct) : null,
      maxNegDevPct: p.MaxNegPct !== null ? Number(p.MaxNegPct) : null,
      stdDevKg: p.StdDevKg !== null ? Number(p.StdDevKg) : null,
      underCount: p.UnderCnt ?? 0,
      overCount: p.OverCnt ?? 0,
      outlierCount: p.Outliers ?? 0,
    })),
    byEmployee: empRes.recordset.map((e) => ({
      empCode: e.EmpCode,
      checks: e.Checks,
      avgDiffKg: e.AvgDiff !== null ? Number(e.AvgDiff) : null,
      avgDevPct: e.AvgDevPct !== null ? Number(e.AvgDevPct) : null,
      underCount: e.UnderCnt ?? 0,
      overCount: e.OverCnt ?? 0,
      outlierCount: e.Outliers ?? 0,
    })),
    byBatch: batchRes.recordset.map((b) => ({
      batch: b.Batch,
      prdCode: b.PrdCode,
      prdName: b.PrdName,
      stdWeight: b.StdWeight !== null ? Number(b.StdWeight) : null,
      checks: b.Checks,
      avgDiffKg: b.AvgDiff !== null ? Number(b.AvgDiff) : null,
      avgDevPct: b.AvgDevPct !== null ? Number(b.AvgDevPct) : null,
      stdDevKg: b.StdDevKg !== null ? Number(b.StdDevKg) : null,
      outlierCount: b.Outliers ?? 0,
    })),
  };
}

export async function getBatches(params: {
  from?: string;
  to?: string;
  search?: string;
  prdCode?: string;
  empCode?: string;
  page?: number;
  pageSize?: number;
}): Promise<BatchesResponse> {
  const pool = await getPool();
  const cfg = getDbConfig();
  const serverTime = await getServerNowIso();
  const today = serverTime.slice(0, 10);
  const from = clampFromTo2026(params.from, `${today} 00:00:00`);
  const to = normalizeTo(params.to, `${today} 23:59:59`);
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(Math.max(Math.floor(params.pageSize ?? 25), 10), 100);
  const offset = (page - 1) * pageSize;
  const minAid = await getSafeMinAidForFrom(from);

  const r = pool.request();
  r.input("minAid", sql.Int, minAid);
  r.input("from", sql.VarChar(25), from);
  r.input("to", sql.VarChar(25), to);
  r.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
  r.input("offset", sql.Int, offset);
  r.input("pageSize", sql.Int, pageSize);

  const extra: string[] = [];
  if (params.search && params.search.trim()) {
    r.input("search", sql.VarChar(50), params.search.trim());
    extra.push(
      `(ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') LIKE '%' + @search + '%' OR ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') LIKE '%' + @search + '%')`
    );
  }
  if (params.prdCode && params.prdCode !== "ALL") {
    r.input("prdCode", sql.NVarChar(12), params.prdCode);
    extra.push(`ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode`);
  }
  if (params.empCode && params.empCode !== "ALL") {
    r.input("empCode", sql.NVarChar(12), params.empCode === "__BLANK__" ? "" : params.empCode);
    extra.push(`ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`);
  }
  const extraSql = extra.length ? `AND ${extra.join(" AND ")}` : "";

  const res = await r.query<{
    TotalGroups: number;
    Batch: string;
    PrdCode: string;
    PrdName: string | null;
    StdWeight: number | null;
    TotalChecks: number;
    AvgWeight: number | null;
    MinWeight: number | null;
    MaxWeight: number | null;
    StdDevWeight: number | null;
    AvgDiff: number | null;
    FirstApp: string;
    LastApp: string;
    EmpCount: number;
    Employees: string;
    Outliers: number;
  }>(`
    SET NOCOUNT ON;
    WITH EmpList AS (
      SELECT DISTINCT
        ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        CASE WHEN ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = '' THEN 'Blank' ELSE LTRIM(RTRIM(w.WgtEmpCode)) END AS EmpLabel
      FROM dbo.PrdWeightData w
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        ${extraSql}
    ),
    EmpStr AS (
      SELECT Batch, PrdCode, STRING_AGG(EmpLabel, ', ') WITHIN GROUP (ORDER BY EmpLabel) AS Employees
      FROM EmpList
      GROUP BY Batch, PrdCode
    ),
    Grouped AS (
      SELECT
        ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        MAX(v.PrdName) AS PrdName,
        MAX(CAST(v.ThWeight AS float)) AS StdWeight,
        COUNT(*) AS TotalChecks,
        AVG(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS AvgWeight,
        MIN(CAST(w.WgtPrdWeight AS float)) AS MinWeight,
        MAX(CAST(w.WgtPrdWeight AS float)) AS MaxWeight,
        STDEV(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS StdDevWeight,
        AVG(CASE WHEN v.ThWeight IS NOT NULL AND w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff,
        CONVERT(varchar(23), MIN(w.WgtCreatedOnApp), 126) AS FirstApp,
        CONVERT(varchar(23), MAX(w.WgtCreatedOnApp), 126) AS LastApp,
        COUNT(DISTINCT ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '')) AS EmpCount,
        SUM(CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END) AS Outliers
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE w.WgtAid >= @minAid
        AND w.WgtPrdType = 'F'
        AND w.WgtCreatedOnApp >= '20260101'
        AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
        AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        ${extraSql}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), ''), ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
    )
    SELECT
      COUNT(*) OVER () AS TotalGroups,
      g.*,
      es.Employees
    FROM Grouped g
    LEFT JOIN EmpStr es ON es.Batch = g.Batch AND es.PrdCode = g.PrdCode
    ORDER BY g.LastApp DESC, g.TotalChecks DESC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `);

  return {
    serverTime,
    from,
    to,
    total: res.recordset[0]?.TotalGroups ?? 0,
    page,
    pageSize,
    batches: res.recordset.map((b) => ({
      batch: b.Batch,
      prdCode: b.PrdCode,
      prdName: b.PrdName,
      stdWeight: b.StdWeight !== null ? Number(b.StdWeight) : null,
      totalChecks: b.TotalChecks,
      avgWeight: b.AvgWeight !== null ? Number(b.AvgWeight) : null,
      minWeight: b.MinWeight !== null ? Number(b.MinWeight) : null,
      maxWeight: b.MaxWeight !== null ? Number(b.MaxWeight) : null,
      stdDevWeight: b.StdDevWeight !== null ? Number(b.StdDevWeight) : null,
      avgDiffKg: b.AvgDiff !== null ? Number(b.AvgDiff) : null,
      firstAppTime: b.FirstApp,
      lastAppTime: b.LastApp,
      employeeCount: b.EmpCount,
      employees: b.Employees ?? "",
      outlierCount: b.Outliers ?? 0,
    })),
  };
}

export async function getTransactions(params: {
  from?: string;
  to?: string;
  empCode?: string;
  prdCode?: string;
  batch?: string;
  wgtAid?: string;
  quality?: "all" | "unmatched" | "outlier" | "delayed" | "blank_emp" | "blank_batch";
  sort?: "latest_app" | "latest_db" | "weight_desc" | "aid_desc";
  page?: number;
  pageSize?: number;
}): Promise<TransactionsResponse> {
  const pool = await getPool();
  const cfg = getDbConfig();
  const serverTime = await getServerNowIso();
  const today = serverTime.slice(0, 10);
  const from = clampFromTo2026(params.from, `${today} 00:00:00`);
  const to = normalizeTo(params.to, `${today} 23:59:59`);
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(Math.max(Math.floor(params.pageSize ?? 50), 10), 200);
  const offset = (page - 1) * pageSize;

  const exactAid =
    params.wgtAid && /^\d+$/.test(params.wgtAid.trim()) ? Number(params.wgtAid.trim()) : null;
  const minAid = exactAid !== null ? exactAid : await getSafeMinAidForFrom(from);

  const req = pool.request();
  req.input("minAid", sql.Int, minAid);
  req.input("from", sql.VarChar(25), from);
  req.input("to", sql.VarChar(25), to);
  req.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
  req.input("offset", sql.Int, offset);
  req.input("pageSize", sql.Int, pageSize);

  const whereParts: string[] = [
    `w.WgtPrdType = 'F'`,
    `w.WgtCreatedOnApp >= '20260101'`,
  ];

  if (exactAid !== null) {
    req.input("exactAid", sql.Int, exactAid);
    whereParts.push(`w.WgtAid = @exactAid`);
  } else {
    whereParts.push(`w.WgtAid >= @minAid`);
    whereParts.push(`w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)`);
    whereParts.push(`w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)`);
  }

  if (params.empCode && params.empCode !== "ALL") {
    req.input("empCode", sql.NVarChar(12), params.empCode === "__BLANK__" ? "" : params.empCode);
    whereParts.push(`ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`);
  }
  if (params.prdCode && params.prdCode !== "ALL") {
    req.input("prdCode", sql.NVarChar(12), params.prdCode);
    whereParts.push(`ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode`);
  }
  if (params.batch && params.batch.trim()) {
    req.input("batch", sql.VarChar(40), params.batch.trim());
    whereParts.push(`ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') LIKE '%' + @batch + '%'`);
  }

  switch (params.quality) {
    case "unmatched":
      whereParts.push(`v.PrdCode IS NULL`);
      break;
    case "outlier":
      whereParts.push(`w.WgtPrdWeight >= @outlierKg`);
      break;
    case "delayed":
      whereParts.push(`DATEDIFF_BIG(SECOND, w.WgtCreatedOnApp, w.WgtCreatedOn) > 3600`);
      break;
    case "blank_emp":
      whereParts.push(`ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = ''`);
      break;
    case "blank_batch":
      whereParts.push(`ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') = ''`);
      break;
    default:
      break;
  }

  const orderBy =
    params.sort === "latest_db"
      ? "w.WgtCreatedOn DESC, w.WgtAid DESC"
      : params.sort === "weight_desc"
      ? "w.WgtPrdWeight DESC, w.WgtAid DESC"
      : params.sort === "aid_desc"
      ? "w.WgtAid DESC"
      : "w.WgtCreatedOnApp DESC, w.WgtAid DESC";

  const whereSql = whereParts.join(" AND ");

  const [countRes, rowsRes] = await Promise.all([
    (() => {
      const cr = pool.request();
      cr.input("minAid", sql.Int, minAid);
      cr.input("from", sql.VarChar(25), from);
      cr.input("to", sql.VarChar(25), to);
      cr.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
      if (exactAid !== null) cr.input("exactAid", sql.Int, exactAid);
      if (params.empCode && params.empCode !== "ALL")
        cr.input("empCode", sql.NVarChar(12), params.empCode === "__BLANK__" ? "" : params.empCode);
      if (params.prdCode && params.prdCode !== "ALL") cr.input("prdCode", sql.NVarChar(12), params.prdCode);
      if (params.batch && params.batch.trim()) cr.input("batch", sql.VarChar(40), params.batch.trim());
      return cr.query<{ Total: number }>(`
        SET NOCOUNT ON;
        SELECT COUNT(*) AS Total
        FROM dbo.PrdWeightData w
        ${params.quality === "unmatched" ? MASTER_JOIN_SQL : ""}
        WHERE ${whereSql};
      `);
    })(),
    req.query<RawTransactionDbRow>(`
      SET NOCOUNT ON;
      SELECT
        ${RAW_TX_SELECT_COLS}
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE ${whereSql}
      ORDER BY ${orderBy}
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
    `),
  ]);

  return {
    serverTime,
    from,
    to,
    total: countRes.recordset[0]?.Total ?? 0,
    page,
    pageSize,
    rows: rowsRes.recordset.map(mapRawTransaction),
    scanNote: exactAid !== null ? `Direct PK seek on WgtAid=${exactAid}` : `PK seek from WgtAid >= ${minAid}`,
  };
}
