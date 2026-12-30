export type ConnectionState = "live" | "connecting" | "delayed" | "disconnected";

export type DataQualityStatus =
  | "matched"
  | "unmatched_product"
  | "blank_employee"
  | "blank_batch"
  | "extreme_weight"
  | "delayed_upload"
  | "clock_skew";

export interface TransactionRow {
  wgtAid: number;
  empCode: string;
  prdCode: string;
  prdName: string | null;
  prdAsgnCode: string | null;
  locInfo: string | null;
  batch: string;
  actualWeight: number;
  stdWeight: number | null;
  weightDiff: number | null;
  weightDevPct: number | null;
  appTime: string;
  dbTime: string;
  ingestionDelaySec: number;
  batteryPct: number | null;
  prdType: string;
  matched: boolean;
  isExtremeWeight: boolean;
  flags: DataQualityStatus[];
}

export interface ProductMasterItem {
  id: number;
  prdCode: number;
  prdName: string;
  prdAsgnCode: string | null;
  locInfo: string | null;
  thWeight: number;
  prdWgtCount: number | null;
  prd1KgGEq: number | null;
  prdActive: string | null;
  duplicateCount: number;
}

export interface InsightItem {
  id: string;
  kind: "fact" | "warning" | "observation";
  title: string;
  detail: string;
  metric?: string;
}

export interface HealthResponse {
  connected: boolean;
  databaseName: string;
  serverName: string;
  serverTime: string;
  tlsMode: "pinned_sha256" | "ca_verified" | "trust_server_certificate" | "unencrypted";
  tlsFingerprintPrefix: string | null;
  readOnlyVerified: boolean;
  latestWgtAid: number;
  latestAppTime: string | null;
  latestDbTime: string | null;
  secondsSinceLastInsert: number | null;
  secondsSinceLastEvent: number | null;
  latestBatteryPct: number | null;
  masterProductsActiveF: number;
  masterDuplicateCodes: number;
  minAid2026: number;
  outlierThresholdKg: number;
}

export interface OverviewResponse {
  serverTime: string;
  windowLabel: string;
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  range: "15m" | "30m" | "1h" | "today" | "custom";
  kpis: {
    totalChecks: number;
    prevTotalChecks: number;
    uniqueEmployees: number;
    prevUniqueEmployees: number;
    uniqueProducts: number;
    prevUniqueProducts: number;
    uniqueBatches: number;
    prevUniqueBatches: number;
    avgActualWeight: number | null;
    prevAvgActualWeight: number | null;
    avgActualWeightExclOutliers: number | null;
    avgStdWeight: number | null;
    avgDeviationKg: number | null;
    prevAvgDeviationKg: number | null;
    avgDeviationPct: number | null;
    unmatchedRecords: number;
    blankEmployeeRecords: number;
    extremeWeightRecords: number;
    delayedOver1hRecords: number;
    latestWgtAid: number;
    lastAppTime: string | null;
    lastDbTime: string | null;
    lastBatteryPct: number | null;
    avgIngestionDelaySec: number | null;
  };
  series: Array<{
    bucket: string;
    label: string;
    checks: number;
    avgActual: number | null;
    avgStd: number | null;
    employees: number;
    products: number;
    unmatched: number;
    outliers: number;
  }>;
  topProducts: Array<{
    prdCode: string;
    prdName: string | null;
    checks: number;
    avgActual: number | null;
    stdWeight: number | null;
    avgDiff: number | null;
  }>;
  employeeSummary: Array<{
    empCode: string;
    checks: number;
    products: number;
    batches: number;
    avgActual: number | null;
    avgDiff: number | null;
    lastAppTime: string | null;
  }>;
  insights: InsightItem[];
  dataAsOf: string;
}

export interface LiveFeedResponse {
  serverTime: string;
  latestWgtAid: number;
  requestedAfterAid: number;
  hasMore: boolean;
  events: TransactionRow[];
  secondsSinceLastInsert: number | null;
  latestBatteryPct: number | null;
  delayedBackfillCount: number;
}

export interface EmployeeListItem {
  empCode: string;
  totalChecks: number;
  uniqueProducts: number;
  uniqueBatches: number;
  lastAppTime: string | null;
}

