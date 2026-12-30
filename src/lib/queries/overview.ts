import "server-only";
import { getPool, getTlsInfo, isReadOnlyVerified, sql } from "@/lib/db";
import { getDbConfig } from "@/lib/env";
import { fmtDurationSec, fmtInt, fmtKg } from "@/lib/format";
import {
  addSecondsToWallClock,
  clampFromTo2026,
  diffSecondsWallClock,
  getProductMasterCached,
  getSafeMinAidForFrom,
  getServerNowIso,
  mapRawTransaction,
  MASTER_JOIN_SQL,
  normalizeTo,
  RAW_TX_SELECT_COLS,
  type RawTransactionDbRow,
} from "@/lib/queries/shared";
import type { HealthResponse, InsightItem, LiveFeedResponse, OverviewResponse } from "@/lib/types";

export async function getHealth(): Promise<HealthResponse> {
  const pool = await getPool();
  const cfg = getDbConfig();
  const { tlsMode, tlsFingerprintPrefix } = getTlsInfo();
  const [readOnly, master] = await Promise.all([isReadOnlyVerified(), getProductMasterCached()]);

  const res = await pool.request().query<{
    DatabaseName: string;
    ServerName: string;
    ServerTime: string;
    LatestAid: number;
    LatestAppTime: string | null;
    LatestDbTime: string | null;
    SecSinceInsert: number | null;
    SecSinceEvent: number | null;
    LatestBattery: number | null;
  }>(`
    SET NOCOUNT ON;
    SELECT
      DB_NAME() AS DatabaseName,
      @@SERVERNAME AS ServerName,
      CONVERT(varchar(23), GETDATE(), 126) AS ServerTime,
      t.WgtAid AS LatestAid,
      CONVERT(varchar(23), t.WgtCreatedOnApp, 126) AS LatestAppTime,
      CONVERT(varchar(23), t.WgtCreatedOn, 126) AS LatestDbTime,
      DATEDIFF(SECOND, t.WgtCreatedOn, GETDATE()) AS SecSinceInsert,
      DATEDIFF(SECOND, t.WgtCreatedOnApp, GETDATE()) AS SecSinceEvent,
      t.BtryPer AS LatestBattery
    FROM (
      SELECT TOP 1 WgtAid, WgtCreatedOnApp, WgtCreatedOn, BtryPer
      FROM dbo.PrdWeightData
      WHERE WgtPrdType = 'F'
      ORDER BY WgtAid DESC
    ) t;
  `);

  const row = res.recordset[0];
  return {
    connected: true,
    databaseName: row.DatabaseName,
    serverName: row.ServerName,
    serverTime: row.ServerTime,
    tlsMode,
    tlsFingerprintPrefix,
    readOnlyVerified: readOnly,
    latestWgtAid: row.LatestAid,
    latestAppTime: row.LatestAppTime,
    latestDbTime: row.LatestDbTime,
    secondsSinceLastInsert: row.SecSinceInsert,
    secondsSinceLastEvent: row.SecSinceEvent,
    latestBatteryPct: row.LatestBattery,
    masterProductsActiveF: master.items.length,
    masterDuplicateCodes: master.duplicateCodes,
    minAid2026: 6672973,
    outlierThresholdKg: cfg.OUTLIER_WEIGHT_THRESHOLD_KG,
  };
}

