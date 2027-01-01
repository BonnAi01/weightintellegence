import "server-only";
import { getPool, sql } from "@/lib/db";
import { getDbConfig } from "@/lib/env";
import {
  clampFromTo2026,
  getSafeMinAidForFrom,
  getServerNowIso,
  MASTER_JOIN_SQL,
  normalizeTo,
} from "@/lib/queries/shared";

export type WeightStatus = "underweight" | "within_range" | "overweight" | "unmatched";

export interface DashboardFilters {
  startDate: string;
  endDate: string;
  employeeCodes?: string[];
  productCodes?: string[];
  shiftIds?: Array<"morning" | "night">;
  location?: string;
  batch?: string;
  weightStatus?: "all" | WeightStatus;
  tolerancePercent: number;
  morningStart: string; // HH:mm
  nightStart: string; // HH:mm
  excludeOutliers?: boolean;
  comparisonStartDate?: string;
  comparisonEndDate?: string;
}

export interface CoreKpiBlock {
  totalWeighings: number;
  validMappedWeighings: number;
  unmatchedWeighings: number;
  outlierWeighings: number;
  distinctProducts: number;
  totalEmployees: number;
  totalBatches: number;
  validBatches: number;
  totalWeightKg: number;
  avgWeightKg: number | null;
  avgWeightByBatchKg: number | null;
  avgVariationPct: number | null;
  underweightCount: number;
  overweightCount: number;
  withinRangeCount: number;
  underweightPct: number | null;
  overweightPct: number | null;
  withinRangePct: number | null;
  underweightImpactKg: number;
  overweightImpactKg: number;
  underweightActualKg: number;
  overweightActualKg: number;
}

export function hhmmToMinutes(hhmm: string, fallback: number): number {
  const m = hhmm.match(/^(\d{2}):(\d{2})$/);
  if (!m) return fallback;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return fallback;
  return h * 60 + min;
}

/**
 * Generates parameterized WHERE clauses + shift expression from the unified DashboardFilters contract.
 * Guarantees WgtPrdType = 'F', WgtCreatedOnApp >= '20260101', and safe LEFT JOIN to V_PrdMstB10.
 */
export function buildFilterSql(
  req: sql.Request,
  f: DashboardFilters,
  minAid: number,
  options?: { overrideFrom?: string; overrideTo?: string; skipWeightStatus?: boolean }
) {
  const cfg = getDbConfig();
  const outlierKg = cfg.OUTLIER_WEIGHT_THRESHOLD_KG;
  const tolFrac = Math.max(0.001, Math.min(0.5, (f.tolerancePercent || 2.0) / 100));
  const morningStartMin = hhmmToMinutes(f.morningStart, 360); // 06:00
  const nightStartMin = hhmmToMinutes(f.nightStart, 1080); // 18:00
  const excludeOutliers = f.excludeOutliers !== false;

  const fromStr = clampFromTo2026(options?.overrideFrom ?? f.startDate, "2026-01-01 00:00:00");
  const toStr = normalizeTo(options?.overrideTo ?? f.endDate, "2026-12-31 23:59:59");

  req.input("minAid", sql.Int, minAid);
  req.input("fFrom", sql.VarChar(25), fromStr);
  req.input("fTo", sql.VarChar(25), toStr);
  req.input("tolFrac", sql.Float, tolFrac);
  req.input("outlierKg", sql.Float, outlierKg);
  req.input("mStartMin", sql.Int, morningStartMin);
  req.input("nStartMin", sql.Int, nightStartMin);

  const todExpr = `(DATEPART(HOUR, w.WgtCreatedOnApp) * 60 + DATEPART(MINUTE, w.WgtCreatedOnApp))`;
  // Handles both standard (06:00->18:00) and wrapped morning shifts cleanly
  const isMorningExpr =
    morningStartMin < nightStartMin
      ? `(${todExpr} >= @mStartMin AND ${todExpr} < @nStartMin)`
      : `(${todExpr} >= @mStartMin OR ${todExpr} < @nStartMin)`;
  const shiftExpr = `CASE WHEN ${isMorningExpr} THEN 'morning' ELSE 'night' END`;

  const statusExpr = `CASE
    WHEN v.ThWeight IS NULL OR v.ThWeight <= 0 THEN 'unmatched'
    WHEN CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 'underweight'
    WHEN CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 'overweight'
    ELSE 'within_range'
  END`;

  const where: string[] = [
    `w.WgtAid >= @minAid`,
    `w.WgtPrdType = 'F'`,
    `w.WgtCreatedOnApp >= '20260101'`,
    `w.WgtCreatedOnApp >= CONVERT(datetime, @fFrom, 120)`,
    `w.WgtCreatedOnApp <= CONVERT(datetime, @fTo, 120)`,
  ];

  if (f.employeeCodes && f.employeeCodes.length > 0) {
    const names: string[] = [];
    f.employeeCodes.slice(0, 20).forEach((code, idx) => {
      const pName = `emp${idx}`;
      req.input(pName, sql.NVarChar(12), code === "__BLANK__" ? "" : code.trim());
      names.push(`@${pName}`);
    });
    where.push(`ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') IN (${names.join(", ")})`);
  }

  if (f.productCodes && f.productCodes.length > 0) {
    const names: string[] = [];
    f.productCodes.slice(0, 30).forEach((code, idx) => {
      const pName = `prd${idx}`;
      req.input(pName, sql.NVarChar(12), code.trim());
      names.push(`@${pName}`);
    });
    where.push(`ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') IN (${names.join(", ")})`);
  }

  if (f.location && f.location !== "ALL") {
    req.input("loc", sql.VarChar(10), f.location.trim());
    where.push(`v.LocInfo = @loc`);
  }

  if (f.batch && f.batch.trim()) {
    req.input("batch", sql.VarChar(40), f.batch.trim());
    where.push(`ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') LIKE '%' + @batch + '%'`);
  }

  if (f.shiftIds && f.shiftIds.length === 1) {
    if (f.shiftIds[0] === "morning") where.push(isMorningExpr);
    else where.push(`NOT ${isMorningExpr}`);
  }

  if (!options?.skipWeightStatus && f.weightStatus && f.weightStatus !== "all") {
    req.input("wStatus", sql.VarChar(20), f.weightStatus);
    where.push(`${statusExpr} = @wStatus`);
  }

  return {
    fromStr,
    toStr,
    tolFrac,
    outlierKg,
    excludeOutliers,
    shiftExpr,
    isMorningExpr,
    statusExpr,
    whereSql: where.join(" AND "),
  };
}

export function parseDashboardFiltersFromSearchParams(
  sp: URLSearchParams,
  serverToday: string
): DashboardFilters {
  const empRaw = sp.get("employees") ?? sp.get("empCode") ?? "";
  const prdRaw = sp.get("products") ?? sp.get("prdCode") ?? "";
  const shiftRaw = sp.get("shifts") ?? sp.get("shift") ?? "";
  const tolRaw = Number(sp.get("tolerance") ?? sp.get("tolerancePercent") ?? 2.0);
  const statusRaw = sp.get("status") ?? sp.get("weightStatus") ?? "all";
  const allowedStatus = new Set(["all", "underweight", "within_range", "overweight", "unmatched"]);

  const employeeCodes = empRaw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s !== "ALL");
  const productCodes = prdRaw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s !== "ALL");
  const shiftIds = shiftRaw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is "morning" | "night" => s === "morning" || s === "night");

  return {
    startDate: clampFromTo2026(sp.get("startDate") ?? sp.get("from"), `${serverToday} 00:00:00`),
    endDate: normalizeTo(sp.get("endDate") ?? sp.get("to"), `${serverToday} 23:59:59`),
    employeeCodes: employeeCodes.length ? employeeCodes : undefined,
    productCodes: productCodes.length ? productCodes : undefined,
    shiftIds: shiftIds.length ? shiftIds : undefined,
    location: sp.get("location") && sp.get("location") !== "ALL" ? sp.get("location")!.trim() : undefined,
    batch: sp.get("batch")?.trim() || undefined,
    weightStatus: (allowedStatus.has(statusRaw) ? statusRaw : "all") as DashboardFilters["weightStatus"],
    tolerancePercent: Number.isFinite(tolRaw) && tolRaw > 0 && tolRaw <= 50 ? tolRaw : 2.0,
    morningStart: /^\d{2}:\d{2}$/.test(sp.get("morningStart") ?? "") ? sp.get("morningStart")! : "06:00",
    nightStart: /^\d{2}:\d{2}$/.test(sp.get("nightStart") ?? "") ? sp.get("nightStart")! : "18:00",
    excludeOutliers: sp.get("excludeOutliers") !== "false",
    comparisonStartDate: sp.get("cmpStart") || sp.get("comparisonStartDate") || undefined,
    comparisonEndDate: sp.get("cmpEnd") || sp.get("comparisonEndDate") || undefined,
  };
}

