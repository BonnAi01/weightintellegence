import "server-only";
import { getPool, sql } from "@/lib/db";
import { getDbConfig } from "@/lib/env";
import type { DataQualityStatus, ProductMasterItem, TransactionRow } from "@/lib/types";

export const DATA_FLOOR_DATE = "2026-01-01";
export const DATA_FLOOR_SQL_DT = "2026-01-01T00:00:00";

// Safe product join: WgtPrdCode is nvarchar(12), V_PrdMstB10.PrdCode is smallint.
// Never let implicit conversion throw on malformed codes; preserve unmatched rows via LEFT JOIN.
export const MASTER_JOIN_SQL = `
LEFT JOIN dbo.V_PrdMstB10 v
  ON TRY_CAST(LTRIM(RTRIM(w.WgtPrdCode)) AS smallint) = v.PrdCode
`;

export const EMP_EXPR = `ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '')`;
export const PRD_EXPR = `ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '')`;
export const BATCH_EXPR = `ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '')`;

interface MasterCache {
  fetchedAt: number;
  items: ProductMasterItem[];
  duplicateCodes: number;
}

const masterCacheHolder = globalThis as unknown as { __bonnMasterCache?: MasterCache };
const aidBoundaryCache = new Map<string, { fetchedAt: number; minAid: number }>();

const MASTER_TTL_MS = 5 * 60 * 1000; // 5 min stable catalog cache
const BOUNDARY_TTL_MS = 10 * 60 * 1000; // 10 min PK seek cache

export async function getProductMasterCached(): Promise<{
  items: ProductMasterItem[];
  duplicateCodes: number;
}> {
  const existing = masterCacheHolder.__bonnMasterCache;
  if (existing && Date.now() - existing.fetchedAt < MASTER_TTL_MS) {
    return { items: existing.items, duplicateCodes: existing.duplicateCodes };
  }

  const pool = await getPool();
  const res = await pool.request().query<{
    Id: number;
    PrdCode: number;
    PrdName: string;
    PrdAsgnCode: string | null;
    LocInfo: string | null;
    ThWeight: number;
    PrdWgtCount: number | null;
    Prd1KgGEq: number | null;
    PrdActive: string | null;
    DupCnt: number;
  }>(`
    SELECT
      v.Id,
      v.PrdCode,
      v.PrdName,
      v.PrdAsgnCode,
      v.LocInfo,
      CAST(v.ThWeight AS float) AS ThWeight,
      v.PrdWgtCount,
      CAST(v.Prd1KgGEq AS float) AS Prd1KgGEq,
      v.PrdActive,
      COUNT(*) OVER (PARTITION BY v.PrdCode) AS DupCnt
    FROM dbo.V_PrdMstB10 v
    ORDER BY v.PrdCode ASC;
  `);

  const items: ProductMasterItem[] = res.recordset.map((r) => ({
    id: r.Id,
    prdCode: r.PrdCode,
    prdName: r.PrdName,
    prdAsgnCode: r.PrdAsgnCode,
    locInfo: r.LocInfo,
    thWeight: Number(r.ThWeight),
    prdWgtCount: r.PrdWgtCount,
    prd1KgGEq: r.Prd1KgGEq !== null ? Number(r.Prd1KgGEq) : null,
    prdActive: r.PrdActive,
    duplicateCount: r.DupCnt,
  }));

  const dupSet = new Set(items.filter((i) => i.duplicateCount > 1).map((i) => i.prdCode));
  const next: MasterCache = { fetchedAt: Date.now(), items, duplicateCodes: dupSet.size };
  masterCacheHolder.__bonnMasterCache = next;
  return { items, duplicateCodes: dupSet.size };
}

