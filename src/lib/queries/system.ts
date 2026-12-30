import "server-only";
import { getPool, sql } from "@/lib/db";
import { getDbConfig } from "@/lib/env";
import {
  addSecondsToWallClock,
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
import type { DataQualityResponse, MachineStatusResponse } from "@/lib/types";

export async function getMachineStatus(): Promise<MachineStatusResponse> {
  const pool = await getPool();
  const serverTime = await getServerNowIso();
  const serverClean = serverTime.replace("T", " ").slice(0, 19);
  const today = serverClean.slice(0, 10);
  const ago24h = addSecondsToWallClock(serverClean, -86400);
  const minAid24h = await getSafeMinAidForFrom(ago24h);

  const [latestRes, statsRes, histRes, uploadsRes] = await Promise.all([
    pool.request().query<{
      WgtAid: number;
      LastApp: string | null;
      LastDb: string | null;
      SecSinceInsert: number | null;
      SecSinceEvent: number | null;
      Battery: number | null;
    }>(`
      SELECT TOP 1
        WgtAid,
        CONVERT(varchar(23), WgtCreatedOnApp, 126) AS LastApp,
        CONVERT(varchar(23), WgtCreatedOn, 126) AS LastDb,
        DATEDIFF(SECOND, WgtCreatedOn, GETDATE()) AS SecSinceInsert,
        DATEDIFF(SECOND, WgtCreatedOnApp, GETDATE()) AS SecSinceEvent,
        BtryPer AS Battery
      FROM dbo.PrdWeightData
      WHERE WgtPrdType = 'F'
      ORDER BY WgtAid DESC;
    `),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAid24h);
      r.input("today", sql.VarChar(10), today);
      r.input("ago24h", sql.VarChar(25), ago24h);
      return r.query<{
        BtryMin: number | null;
        BtryMax: number | null;
        BtryAvg: number | null;
        AvgDelay: number | null;
        MaxDelay: number | null;
        Inserted15m: number;
        Inserted1h: number;
        InsertedToday: number;
        InsertedTodayCurrApp: number;
        InsertedTodayPriorApp: number;
      }>(`
        SET NOCOUNT ON;
        DECLARE @todayDt datetime = CONVERT(datetime, @today, 120);
        DECLARE @ago24Dt datetime = CONVERT(datetime, @ago24h, 120);
        SELECT
          MIN(CASE WHEN WgtCreatedOn >= @ago24Dt THEN BtryPer END) AS BtryMin,
          MAX(CASE WHEN WgtCreatedOn >= @ago24Dt THEN BtryPer END) AS BtryMax,
          AVG(CASE WHEN WgtCreatedOn >= @ago24Dt THEN CAST(BtryPer AS float) END) AS BtryAvg,
          AVG(CASE WHEN WgtCreatedOn >= @ago24Dt THEN CAST(DATEDIFF_BIG(SECOND, WgtCreatedOnApp, WgtCreatedOn) AS float) END) AS AvgDelay,
          MAX(CASE WHEN WgtCreatedOn >= @ago24Dt THEN DATEDIFF_BIG(SECOND, WgtCreatedOnApp, WgtCreatedOn) END) AS MaxDelay,
          SUM(CASE WHEN WgtCreatedOn >= DATEADD(MINUTE, -15, GETDATE()) THEN 1 ELSE 0 END) AS Inserted15m,
          SUM(CASE WHEN WgtCreatedOn >= DATEADD(MINUTE, -60, GETDATE()) THEN 1 ELSE 0 END) AS Inserted1h,
          SUM(CASE WHEN WgtCreatedOn >= @todayDt THEN 1 ELSE 0 END) AS InsertedToday,
          SUM(CASE WHEN WgtCreatedOn >= @todayDt AND WgtCreatedOnApp >= @todayDt THEN 1 ELSE 0 END) AS InsertedTodayCurrApp,
          SUM(CASE WHEN WgtCreatedOn >= @todayDt AND WgtCreatedOnApp < @todayDt THEN 1 ELSE 0 END) AS InsertedTodayPriorApp
        FROM dbo.PrdWeightData
        WHERE WgtAid >= @minAid
          AND WgtPrdType = 'F'
          AND WgtCreatedOnApp >= '20260101';
      `);
    })(),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAid24h);
      r.input("ago24h", sql.VarChar(25), ago24h);
      return r.query<{
        BucketIso: string;
        AvgBtry: number | null;
        MinBtry: number | null;
        MaxBtry: number | null;
        Records: number;
        AvgDelay: number | null;
      }>(`
        SET NOCOUNT ON;
        DECLARE @ago24Dt datetime = CONVERT(datetime, @ago24h, 120);
        SELECT
          CONVERT(varchar(19), DATEADD(HOUR, DATEDIFF(HOUR, 0, WgtCreatedOn), 0), 126) AS BucketIso,
          AVG(CAST(BtryPer AS float)) AS AvgBtry,
          MIN(BtryPer) AS MinBtry,
          MAX(BtryPer) AS MaxBtry,
          COUNT(*) AS Records,
          AVG(CAST(DATEDIFF_BIG(SECOND, WgtCreatedOnApp, WgtCreatedOn) AS float)) AS AvgDelay
        FROM dbo.PrdWeightData
        WHERE WgtAid >= @minAid
          AND WgtPrdType = 'F'
          AND WgtCreatedOn >= @ago24Dt
        GROUP BY DATEADD(HOUR, DATEDIFF(HOUR, 0, WgtCreatedOn), 0)
        ORDER BY BucketIso ASC;
      `);
    })(),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAid24h);
      return r.query<{
        DbBatch: string;
        Records: number;
        MinApp: string;
        MaxApp: string;
        Btry: number | null;
        AvgDelay: number;
      }>(`
        SET NOCOUNT ON;
        SELECT TOP 20
          CONVERT(varchar(19), WgtCreatedOn, 126) AS DbBatch,
          COUNT(*) AS Records,
          CONVERT(varchar(19), MIN(WgtCreatedOnApp), 126) AS MinApp,
          CONVERT(varchar(19), MAX(WgtCreatedOnApp), 126) AS MaxApp,
          MAX(BtryPer) AS Btry,
          AVG(CAST(DATEDIFF_BIG(SECOND, WgtCreatedOnApp, WgtCreatedOn) AS float)) AS AvgDelay
        FROM dbo.PrdWeightData
        WHERE WgtAid >= @minAid
          AND WgtPrdType = 'F'
        GROUP BY CONVERT(varchar(19), WgtCreatedOn, 126)
        ORDER BY DbBatch DESC;
      `);
    })(),
  ]);

  // Compute approximate median delay over last 24h via separate lightweight query
  const medReq = pool.request();
  medReq.input("minAid", sql.Int, minAid24h);
  medReq.input("ago24h", sql.VarChar(25), ago24h);
  const medRes = await medReq.query<{ MedianDelay: number | null }>(`
    SELECT TOP 1
      PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY CAST(DATEDIFF_BIG(SECOND, WgtCreatedOnApp, WgtCreatedOn) AS float)) OVER () AS MedianDelay
    FROM dbo.PrdWeightData
    WHERE WgtAid >= @minAid
      AND WgtPrdType = 'F'
      AND WgtCreatedOn >= CONVERT(datetime, @ago24h, 120);
  `);

  const latest = latestRes.recordset[0];
  const st = statsRes.recordset[0];
  const sec = latest?.SecSinceInsert ?? null;

  // Honest status: never claim Bluetooth "online" from SQL receipts alone
  const statusLabel: MachineStatusResponse["statusLabel"] =
    sec === null ? "No recent data" : sec <= 600 ? "Recent data received" : sec <= 3600 ? "Delayed data" : "No recent data";

  return {
    serverTime,
    statusLabel,
    statusNote:
      "Status reflects SQL Server database receipt time (WgtCreatedOn) only. No dedicated Bluetooth heartbeat exists in IonQtyApp, so recent inserts do not prove a live Bluetooth link.",
    lastDbInsertTime: latest?.LastDb ?? null,
    lastAppEventTime: latest?.LastApp ?? null,
    secondsSinceLastInsert: sec,
    secondsSinceLastEvent: latest?.SecSinceEvent ?? null,
    latestWgtAid: latest?.WgtAid ?? 0,
    latestBatteryPct: latest?.Battery ?? null,
    batteryMin24h: st.BtryMin ?? null,
    batteryMax24h: st.BtryMax ?? null,
    batteryAvg24h: st.BtryAvg !== null ? Number(st.BtryAvg) : null,
    avgIngestionDelaySec24h: st.AvgDelay !== null ? Number(st.AvgDelay) : null,
    medianIngestionDelaySec24h:
      medRes.recordset[0]?.MedianDelay !== null && medRes.recordset[0]?.MedianDelay !== undefined
        ? Number(medRes.recordset[0].MedianDelay)
        : null,
    maxIngestionDelaySec24h: st.MaxDelay !== null ? Number(st.MaxDelay) : null,
    insertedLast15m: st.Inserted15m ?? 0,
    insertedLast1h: st.Inserted1h ?? 0,
    insertedTodayTotal: st.InsertedToday ?? 0,
    insertedTodayFromTodayEvents: st.InsertedTodayCurrApp ?? 0,
    insertedTodayFromPriorDays: st.InsertedTodayPriorApp ?? 0,
    batteryHistory: histRes.recordset.map((h) => ({
      bucket: h.BucketIso,
      label: h.BucketIso.slice(11, 16),
      avgBattery: h.AvgBtry !== null ? Number(h.AvgBtry) : null,
      minBattery: h.MinBtry ?? null,
      maxBattery: h.MaxBtry ?? null,
      records: h.Records,
      avgDelaySec: h.AvgDelay !== null ? Number(h.AvgDelay) : null,
    })),
    recentUploads: uploadsRes.recordset.map((u) => ({
      dbTime: u.DbBatch,
      records: u.Records,
      minAppTime: u.MinApp,
      maxAppTime: u.MaxApp,
      batteryPct: u.Btry ?? null,
      avgDelaySec: Number(u.AvgDelay ?? 0),
    })),
  };
}