function toCoreKpi(r: Record<string, number | null | undefined>): CoreKpiBlock {
  const valid = Number(r.ValidMapped ?? 0);
  const under = Number(r.UnderCnt ?? 0);
  const over = Number(r.OverCnt ?? 0);
  const within = Number(r.WithinCnt ?? 0);
  const totalWeight = Number(r.TotalWtKg ?? 0);
  const totalWeighings = Number(r.TotalWeighings ?? 0);
  const avgDiv = valid > 0 ? valid : totalWeighings;
  return {
    totalWeighings,
    validMappedWeighings: valid,
    unmatchedWeighings: Number(r.Unmatched ?? 0),
    outlierWeighings: Number(r.Outliers ?? 0),
    distinctProducts: Number(r.DistinctPrds ?? 0),
    totalEmployees: Number(r.TotalEmps ?? 0),
    totalBatches: Number(r.TotalBatches ?? 0),
    validBatches: Number(r.ValidBatches ?? 0),
    totalWeightKg: totalWeight,
    avgWeightKg: avgDiv > 0 ? totalWeight / avgDiv : null,
    avgWeightByBatchKg:
      r.AvgWeightByBatchKg !== null && r.AvgWeightByBatchKg !== undefined
        ? Number(r.AvgWeightByBatchKg)
        : null,
    avgVariationPct: r.AvgVarPct !== null && r.AvgVarPct !== undefined ? Number(r.AvgVarPct) : null,
    underweightCount: under,
    overweightCount: over,
    withinRangeCount: within,
    underweightPct: valid > 0 ? (under / valid) * 100 : null,
    overweightPct: valid > 0 ? (over / valid) * 100 : null,
    withinRangePct: valid > 0 ? (within / valid) * 100 : null,
    underweightImpactKg: Number(r.UnderDeficitKg ?? 0),
    overweightImpactKg: Number(r.OverExcessKg ?? 0),
    underweightActualKg: Number(r.UnderActualKg ?? 0),
    overweightActualKg: Number(r.OverActualKg ?? 0),
  };
}

async function queryCoreKpiBlock(f: DashboardFilters, overrideFrom?: string, overrideTo?: string): Promise<CoreKpiBlock> {
  const pool = await getPool();
  const minAid = await getSafeMinAidForFrom(overrideFrom ?? f.startDate);
  const req = pool.request();
  const b = buildFilterSql(req, f, minAid, { overrideFrom, overrideTo });
  const cleanCond = b.excludeOutliers ? `AND w.WgtPrdWeight < @outlierKg` : "";

  const res = await req.query<Record<string, number | null>>(`
    SET NOCOUNT ON;
    WITH Base AS (
      SELECT
        w.WgtAid,
        ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
        CAST(w.WgtPrdWeight AS float) AS Wt,
        CAST(v.ThWeight AS float) AS TargetWt,
        CASE WHEN v.ThWeight IS NOT NULL AND v.ThWeight > 0 THEN 1 ELSE 0 END AS IsMapped,
        CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END AS IsOutlier
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE ${b.whereSql}
    ),
    ValidEval AS (
      SELECT *
      FROM Base
      WHERE IsMapped = 1
        ${b.excludeOutliers ? "AND IsOutlier = 0" : ""}
    ),
    DedupedBatchRows AS (
      SELECT
        WgtAid,
        Batch,
        AVG(Wt) AS Wt
      FROM ValidEval
      WHERE Batch IS NOT NULL
      GROUP BY WgtAid, Batch
    ),
    BatchAvg AS (
      SELECT
        Batch,
        AVG(Wt) AS AvgBatchWt
      FROM DedupedBatchRows
      GROUP BY Batch
    )
    SELECT
      (SELECT COUNT(DISTINCT WgtAid) FROM Base) AS TotalWeighings,
      (SELECT COUNT(DISTINCT WgtAid) FROM ValidEval) AS ValidMapped,
      (SELECT COUNT(DISTINCT WgtAid) FROM Base WHERE IsMapped = 0) AS Unmatched,
      (SELECT COUNT(DISTINCT WgtAid) FROM Base WHERE IsOutlier = 1) AS Outliers,
      (SELECT COUNT(DISTINCT PrdCode) FROM ValidEval) AS DistinctPrds,
      (SELECT COUNT(DISTINCT EmpCode) FROM Base) AS TotalEmps,
      (SELECT COUNT(DISTINCT Batch) FROM Base) AS TotalBatches,
      (SELECT COUNT(*) FROM BatchAvg) AS ValidBatches,
      (SELECT AVG(AvgBatchWt) FROM BatchAvg) AS AvgWeightByBatchKg,
      (SELECT ISNULL(SUM(Wt), 0) FROM ValidEval) AS TotalWtKg,
      (SELECT AVG(((Wt - TargetWt) / TargetWt) * 100.0) FROM ValidEval) AS AvgVarPct,
      (SELECT SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) FROM ValidEval) AS UnderCnt,
      (SELECT SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) FROM ValidEval) AS OverCnt,
      (SELECT SUM(CASE WHEN Wt >= TargetWt * (1.0 - @tolFrac) AND Wt <= TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) FROM ValidEval) AS WithinCnt,
      (SELECT ISNULL(SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN TargetWt - Wt ELSE 0 END), 0) FROM ValidEval) AS UnderDeficitKg,
      (SELECT ISNULL(SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN Wt - TargetWt ELSE 0 END), 0) FROM ValidEval) AS OverExcessKg,
      (SELECT ISNULL(SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN Wt ELSE 0 END), 0) FROM ValidEval) AS UnderActualKg,
      (SELECT ISNULL(SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN Wt ELSE 0 END), 0) FROM ValidEval) AS OverActualKg;
  `);

  // suppress unused warning
  void cleanCond;
  return toCoreKpi(res.recordset[0] ?? {});
}