export interface EmployeeDetailResponse {
  serverTime: string;
  from: string;
  to: string;
  empCode: string;
  employees: EmployeeListItem[];
  summary: {
    totalChecks: number;
    uniqueProducts: number;
    uniqueBatches: number;
    checksPerSpanHour: number | null;
    checksPerActiveHour: number | null;
    avgWeight: number | null;
    avgWeightExclOutliers: number | null;
    avgStdWeight: number | null;
    avgDiffKg: number | null;
    avgDevPct: number | null;
    firstAppTime: string | null;
    lastAppTime: string | null;
    avgGapSec: number | null;
    longestGapSec: number | null;
    activeMinutesEstimate: number | null;
    sessionCount: number;
    sessionGapMinutes: number;
    outlierCount: number;
    blankBatchCount: number;
  };
  byHour: Array<{
    hour: number;
    label: string;
    checks: number;
    avgWeight: number | null;
    avgDiff: number | null;
    products: number;
  }>;
  byInterval: IntervalWindowRow[];
  productDist: Array<{
    prdCode: string;
    prdName: string | null;
    checks: number;
    avgWeight: number | null;
    stdWeight: number | null;
    avgDiff: number | null;
  }>;
  batchDist: Array<{
    batch: string;
    prdCode: string;
    prdName: string | null;
    checks: number;
    avgWeight: number | null;
    firstAppTime: string;
    lastAppTime: string;
  }>;
  recentTimeline: Array<{
    wgtAid: number;
    appTime: string;
    dbTime: string;
    prdCode: string;
    prdName: string | null;
    batch: string;
    actualWeight: number;
    stdWeight: number | null;
    gapFromPrevSec: number | null;
  }>;
}

export interface IntervalWindowRow {
  windowIndex: number;
  windowStart: string;
  windowEnd: string;
  label: string;
  checks: number;
  prevChecks: number | null;
  deltaChecks: number | null;
  totalWeightKg?: number;
  underweightCount?: number;
  overweightCount?: number;
  withinRangeCount?: number;
  underweightImpactKg?: number;
  overweightImpactKg?: number;
  avgWeight: number | null;
  minWeight: number | null;
  maxWeight: number | null;
  avgStdWeight: number | null;
  avgDiffKg: number | null;
  avgDevPct: number | null;
  uniqueProducts: number;
  uniqueBatches: number;
  uniqueEmployees: number;
  avgGapSec: number | null;
  longestGapSec: number | null;
  activeMinutesEstimate: number | null;
  outlierCount: number;
}

export interface IntervalsResponse {
  serverTime: string;
  date: string;
  intervalMinutes: number;
  anchorStart: string;
  anchorEnd: string;
  sessionGapMinutes: number;
  tolerancePercent?: number;
  filters: {
    empCode: string | null;
    prdCode: string | null;
    batch: string | null;
  };
  totals: {
    checks: number;
    prevPeriodChecks?: number | null;
    totalWeightKg?: number;
    underweightCount?: number;
    overweightCount?: number;
    withinRangeCount?: number;
    underweightImpactKg?: number;
    overweightImpactKg?: number;
    uniqueEmployees: number;
    uniqueProducts: number;
    uniqueBatches: number;
    avgWeight: number | null;
    avgDiffKg: number | null;
    avgGapSec: number | null;
    longestGapSec: number | null;
    activeMinutesEstimate: number | null;
    topEmployee?: { empCode: string; checks: number } | null;
    topProduct?: { prdCode: string; prdName: string | null; checks: number } | null;
  };
  windows: IntervalWindowRow[];
  insights: InsightItem[];
}

export interface ProductAnalyticsRow {
  prdCode: string;
  prdName: string | null;
  prdAsgnCode: string | null;
  locInfo: string | null;
  stdWeight: number | null;
  totalChecks: number;
  avgActual: number | null;
  avgActualExclOutliers: number | null;
  minWeight: number | null;
  maxWeight: number | null;
  stdDevWeight: number | null;
  avgDiffKg: number | null;
  avgDevPct: number | null;
  uniqueEmployees: number;
  uniqueBatches: number;
  outlierCount: number;
  matched: boolean;
  ambiguousMaster: boolean;
  lastAppTime: string | null;
}

export interface ProductsResponse {
  serverTime: string;
  from: string;
  to: string;
  selectedPrdCode: string | null;
  products: ProductAnalyticsRow[];
  dailyTrend: Array<{
    day: string;
    checks: number;
    avgActual: number | null;
    avgActualExclOutliers: number | null;
    stdWeight: number | null;
    avgDiffKg: number | null;
    minWeight: number | null;
    maxWeight: number | null;
    outliers: number;
  }>;
  masterCount: number;
  duplicateMasterCount: number;
}