/**
 * Returns the earliest safe WgtAid lower bound for rows whose WgtCreatedOnApp >= fromIso.
 * Because WgtAid is a monotonically increasing IDENTITY assigned on insert (WgtCreatedOn),
 * and observed max negative clock skew across 2.57M rows is -48s, binary-searching for
 * WgtCreatedOn >= fromIso - 2 hours (minus 500-row safety pad) guarantees no event is missed
 * while turning 9.2M-row scans into fast clustered PK seeks.
 * For 2026-01-01 itself, we always anchor at <= 6,600,000.
 */
export async function getSafeMinAidForFrom(fromIso: string): Promise<number> {
  // Normalize cache key to the hour so repeated polling shares cache
  const clean = fromIso.replace("T", " ").slice(0, 19);
  if (clean <= "2026-01-01 02:00:00") {
    return 6600000;
  }
  const cacheKey = clean.slice(0, 13);
  const cached = aidBoundaryCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < BOUNDARY_TTL_MS) {
    return cached.minAid;
  }

  const pool = await getPool();
  const req = pool.request();
  req.input("targetFrom", sql.VarChar(25), clean);
  const res = await req.query<{ SafeMinAid: number }>(`
    SET NOCOUNT ON;
    DECLARE @targetDt datetime = DATEADD(HOUR, -2, CONVERT(datetime, @targetFrom, 120));
    DECLARE @lo int = 6600000;
    DECLARE @hi int;
    SELECT @hi = MAX(WgtAid) FROM dbo.PrdWeightData;
    IF @hi IS NULL SET @hi = @lo;

    DECLARE @mid int, @dt datetime;
    WHILE @hi - @lo > 200
    BEGIN
      SET @mid = @lo + (@hi - @lo) / 2;
      SELECT TOP 1 @dt = WgtCreatedOn FROM dbo.PrdWeightData WHERE WgtAid >= @mid ORDER BY WgtAid ASC;
      IF @dt IS NULL OR @dt >= @targetDt
        SET @hi = @mid;
      ELSE
        SET @lo = @mid;
    END

    SELECT CASE WHEN @lo - 500 < 6600000 THEN 6600000 ELSE @lo - 500 END AS SafeMinAid;
  `);

  const safeMinAid = res.recordset[0]?.SafeMinAid ?? 6600000;
  aidBoundaryCache.set(cacheKey, { fetchedAt: Date.now(), minAid: safeMinAid });
  return safeMinAid;
}

export async function getServerNowIso(): Promise<string> {
  const pool = await getPool();
  const res = await pool.request().query<{ ServerTime: string }>(
    `SELECT CONVERT(varchar(23), GETDATE(), 126) AS ServerTime;`
  );
  return res.recordset[0].ServerTime;
}

export function clampFromTo2026(fromStr: string | null | undefined, fallback: string): string {
  if (!fromStr || !/^\d{4}-\d{2}-\d{2}/.test(fromStr)) return fallback;
  const normalized = fromStr.replace("T", " ").slice(0, 19);
  const padded = normalized.length === 10 ? `${normalized} 00:00:00` : normalized.length === 16 ? `${normalized}:00` : normalized;
  return padded < "2026-01-01 00:00:00" ? "2026-01-01 00:00:00" : padded;
}

export function normalizeTo(toStr: string | null | undefined, fallback: string): string {
  if (!toStr || !/^\d{4}-\d{2}-\d{2}/.test(toStr)) return fallback;
  const normalized = toStr.replace("T", " ").slice(0, 19);
  if (normalized.length === 10) return `${normalized} 23:59:59`;
  if (normalized.length === 16) return `${normalized}:59`;
  return normalized;
}