export async function getOverviewKPIs(f: DashboardFilters) {
  const pool = await getPool();
  const serverTime = await getServerNowIso();
  const minAid = await getSafeMinAidForFrom(f.startDate);

  const hasCmp = Boolean(f.comparisonStartDate && f.comparisonEndDate);
  const [current, comparison, dailyRes, topPrdRes, topEmpRes, latestRes] = await Promise.all([
    queryCoreKpiBlock(f),
    hasCmp ? queryCoreKpiBlock(f, f.comparisonStartDate, f.comparisonEndDate) : Promise.resolve(null),
    (() => {
      const r = pool.request();
      const b = buildFilterSql(r, f, minAid);
      const isSingleDay = f.startDate.slice(0, 10) === f.endDate.slice(0, 10);
      const bucketExpr = isSingleDay
        ? `CONVERT(varchar(13), w.WgtCreatedOnApp, 126) + ':00'`
        : `CONVERT(varchar(10), w.WgtCreatedOnApp, 120)`;
      return r.query<{
        Bucket: string;
        TotalWeighings: number;
        TotalWtKg: number;
        UnderCnt: number;
        OverCnt: number;
        WithinCnt: number;
        AvgVarPct: number | null;
        UnderDeficitKg: number;
        OverExcessKg: number;
      }>(`
        SET NOCOUNT ON;
        WITH Eval AS (
          SELECT
            ${bucketExpr} AS Bucket,
            CAST(w.WgtPrdWeight AS float) AS Wt,
            CAST(v.ThWeight AS float) AS TargetWt
          FROM dbo.PrdWeightData w
          ${MASTER_JOIN_SQL}
          WHERE ${b.whereSql}
            AND v.ThWeight IS NOT NULL AND v.ThWeight > 0
            ${b.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
        )
        SELECT
          Bucket,
          COUNT(*) AS TotalWeighings,
          SUM(Wt) AS TotalWtKg,
          SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
          SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
          SUM(CASE WHEN Wt >= TargetWt * (1.0 - @tolFrac) AND Wt <= TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
          AVG(((Wt - TargetWt) / TargetWt) * 100.0) AS AvgVarPct,
          SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN TargetWt - Wt ELSE 0 END) AS UnderDeficitKg,
          SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN Wt - TargetWt ELSE 0 END) AS OverExcessKg
        FROM Eval
        GROUP BY Bucket
        ORDER BY Bucket ASC;
      `);
    })(),
    (() => {
      const r = pool.request();
      const b = buildFilterSql(r, f, minAid);
      return r.query<{
        PrdCode: string;
        PrdName: string | null;
        TotalWeighings: number;
        TotalWtKg: number;
        TargetWt: number | null;
        AvgWt: number | null;
        AvgVarPct: number | null;
        UnderCnt: number;
        OverCnt: number;
        WithinCnt: number;
        UnderDeficitKg: number;
        OverExcessKg: number;
      }>(`
        SET NOCOUNT ON;
        WITH Eval AS (
          SELECT
            w.WgtAid,
            ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
            v.PrdName,
            CAST(w.WgtPrdWeight AS float) AS Wt,
            CAST(v.ThWeight AS float) AS TargetWt
          FROM dbo.PrdWeightData w
          ${MASTER_JOIN_SQL}
          WHERE ${b.whereSql}
            AND v.ThWeight IS NOT NULL AND v.ThWeight > 0
            ${b.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
        )
        SELECT TOP 10
          PrdCode,
          MAX(PrdName) AS PrdName,
          COUNT(DISTINCT WgtAid) AS TotalWeighings,
          SUM(Wt) AS TotalWtKg,
          MAX(TargetWt) AS TargetWt,
          AVG(Wt) AS AvgWt,
          AVG(((Wt - TargetWt) / TargetWt) * 100.0) AS AvgVarPct,
          SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
          SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
          SUM(CASE WHEN Wt >= TargetWt * (1.0 - @tolFrac) AND Wt <= TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
          SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN TargetWt - Wt ELSE 0 END) AS UnderDeficitKg,
          SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN Wt - TargetWt ELSE 0 END) AS OverExcessKg
        FROM Eval
        GROUP BY PrdCode
        ORDER BY TotalWeighings DESC;
      `);
    })(),
    (() => {
      const r = pool.request();
      const b = buildFilterSql(r, f, minAid);
      return r.query<{
        EmpCode: string;
        TotalWeighings: number;
        DistinctPrds: number;
        TotalWtKg: number;
        AvgVarPct: number | null;
        UnderCnt: number;
        OverCnt: number;
        WithinCnt: number;
      }>(`
        SET NOCOUNT ON;
        WITH Eval AS (
          SELECT
            w.WgtAid,
            ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
            ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
            CAST(w.WgtPrdWeight AS float) AS Wt,
            CAST(v.ThWeight AS float) AS TargetWt
          FROM dbo.PrdWeightData w
          ${MASTER_JOIN_SQL}
          WHERE ${b.whereSql}
            AND v.ThWeight IS NOT NULL AND v.ThWeight > 0
            ${b.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
        )
        SELECT TOP 12
          EmpCode,
          COUNT(DISTINCT WgtAid) AS TotalWeighings,
          COUNT(DISTINCT PrdCode) AS DistinctPrds,
          SUM(Wt) AS TotalWtKg,
          AVG(((Wt - TargetWt) / TargetWt) * 100.0) AS AvgVarPct,
          SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
          SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
          SUM(CASE WHEN Wt >= TargetWt * (1.0 - @tolFrac) AND Wt <= TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt
        FROM Eval
        GROUP BY EmpCode
        ORDER BY TotalWeighings DESC;
      `);
    })(),
    pool.request().query<{
      WgtAid: number;
      AppTime: string;
      DbTime: string;
      SecSinceInsert: number | null;
      BtryPer: number | null;
    }>(`
      SELECT TOP 1
        WgtAid,
        CONVERT(varchar(23), WgtCreatedOnApp, 126) AS AppTime,
        CONVERT(varchar(23), WgtCreatedOn, 126) AS DbTime,
        DATEDIFF(SECOND, WgtCreatedOn, GETDATE()) AS SecSinceInsert,
        BtryPer
      FROM dbo.PrdWeightData
      WHERE WgtPrdType = 'F'
      ORDER BY WgtAid DESC;
    `),
  ]);

  return {
    serverTime,
    filters: f,
    current,
    comparison,
    trend: dailyRes.recordset.map((d) => ({
      bucket: d.Bucket,
      label: d.Bucket.length > 10 ? d.Bucket.slice(11, 16) : d.Bucket.slice(5),
      totalWeighings: d.TotalWeighings,
      totalWeightKg: Number(d.TotalWtKg ?? 0),
      underweightCount: d.UnderCnt ?? 0,
      overweightCount: d.OverCnt ?? 0,
      withinRangeCount: d.WithinCnt ?? 0,
      avgVariationPct: d.AvgVarPct !== null ? Number(d.AvgVarPct) : null,
      underweightImpactKg: Number(d.UnderDeficitKg ?? 0),
      overweightImpactKg: Number(d.OverExcessKg ?? 0),
    })),
    topProducts: topPrdRes.recordset,
    topEmployees: topEmpRes.recordset,
    latest: latestRes.recordset[0] ?? null,
  };
}