export interface QualityResponse {
  serverTime: string;
  from: string;
  to: string;
  tolerancePct: number | null;
  toleranceSource: "none" | "user_supplied";
  outlierThresholdKg: number;
  excludeOutliers: boolean;
  summary: {
    totalEvaluated: number;
    unmatchedNoStd: number;
    avgDiffKg: number | null;
    avgDevPct: number | null;
    maxPosDiffKg: number | null;
    maxNegDiffKg: number | null;
    maxPosDevPct: number | null;
    maxNegDevPct: number | null;
    underweightCount: number;
    overweightCount: number;
    exactMatchCount: number;
    withinToleranceCount: number | null;
    outsideToleranceCount: number | null;
    outlierCount: number;
  };
  deviationHistogram: Array<{
    bucket: string;
    count: number;
    minPct: number;
    maxPct: number;
  }>;
  byProduct: Array<{
    prdCode: string;
    prdName: string | null;
    stdWeight: number | null;
    checks: number;
    avgActual: number | null;
    avgDiffKg: number | null;
    avgDevPct: number | null;
    maxPosDevPct: number | null;
    maxNegDevPct: number | null;
    stdDevKg: number | null;
    underCount: number;
    overCount: number;
    outlierCount: number;
  }>;
  byEmployee: Array<{
    empCode: string;
    checks: number;
    avgDiffKg: number | null;
    avgDevPct: number | null;
    underCount: number;
    overCount: number;
    outlierCount: number;
  }>;
  byBatch: Array<{
    batch: string;
    prdCode: string;
    prdName: string | null;
    stdWeight: number | null;
    checks: number;
    avgDiffKg: number | null;
    avgDevPct: number | null;
    stdDevKg: number | null;
    outlierCount: number;
  }>;
}

export interface BatchRow {
  batch: string;
  prdCode: string;
  prdName: string | null;
  stdWeight: number | null;
  totalChecks: number;
  avgWeight: number | null;
  minWeight: number | null;
  maxWeight: number | null;
  stdDevWeight: number | null;
  avgDiffKg: number | null;
  firstAppTime: string;
  lastAppTime: string;
  employeeCount: number;
  employees: string;
  outlierCount: number;
}

export interface BatchesResponse {
  serverTime: string;
  from: string;
  to: string;
  total: number;
  page: number;
  pageSize: number;
  batches: BatchRow[];
}

export interface TransactionsResponse {
  serverTime: string;
  from: string;
  to: string;
  total: number;
  page: number;
  pageSize: number;
  rows: TransactionRow[];
  scanNote: string;
}

export interface MachineStatusResponse {
  serverTime: string;
  statusLabel: "Recent data received" | "Delayed data" | "No recent data";
  statusNote: string;
  lastDbInsertTime: string | null;
  lastAppEventTime: string | null;
  secondsSinceLastInsert: number | null;
  secondsSinceLastEvent: number | null;
  latestWgtAid: number;
  latestBatteryPct: number | null;
  batteryMin24h: number | null;
  batteryMax24h: number | null;
  batteryAvg24h: number | null;
  avgIngestionDelaySec24h: number | null;
  medianIngestionDelaySec24h: number | null;
  maxIngestionDelaySec24h: number | null;
  insertedLast15m: number;
  insertedLast1h: number;
  insertedTodayTotal: number;
  insertedTodayFromTodayEvents: number;
  insertedTodayFromPriorDays: number;
  batteryHistory: Array<{
    bucket: string;
    label: string;
    avgBattery: number | null;
    minBattery: number | null;
    maxBattery: number | null;
    records: number;
    avgDelaySec: number | null;
  }>;
  recentUploads: Array<{
    dbTime: string;
    records: number;
    minAppTime: string;
    maxAppTime: string;
    batteryPct: number | null;
    avgDelaySec: number;
  }>;
}

export interface DataQualityResponse {
  serverTime: string;
  from: string;
  to: string;
  outlierThresholdKg: number;
  summary: {
    totalRows: number;
    distinctWgtAid: number;
    duplicateWgtAidCount: number;
    unmatchedProductRows: number;
    unmatchedProductCodes: number;
    ambiguousMasterCodes: number;
    blankEmployeeRows: number;
    blankBatchRows: number;
    extremeWeightRows: number;
    nonPositiveWeightRows: number;
    nullWeightRows: number;
    nullBatteryRows: number;
    negativeDelayRows: number;
    delayedOver1hRows: number;
    delayedOver1dRows: number;
    suspectedDuplicateEventGroups: number;
    suspectedDuplicateEventExcessRows: number;
    minAid2026: number;
    maxAid: number;
  };
  unmatchedProducts: Array<{
    prdCode: string;
    rows: number;
    firstAppTime: string;
    lastAppTime: string;
  }>;
  ambiguousMasters: Array<{
    prdCode: number;
    count: number;
    details: string;
  }>;
  extremeWeightSamples: TransactionRow[];
  duplicateEventSamples: Array<{
    empCode: string;
    prdCode: string;
    prdName: string | null;
    batch: string;
    actualWeight: number;
    appTime: string;
    copies: number;
    distinctUploadTimes: number;
    minAid: number;
    maxAid: number;
  }>;
  monthlyBaseline: Array<{
    yr: number;
    mo: number;
    rows: number;
    employees: number;
    products: number;
    batches: number;
    unmatched: number;
    minAid: number;
    maxAid: number;
  }>;
  indexRecommendations: Array<{
    table: string;
    status: string;
    recommendation: string;
  }>;
}