export async function getLiveFeed(params: {
  afterAid?: number;
  limit?: number;
  empCode?: string;
  prdCode?: string;
}): Promise<LiveFeedResponse> {
  const pool = await getPool();
  const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);
  const afterAid = params.afterAid && params.afterAid > 0 ? Math.floor(params.afterAid) : 0;

  const req = pool.request();
  req.input("limit", sql.Int, limit);
  req.input("afterAid", sql.Int, afterAid);

  let filterSql = `w.WgtPrdType = 'F' AND w.WgtCreatedOnApp >= '20260101'`;
  if (afterAid > 0) {
    filterSql += ` AND w.WgtAid > @afterAid`;
  } else {
    // Initial snapshot: restrict near tail via fast PK seek
    filterSql += ` AND w.WgtAid >= 6600000`;
  }
  if (params.empCode !== undefined && params.empCode !== "ALL") {
    req.input("empCode", sql.NVarChar(12), params.empCode === "__BLANK__" ? "" : params.empCode);
    filterSql += ` AND ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`;
  }
  if (params.prdCode && params.prdCode !== "ALL") {
    req.input("prdCode", sql.NVarChar(12), params.prdCode);
    filterSql += ` AND ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode`;
  }

  const orderDir = afterAid > 0 ? "ASC" : "DESC";
  const txRes = await req.query<RawTransactionDbRow>(`
    SET NOCOUNT ON;
    SELECT TOP (@limit)
      ${RAW_TX_SELECT_COLS}
    FROM dbo.PrdWeightData w
    ${MASTER_JOIN_SQL}
    WHERE ${filterSql}
    ORDER BY w.WgtAid ${orderDir};
  `);

  // Also grab true latest watermark & battery
  const metaRes = await pool.request().query<{
    ServerTime: string;
    LatestAid: number;
    SecSinceInsert: number | null;
    LatestBattery: number | null;
  }>(`
    SELECT
      CONVERT(varchar(23), GETDATE(), 126) AS ServerTime,
      t.WgtAid AS LatestAid,
      DATEDIFF(SECOND, t.WgtCreatedOn, GETDATE()) AS SecSinceInsert,
      t.BtryPer AS LatestBattery
    FROM (
      SELECT TOP 1 WgtAid, WgtCreatedOn, BtryPer
      FROM dbo.PrdWeightData
      WHERE WgtPrdType = 'F'
      ORDER BY WgtAid DESC
    ) t;
  `);

  const meta = metaRes.recordset[0];
  let events = txRes.recordset.map(mapRawTransaction);
  // Display newest-inserted / newest-event first cleanly; when polling afterAid ASC, reverse so newest sits at top
  if (afterAid > 0) {
    events = events.reverse();
  }
  const delayedBackfillCount = events.filter((e) => e.ingestionDelaySec > 3600).length;

  return {
    serverTime: meta.ServerTime,
    latestWgtAid: meta.LatestAid,
    requestedAfterAid: afterAid,
    hasMore: afterAid > 0 && txRes.recordset.length >= limit,
    events,
    secondsSinceLastInsert: meta.SecSinceInsert,
    latestBatteryPct: meta.LatestBattery,
    delayedBackfillCount,
  };
}