export async function getProductKPIs(f: DashboardFilters, detailPrdCode?: string) {
  const pool = await getPool();
  const serverTime = await getServerNowIso();
  const minAid = await getSafeMinAidForFrom(f.startDate);

  const req = pool.request();
  const b = buildFilterSql(req, f, minAid);
  const res = await req.query<{
    PrdCode: string;
    PrdName: string | null;
    PrdAsgnCode: string | null;
    LocInfo: string | null;
    TargetWt: number | null;
    TotalWeighings: number;
    ValidMapped: number;
    Outliers: number;
    TotalWtKg: number;
    AvgWt: number | null;
    MinWt: number | null;
    MaxWt: number | null;
    AvgVarPct: number | null;
    UnderCnt: number;
    OverCnt: number;
    WithinCnt: number;
    UnderDeficitKg: number;
    OverExcessKg: number;
    UnderActualKg: number;
    OverActualKg: number;
    Batches: number;
    Employees: number;
  }>(`
    SET NOCOUNT ON;
    WITH Base AS (
      SELECT
        w.WgtAid,
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
        NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
        v.PrdName, v.PrdAsgnCode, v.LocInfo,
        CAST(w.WgtPrdWeight AS float) AS Wt,
        CAST(v.ThWeight AS float) AS TargetWt,
        CASE WHEN v.ThWeight IS NOT NULL AND v.ThWeight > 0 THEN 1 ELSE 0 END AS IsMapped,
        CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END AS IsOutlier
      FROM dbo.PrdWeightData w
      ${MASTER_JOIN_SQL}
      WHERE ${b.whereSql}
    )
    SELECT
      PrdCode,
      MAX(PrdName) AS PrdName,
      MAX(PrdAsgnCode) AS PrdAsgnCode,
      MAX(LocInfo) AS LocInfo,
      MAX(TargetWt) AS TargetWt,
      COUNT(DISTINCT WgtAid) AS TotalWeighings,
      COUNT(DISTINCT CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN WgtAid END) AS ValidMapped,
      SUM(IsOutlier) AS Outliers,
      SUM(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN Wt ELSE 0 END) AS TotalWtKg,
      AVG(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN Wt END) AS AvgWt,
      MIN(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN Wt END) AS MinWt,
      MAX(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN Wt END) AS MaxWt,
      AVG(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN ((Wt - TargetWt) / TargetWt) * 100.0 END) AS AvgVarPct,
      SUM(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
      SUM(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
      SUM(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt >= TargetWt * (1.0 - @tolFrac) AND Wt <= TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
      SUM(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt < TargetWt * (1.0 - @tolFrac) THEN TargetWt - Wt ELSE 0 END) AS UnderDeficitKg,
      SUM(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt > TargetWt * (1.0 + @tolFrac) THEN Wt - TargetWt ELSE 0 END) AS OverExcessKg,
      SUM(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt < TargetWt * (1.0 - @tolFrac) THEN Wt ELSE 0 END) AS UnderActualKg,
      SUM(CASE WHEN IsMapped = 1 ${b.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt > TargetWt * (1.0 + @tolFrac) THEN Wt ELSE 0 END) AS OverActualKg,
      COUNT(DISTINCT Batch) AS Batches,
      COUNT(DISTINCT EmpCode) AS Employees
    FROM Base
    GROUP BY PrdCode
    ORDER BY TotalWeighings DESC;
  `);

  const products = res.recordset.map((p) => {
    const valid = p.ValidMapped || 0;
    return {
      ...p,
      withinRangePct: valid > 0 ? (p.WithinCnt / valid) * 100 : null,
      underweightPct: valid > 0 ? (p.UnderCnt / valid) * 100 : null,
      overweightPct: valid > 0 ? (p.OverCnt / valid) * 100 : null,
    };
  });

  const topOverweight = [...products]
    .filter((p) => p.OverCnt > 0)
    .sort((a, b) => b.OverExcessKg - a.OverExcessKg)
    .slice(0, 10);
  const topUnderweight = [...products]
    .filter((p) => p.UnderCnt > 0)
    .sort((a, b) => b.UnderDeficitKg - a.UnderDeficitKg)
    .slice(0, 10);
  const bestPerforming = [...products]
    .filter((p) => p.ValidMapped >= 5 && p.withinRangePct !== null)
    .sort((a, b) => (b.withinRangePct ?? 0) - (a.withinRangePct ?? 0) || Math.abs(a.AvgVarPct ?? 999) - Math.abs(b.AvgVarPct ?? 999))
    .slice(0, 10);

  let detail: null | {
    prdCode: string;
    daily: Array<Record<string, unknown>>;
    byShift: Array<Record<string, unknown>>;
    byEmployee: Array<Record<string, unknown>>;
    byBatch: Array<Record<string, unknown>>;
    recentRecords: Array<Record<string, unknown>>;
  } = null;

  if (detailPrdCode) {
    const df: DashboardFilters = { ...f, productCodes: [detailPrdCode] };
    const mk = () => {
      const r = pool.request();
      const b2 = buildFilterSql(r, df, minAid);
      return { r, b2 };
    };
    const d1 = mk();
    const d2 = mk();
    const d3 = mk();
    const d4 = mk();
    const d5 = mk();

    const [daily, byShift, byEmployee, byBatch, recent] = await Promise.all([
      d1.r.query(`
        SELECT
          CONVERT(varchar(10), w.WgtCreatedOnApp, 120) AS Day,
          COUNT(DISTINCT w.WgtAid) AS Weighings,
          AVG(CAST(w.WgtPrdWeight AS float)) AS AvgWt,
          AVG(CASE WHEN v.ThWeight > 0 THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END) AS AvgVarPct,
          SUM(CASE WHEN v.ThWeight > 0 AND CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
          SUM(CASE WHEN v.ThWeight > 0 AND CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${d1.b2.whereSql} ${d1.b2.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
        GROUP BY CONVERT(varchar(10), w.WgtCreatedOnApp, 120) ORDER BY Day ASC;
      `),
      d2.r.query(`
        SELECT
          ${d2.b2.shiftExpr} AS ShiftId,
          COUNT(DISTINCT w.WgtAid) AS Weighings,
          AVG(CAST(w.WgtPrdWeight AS float)) AS AvgWt,
          AVG(CASE WHEN v.ThWeight > 0 THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END) AS AvgVarPct,
          SUM(CASE WHEN v.ThWeight > 0 AND CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
          SUM(CASE WHEN v.ThWeight > 0 AND CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${d2.b2.whereSql} ${d2.b2.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
        GROUP BY ${d2.b2.shiftExpr};
      `),
      d3.r.query(`
        SELECT
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          COUNT(DISTINCT w.WgtAid) AS Weighings,
          AVG(CAST(w.WgtPrdWeight AS float)) AS AvgWt,
          SUM(CASE WHEN v.ThWeight > 0 AND CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
          SUM(CASE WHEN v.ThWeight > 0 AND CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${d3.b2.whereSql} ${d3.b2.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
        GROUP BY ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') ORDER BY Weighings DESC;
      `),
      d4.r.query(`
        SELECT TOP 20
          ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
          COUNT(DISTINCT w.WgtAid) AS Weighings,
          AVG(CAST(w.WgtPrdWeight AS float)) AS AvgWt,
          MIN(CAST(w.WgtPrdWeight AS float)) AS MinWt,
          MAX(CAST(w.WgtPrdWeight AS float)) AS MaxWt
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${d4.b2.whereSql} ${d4.b2.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
        GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') ORDER BY Weighings DESC;
      `),
      d5.r.query(`
        SELECT TOP 30
          w.WgtAid,
          CONVERT(varchar(23), w.WgtCreatedOnApp, 126) AS AppTime,
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
          CAST(w.WgtPrdWeight AS float) AS ActualWt,
          CAST(v.ThWeight AS float) AS TargetWt,
          CASE WHEN v.ThWeight > 0 THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END AS VarPct,
          ${d5.b2.statusExpr} AS Status
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${d5.b2.whereSql}
        ORDER BY w.WgtCreatedOnApp DESC, w.WgtAid DESC;
      `),
    ]);

    detail = {
      prdCode: detailPrdCode,
      daily: daily.recordset,
      byShift: byShift.recordset,
      byEmployee: byEmployee.recordset,
      byBatch: byBatch.recordset,
      recentRecords: recent.recordset,
    };
  }

  return { serverTime, filters: f, products, topOverweight, topUnderweight, bestPerforming, detail };
}