export function addSecondsToWallClock(dtStr: string, seconds: number): string {
  const m = dtStr.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return dtStr;
  const ms = Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6])
  );
  const next = new Date(ms + seconds * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())} ${pad(
    next.getUTCHours()
  )}:${pad(next.getUTCMinutes())}:${pad(next.getUTCSeconds())}`;
}

export function diffSecondsWallClock(fromStr: string, toStr: string): number {
  const toMs = (s: string) => {
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/);
    if (!m) return 0;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  };
  return Math.max(0, Math.round((toMs(toStr) - toMs(fromStr)) / 1000));
}

export interface RawTransactionDbRow {
  WgtAid: number;
  WgtEmpCode: string | null;
  WgtPrdCode: string | null;
  PrdName: string | null;
  PrdAsgnCode: string | null;
  LocInfo: string | null;
  WgtPrdBatch: string | null;
  ActualWeight: number;
  StdWeight: number | null;
  AppTime: string;
  DbTime: string;
  DelaySec: number;
  BtryPer: number | null;
  WgtPrdType: string | null;
  Matched: number;
}

export function mapRawTransaction(r: RawTransactionDbRow): TransactionRow {
  const outlierThreshold = getDbConfig().OUTLIER_WEIGHT_THRESHOLD_KG;
  const empCode = (r.WgtEmpCode ?? "").trim();
  const prdCode = (r.WgtPrdCode ?? "").trim();
  const batch = (r.WgtPrdBatch ?? "").trim();
  const actualWeight = Number(r.ActualWeight ?? 0);
  const stdWeight = r.StdWeight !== null && r.StdWeight !== undefined ? Number(r.StdWeight) : null;
  const matched = r.Matched === 1 && stdWeight !== null;
  const weightDiff = matched && stdWeight !== null ? actualWeight - stdWeight : null;
  const weightDevPct =
    matched && stdWeight !== null && stdWeight > 0 ? ((actualWeight - stdWeight) / stdWeight) * 100 : null;
  const isExtremeWeight = actualWeight >= outlierThreshold;
  const delaySec = Number(r.DelaySec ?? 0);

  const flags: DataQualityStatus[] = [];
  if (!matched) flags.push("unmatched_product");
  else flags.push("matched");
  if (!empCode) flags.push("blank_employee");
  if (!batch) flags.push("blank_batch");
  if (isExtremeWeight) flags.push("extreme_weight");
  if (delaySec > 3600) flags.push("delayed_upload");
  if (delaySec < 0) flags.push("clock_skew");

  return {
    wgtAid: r.WgtAid,
    empCode,
    prdCode,
    prdName: r.PrdName,
    prdAsgnCode: r.PrdAsgnCode,
    locInfo: r.LocInfo,
    batch,
    actualWeight,
    stdWeight,
    weightDiff,
    weightDevPct,
    appTime: r.AppTime,
    dbTime: r.DbTime,
    ingestionDelaySec: delaySec,
    batteryPct: r.BtryPer !== null && r.BtryPer !== undefined ? Number(r.BtryPer) : null,
    prdType: (r.WgtPrdType ?? "").trim(),
    matched,
    isExtremeWeight,
    flags,
  };
}

export const RAW_TX_SELECT_COLS = `
  w.WgtAid,
  ISNULL(LTRIM(RTRIM(w.WgtEmpCode)), '') AS WgtEmpCode,
  ISNULL(LTRIM(RTRIM(w.WgtPrdCode)), '') AS WgtPrdCode,
  v.PrdName,
  v.PrdAsgnCode,
  v.LocInfo,
  ISNULL(LTRIM(RTRIM(w.WgtPrdBatch)), '') AS WgtPrdBatch,
  CAST(w.WgtPrdWeight AS float) AS ActualWeight,
  CAST(v.ThWeight AS float) AS StdWeight,
  CONVERT(varchar(23), w.WgtCreatedOnApp, 126) AS AppTime,
  CONVERT(varchar(23), w.WgtCreatedOn, 126) AS DbTime,
  DATEDIFF_BIG(SECOND, w.WgtCreatedOnApp, w.WgtCreatedOn) AS DelaySec,
  w.BtryPer,
  w.WgtPrdType,
  CASE WHEN v.PrdCode IS NOT NULL THEN 1 ELSE 0 END AS Matched
`;