export async function getOverview(params: {
  range: "15m" | "30m" | "1h" | "today" | "custom";
  from?: string;
  to?: string;
  empCode?: string;
  prdCode?: string;
}): Promise<OverviewResponse> {
  const pool = await getPool();
  const cfg = getDbConfig();
  const serverTime = await getServerNowIso();
  const serverClean = serverTime.replace("T", " ").slice(0, 19);
  const serverDate = serverClean.slice(0, 10);

  let from: string;
  let to: string;
  let windowLabel: string;
  let bucketMinutes: number;

  switch (params.range) {
    case "15m":
      from = addSecondsToWallClock(serverClean, -15 * 60);
      to = serverClean;
      windowLabel = "Last 15 minutes";
      bucketMinutes = 1;
      break;
    case "30m":
      from = addSecondsToWallClock(serverClean, -30 * 60);
      to = serverClean;
      windowLabel = "Last 30 minutes";
      bucketMinutes = 2;
      break;
    case "1h":
      from = addSecondsToWallClock(serverClean, -60 * 60);
      to = serverClean;
      windowLabel = "Last 1 hour";
      bucketMinutes = 5;
      break;
    case "custom": {
      from = clampFromTo2026(params.from, `${serverDate} 00:00:00`);
      to = normalizeTo(params.to, serverClean);
      if (to < from) to = from;
      const spanMin = Math.max(1, diffSecondsWallClock(from, to) / 60);
      windowLabel = "Custom range";
      bucketMinutes = spanMin <= 120 ? 5 : spanMin <= 720 ? 30 : spanMin <= 2880 ? 60 : spanMin <= 14400 ? 360 : 1440;
      break;
    }
    case "today":
    default:
      from = `${serverDate} 00:00:00`;
      to = `${serverDate} 23:59:59`;
      windowLabel = `Today (${serverDate})`;
      bucketMinutes = 60;
      break;
  }

  const spanSec = Math.max(60, diffSecondsWallClock(from, to));
  const previousFrom = clampFromTo2026(addSecondsToWallClock(from, -spanSec), "2026-01-01 00:00:00");
  const previousTo = addSecondsToWallClock(from, -1);

  const minAidCurr = await getSafeMinAidForFrom(from);
  const minAidPrev = await getSafeMinAidForFrom(previousFrom);
  const minAidBoth = Math.min(minAidCurr, minAidPrev);

  const extraFilters: string[] = [];
  const bindFilters = (req: sql.Request) => {
    if (params.empCode !== undefined && params.empCode !== "ALL") {
      req.input("empCode", sql.NVarChar(12), params.empCode === "__BLANK__" ? "" : params.empCode);
      extraFilters.push(`ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`);
    }
    if (params.prdCode && params.prdCode !== "ALL") {
      req.input("prdCode", sql.NVarChar(12), params.prdCode);
      extraFilters.push(`ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode`);
    }
    return extraFilters.length ? `AND ${extraFilters.join(" AND ")}` : "";
  };

  // Single-pass conditional aggregation for current + previous periods + series + top products + employee summary
  const reqKpi = pool.request();
  reqKpi.input("minAid", sql.Int, minAidBoth);
  reqKpi.input("currFrom", sql.VarChar(25), from);
  reqKpi.input("currTo", sql.VarChar(25), to);
  reqKpi.input("prevFrom", sql.VarChar(25), previousFrom);
  reqKpi.input("prevTo", sql.VarChar(25), previousTo);
  reqKpi.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
  reqKpi.input("bucketMin", sql.Int, bucketMinutes);
  const extraSql = bindFilters(reqKpi);

  const kpiRes = await reqKpi.query<{
    CurrChecks: number;
    PrevChecks: number;
    CurrEmps: number;
    PrevEmps: number;
    CurrPrds: number;
    PrevPrds: number;
    CurrBatches: number;
    PrevBatches: number;
    CurrAvgActual: number | null;
    PrevAvgActual: number | null;
    CurrAvgActualClean: number | null;
    CurrAvgStd: number | null;
    CurrAvgDiff: number | null;
    PrevAvgDiff: number | null;
    CurrAvgDevPct: number | null;
    CurrUnmatched: number;
    CurrBlankEmp: number;
    CurrOutliers: number;
    CurrDelayed1h: number;
    CurrAvgDelaySec: number | null;
    LastApp: string | null;
    LastDb: string | null;
  }>(`
    SET NOCOUNT ON;
    DECLARE @cFrom datetime = CONVERT(datetime, @currFrom, 120);
    DECLARE @cTo   datetime = CONVERT(datetime, @currTo, 120);
    DECLARE @pFrom datetime = CONVERT(datetime, @prevFrom, 120);
    DECLARE @pTo   datetime = CONVERT(datetime, @prevTo, 120);

    SELECT
      SUM(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo THEN 1 ELSE 0 END) AS CurrChecks,
      SUM(CASE WHEN w.WgtCreatedOnApp BETWEEN @pFrom AND @pTo THEN 1 ELSE 0 END) AS PrevChecks,
      COUNT(DISTINCT CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo THEN ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') END) AS CurrEmps,
      COUNT(DISTINCT CASE WHEN w.WgtCreatedOnApp BETWEEN @pFrom AND @pTo THEN ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') END) AS PrevEmps,
      COUNT(DISTINCT CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo THEN ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') END) AS CurrPrds,
      COUNT(DISTINCT CASE WHEN w.WgtCreatedOnApp BETWEEN @pFrom AND @pTo THEN ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') END) AS PrevPrds,
      COUNT(DISTINCT CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo THEN NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '') END) AS CurrBatches,
      COUNT(DISTINCT CASE WHEN w.WgtCreatedOnApp BETWEEN @pFrom AND @pTo THEN NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '') END) AS PrevBatches,
      AVG(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo THEN CAST(w.WgtPrdWeight AS float) END) AS CurrAvgActual,
      AVG(CASE WHEN w.WgtCreatedOnApp BETWEEN @pFrom AND @pTo THEN CAST(w.WgtPrdWeight AS float) END) AS PrevAvgActual,
      AVG(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo AND w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS CurrAvgActualClean,
      AVG(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo AND v.ThWeight IS NOT NULL THEN CAST(v.ThWeight AS float) END) AS CurrAvgStd,
      AVG(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo AND v.ThWeight IS NOT NULL THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS CurrAvgDiff,
      AVG(CASE WHEN w.WgtCreatedOnApp BETWEEN @pFrom AND @pTo AND v.ThWeight IS NOT NULL THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS PrevAvgDiff,
      AVG(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo AND v.ThWeight > 0 THEN ((CAST(w.WgtPrdWeight AS float) - CAST(v.ThWeight AS float)) / CAST(v.ThWeight AS float)) * 100.0 END) AS CurrAvgDevPct,
      SUM(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo AND v.PrdCode IS NULL THEN 1 ELSE 0 END) AS CurrUnmatched,
      SUM(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo AND ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = '' THEN 1 ELSE 0 END) AS CurrBlankEmp,
      SUM(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo AND w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END) AS CurrOutliers,
      SUM(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo AND DATEDIFF_BIG(SECOND, w.WgtCreatedOnApp, w.WgtCreatedOn) > 3600 THEN 1 ELSE 0 END) AS CurrDelayed1h,
      AVG(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo THEN CAST(DATEDIFF_BIG(SECOND, w.WgtCreatedOnApp, w.WgtCreatedOn) AS float) END) AS CurrAvgDelaySec,
      CONVERT(varchar(23), MAX(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo THEN w.WgtCreatedOnApp END), 126) AS LastApp,
      CONVERT(varchar(23), MAX(CASE WHEN w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo THEN w.WgtCreatedOn END), 126) AS LastDb
    FROM dbo.PrdWeightData w
    ${MASTER_JOIN_SQL}
    WHERE w.WgtAid >= @minAid
      AND w.WgtPrdType = 'F'
      AND w.WgtCreatedOnApp >= '20260101'
      AND (w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo OR w.WgtCreatedOnApp BETWEEN @pFrom AND @pTo)
      ${extraSql};
  `);

  const reqBreakdowns = pool.request();
  reqBreakdowns.input("minAid", sql.Int, minAidCurr);
  reqBreakdowns.input("currFrom", sql.VarChar(25), from);
  reqBreakdowns.input("currTo", sql.VarChar(25), to);
  reqBreakdowns.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
  reqBreakdowns.input("bucketMin", sql.Int, bucketMinutes);
  const extraSql2 =
    (params.empCode !== undefined && params.empCode !== "ALL"
      ? (reqBreakdowns.input("empCode", sql.NVarChar(12), params.empCode === "__BLANK__" ? "" : params.empCode),
        `AND ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`)
      : "") +
    (params.prdCode && params.prdCode !== "ALL"
      ? (reqBreakdowns.input("prdCode", sql.NVarChar(12), params.prdCode),
        `AND ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode`)
      : "");

  const [seriesRes, topPrdRes, empRes, latestRes] = await Promise.all([
    reqBreakdowns.query<{
      BucketIso: string;
      Checks: number;
      AvgActual: number | null;
      AvgStd: number | null;
      Emps: number;
      Prds: number;
      Unmatched: number;
      Outliers: number;
    }>(`
      SET NOCOUNT ON;
      DECLARE @cFrom datetime = CONVERT(datetime, @currFrom, 120);
      DECLARE @cTo   datetime = CONVERT(datetime, @currTo, 120);
      WITH Base AS (
        SELECT
          DATEADD(MINUTE, (DATEDIFF(MINUTE, @cFrom, w.WgtCreatedOnApp) / @bucketMin) * @bucketMin, @cFrom) AS BucketDt,
          w.WgtPrdWeight,
          v.ThWeight,
          v.PrdCode,
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCodeRaw
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp BETWEEN @cFrom AND @cTo
          ${extraSql2}
      )
      SELECT
        CONVERT(varchar(19), BucketDt, 126) AS BucketIso,
        COUNT(*) AS Checks,
        AVG(CASE WHEN WgtPrdWeight < @outlierKg THEN CAST(WgtPrdWeight AS float) END) AS AvgActual,
        AVG(CASE WHEN ThWeight IS NOT NULL THEN CAST(ThWeight AS float) END) AS AvgStd,
        COUNT(DISTINCT EmpCode) AS Emps,
        COUNT(DISTINCT PrdCodeRaw) AS Prds,
        SUM(CASE WHEN PrdCode IS NULL THEN 1 ELSE 0 END) AS Unmatched,
        SUM(CASE WHEN WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END) AS Outliers
      FROM Base
      GROUP BY BucketDt
      ORDER BY BucketDt ASC;
    `),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAidCurr);
      r.input("currFrom", sql.VarChar(25), from);
      r.input("currTo", sql.VarChar(25), to);
      r.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
      let f = "";
      if (params.empCode !== undefined && params.empCode !== "ALL") {
        r.input("empCode", sql.NVarChar(12), params.empCode === "__BLANK__" ? "" : params.empCode);
        f += ` AND ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`;
      }
      if (params.prdCode && params.prdCode !== "ALL") {
        r.input("prdCode", sql.NVarChar(12), params.prdCode);
        f += ` AND ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode`;
      }
      return r.query<{
        PrdCode: string;
        PrdName: string | null;
        Checks: number;
        AvgActual: number | null;
        StdWeight: number | null;
        AvgDiff: number | null;
      }>(`
        SET NOCOUNT ON;
        SELECT TOP 8
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          MAX(v.PrdName) AS PrdName,
          COUNT(*) AS Checks,
          AVG(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS AvgActual,
          MAX(CAST(v.ThWeight AS float)) AS StdWeight,
          AVG(CASE WHEN v.ThWeight IS NOT NULL AND w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp BETWEEN CONVERT(datetime, @currFrom, 120) AND CONVERT(datetime, @currTo, 120)
          ${f}
        GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
        ORDER BY Checks DESC;
      `);
    })(),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAidCurr);
      r.input("currFrom", sql.VarChar(25), from);
      r.input("currTo", sql.VarChar(25), to);
      r.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
      let f = "";
      if (params.empCode !== undefined && params.empCode !== "ALL") {
        r.input("empCode", sql.NVarChar(12), params.empCode === "__BLANK__" ? "" : params.empCode);
        f += ` AND ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = @empCode`;
      }
      if (params.prdCode && params.prdCode !== "ALL") {
        r.input("prdCode", sql.NVarChar(12), params.prdCode);
        f += ` AND ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') = @prdCode`;
      }
      return r.query<{
        EmpCode: string;
        Checks: number;
        Products: number;
        Batches: number;
        AvgActual: number | null;
        AvgDiff: number | null;
        LastApp: string | null;
      }>(`
        SET NOCOUNT ON;
        SELECT TOP 15
          ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
          COUNT(*) AS Checks,
          COUNT(DISTINCT ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')) AS Products,
          COUNT(DISTINCT NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '')) AS Batches,
          AVG(CASE WHEN w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight AS float) END) AS AvgActual,
          AVG(CASE WHEN v.ThWeight IS NOT NULL AND w.WgtPrdWeight < @outlierKg THEN CAST(w.WgtPrdWeight - v.ThWeight AS float) END) AS AvgDiff,
          CONVERT(varchar(23), MAX(w.WgtCreatedOnApp), 126) AS LastApp
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp BETWEEN CONVERT(datetime, @currFrom, 120) AND CONVERT(datetime, @currTo, 120)
          ${f}
        GROUP BY ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '')
        ORDER BY Checks DESC;
      `);
    })(),
    pool.request().query<{ LatestAid: number; Battery: number | null; SecSinceInsert: number | null }>(`
      SELECT TOP 1
        WgtAid AS LatestAid,
        BtryPer AS Battery,
        DATEDIFF(SECOND, WgtCreatedOn, GETDATE()) AS SecSinceInsert
      FROM dbo.PrdWeightData
      WHERE WgtPrdType = 'F'
      ORDER BY WgtAid DESC;
    `),
  ]);

  const k = kpiRes.recordset[0];
  const latest = latestRes.recordset[0];

  const series = seriesRes.recordset.map((b) => {
    const label =
      bucketMinutes >= 1440
        ? b.BucketIso.slice(5, 10)
        : bucketMinutes >= 360
        ? `${b.BucketIso.slice(5, 10)} ${b.BucketIso.slice(11, 16)}`
        : b.BucketIso.slice(11, 16);
    return {
      bucket: b.BucketIso,
      label,
      checks: b.Checks,
      avgActual: b.AvgActual !== null ? Number(b.AvgActual) : null,
      avgStd: b.AvgStd !== null ? Number(b.AvgStd) : null,
      employees: b.Emps,
      products: b.Prds,
      unmatched: b.Unmatched,
      outliers: b.Outliers,
    };
  });

  const employeeSummary = empRes.recordset.map((e) => ({
    empCode: e.EmpCode,
    checks: e.Checks,
    products: e.Products,
    batches: e.Batches,
    avgActual: e.AvgActual !== null ? Number(e.AvgActual) : null,
    avgDiff: e.AvgDiff !== null ? Number(e.AvgDiff) : null,
    lastAppTime: e.LastApp,
  }));

  const topProducts = topPrdRes.recordset.map((p) => ({
    prdCode: p.PrdCode,
    prdName: p.PrdName,
    checks: p.Checks,
    avgActual: p.AvgActual !== null ? Number(p.AvgActual) : null,
    stdWeight: p.StdWeight !== null ? Number(p.StdWeight) : null,
    avgDiff: p.AvgDiff !== null ? Number(p.AvgDiff) : null,
  }));

  // Deterministic SQL-grounded insights (zero LLM fabrication)
  const insights: InsightItem[] = [];
  if (latest?.SecSinceInsert !== null && latest?.SecSinceInsert !== undefined) {
    insights.push({
      id: "last-rx",
      kind: latest.SecSinceInsert > 900 ? "warning" : "fact",
      title: `Latest transaction received ${fmtDurationSec(latest.SecSinceInsert)} ago`,
      detail: `Highest WgtAid is ${fmtInt(latest.LatestAid)}. Database receipt does not confirm active Bluetooth link.`,
      metric: fmtDurationSec(latest.SecSinceInsert),
    });
  }
  if (k.CurrChecks > 0 && k.PrevChecks > 0) {
    const delta = k.CurrChecks - k.PrevChecks;
    const pct = (delta / k.PrevChecks) * 100;
    insights.push({
      id: "volume-delta",
      kind: "fact",
      title: `Check volume ${delta >= 0 ? "increased" : "decreased"} by ${Math.abs(pct).toFixed(1)}% vs previous period`,
      detail: `${fmtInt(k.CurrChecks)} checks in this window compared with ${fmtInt(k.PrevChecks)} in the preceding equivalent window.`,
      metric: `${delta >= 0 ? "+" : ""}${fmtInt(delta)}`,
    });
  } else if (k.CurrChecks === 0) {
    insights.push({
      id: "no-volume",
      kind: "warning",
      title: "No weight checks recorded in the selected window",
      detail: "Expand the range to Today or Custom range; uploads can lag event timestamps due to batch buffering.",
    });
  }
  if (employeeSummary.length > 0 && employeeSummary[0].empCode) {
    const top = employeeSummary[0];
    insights.push({
      id: "top-emp",
      kind: "observation",
      title: `Employee ${top.empCode} recorded ${fmtInt(top.checks)} weight checks`,
      detail: `Covered ${fmtInt(top.products)} product(s) across ${fmtInt(top.batches)} batch(es). Reading count does not alone reflect productivity.`,
      metric: fmtInt(top.checks),
    });
  }
  if (topProducts.length > 0 && topProducts[0].avgActual !== null) {
    const tp = topProducts[0];
    insights.push({
      id: "top-prd",
      kind: "fact",
      title: `Product ${tp.prdCode} averaged ${fmtKg(tp.avgActual)}`,
      detail: `${tp.prdName ?? "Unmatched product"} · ${fmtInt(tp.checks)} checks${tp.stdWeight !== null ? ` vs standard ${fmtKg(tp.stdWeight)}` : ""}.`,
      metric: fmtKg(tp.avgActual),
    });
  }
  if (k.CurrUnmatched > 0) {
    insights.push({
      id: "unmatched",
      kind: "warning",
      title: `${fmtInt(k.CurrUnmatched)} transaction(s) have no active F-category master match`,
      detail: "Review them in Data Quality; records are preserved with LEFT JOIN and never silently dropped.",
      metric: fmtInt(k.CurrUnmatched),
    });
  }
  if (k.CurrOutliers > 0) {
    insights.push({
      id: "outliers",
      kind: "warning",
      title: `${fmtInt(k.CurrOutliers)} reading(s) ≥ ${cfg.OUTLIER_WEIGHT_THRESHOLD_KG} kg flagged as extreme outliers`,
      detail: `Raw avg ${fmtKg(k.CurrAvgActual)} vs excl. outliers ${fmtKg(k.CurrAvgActualClean)}.`,
      metric: fmtInt(k.CurrOutliers),
    });
  }
  if (k.CurrDelayed1h > 0) {
    insights.push({
      id: "delayed",
      kind: "observation",
      title: `${fmtInt(k.CurrDelayed1h)} reading(s) arrived >1h after event time`,
      detail: `Average upload lag in this window is ${fmtDurationSec(k.CurrAvgDelaySec)} (WgtCreatedOn − WgtCreatedOnApp).`,
      metric: fmtDurationSec(k.CurrAvgDelaySec),
    });
  }

  return {
    serverTime,
    windowLabel,
    from,
    to,
    previousFrom,
    previousTo,
    range: params.range,
    kpis: {
      totalChecks: k.CurrChecks ?? 0,
      prevTotalChecks: k.PrevChecks ?? 0,
      uniqueEmployees: k.CurrEmps ?? 0,
      prevUniqueEmployees: k.PrevEmps ?? 0,
      uniqueProducts: k.CurrPrds ?? 0,
      prevUniqueProducts: k.PrevPrds ?? 0,
      uniqueBatches: k.CurrBatches ?? 0,
      prevUniqueBatches: k.PrevBatches ?? 0,
      avgActualWeight: k.CurrAvgActual !== null ? Number(k.CurrAvgActual) : null,
      prevAvgActualWeight: k.PrevAvgActual !== null ? Number(k.PrevAvgActual) : null,
      avgActualWeightExclOutliers: k.CurrAvgActualClean !== null ? Number(k.CurrAvgActualClean) : null,
      avgStdWeight: k.CurrAvgStd !== null ? Number(k.CurrAvgStd) : null,
      avgDeviationKg: k.CurrAvgDiff !== null ? Number(k.CurrAvgDiff) : null,
      prevAvgDeviationKg: k.PrevAvgDiff !== null ? Number(k.PrevAvgDiff) : null,
      avgDeviationPct: k.CurrAvgDevPct !== null ? Number(k.CurrAvgDevPct) : null,
      unmatchedRecords: k.CurrUnmatched ?? 0,
      blankEmployeeRecords: k.CurrBlankEmp ?? 0,
      extremeWeightRecords: k.CurrOutliers ?? 0,
      delayedOver1hRecords: k.CurrDelayed1h ?? 0,
      latestWgtAid: latest?.LatestAid ?? 0,
      lastAppTime: k.LastApp,
      lastDbTime: k.LastDb,
      lastBatteryPct: latest?.Battery ?? null,
      avgIngestionDelaySec: k.CurrAvgDelaySec !== null ? Number(k.CurrAvgDelaySec) : null,
    },
    series,
    topProducts,
    employeeSummary,
    insights,
    dataAsOf: serverTime,
  };
}