export async function getEmployeeKPIs(f: DashboardFilters) {
  const pool = await getPool();
  const serverTime = await getServerNowIso();
  const minAid = await getSafeMinAidForFrom(f.startDate);

  const r1 = pool.request();
  const b1 = buildFilterSql(r1, f, minAid);
  const r2 = pool.request();
  const b2 = buildFilterSql(r2, f, minAid);

  const [emps, matrix] = await Promise.all([
    r1.query<{
      EmpCode: string;
      TotalWeighings: number;
      ValidMapped: number;
      DistinctPrds: number;
      TotalWtKg: number;
      AvgWt: number | null;
      AvgVarPct: number | null;
      UnderCnt: number;
      OverCnt: number;
      WithinCnt: number;
      UnderDeficitKg: number;
      OverExcessKg: number;
      Batches: number;
      FirstApp: string | null;
      LastApp: string | null;
      Outliers: number;
    }>(`
      SET NOCOUNT ON;
      WITH Base AS (
        SELECT
          w.WgtAid,
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
          w.WgtCreatedOnApp AS AppDt,
          CAST(w.WgtPrdWeight AS float) AS Wt,
          CAST(v.ThWeight AS float) AS TargetWt,
          CASE WHEN v.ThWeight IS NOT NULL AND v.ThWeight > 0 THEN 1 ELSE 0 END AS IsMapped,
          CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END AS IsOutlier
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${b1.whereSql}
      )
      SELECT
        EmpCode,
        COUNT(DISTINCT WgtAid) AS TotalWeighings,
        COUNT(DISTINCT CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN WgtAid END) AS ValidMapped,
        COUNT(DISTINCT PrdCode) AS DistinctPrds,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN Wt ELSE 0 END) AS TotalWtKg,
        AVG(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN Wt END) AS AvgWt,
        AVG(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN ((Wt - TargetWt) / TargetWt) * 100.0 END) AS AvgVarPct,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt >= TargetWt * (1.0 - @tolFrac) AND Wt <= TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt < TargetWt * (1.0 - @tolFrac) THEN TargetWt - Wt ELSE 0 END) AS UnderDeficitKg,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt > TargetWt * (1.0 + @tolFrac) THEN Wt - TargetWt ELSE 0 END) AS OverExcessKg,
        COUNT(DISTINCT Batch) AS Batches,
        CONVERT(varchar(23), MIN(AppDt), 126) AS FirstApp,
        CONVERT(varchar(23), MAX(AppDt), 126) AS LastApp,
        SUM(IsOutlier) AS Outliers
      FROM Base
      GROUP BY EmpCode
      ORDER BY TotalWeighings DESC;
    `),
    r2.query<{
      EmpCode: string;
      PrdCode: string;
      PrdName: string | null;
      Weighings: number;
      AvgWt: number | null;
      UnderCnt: number;
      OverCnt: number;
      WithinCnt: number;
    }>(`
      SET NOCOUNT ON;
      SELECT TOP 60
        ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        MAX(v.PrdName) AS PrdName,
        COUNT(DISTINCT w.WgtAid) AS Weighings,
        AVG(CAST(w.WgtPrdWeight AS float)) AS AvgWt,
        SUM(CASE WHEN v.ThWeight > 0 AND CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN v.ThWeight > 0 AND CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
        SUM(CASE WHEN v.ThWeight > 0 AND CAST(w.WgtPrdWeight AS float) >= CAST(v.ThWeight AS float) * (1.0 - @tolFrac) AND CAST(w.WgtPrdWeight AS float) <= CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt
      FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
      WHERE ${b2.whereSql} ${b2.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), ''), ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
      ORDER BY Weighings DESC;
    `),
  ]);

  return {
    serverTime,
    filters: f,
    employees: emps.recordset.map((e) => {
      const valid = e.ValidMapped || 0;
      return {
        ...e,
        underweightPct: valid > 0 ? (e.UnderCnt / valid) * 100 : null,
        overweightPct: valid > 0 ? (e.OverCnt / valid) * 100 : null,
        withinRangePct: valid > 0 ? (e.WithinCnt / valid) * 100 : null,
      };
    }),
    matrix: matrix.recordset,
  };
}

export async function getShiftKPIs(f: DashboardFilters, intervalCount = 4) {
  const pool = await getPool();
  const serverTime = await getServerNowIso();
  const minAid = await getSafeMinAidForFrom(f.startDate);

  const r1 = pool.request();
  const b1 = buildFilterSql(r1, f, minAid);
  const r2 = pool.request();
  const b2 = buildFilterSql(r2, f, minAid);
  const r3 = pool.request();
  const b3 = buildFilterSql(r3, f, minAid);

  const safeDiv = Math.max(1, Math.min(12, Math.round(intervalCount)));
  const r4 = pool.request();
  const b4 = buildFilterSql(r4, f, minAid);
  r4.input("divCount", sql.Int, safeDiv);

  const [shiftsRes, topVarRes, dailyShiftRes, intervalRes] = await Promise.all([
    r1.query<{
      ShiftId: "morning" | "night";
      TotalWeighings: number;
      ValidMapped: number;
      DistinctPrds: number;
      TotalWtKg: number;
      AvgWt: number | null;
      AvgVarPct: number | null;
      UnderCnt: number;
      OverCnt: number;
      WithinCnt: number;
      UnderDeficitKg: number;
      OverExcessKg: number;
      Employees: number;
      Batches: number;
    }>(`
      SET NOCOUNT ON;
      WITH Base AS (
        SELECT
          w.WgtAid,
          ${b1.shiftExpr} AS ShiftId,
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
          CAST(w.WgtPrdWeight AS float) AS Wt,
          CAST(v.ThWeight AS float) AS TargetWt,
          CASE WHEN v.ThWeight IS NOT NULL AND v.ThWeight > 0 THEN 1 ELSE 0 END AS IsMapped,
          CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END AS IsOutlier
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${b1.whereSql}
      )
      SELECT
        ShiftId,
        COUNT(DISTINCT WgtAid) AS TotalWeighings,
        COUNT(DISTINCT CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN WgtAid END) AS ValidMapped,
        COUNT(DISTINCT PrdCode) AS DistinctPrds,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN Wt ELSE 0 END) AS TotalWtKg,
        AVG(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN Wt END) AS AvgWt,
        AVG(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} THEN ((Wt - TargetWt) / TargetWt) * 100.0 END) AS AvgVarPct,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt >= TargetWt * (1.0 - @tolFrac) AND Wt <= TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt < TargetWt * (1.0 - @tolFrac) THEN TargetWt - Wt ELSE 0 END) AS UnderDeficitKg,
        SUM(CASE WHEN IsMapped = 1 ${b1.excludeOutliers ? "AND IsOutlier = 0" : ""} AND Wt > TargetWt * (1.0 + @tolFrac) THEN Wt - TargetWt ELSE 0 END) AS OverExcessKg,
        COUNT(DISTINCT EmpCode) AS Employees,
        COUNT(DISTINCT Batch) AS Batches
      FROM Base
      GROUP BY ShiftId;
    `),
    r2.query<{
      ShiftId: "morning" | "night";
      PrdCode: string;
      PrdName: string | null;
      Weighings: number;
      AvgVarPct: number | null;
      UnderCnt: number;
      OverCnt: number;
    }>(`
      SET NOCOUNT ON;
      WITH Ranked AS (
        SELECT
          ${b2.shiftExpr} AS ShiftId,
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          MAX(v.PrdName) AS PrdName,
          COUNT(DISTINCT w.WgtAid) AS Weighings,
          AVG(((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0) AS AvgVarPct,
          SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
          SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
          ROW_NUMBER() OVER (PARTITION BY ${b2.shiftExpr} ORDER BY ABS(AVG(((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0)) DESC) AS Rn
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${b2.whereSql} AND v.ThWeight > 0 ${b2.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
        GROUP BY ${b2.shiftExpr}, ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
        HAVING COUNT(DISTINCT w.WgtAid) >= 5
      )
      SELECT ShiftId, PrdCode, PrdName, Weighings, AvgVarPct, UnderCnt, OverCnt
      FROM Ranked WHERE Rn <= 5 ORDER BY ShiftId, Rn;
    `),
    r3.query<{
      Day: string;
      MorningWeighings: number;
      NightWeighings: number;
      MorningVarPct: number | null;
      NightVarPct: number | null;
    }>(`
      SET NOCOUNT ON;
      WITH Base AS (
        SELECT
          CONVERT(varchar(10), w.WgtCreatedOnApp, 120) AS Day,
          ${b3.shiftExpr} AS ShiftId,
          w.WgtAid,
          CASE WHEN v.ThWeight > 0 THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END AS VarPct
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${b3.whereSql} ${b3.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
      )
      SELECT
        Day,
        COUNT(DISTINCT CASE WHEN ShiftId = 'morning' THEN WgtAid END) AS MorningWeighings,
        COUNT(DISTINCT CASE WHEN ShiftId = 'night' THEN WgtAid END) AS NightWeighings,
        AVG(CASE WHEN ShiftId = 'morning' THEN VarPct END) AS MorningVarPct,
        AVG(CASE WHEN ShiftId = 'night' THEN VarPct END) AS NightVarPct
      FROM Base GROUP BY Day ORDER BY Day ASC;
    `),
    r4.query<{
      SlotIdx: number;
      Weighings: number;
      TotalWtKg: number;
      AvgVarPct: number | null;
      UnderCnt: number;
      OverCnt: number;
      DistinctPrds: number;
    }>(`
      SET NOCOUNT ON;
      DECLARE @sDt datetime = CONVERT(datetime, @fFrom, 120);
      DECLARE @eDt datetime = CONVERT(datetime, @fTo, 120);
      DECLARE @spanSec float = CASE WHEN DATEDIFF_BIG(SECOND, @sDt, @eDt) <= 0 THEN 1 ELSE CAST(DATEDIFF_BIG(SECOND, @sDt, @eDt) AS float) END;
      WITH Base AS (
        SELECT
          CAST(FLOOR((CAST(DATEDIFF_BIG(SECOND, @sDt, w.WgtCreatedOnApp) AS float) / @spanSec) * @divCount) AS int) AS RawIdx,
          w.WgtAid,
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          CAST(w.WgtPrdWeight AS float) AS Wt,
          CAST(v.ThWeight AS float) AS TargetWt
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${b4.whereSql} AND v.ThWeight > 0 ${b4.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
      )
      SELECT
        CASE WHEN RawIdx < 0 THEN 0 WHEN RawIdx >= @divCount THEN @divCount - 1 ELSE RawIdx END AS SlotIdx,
        COUNT(DISTINCT WgtAid) AS Weighings,
        SUM(Wt) AS TotalWtKg,
        AVG(((Wt - TargetWt) / TargetWt) * 100.0) AS AvgVarPct,
        SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
        COUNT(DISTINCT PrdCode) AS DistinctPrds
      FROM Base
      GROUP BY CASE WHEN RawIdx < 0 THEN 0 WHEN RawIdx >= @divCount THEN @divCount - 1 ELSE RawIdx END
      ORDER BY SlotIdx ASC;
    `),
  ]);

  const byId = new Map(shiftsRes.recordset.map((s) => [s.ShiftId, s]));
  const formatShift = (id: "morning" | "night") => {
    const s = byId.get(id);
    if (!s) {
      return {
        shiftId: id,
        label: id === "morning" ? "Morning Shift" : "Night Shift",
        windowLabel: id === "morning" ? `${f.morningStart}–${f.nightStart}` : `${f.nightStart}–${f.morningStart}`,
        totalWeighings: 0,
        validMapped: 0,
        distinctProducts: 0,
        totalWeightKg: 0,
        avgWeightKg: null,
        avgVariationPct: null,
        underweightCount: 0,
        overweightCount: 0,
        withinRangeCount: 0,
        underweightPct: null,
        overweightPct: null,
        withinRangePct: null,
        underweightImpactKg: 0,
        overweightImpactKg: 0,
        employees: 0,
        batches: 0,
      };
    }
    const valid = s.ValidMapped || 0;
    return {
      shiftId: id,
      label: id === "morning" ? "Morning Shift" : "Night Shift",
      windowLabel: id === "morning" ? `${f.morningStart}–${f.nightStart}` : `${f.nightStart}–${f.morningStart}`,
      totalWeighings: s.TotalWeighings,
      validMapped: valid,
      distinctProducts: s.DistinctPrds,
      totalWeightKg: Number(s.TotalWtKg ?? 0),
      avgWeightKg: s.AvgWt !== null ? Number(s.AvgWt) : null,
      avgVariationPct: s.AvgVarPct !== null ? Number(s.AvgVarPct) : null,
      underweightCount: s.UnderCnt,
      overweightCount: s.OverCnt,
      withinRangeCount: s.WithinCnt,
      underweightPct: valid > 0 ? (s.UnderCnt / valid) * 100 : null,
      overweightPct: valid > 0 ? (s.OverCnt / valid) * 100 : null,
      withinRangePct: valid > 0 ? (s.WithinCnt / valid) * 100 : null,
      underweightImpactKg: Number(s.UnderDeficitKg ?? 0),
      overweightImpactKg: Number(s.OverExcessKg ?? 0),
      employees: s.Employees,
      batches: s.Batches,
    };
  };

  return {
    serverTime,
    filters: f,
    scheduleNote:
      "Shift boundaries are configurable in Settings and have not yet been locked to an official plant schedule.",
    morning: formatShift("morning"),
    night: formatShift("night"),
    topVarianceByShift: topVarRes.recordset,
    dailyComparison: dailyShiftRes.recordset,
    intervals: intervalRes.recordset,
  };
}