export async function getDataQuality(params: {
  from?: string;
  to?: string;
}): Promise<DataQualityResponse> {
  const pool = await getPool();
  const cfg = getDbConfig();
  const serverTime = await getServerNowIso();
  const today = serverTime.slice(0, 10);
  // Default to last 30 days for instant responsiveness; allow custom 2026-01-01 onwards
  const defaultFrom = `${new Date(
    Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)) - 29)
  )
    .toISOString()
    .slice(0, 10)} 00:00:00`;
  const from = clampFromTo2026(params.from, clampFromTo2026(defaultFrom, "2026-01-01 00:00:00"));
  const to = normalizeTo(params.to, `${today} 23:59:59`);
  const minAid = await getSafeMinAidForFrom(from);

  const [master, sumRes, unmatchedRes, ambRes, extremeRes, dupRes, monthlyRes] = await Promise.all([
    getProductMasterCached(),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAid);
      r.input("from", sql.VarChar(25), from);
      r.input("to", sql.VarChar(25), to);
      r.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
      return r.query<{
        TotalRows: number;
        DistinctAid: number;
        UnmatchedRows: number;
        UnmatchedCodes: number;
        BlankEmp: number;
        BlankBatch: number;
        ExtremeWt: number;
        NonPosWt: number;
        NullWt: number;
        NullBtry: number;
        NegDelay: number;
        Delay1h: number;
        Delay1d: number;
        MaxAid: number;
      }>(`
        SET NOCOUNT ON;
        SELECT
          COUNT(*) AS TotalRows,
          COUNT(DISTINCT w.WgtAid) AS DistinctAid,
          SUM(CASE WHEN v.PrdCode IS NULL THEN 1 ELSE 0 END) AS UnmatchedRows,
          COUNT(DISTINCT CASE WHEN v.PrdCode IS NULL THEN ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') END) AS UnmatchedCodes,
          SUM(CASE WHEN ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') = '' THEN 1 ELSE 0 END) AS BlankEmp,
          SUM(CASE WHEN ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') = '' THEN 1 ELSE 0 END) AS BlankBatch,
          SUM(CASE WHEN w.WgtPrdWeight >= @outlierKg THEN 1 ELSE 0 END) AS ExtremeWt,
          SUM(CASE WHEN w.WgtPrdWeight <= 0 THEN 1 ELSE 0 END) AS NonPosWt,
          SUM(CASE WHEN w.WgtPrdWeight IS NULL THEN 1 ELSE 0 END) AS NullWt,
          SUM(CASE WHEN w.BtryPer IS NULL THEN 1 ELSE 0 END) AS NullBtry,
          SUM(CASE WHEN w.WgtCreatedOn < w.WgtCreatedOnApp THEN 1 ELSE 0 END) AS NegDelay,
          SUM(CASE WHEN DATEDIFF_BIG(SECOND, w.WgtCreatedOnApp, w.WgtCreatedOn) > 3600 THEN 1 ELSE 0 END) AS Delay1h,
          SUM(CASE WHEN DATEDIFF_BIG(SECOND, w.WgtCreatedOnApp, w.WgtCreatedOn) > 86400 THEN 1 ELSE 0 END) AS Delay1d,
          MAX(w.WgtAid) AS MaxAid
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
          AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120);
      `);
    })(),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAid);
      r.input("from", sql.VarChar(25), from);
      r.input("to", sql.VarChar(25), to);
      return r.query<{ PrdCode: string; Rows: number; FirstApp: string; LastApp: string }>(`
        SELECT TOP 25
          ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
          COUNT(*) AS Rows,
          CONVERT(varchar(19), MIN(w.WgtCreatedOnApp), 126) AS FirstApp,
          CONVERT(varchar(19), MAX(w.WgtCreatedOnApp), 126) AS LastApp
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
          AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
          AND v.PrdCode IS NULL
        GROUP BY ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')
        ORDER BY Rows DESC;
      `);
    })(),
    pool.request().query<{ PrdCode: number; Cnt: number; Details: string }>(`
      SELECT
        PrdCode,
        COUNT(*) AS Cnt,
        STRING_AGG(CAST(Id AS varchar(20)) + ':' + ISNULL(PrdName,'NULL') + ':' + ISNULL(CAST(ThWeight AS varchar(20)),'NULL'), ' || ') AS Details
      FROM dbo.V_PrdMstB10
      GROUP BY PrdCode
      HAVING COUNT(*) > 1;
    `),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAid);
      r.input("from", sql.VarChar(25), from);
      r.input("to", sql.VarChar(25), to);
      r.input("outlierKg", sql.Float, cfg.OUTLIER_WEIGHT_THRESHOLD_KG);
      return r.query<RawTransactionDbRow>(`
        SELECT TOP 20
          ${RAW_TX_SELECT_COLS}
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
          AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
          AND w.WgtPrdWeight >= @outlierKg
        ORDER BY w.WgtPrdWeight DESC;
      `);
    })(),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAid);
      r.input("from", sql.VarChar(25), from);
      r.input("to", sql.VarChar(25), to);
      return r.query<{
        TotalGroups: number;
        TotalExcess: number;
        EmpCode: string;
        PrdCode: string;
        PrdName: string | null;
        Batch: string;
        ActualWeight: number;
        AppTime: string;
        Copies: number;
        DistinctUploads: number;
        MinAid: number;
        MaxAid: number;
      }>(`
        WITH Dups AS (
          SELECT
            ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS EmpCode,
            ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS PrdCode,
            MAX(v.PrdName) AS PrdName,
            ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS Batch,
            CAST(w.WgtPrdWeight AS float) AS ActualWeight,
            CONVERT(varchar(19), w.WgtCreatedOnApp, 126) AS AppTime,
            COUNT(*) AS Copies,
            COUNT(DISTINCT CONVERT(varchar(19), w.WgtCreatedOn, 120)) AS DistinctUploads,
            MIN(w.WgtAid) AS MinAid,
            MAX(w.WgtAid) AS MaxAid
          FROM dbo.PrdWeightData w
          ${MASTER_JOIN_SQL}
          WHERE w.WgtAid >= @minAid
            AND w.WgtPrdType = 'F'
            AND w.WgtCreatedOnApp >= '20260101'
            AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
            AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
          GROUP BY
            ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), ''),
            ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), ''),
            ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), ''),
            w.WgtPrdWeight,
            w.WgtCreatedOnApp
          HAVING COUNT(*) > 1
        )
        SELECT TOP 20
          COUNT(*) OVER () AS TotalGroups,
          SUM(Copies - 1) OVER () AS TotalExcess,
          EmpCode, PrdCode, PrdName, Batch, ActualWeight, AppTime, Copies, DistinctUploads, MinAid, MaxAid
        FROM Dups
        ORDER BY Copies DESC, AppTime DESC;
      `);
    })(),
    (() => {
      const r = pool.request();
      r.input("minAid", sql.Int, minAid);
      r.input("from", sql.VarChar(25), from);
      r.input("to", sql.VarChar(25), to);
      return r.query<{
        Yr: number;
        Mo: number;
        Rows: number;
        Emps: number;
        Prds: number;
        Batches: number;
        Unmatched: number;
        MinAid: number;
        MaxAid: number;
      }>(`
        SELECT
          YEAR(w.WgtCreatedOnApp) AS Yr,
          MONTH(w.WgtCreatedOnApp) AS Mo,
          COUNT(*) AS Rows,
          COUNT(DISTINCT ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '')) AS Emps,
          COUNT(DISTINCT ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')) AS Prds,
          COUNT(DISTINCT NULLIF(LTRIM(RTRIM(w.WgtPrdBatch)), '')) AS Batches,
          SUM(CASE WHEN v.PrdCode IS NULL THEN 1 ELSE 0 END) AS Unmatched,
          MIN(w.WgtAid) AS MinAid,
          MAX(w.WgtAid) AS MaxAid
        FROM dbo.PrdWeightData w
        ${MASTER_JOIN_SQL}
        WHERE w.WgtAid >= @minAid
          AND w.WgtPrdType = 'F'
          AND w.WgtCreatedOnApp >= '20260101'
          AND w.WgtCreatedOnApp >= CONVERT(datetime, @from, 120)
          AND w.WgtCreatedOnApp <= CONVERT(datetime, @to, 120)
        GROUP BY YEAR(w.WgtCreatedOnApp), MONTH(w.WgtCreatedOnApp)
        ORDER BY Yr ASC, Mo ASC;
      `);
    })(),
  ]);

  const s = sumRes.recordset[0];
  return {
    serverTime,
    from,
    to,
    outlierThresholdKg: cfg.OUTLIER_WEIGHT_THRESHOLD_KG,
    summary: {
      totalRows: s.TotalRows ?? 0,
      distinctWgtAid: s.DistinctAid ?? 0,
      duplicateWgtAidCount: (s.TotalRows ?? 0) - (s.DistinctAid ?? 0),
      unmatchedProductRows: s.UnmatchedRows ?? 0,
      unmatchedProductCodes: s.UnmatchedCodes ?? 0,
      ambiguousMasterCodes: master.duplicateCodes,
      blankEmployeeRows: s.BlankEmp ?? 0,
      blankBatchRows: s.BlankBatch ?? 0,
      extremeWeightRows: s.ExtremeWt ?? 0,
      nonPositiveWeightRows: s.NonPosWt ?? 0,
      nullWeightRows: s.NullWt ?? 0,
      nullBatteryRows: s.NullBtry ?? 0,
      negativeDelayRows: s.NegDelay ?? 0,
      delayedOver1hRows: s.Delay1h ?? 0,
      delayedOver1dRows: s.Delay1d ?? 0,
      suspectedDuplicateEventGroups: dupRes.recordset[0]?.TotalGroups ?? 0,
      suspectedDuplicateEventExcessRows: dupRes.recordset[0]?.TotalExcess ?? 0,
      minAid2026: 6672973,
      maxAid: s.MaxAid ?? 0,
    },
    unmatchedProducts: unmatchedRes.recordset.map((u) => ({
      prdCode: u.PrdCode,
      rows: u.Rows,
      firstAppTime: u.FirstApp,
      lastAppTime: u.LastApp,
    })),
    ambiguousMasters: ambRes.recordset.map((a) => ({
      prdCode: a.PrdCode,
      count: a.Cnt,
      details: a.Details,
    })),
    extremeWeightSamples: extremeRes.recordset.map(mapRawTransaction),
    duplicateEventSamples: dupRes.recordset.map((d) => ({
      empCode: d.EmpCode,
      prdCode: d.PrdCode,
      prdName: d.PrdName,
      batch: d.Batch,
      actualWeight: Number(d.ActualWeight),
      appTime: d.AppTime,
      copies: d.Copies,
      distinctUploadTimes: d.DistinctUploads,
      minAid: d.MinAid,
      maxAid: d.MaxAid,
    })),
    monthlyBaseline: monthlyRes.recordset.map((m) => ({
      yr: m.Yr,
      mo: m.Mo,
      rows: m.Rows,
      employees: m.Emps,
      products: m.Prds,
      batches: m.Batches,
      unmatched: m.Unmatched,
      minAid: m.MinAid,
      maxAid: m.MaxAid,
    })),
    indexRecommendations: [
      {
        table: "dbo.PrdWeightData (~9.2M rows)",
        status: "PK_PrdWeightData (WgtAid) only",
        recommendation:
          "Add DBA-approved nonclustered index: (WgtPrdType, WgtCreatedOnApp) INCLUDE (WgtEmpCode, WgtPrdCode, WgtPrdBatch, WgtPrdWeight, WgtCreatedOn, BtryPer).",
      },
      {
        table: "dbo.PrdWeightData (~9.2M rows)",
        status: "No WgtCreatedOn index",
        recommendation:
          "Add DBA-approved nonclustered index on (WgtCreatedOn) INCLUDE (WgtCreatedOnApp, BtryPer) to optimize ingestion-lag & machine-status queries.",
      },
      {
        table: "dbo.PrdMstB10 (341 rows)",
        status: "Heap (no PK / no index)",
        recommendation:
          "Add DBA-approved unique index on (PrdType, PrdActive, PrdCode) or clustered PK on (Id) — currently mitigated by 5-minute in-memory caching of V_PrdMstB10.",
      },
      {
        table: "SQL Server TLS certificate",
        status: "CN=SSL_Self_Signed_Fallback",
        recommendation:
          "Replace self-signed fallback cert with a CA-issued certificate containing a DNS/IP SAN. Currently mitigated by SHA-256 certificate pinning in the API layer.",
      },
    ],
  };
}