export async function getWeightVariance(f: DashboardFilters) {
  const pool = await getPool();
  const serverTime = await getServerNowIso();
  const minAid = await getSafeMinAidForFrom(f.startDate);

  const summary = await queryCoreKpiBlock(f);
  const r1 = pool.request();
  const b1 = buildFilterSql(r1, f, minAid);
  const r2 = pool.request();
  const b2 = buildFilterSql(r2, f, minAid);
  const r3 = pool.request();
  const b3 = buildFilterSql(r3, f, minAid);

  const [histRes, prodImpactRes, dailyRes] = await Promise.all([
    r1.query<{ Bucket: string; MinPct: number; Cnt: number }>(`
      SET NOCOUNT ON;
      WITH Base AS (
        SELECT ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 AS VarPct
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${b1.whereSql} AND v.ThWeight > 0 ${b1.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
      ),
      Binned AS (
        SELECT
          CASE
            WHEN VarPct < -10 THEN -15
            WHEN VarPct < -5 THEN -10
            WHEN VarPct < -3 THEN -5
            WHEN VarPct < -2 THEN -3
            WHEN VarPct < -1 THEN -2
            WHEN VarPct < 0 THEN -1
            WHEN VarPct < 1 THEN 0
            WHEN VarPct < 2 THEN 1
            WHEN VarPct < 3 THEN 2
            WHEN VarPct < 5 THEN 3
            WHEN VarPct < 10 THEN 5
            ELSE 10
          END AS MinPct,
          CASE
            WHEN VarPct < -10 THEN '< -10%'
            WHEN VarPct < -5 THEN '-10%..-5%'
            WHEN VarPct < -3 THEN '-5%..-3%'
            WHEN VarPct < -2 THEN '-3%..-2%'
            WHEN VarPct < -1 THEN '-2%..-1%'
            WHEN VarPct < 0 THEN '-1%..0%'
            WHEN VarPct < 1 THEN '0%..+1%'
            WHEN VarPct < 2 THEN '+1%..+2%'
            WHEN VarPct < 3 THEN '+2%..+3%'
            WHEN VarPct < 5 THEN '+3%..+5%'
            WHEN VarPct < 10 THEN '+5%..+10%'
            ELSE '> +10%'
          END AS Bucket
        FROM Base
      )
      SELECT Bucket, MinPct, COUNT(*) AS Cnt FROM Binned GROUP BY Bucket, MinPct ORDER BY MinPct ASC;
    `),
    r2.query<{
      PrdCode: string;
      PrdName: string | null;
      TotalWeighings: number;
      UnderCnt: number;
      OverCnt: number;
      WithinCnt: number;
      UnderDeficitKg: number;
      OverExcessKg: number;
      AvgVarPct: number | null;
    }>(`
      SET NOCOUNT ON;
      SELECT TOP 15
        ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
        MAX(v.PrdName) AS PrdName,
        COUNT(DISTINCT w.WgtAid) AS TotalWeighings,
        SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
        SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) >= CAST(v.ThWeight AS float) * (1.0 - @tolFrac) AND CAST(w.WgtPrdWeight AS float) <= CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
        SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN CAST(v.ThWeight AS float) - CAST(w.WgtPrdWeight AS float) ELSE 0 END) AS UnderDeficitKg,
        SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float) ELSE 0 END) AS OverExcessKg,
        AVG(((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0) AS AvgVarPct
      FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
      WHERE ${b2.whereSql} AND v.ThWeight > 0 ${b2.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
      GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
      ORDER BY (SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN CAST(v.ThWeight AS float) - CAST(w.WgtPrdWeight AS float) ELSE 0 END)
              + SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float) ELSE 0 END)) DESC;
    `),
    r3.query<{
      Day: string;
      TotalWeighings: number;
      UnderCnt: number;
      OverCnt: number;
      WithinCnt: number;
      OutsidePct: number | null;
      UnderDeficitKg: number;
      OverExcessKg: number;
    }>(`
      SET NOCOUNT ON;
      WITH Base AS (
        SELECT
          CONVERT(varchar(10), w.WgtCreatedOnApp, 120) AS Day,
          CAST(w.WgtPrdWeight AS float) AS Wt,
          CAST(v.ThWeight AS float) AS TargetWt
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${b3.whereSql} AND v.ThWeight > 0 ${b3.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : ""}
      )
      SELECT
        Day,
        COUNT(*) AS TotalWeighings,
        SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
        SUM(CASE WHEN Wt >= TargetWt * (1.0 - @tolFrac) AND Wt <= TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
        (SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) OR Wt > TargetWt * (1.0 + @tolFrac) THEN 1.0 ELSE 0.0 END) / NULLIF(COUNT(*), 0)) * 100.0 AS OutsidePct,
        SUM(CASE WHEN Wt < TargetWt * (1.0 - @tolFrac) THEN TargetWt - Wt ELSE 0 END) AS UnderDeficitKg,
        SUM(CASE WHEN Wt > TargetWt * (1.0 + @tolFrac) THEN Wt - TargetWt ELSE 0 END) AS OverExcessKg
      FROM Base GROUP BY Day ORDER BY Day ASC;
    `),
  ]);

  return {
    serverTime,
    filters: f,
    summary,
    histogram: histRes.recordset,
    productImpact: prodImpactRes.recordset,
    dailyTrend: dailyRes.recordset,
  };
}

export type VarianceRawSort =
  | "latest_app"
  | "oldest_app"
  | "impact_desc"
  | "var_desc"
  | "var_asc"
  | "weight_desc"
  | "weight_asc";

export interface VarianceRawRow {
  wgtAid: number;
  empCode: string;
  prdCode: string;
  prdName: string | null;
  prdAsgnCode: string | null;
  locInfo: string | null;
  batch: string;
  prdType: string;
  actualWeight: number;
  targetWeight: number;
  allowedMinKg: number;
  allowedMaxKg: number;
  diffKg: number;
  varPct: number;
  deficitKg: number;
  excessKg: number;
  status: "underweight" | "within_range" | "overweight";
  appTime: string;
  dbTime: string;
  delaySec: number;
  batteryPct: number | null;
  isOutlier: boolean;
}

export async function getVarianceRawTransactions(
  f: DashboardFilters,
  options?: {
    search?: string;
    sort?: VarianceRawSort;
    page?: number;
    pageSize?: number;
  }
) {
  const pool = await getPool();
  const serverTime = await getServerNowIso();
  const minAid = await getSafeMinAidForFrom(f.startDate);
  const page = Math.max(1, Math.floor(options?.page ?? 1));
  const pageSize = Math.max(10, Math.min(5000, Math.floor(options?.pageSize ?? 100)));
  const offset = (page - 1) * pageSize;
  const search = options?.search?.trim() ?? "";

  let orderBySql = "AppDt DESC, WgtAid DESC";
  switch (options?.sort) {
    case "oldest_app":
      orderBySql = "AppDt ASC, WgtAid ASC";
      break;
    case "impact_desc":
      orderBySql = "(DeficitKg + ExcessKg) DESC, ABS(VarPct) DESC, WgtAid DESC";
      break;
    case "var_desc":
      orderBySql = "VarPct DESC, WgtAid DESC";
      break;
    case "var_asc":
      orderBySql = "VarPct ASC, WgtAid DESC";
      break;
    case "weight_desc":
      orderBySql = "ActualWt DESC, WgtAid DESC";
      break;
    case "weight_asc":
      orderBySql = "ActualWt ASC, WgtAid DESC";
      break;
    default:
      orderBySql = "AppDt DESC, WgtAid DESC";
  }

  const searchCond = search
    ? `AND (
        CAST(w.WgtAid AS varchar(20)) LIKE '%' + @rawSearch + '%'
        OR ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') LIKE '%' + @rawSearch + '%'
        OR ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') LIKE '%' + @rawSearch + '%'
      )`
    : "";

  // Query 1: Tab counts across ALL statuses for the selected product (ignoring weightStatus filter)
  const rCounts = pool.request();
  const bCounts = buildFilterSql(rCounts, f, minAid, { skipWeightStatus: true });
  if (search) rCounts.input("rawSearch", sql.NVarChar(50), search);

  // Query 2: Filtered totals + summary verification metrics
  const rTotals = pool.request();
  const bTotals = buildFilterSql(rTotals, f, minAid);
  if (search) rTotals.input("rawSearch", sql.NVarChar(50), search);

  // Query 3: Paginated raw rows with exact per-row math
  const rRows = pool.request();
  const bRows = buildFilterSql(rRows, f, minAid);
  if (search) rRows.input("rawSearch", sql.NVarChar(50), search);
  rRows.input("rawOffset", sql.Int, offset);
  rRows.input("rawLimit", sql.Int, pageSize);

  const outlierFilterCounts = bCounts.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : "";
  const outlierFilterTotals = bTotals.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : "";
  const outlierFilterRows = bRows.excludeOutliers ? "AND w.WgtPrdWeight < @outlierKg" : "";

  const [countsRes, totalsRes, rowsRes] = await Promise.all([
    rCounts.query<{
      AllCnt: number;
      UnderCnt: number;
      WithinCnt: number;
      OverCnt: number;
    }>(`
      SET NOCOUNT ON;
      SELECT
        COUNT(DISTINCT w.WgtAid) AS AllCnt,
        SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) >= CAST(v.ThWeight AS float) * (1.0 - @tolFrac) AND CAST(w.WgtPrdWeight AS float) <= CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
        SUM(CASE WHEN CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt
      FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
      WHERE ${bCounts.whereSql} AND v.ThWeight IS NOT NULL AND v.ThWeight > 0 ${outlierFilterCounts} ${searchCond};
    `),
    rTotals.query<{
      TotalRows: number;
      DistinctWeighings: number;
      UnderCnt: number;
      WithinCnt: number;
      OverCnt: number;
      TotalActualWtKg: number;
      TotalTargetWtKg: number;
      AvgActualWtKg: number | null;
      MinWtKg: number | null;
      MaxWtKg: number | null;
      TargetWtKg: number | null;
      AllowedMinKg: number | null;
      AllowedMaxKg: number | null;
      TotalDeficitKg: number;
      TotalExcessKg: number;
      AvgVarPct: number | null;
    }>(`
      SET NOCOUNT ON;
      WITH Base AS (
        SELECT
          w.WgtAid,
          CAST(w.WgtPrdWeight AS float) AS ActualWt,
          CAST(v.ThWeight AS float) AS TargetWt
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${bTotals.whereSql} AND v.ThWeight IS NOT NULL AND v.ThWeight > 0 ${outlierFilterTotals} ${searchCond}
      )
      SELECT
        COUNT(*) AS TotalRows,
        COUNT(DISTINCT WgtAid) AS DistinctWeighings,
        SUM(CASE WHEN ActualWt < TargetWt * (1.0 - @tolFrac) THEN 1 ELSE 0 END) AS UnderCnt,
        SUM(CASE WHEN ActualWt >= TargetWt * (1.0 - @tolFrac) AND ActualWt <= TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS WithinCnt,
        SUM(CASE WHEN ActualWt > TargetWt * (1.0 + @tolFrac) THEN 1 ELSE 0 END) AS OverCnt,
        ISNULL(SUM(ActualWt), 0) AS TotalActualWtKg,
        ISNULL(SUM(TargetWt), 0) AS TotalTargetWtKg,
        AVG(ActualWt) AS AvgActualWtKg,
        MIN(ActualWt) AS MinWtKg,
        MAX(ActualWt) AS MaxWtKg,
        MAX(TargetWt) AS TargetWtKg,
        MAX(TargetWt) * (1.0 - @tolFrac) AS AllowedMinKg,
        MAX(TargetWt) * (1.0 + @tolFrac) AS AllowedMaxKg,
        ISNULL(SUM(CASE WHEN ActualWt < TargetWt * (1.0 - @tolFrac) THEN TargetWt - ActualWt ELSE 0 END), 0) AS TotalDeficitKg,
        ISNULL(SUM(CASE WHEN ActualWt > TargetWt * (1.0 + @tolFrac) THEN ActualWt - TargetWt ELSE 0 END), 0) AS TotalExcessKg,
        AVG(((ActualWt - TargetWt) / TargetWt) * 100.0) AS AvgVarPct
      FROM Base;
    `),
    rRows.query<{
      WgtAid: number;
      EmpCode: string;
      PrdCode: string;
      PrdName: string | null;
      PrdAsgnCode: string | null;
      LocInfo: string | null;
      Batch: string;
      WgtPrdType: string | null;
      ActualWt: number;
      TargetWt: number;
      AllowedMinKg: number;
      AllowedMaxKg: number;
      DiffKg: number;
      VarPct: number;
      DeficitKg: number;
      ExcessKg: number;
      Status: "underweight" | "within_range" | "overweight";
      AppTime: string;
      DbTime: string;
      DelaySec: number;
      BtryPer: number | null;
      IsOutlier: number;
    }>(`
      SET NOCOUNT ON;
      WITH Base AS (
        SELECT
          w.WgtAid,
          w.WgtCreatedOnApp AS AppDt,
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          v.PrdName,
          v.PrdAsgnCode,
          v.LocInfo,
          ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
          w.WgtPrdType,
          CAST(w.WgtPrdWeight AS float) AS ActualWt,
          CAST(v.ThWeight AS float) AS TargetWt,
          CAST(v.ThWeight AS float) * (1.0 - @tolFrac) AS AllowedMinKg,
          CAST(v.ThWeight AS float) * (1.0 + @tolFrac) AS AllowedMaxKg,
          CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float) AS DiffKg,
          ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 AS VarPct,
          CASE WHEN CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN CAST(v.ThWeight AS float) - CAST(w.WgtPrdWeight AS float) ELSE 0 END AS DeficitKg,
          CASE WHEN CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float) ELSE 0 END AS ExcessKg,
          CASE
            WHEN CAST(w.WgtPrdWeight AS float) < CAST(v.ThWeight AS float) * (1.0 - @tolFrac) THEN 'underweight'
            WHEN CAST(w.WgtPrdWeight AS float) > CAST(v.ThWeight AS float) * (1.0 + @tolFrac) THEN 'overweight'
            ELSE 'within_range'
          END AS Status,
          CONVERT(varchar(23), w.WgtCreatedOnApp, 126) AS AppTime,
          CONVERT(varchar(23), w.WgtCreatedOn, 126) AS DbTime,
          DATEDIFF_BIG(SECOND, w.WgtCreatedOnApp, w.WgtCreatedOn) AS DelaySec,
          w.BtryPer,
          CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END AS IsOutlier
        FROM dbo.PrdWeightData w ${MASTER_JOIN_SQL}
        WHERE ${bRows.whereSql} AND v.ThWeight IS NOT NULL AND v.ThWeight > 0 ${outlierFilterRows} ${searchCond}
      )
      SELECT
        WgtAid, EmpCode, PrdCode, PrdName, PrdAsgnCode, LocInfo, Batch, WgtPrdType,
        ActualWt, TargetWt, AllowedMinKg, AllowedMaxKg, DiffKg, VarPct,
        DeficitKg, ExcessKg, Status, AppTime, DbTime, DelaySec, BtryPer, IsOutlier
      FROM Base
      ORDER BY ${orderBySql}
      OFFSET @rawOffset ROWS FETCH NEXT @rawLimit ROWS ONLY;
    `),
  ]);

  const cRow = countsRes.recordset[0] ?? { AllCnt: 0, UnderCnt: 0, WithinCnt: 0, OverCnt: 0 };
  const tRow = totalsRes.recordset[0];

  const rows: VarianceRawRow[] = rowsRes.recordset.map((r) => ({
    wgtAid: r.WgtAid,
    empCode: (r.EmpCode ?? "").trim(),
    prdCode: (r.PrdCode ?? "").trim(),
    prdName: r.PrdName,
    prdAsgnCode: r.PrdAsgnCode,
    locInfo: r.LocInfo,
    batch: (r.Batch ?? "").trim(),
    prdType: (r.WgtPrdType ?? "").trim(),
    actualWeight: Number(r.ActualWt ?? 0),
    targetWeight: Number(r.TargetWt ?? 0),
    allowedMinKg: Number(r.AllowedMinKg ?? 0),
    allowedMaxKg: Number(r.AllowedMaxKg ?? 0),
    diffKg: Number(r.DiffKg ?? 0),
    varPct: Number(r.VarPct ?? 0),
    deficitKg: Number(r.DeficitKg ?? 0),
    excessKg: Number(r.ExcessKg ?? 0),
    status: r.Status,
    appTime: r.AppTime,
    dbTime: r.DbTime,
    delaySec: Number(r.DelaySec ?? 0),
    batteryPct: r.BtryPer !== null && r.BtryPer !== undefined ? Number(r.BtryPer) : null,
    isOutlier: r.IsOutlier === 1,
  }));

  return {
    serverTime,
    page,
    pageSize,
    tolerancePercent: f.tolerancePercent,
    excludeOutliers: f.excludeOutliers !== false,
    counts: {
      all: Number(cRow.AllCnt ?? 0),
      underweight: Number(cRow.UnderCnt ?? 0),
      within_range: Number(cRow.WithinCnt ?? 0),
      overweight: Number(cRow.OverCnt ?? 0),
    },
    totals: {
      totalRows: Number(tRow?.TotalRows ?? 0),
      distinctWeighings: Number(tRow?.DistinctWeighings ?? 0),
      underCnt: Number(tRow?.UnderCnt ?? 0),
      withinCnt: Number(tRow?.WithinCnt ?? 0),
      overCnt: Number(tRow?.OverCnt ?? 0),
      totalActualWtKg: Number(tRow?.TotalActualWtKg ?? 0),
      totalTargetWtKg: Number(tRow?.TotalTargetWtKg ?? 0),
      avgActualWtKg: tRow?.AvgActualWtKg !== null && tRow?.AvgActualWtKg !== undefined ? Number(tRow.AvgActualWtKg) : null,
      minWtKg: tRow?.MinWtKg !== null && tRow?.MinWtKg !== undefined ? Number(tRow.MinWtKg) : null,
      maxWtKg: tRow?.MaxWtKg !== null && tRow?.MaxWtKg !== undefined ? Number(tRow.MaxWtKg) : null,
      targetWtKg: tRow?.TargetWtKg !== null && tRow?.TargetWtKg !== undefined ? Number(tRow.TargetWtKg) : null,
      allowedMinKg: tRow?.AllowedMinKg !== null && tRow?.AllowedMinKg !== undefined ? Number(tRow.AllowedMinKg) : null,
      allowedMaxKg: tRow?.AllowedMaxKg !== null && tRow?.AllowedMaxKg !== undefined ? Number(tRow.AllowedMaxKg) : null,
      totalDeficitKg: Number(tRow?.TotalDeficitKg ?? 0),
      totalExcessKg: Number(tRow?.TotalExcessKg ?? 0),
      avgVarPct: tRow?.AvgVarPct !== null && tRow?.AvgVarPct !== undefined ? Number(tRow.AvgVarPct) : null,
    },
    rows,
  };
}
