import {
  empLabel,
  fmtDateOnly,
  fmtDeltaPct,
  fmtInt,
  fmtKg,
  fmtKgBare,
  fmtPct,
} from "@/lib/format";
import type { CoreKpiBlock } from "@/lib/kpi-engine";

export type ReportSeverity = "healthy" | "watch" | "attention" | "critical";
export type ReportTone = "neutral" | "success" | "warning" | "danger" | "accent";

export interface ReportMetric {
  label: string;
  value: string;
  sub?: string;
  tone?: ReportTone;
}

export interface ReportDistributionSegment {
  label: string;
  count: number;
  pct: number;
  tone: "success" | "danger" | "warning";
}

export interface ReportFinding {
  category: string;
  headline: string;
  detail: string;
  tone?: ReportTone;
  href?: string;
}

export interface ReportAction {
  priority: "high" | "medium" | "low";
  text: string;
  metric?: string;
  href?: string;
}

export interface ReportData {
  mode: "single_product" | "overall";
  scopeLabel: string;
  status: {
    level: ReportSeverity;
    label: string;
    summary: string;
  };
  metrics: ReportMetric[];
  distribution?: {
    title: string;
    totalLabel: string;
    segments: ReportDistributionSegment[];
    note?: string;
  };
  findings: ReportFinding[];
  actions: ReportAction[];
  dataNotes: string[];
  plainText: string;
}

export interface OverviewTrendRow {
  bucket: string;
  label: string;
  totalWeighings: number;
  totalWeightKg: number;
  underweightCount: number;
  overweightCount: number;
  withinRangeCount: number;
  avgVariationPct: number | null;
  underweightImpactKg: number;
  overweightImpactKg: number;
}

export interface OverviewProductRow {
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
}

export interface OverviewEmployeeRow {
  EmpCode: string;
  TotalWeighings: number;
  DistinctPrds: number;
  TotalWtKg: number;
  AvgVarPct: number | null;
  UnderCnt: number;
  OverCnt: number;
  WithinCnt: number;
}

export interface ProductReportRow {
  PrdCode: string;
  PrdName: string | null;
  LocInfo: string | null;
  TargetWt: number | null;
  TotalWeighings: number;
  ValidMapped: number;
  TotalWtKg: number;
  AvgWt: number | null;
  AvgVarPct: number | null;
  UnderCnt: number;
  OverCnt: number;
  WithinCnt: number;
  UnderDeficitKg: number;
  OverExcessKg: number;
  withinRangePct: number | null;
}

function classifyHealth(withinPct: number | null): {
  level: ReportSeverity;
  label: string;
} {
  if (withinPct === null || !Number.isFinite(withinPct)) {
    return { level: "watch", label: "Insufficient Data" };
  }
  if (withinPct >= 85) return { level: "healthy", label: "On Track" };
  if (withinPct >= 70) return { level: "watch", label: "Watch" };
  if (withinPct >= 50) return { level: "attention", label: "Needs Attention" };
  return { level: "critical", label: "Critical" };
}

function fmtSignedKg(v: number): string {
  if (Math.abs(v) < 0.0005) return "0.000 kg";
  return `${v > 0 ? "+" : "-"}${fmtKgBare(Math.abs(v))} kg`;
}

function fmtSignedPctVal(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(v).toFixed(digits)}%`;
}

function fmtItemGap(kg: number, signed = true): string {
  if (!Number.isFinite(kg)) return "—";
  const absKg = Math.abs(kg);
  const sign = signed ? (kg > 0 ? "+" : kg < 0 ? "-" : "") : "";
  if (absKg === 0) return "0 g";
  if (absKg < 1) {
    const grams = absKg * 1000;
    const formatted = grams < 10 ? grams.toFixed(1) : Math.round(grams).toString();
    return `${sign}${formatted} g`;
  }
  return `${sign}${fmtKgBare(absKg)} kg`;
}

function fmtBucket(bucket: string, fallbackLabel: string): string {
  if (bucket.length > 10) {
    return bucket.slice(11, 16);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(bucket)) {
    return fmtDateOnly(bucket).replace(/\s+\d{4}$/, "");
  }
  return fallbackLabel;
}

function pctOf(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return (part / total) * 100;
}

function buildPlainText(report: Omit<ReportData, "plainText">, title: string, periodLabel: string, tolerancePercent: number): string {
  const lines: string[] = [
    `${title} — ${periodLabel} (±${tolerancePercent.toFixed(1)}%)`,
    `Scope: ${report.scopeLabel}`,
    `Status: ${report.status.label} — ${report.status.summary}`,
    "",
    "KEY METRICS",
    ...report.metrics.map((m) => `- ${m.label}: ${m.value}${m.sub ? ` (${m.sub})` : ""}`),
  ];

  if (report.distribution) {
    lines.push("", `WEIGHT DISTRIBUTION (${report.distribution.totalLabel})`);
    for (const seg of report.distribution.segments) {
      lines.push(`- ${seg.label}: ${fmtInt(seg.count)} (${seg.pct.toFixed(1)}%)`);
    }
  }

  if (report.findings.length > 0) {
    lines.push("", "KEY FINDINGS");
    for (const f of report.findings) {
      lines.push(`- [${f.category}] ${f.headline} ${f.detail}`);
    }
  }

  if (report.actions.length > 0) {
    lines.push("", "RECOMMENDED ACTIONS");
    report.actions.forEach((a, idx) => {
      lines.push(`${idx + 1}. [${a.priority.toUpperCase()}] ${a.text}${a.metric ? ` (${a.metric})` : ""}`);
    });
  }

  if (report.dataNotes.length > 0) {
    lines.push("", "DATA NOTES");
    for (const n of report.dataNotes) {
      lines.push(`- ${n}`);
    }
  }

  return lines.join("\n");
}

function pickDriftBalance(
  underCnt: number,
  overCnt: number,
  valid: number,
  underKg: number,
  overKg: number
): { headline: string; tone: ReportTone; side: "over" | "under" | "balanced" | "none" } {
  const outsideCnt = underCnt + overCnt;
  if (outsideCnt === 0 || valid === 0) {
    return { headline: "All readings stayed within tolerance.", tone: "success", side: "none" };
  }
  const underPct = pctOf(underCnt, valid);
  const overPct = pctOf(overCnt, valid);
  const diffPp = overPct - underPct;
  const netKg = overKg - underKg;

  if (Math.abs(diffPp) < 5) {
    return {
      headline: `Drift is split between overweight (${fmtPct(overPct)}) and underweight (${fmtPct(underPct)}).`,
      tone: "warning",
      side: "balanced",
    };
  }
  if (diffPp > 0) {
    return {
      headline: `Overweight dominates (${fmtPct(overPct)} over vs ${fmtPct(underPct)} under), creating ${fmtSignedKg(netKg)} net excess.`,
      tone: "warning",
      side: "over",
    };
  }
  return {
    headline: `Underweight dominates (${fmtPct(underPct)} under vs ${fmtPct(overPct)} over), creating ${fmtSignedKg(netKg)} net shortfall.`,
    tone: "danger",
    side: "under",
  };
}

export function buildOverviewReport(args: {
  current: CoreKpiBlock;
  comparison: CoreKpiBlock | null;
  trend: OverviewTrendRow[];
  topProducts: OverviewProductRow[];
  topEmployees: OverviewEmployeeRow[];
  periodLabel: string;
  isSingleDay: boolean;
  tolerancePercent: number;
  compareActive: boolean;
  excludeOutliers: boolean;
  selectedPrdCode: string;
  filterSummaryParts?: string[];
}): ReportData | null {
  const {
    current: c,
    comparison: p,
    trend,
    topProducts,
    topEmployees,
    periodLabel,
    isSingleDay,
    tolerancePercent,
    compareActive,
    excludeOutliers,
    selectedPrdCode,
    filterSummaryParts = [],
  } = args;

  if (c.totalWeighings === 0) return null;

  const valid = c.validMappedWeighings;
  const withinPct = c.withinRangePct;
  const underPct = c.underweightPct ?? 0;
  const overPct = c.overweightPct ?? 0;
  const outsideCnt = c.underweightCount + c.overweightCount;
  const outsidePct = valid > 0 ? pctOf(outsideCnt, valid) : 0;
  const netKg = c.overweightImpactKg - c.underweightImpactKg;
  const combinedKg = c.overweightImpactKg + c.underweightImpactKg;
  const impactSharePct = pctOf(combinedKg, c.totalWeightKg);

  const isSingleProduct =
    (selectedPrdCode && selectedPrdCode !== "ALL") || c.distinctProducts === 1;
  const primaryProduct = isSingleProduct ? topProducts[0] ?? null : null;
  const productLabel = primaryProduct
    ? `${primaryProduct.PrdCode}${primaryProduct.PrdName ? ` — ${primaryProduct.PrdName}` : ""}`
    : selectedPrdCode !== "ALL"
      ? selectedPrdCode
      : "Selected Product";

  const health = classifyHealth(withinPct);
  const windowWord = isSingleDay ? "day" : "period";
  const filterSuffix = filterSummaryParts.length > 0 ? ` · ${filterSummaryParts.join(" · ")}` : "";
  const scopeLabel = isSingleProduct
    ? `Single Product · ${productLabel}${filterSuffix}`
    : `Overall Products · ${fmtInt(c.distinctProducts)} SKUs${filterSuffix}`;

  const statusSummary =
    valid === 0
      ? `${fmtInt(c.totalWeighings)} weighings recorded, but none matched a valid product target weight.`
      : isSingleProduct
        ? `${fmtPct(withinPct)} of ${fmtInt(valid)} valid checks stayed within ±${tolerancePercent.toFixed(1)}%${outsideCnt > 0 ? ` (${fmtPct(outsidePct)} drifted outside spec).` : " — zero drift recorded."}`
        : `${fmtPct(withinPct)} of ${fmtInt(valid)} valid checks across ${fmtInt(c.distinctProducts)} products stayed within ±${tolerancePercent.toFixed(1)}%${outsideCnt > 0 ? ` (${fmtPct(outsidePct)} outside spec).` : "."}`;

  // Key metrics strip (5 concise metrics tailored to single-product vs overall)
  const metrics: ReportMetric[] = isSingleProduct
    ? [
        {
          label: "In-Tolerance Rate",
          value: fmtPct(withinPct),
          sub: `${fmtInt(c.withinRangeCount)} of ${fmtInt(valid)} checks`,
          tone: health.level === "healthy" ? "success" : health.level === "critical" ? "danger" : "warning",
        },
        {
          label: "Target vs Actual",
          value:
            primaryProduct?.AvgWt !== null && primaryProduct?.AvgWt !== undefined
              ? fmtKg(primaryProduct.AvgWt)
              : fmtKg(c.avgWeightKg),
          sub:
            primaryProduct?.TargetWt && primaryProduct.TargetWt > 0
              ? `Target ${fmtKg(primaryProduct.TargetWt)} (${fmtItemGap((primaryProduct.AvgWt ?? c.avgWeightKg ?? 0) - primaryProduct.TargetWt)})`
              : `Avg variance ${fmtSignedPctVal(c.avgVariationPct)}`,
          tone:
            primaryProduct?.TargetWt && primaryProduct.AvgWt
              ? Math.abs(((primaryProduct.AvgWt - primaryProduct.TargetWt) / primaryProduct.TargetWt) * 100) <= tolerancePercent
                ? "success"
                : primaryProduct.AvgWt > primaryProduct.TargetWt
                  ? "warning"
                  : "danger"
              : "neutral",
        },
        {
          label: "Net Weight Impact",
          value: fmtSignedKg(netKg),
          sub: `Over ${fmtKgBare(c.overweightImpactKg)} − Under ${fmtKgBare(c.underweightImpactKg)} kg`,
          tone: Math.abs(netKg) < 0.05 ? "neutral" : netKg > 0 ? "warning" : "danger",
        },
        {
          label: "Total Drift (Abs.)",
          value: fmtKg(combinedKg),
          sub: `${impactSharePct.toFixed(1)}% of ${fmtKgBare(c.totalWeightKg)} kg`,
          tone: combinedKg > 0 ? "warning" : "success",
        },
        {
          label: "Batch & Crew",
          value: c.avgWeightByBatchKg !== null ? fmtKg(c.avgWeightByBatchKg) : "—",
          sub: `${fmtInt(c.validBatches)} batches · ${fmtInt(c.totalEmployees)} ops`,
          tone: "neutral",
        },
      ]
    : [
        {
          label: "In-Tolerance Rate",
          value: fmtPct(withinPct),
          sub: `${fmtInt(c.withinRangeCount)} of ${fmtInt(valid)} valid`,
          tone: health.level === "healthy" ? "success" : health.level === "critical" ? "danger" : "warning",
        },
        {
          label: "Active Scope",
          value: fmtInt(c.totalWeighings),
          sub: `${fmtInt(c.distinctProducts)} SKUs · ${fmtInt(c.totalEmployees)} ops`,
          tone: "accent",
        },
        {
          label: "Avg Variance",
          value: fmtSignedPctVal(c.avgVariationPct),
          sub:
            c.avgWeightByBatchKg !== null
              ? `Batch avg ${fmtKg(c.avgWeightByBatchKg)}`
              : `${fmtInt(c.validBatches)} active batches`,
          tone:
            c.avgVariationPct === null
              ? "neutral"
              : Math.abs(c.avgVariationPct) <= tolerancePercent
                ? "success"
                : c.avgVariationPct > 0
                  ? "warning"
                  : "danger",
        },
        {
          label: "Net Weight Impact",
          value: fmtSignedKg(netKg),
          sub: `Over ${fmtKgBare(c.overweightImpactKg)} − Under ${fmtKgBare(c.underweightImpactKg)} kg`,
          tone: Math.abs(netKg) < 0.05 ? "neutral" : netKg > 0 ? "warning" : "danger",
        },
        {
          label: "Total Drift (Abs.)",
          value: fmtKg(combinedKg),
          sub: `${impactSharePct.toFixed(1)}% of ${fmtInt(c.totalWeightKg)} kg`,
          tone: combinedKg > 0 ? "warning" : "success",
        },
      ];

  const distribution =
    valid > 0
      ? {
          title: "Weight Tolerance Breakdown",
          totalLabel: `${fmtInt(valid)} valid checks`,
          segments: [
            { label: "Within Range", count: c.withinRangeCount, pct: pctOf(c.withinRangeCount, valid), tone: "success" as const },
            { label: "Underweight", count: c.underweightCount, pct: underPct, tone: "danger" as const },
            { label: "Overweight", count: c.overweightCount, pct: overPct, tone: "warning" as const },
          ],
          note: `${fmtInt(outsideCnt)} outside ±${tolerancePercent.toFixed(1)}% (${fmtPct(outsidePct)})`,
        }
      : undefined;

  const findings: ReportFinding[] = [];
  const actions: ReportAction[] = [];
  const dataNotes: string[] = [];

  // 1. Drift & Weight Impact Balance
  const balance = pickDriftBalance(
    c.underweightCount,
    c.overweightCount,
    valid,
    c.underweightImpactKg,
    c.overweightImpactKg
  );
  const avgShortPerUnder = c.underweightCount > 0 ? c.underweightImpactKg / c.underweightCount : 0;
  const avgExcessPerOver = c.overweightCount > 0 ? c.overweightImpactKg / c.overweightCount : 0;
  const impactParts: string[] = [];
  if (c.overweightCount > 0) {
    impactParts.push(
      `Overweight: ${fmtInt(c.overweightCount)} items, +${fmtKgBare(c.overweightImpactKg)} kg extra (avg ${fmtItemGap(avgExcessPerOver)}/item).`
    );
  }
  if (c.underweightCount > 0) {
    impactParts.push(
      `Underweight: ${fmtInt(c.underweightCount)} items, -${fmtKgBare(c.underweightImpactKg)} kg short (avg ${fmtItemGap(-avgShortPerUnder)}/item).`
    );
  }
  if (combinedKg > 0) {
    impactParts.push(
      `Combined absolute drift is ${fmtKgBare(combinedKg)} kg (${impactSharePct.toFixed(1)}% of valid weighed mass).`
    );
  }

  findings.push({
    category: "Weight Balance",
    headline: balance.headline,
    detail: impactParts.join(" ") || "No out-of-tolerance weight impact recorded.",
    tone: balance.tone,
    href: "/variance",
  });

  // 2. Single-product Target Check vs Overall SKU Drivers
  if (isSingleProduct) {
    if (primaryProduct?.TargetWt && primaryProduct.TargetWt > 0 && primaryProduct.AvgWt !== null) {
      const gapKg = primaryProduct.AvgWt - primaryProduct.TargetWt;
      const gapPct = (gapKg / primaryProduct.TargetWt) * 100;
      const withinBand = Math.abs(gapPct) <= tolerancePercent;
      findings.push({
        category: "Target Check",
        headline: withinBand
          ? `Mean weight (${fmtKg(primaryProduct.AvgWt)}) sits inside the ±${tolerancePercent.toFixed(1)}% band.`
          : `Mean weight (${fmtKg(primaryProduct.AvgWt)}) sits ${fmtItemGap(gapKg)} (${fmtSignedPctVal(gapPct)}) ${gapKg > 0 ? "above" : "below"} target.`,
        detail: `Target weight is ${fmtKg(primaryProduct.TargetWt)}. Allowed band is ${fmtKg(primaryProduct.TargetWt * (1 - tolerancePercent / 100))} to ${fmtKg(primaryProduct.TargetWt * (1 + tolerancePercent / 100))}.`,
        tone: withinBand ? "success" : gapKg > 0 ? "warning" : "danger",
        href: "/products",
      });

      if (!withinBand) {
        actions.push({
          priority: Math.abs(gapPct) >= tolerancePercent * 2 ? "high" : "medium",
          text:
            gapKg > 0
              ? `Trim fill target / recalibrate dispenser for ${primaryProduct.PrdCode} (${fmtItemGap(gapKg)} high per item) to curb giveaway.`
              : `Increase fill check / inspect dosing for ${primaryProduct.PrdCode} (${fmtItemGap(gapKg)} short per item) to prevent under-fill risk.`,
          metric: `${fmtSignedPctVal(gapPct)} avg`,
          href: "/products/table",
        });
      }
    }
  } else if (topProducts.length > 0) {
    const withMetrics = topProducts.map((pr) => {
      const prValid = pr.UnderCnt + pr.OverCnt + pr.WithinCnt;
      const prWithinPct = prValid > 0 ? pctOf(pr.WithinCnt, prValid) : null;
      const impactKg = (pr.UnderDeficitKg ?? 0) + (pr.OverExcessKg ?? 0);
      return { ...pr, prValid, prWithinPct, impactKg };
    });

    const highestImpact = [...withMetrics].sort((a, b) => b.impactKg - a.impactKg)[0];
    const top3Impact = [...withMetrics]
      .sort((a, b) => b.impactKg - a.impactKg)
      .slice(0, 3)
      .reduce((acc, pr) => acc + pr.impactKg, 0);
    const concentrationPct = combinedKg > 0 ? pctOf(top3Impact, combinedKg) : 0;
    const poolNote = c.distinctProducts > topProducts.length ? ` (among top ${topProducts.length} volume SKUs)` : "";

    if (highestImpact && highestImpact.impactKg > 0) {
      const dominantSide =
        highestImpact.OverExcessKg >= highestImpact.UnderDeficitKg
          ? `${fmtKgBare(highestImpact.OverExcessKg)} kg excess`
          : `${fmtKgBare(highestImpact.UnderDeficitKg)} kg shortfall`;
      findings.push({
        category: "Product Driver",
        headline: `${highestImpact.PrdCode}${highestImpact.PrdName ? ` (${highestImpact.PrdName})` : ""} drives ${fmtKgBare(highestImpact.impactKg)} kg of weight drift.`,
        detail: `Led by ${dominantSide} across ${fmtInt(highestImpact.TotalWeighings)} readings (${fmtPct(highestImpact.prWithinPct)} on target). Top 3 products represent ${concentrationPct.toFixed(1)}% of total impact${poolNote}.`,
        tone: highestImpact.OverExcessKg >= highestImpact.UnderDeficitKg ? "warning" : "danger",
        href: "/products/table",
      });

      actions.push({
        priority: "high",
        text: `Audit SKU ${highestImpact.PrdCode}${highestImpact.PrdName ? ` (${highestImpact.PrdName})` : ""} first — highest impact driver (${dominantSide}).`,
        metric: `${fmtKgBare(highestImpact.impactKg)} kg`,
        href: "/products/table",
      });
    }

    const qualifyingSkus = withMetrics.filter((pr) => pr.prValid >= 10 && pr.prWithinPct !== null);
    const bestPool = qualifyingSkus.length > 0 ? qualifyingSkus : withMetrics.filter((pr) => pr.prWithinPct !== null);
    const bestSku = [...bestPool].sort((a, b) => (b.prWithinPct ?? 0) - (a.prWithinPct ?? 0))[0];
    if (bestSku && bestSku.PrdCode !== highestImpact?.PrdCode) {
      findings.push({
        category: "Best SKU",
        headline: `${bestSku.PrdCode}${bestSku.PrdName ? ` (${bestSku.PrdName})` : ""} leads accuracy at ${fmtPct(bestSku.prWithinPct)} within range.`,
        detail: `${fmtInt(bestSku.TotalWeighings)} checks with avg variance of ${fmtSignedPctVal(bestSku.AvgVarPct)}${qualifyingSkus.length === 0 ? " (low sample)" : ""}${poolNote}.`,
        tone: "success",
        href: "/products",
      });
    }
  }

  // 3. Time Window / Peak & Worst Drift Bucket
  if (trend.length > 0) {
    const peak = [...trend].sort((a, b) => b.totalWeighings - a.totalWeighings)[0];
    const peakValid = peak.withinRangeCount + peak.underweightCount + peak.overweightCount;
    const peakWithinPct = peakValid > 0 ? pctOf(peak.withinRangeCount, peakValid) : null;
    const bucketType = isSingleDay ? "hour" : "day";
    const peakLabel = fmtBucket(peak.bucket, peak.label);

    const driftCandidates = trend.filter((t) => t.totalWeighings >= 10 && t.avgVariationPct !== null);
    const worstDrift =
      (driftCandidates.length > 0 ? driftCandidates : trend.filter((t) => t.avgVariationPct !== null))
        .sort((a, b) => Math.abs(b.avgVariationPct ?? 0) - Math.abs(a.avgVariationPct ?? 0))[0] ?? null;

    const worstLabel = worstDrift ? fmtBucket(worstDrift.bucket, worstDrift.label) : null;
    const worstValid = worstDrift
      ? worstDrift.withinRangeCount + worstDrift.underweightCount + worstDrift.overweightCount
      : 0;
    const worstWithinPct = worstDrift && worstValid > 0 ? pctOf(worstDrift.withinRangeCount, worstValid) : null;

    const sameBucket = worstDrift && worstDrift.bucket === peak.bucket;
    findings.push({
      category: isSingleDay ? "Peak Hour" : "Peak Day",
      headline: sameBucket
        ? `Peak ${bucketType} ${peakLabel} saw both highest volume (${fmtInt(peak.totalWeighings)}) and biggest drift (${fmtSignedPctVal(peak.avgVariationPct)}).`
        : `Peak volume hit ${peakLabel} (${fmtInt(peak.totalWeighings)} readings, ${fmtPct(peakWithinPct)} in range).`,
      detail:
        !sameBucket && worstDrift && worstLabel
          ? `Highest avg drift occurred on ${bucketType} ${worstLabel}: ${fmtSignedPctVal(worstDrift.avgVariationPct)} (${fmtPct(worstWithinPct)} in range across ${fmtInt(worstDrift.totalWeighings)} readings).`
          : `Peak ${bucketType} accounts for ${pctOf(peak.totalWeighings, valid > 0 ? valid : c.totalWeighings).toFixed(1)}% of valid volume (${fmtPct(peakWithinPct)} in range).`,
      tone:
        worstDrift && Math.abs(worstDrift.avgVariationPct ?? 0) > tolerancePercent
          ? "warning"
          : "neutral",
      href: "/shifts",
    });

    if (worstDrift && worstLabel && Math.abs(worstDrift.avgVariationPct ?? 0) > tolerancePercent) {
      actions.push({
        priority: sameBucket ? "high" : "medium",
        text: `Check scale zeroing and line speed around ${bucketType} ${worstLabel}, where avg variance peaked at ${fmtSignedPctVal(worstDrift.avgVariationPct)}.`,
        metric: `${fmtInt(worstDrift.totalWeighings)} checks`,
        href: "/shifts",
      });
    }
  }

  // 4. Operator Performance
  if (topEmployees.length > 0) {
    const empWithStats = topEmployees.map((em) => {
      const emValid = em.UnderCnt + em.OverCnt + em.WithinCnt;
      const emWithinPct = emValid > 0 ? pctOf(em.WithinCnt, emValid) : null;
      const emOutside = em.UnderCnt + em.OverCnt;
      return { ...em, emValid, emWithinPct, emOutside };
    });
    const qualEmps = empWithStats.filter((e) => e.emValid >= 10 && e.emWithinPct !== null);
    const empPool = qualEmps.length > 0 ? qualEmps : empWithStats.filter((e) => e.emValid > 0);
    const empPoolNote = c.totalEmployees > topEmployees.length ? ` (among top ${topEmployees.length} operators by volume)` : "";

    if (empPool.length > 0) {
      const watchEmp = [...empPool].sort(
        (a, b) => (a.emWithinPct ?? 100) - (b.emWithinPct ?? 100) || b.emOutside - a.emOutside
      )[0];
      const bestEmp = [...empPool].sort(
        (a, b) => (b.emWithinPct ?? 0) - (a.emWithinPct ?? 0) || b.TotalWeighings - a.TotalWeighings
      )[0];

      const watchSide =
        watchEmp.OverCnt >= watchEmp.UnderCnt ? `${fmtInt(watchEmp.OverCnt)} over` : `${fmtInt(watchEmp.UnderCnt)} under`;
      const showBoth = bestEmp && bestEmp.EmpCode !== watchEmp.EmpCode;

      findings.push({
        category: "Operators",
        headline:
          watchEmp.emOutside > 0 && (watchEmp.emWithinPct ?? 100) < 85
            ? `Operator ${empLabel(watchEmp.EmpCode)} has the lowest accuracy at ${fmtPct(watchEmp.emWithinPct)} on target.`
            : `All active operators averaged ${fmtPct(watchEmp.emWithinPct)} or better on target.`,
        detail: [
          `${empLabel(watchEmp.EmpCode)}: ${fmtInt(watchEmp.TotalWeighings)} checks, ${watchSide}, avg var ${fmtSignedPctVal(watchEmp.AvgVarPct)}${qualEmps.length === 0 ? " (small sample)" : ""}.`,
          showBoth
            ? `Best consistency: ${empLabel(bestEmp.EmpCode)} (${fmtPct(bestEmp.emWithinPct)} across ${fmtInt(bestEmp.TotalWeighings)} checks)${empPoolNote}.`
            : empPoolNote.trim(),
        ]
          .filter(Boolean)
          .join(" "),
        tone: (watchEmp.emWithinPct ?? 100) < 60 ? "danger" : (watchEmp.emWithinPct ?? 100) < 85 ? "warning" : "success",
        href: "/employees",
      });

      if (watchEmp.emOutside > 0 && (watchEmp.emWithinPct ?? 100) < 75) {
        actions.push({
          priority: (watchEmp.emWithinPct ?? 100) < 50 ? "high" : "medium",
          text: `Review technique and scale setup with operator ${empLabel(watchEmp.EmpCode)} (${fmtPct(watchEmp.emWithinPct)} in range, ${fmtSignedPctVal(watchEmp.AvgVarPct)} avg variance).`,
          metric: `${fmtInt(watchEmp.emOutside)} out-of-spec`,
          href: "/employees",
        });
      }
    }
  }

  // 5. Period-over-Period Comparison
  if (compareActive && p && p.validMappedWeighings > 0 && withinPct !== null && p.withinRangePct !== null) {
    const ppDelta = withinPct - p.withinRangePct;
    const volDelta = fmtDeltaPct(c.totalWeighings, p.totalWeighings);
    const prevNet = p.overweightImpactKg - p.underweightImpactKg;
    const netDiff = netKg - prevNet;
    const trendWord =
      Math.abs(ppDelta) < 0.5 ? "held steady" : ppDelta > 0 ? "improved" : "declined";
    findings.push({
      category: "vs Previous",
      headline: `Compliance ${trendWord} (${ppDelta >= 0 ? "+" : ""}${ppDelta.toFixed(1)} pp vs previous ${windowWord}).`,
      detail: `In-range moved from ${fmtPct(p.withinRangePct)} to ${fmtPct(withinPct)}. Volume ${volDelta ? `changed ${volDelta}` : `moved from ${fmtInt(p.totalWeighings)} to ${fmtInt(c.totalWeighings)}`}; net weight impact shifted ${fmtSignedKg(netDiff)}.`,
      tone: Math.abs(ppDelta) < 0.5 ? "neutral" : ppDelta > 0 ? "success" : "danger",
    });
  }

  // Fallback positive action if everything is clean
  if (actions.length === 0) {
    actions.push({
      priority: "low",
      text: "Compliance is healthy across the current scope. Maintain standard calibration checks and monitor Live Activity for sudden drift.",
      metric: fmtPct(withinPct),
      href: "/live",
    });
  } else if (c.underweightImpactKg > 0 && c.overweightImpactKg > 0 && actions.length < 4) {
    actions.push({
      priority: "low",
      text: "Compare Morning vs Night shift breakdowns to confirm whether drift concentrates on a single shift handover.",
      href: "/shifts",
    });
  }

  // Honest data quality caveats
  if (c.unmatchedWeighings > 0) {
    dataNotes.push(`${fmtInt(c.unmatchedWeighings)} unmatched reading(s) excluded from tolerance metrics (missing product target).`);
  }
  if (c.outlierWeighings > 0) {
    dataNotes.push(
      `${fmtInt(c.outlierWeighings)} extreme weight spike(s) ${excludeOutliers ? "excluded" : "included"} per settings.`
    );
  }
  if (c.totalBatches > c.validBatches) {
    dataNotes.push(
      `${fmtInt(c.totalBatches - c.validBatches)} batch(es) had only unmapped/outlier readings and are excluded from Batch Avg.`
    );
  }
  if (!isSingleProduct && c.distinctProducts > topProducts.length && topProducts.length > 0) {
    dataNotes.push(`Product driver analysis inspects the top ${topProducts.length} SKUs by volume out of ${fmtInt(c.distinctProducts)}.`);
  }
  if (c.totalEmployees > topEmployees.length && topEmployees.length > 0) {
    dataNotes.push(`Operator analysis inspects the top ${topEmployees.length} operators by volume out of ${fmtInt(c.totalEmployees)}.`);
  }

  const base: Omit<ReportData, "plainText"> = {
    mode: isSingleProduct ? "single_product" : "overall",
    scopeLabel,
    status: {
      level: health.level,
      label: health.label,
      summary: statusSummary,
    },
    metrics,
    distribution,
    findings: findings.slice(0, 6),
    actions: actions.slice(0, 4),
    dataNotes,
  };

  return {
    ...base,
    plainText: buildPlainText(base, "Report Summary", periodLabel, tolerancePercent),
  };
}

export function buildProductsReport(args: {
  products: ProductReportRow[];
  periodLabel: string;
  tolerancePercent: number;
  selectedPrdCode?: string;
}): ReportData | null {
  const { products, periodLabel, tolerancePercent, selectedPrdCode } = args;
  if (products.length === 0) return null;

  const isSingleProduct = products.length === 1 || Boolean(selectedPrdCode && selectedPrdCode !== "ALL");
  const totalWeighings = products.reduce((a, p) => a + p.TotalWeighings, 0);
  const totalValid = products.reduce((a, p) => a + p.ValidMapped, 0);
  const totalWithin = products.reduce((a, p) => a + p.WithinCnt, 0);
  const totalUnder = products.reduce((a, p) => a + p.UnderCnt, 0);
  const totalOver = products.reduce((a, p) => a + p.OverCnt, 0);
  const totalKg = products.reduce((a, p) => a + p.TotalWtKg, 0);
  const totalDeficit = products.reduce((a, p) => a + p.UnderDeficitKg, 0);
  const totalExcess = products.reduce((a, p) => a + p.OverExcessKg, 0);
  const combinedKg = totalDeficit + totalExcess;
  const netKg = totalExcess - totalDeficit;
  const overallAccuracy = totalValid > 0 ? pctOf(totalWithin, totalValid) : null;
  const outsidePct = totalValid > 0 ? pctOf(totalUnder + totalOver, totalValid) : 0;

  const health = classifyHealth(overallAccuracy);
  const single = isSingleProduct ? products[0] : null;
  const scopeLabel = single
    ? `Single Product · ${single.PrdCode}${single.PrdName ? ` — ${single.PrdName}` : ""}`
    : `Overall Portfolio · ${fmtInt(products.length)} Active SKUs`;

  const statusSummary = single
    ? `${fmtPct(overallAccuracy)} of ${fmtInt(totalValid)} checks for ${single.PrdCode} stayed within ±${tolerancePercent.toFixed(1)}% (${fmtPct(outsidePct)} outside spec).`
    : `Portfolio accuracy is ${fmtPct(overallAccuracy)} across ${fmtInt(products.length)} products (${fmtInt(totalWeighings)} readings; ${fmtInt(totalUnder + totalOver)} outside ±${tolerancePercent.toFixed(1)}%).`;

  const metrics: ReportMetric[] = single
    ? [
        {
          label: "In-Tolerance Rate",
          value: fmtPct(overallAccuracy),
          sub: `${fmtInt(totalWithin)} of ${fmtInt(totalValid)} valid`,
          tone: health.level === "healthy" ? "success" : health.level === "critical" ? "danger" : "warning",
        },
        {
          label: "Target vs Actual",
          value: fmtKg(single.AvgWt),
          sub:
            single.TargetWt && single.TargetWt > 0
              ? `Target ${fmtKg(single.TargetWt)} (${fmtItemGap((single.AvgWt ?? 0) - single.TargetWt)})`
              : "No target mapped",
          tone:
            single.TargetWt && single.AvgWt !== null
              ? Math.abs(((single.AvgWt - single.TargetWt) / single.TargetWt) * 100) <= tolerancePercent
                ? "success"
                : single.AvgWt > single.TargetWt
                  ? "warning"
                  : "danger"
              : "neutral",
        },
        {
          label: "Avg Variance",
          value: fmtSignedPctVal(single.AvgVarPct),
          sub: `${fmtInt(totalWeighings)} weighings`,
          tone:
            single.AvgVarPct === null
              ? "neutral"
              : Math.abs(single.AvgVarPct) <= tolerancePercent
                ? "success"
                : single.AvgVarPct > 0
                  ? "warning"
                  : "danger",
        },
        {
          label: "Net Impact",
          value: fmtSignedKg(netKg),
          sub: `Over ${fmtKgBare(totalExcess)} − Under ${fmtKgBare(totalDeficit)} kg`,
          tone: Math.abs(netKg) < 0.05 ? "neutral" : netKg > 0 ? "warning" : "danger",
        },
        {
          label: "Total Drift (Abs.)",
          value: fmtKg(combinedKg),
          sub: `${pctOf(combinedKg, totalKg).toFixed(1)}% of ${fmtKgBare(totalKg)} kg`,
          tone: combinedKg > 0 ? "warning" : "success",
        },
      ]
    : [
        {
          label: "Portfolio Accuracy",
          value: fmtPct(overallAccuracy),
          sub: `${fmtInt(totalWithin)} of ${fmtInt(totalValid)} valid`,
          tone: health.level === "healthy" ? "success" : health.level === "critical" ? "danger" : "warning",
        },
        {
          label: "Active Products",
          value: fmtInt(products.length),
          sub: `${fmtInt(totalWeighings)} total weighings`,
          tone: "accent",
        },
        {
          label: "Net Weight Impact",
          value: fmtSignedKg(netKg),
          sub: `Over ${fmtKgBare(totalExcess)} − Under ${fmtKgBare(totalDeficit)} kg`,
          tone: Math.abs(netKg) < 0.05 ? "neutral" : netKg > 0 ? "warning" : "danger",
        },
        {
          label: "Total Drift (Abs.)",
          value: fmtKg(combinedKg),
          sub: `${pctOf(combinedKg, totalKg).toFixed(1)}% of ${fmtInt(totalKg)} kg`,
          tone: combinedKg > 0 ? "warning" : "success",
        },
        {
          label: "SKUs ≥ 85% Target",
          value: `${fmtInt(products.filter((p) => (p.withinRangePct ?? 0) >= 85 && p.ValidMapped > 0).length)} / ${fmtInt(products.filter((p) => p.ValidMapped > 0).length)}`,
          sub: "Healthy product share",
          tone: "success",
        },
      ];

  const distribution =
    totalValid > 0
      ? {
          title: "Portfolio Tolerance Breakdown",
          totalLabel: `${fmtInt(totalValid)} valid checks`,
          segments: [
            { label: "Within Range", count: totalWithin, pct: pctOf(totalWithin, totalValid), tone: "success" as const },
            { label: "Underweight", count: totalUnder, pct: pctOf(totalUnder, totalValid), tone: "danger" as const },
            { label: "Overweight", count: totalOver, pct: pctOf(totalOver, totalValid), tone: "warning" as const },
          ],
          note: `${fmtInt(totalUnder + totalOver)} outside ±${tolerancePercent.toFixed(1)}%`,
        }
      : undefined;

  const findings: ReportFinding[] = [];
  const actions: ReportAction[] = [];
  const dataNotes: string[] = [];

  const balance = pickDriftBalance(totalUnder, totalOver, totalValid, totalDeficit, totalExcess);
  findings.push({
    category: "Weight Balance",
    headline: balance.headline,
    detail: `Shortfall totals ${fmtKgBare(totalDeficit)} kg across ${fmtInt(totalUnder)} checks; excess giveaway totals ${fmtKgBare(totalExcess)} kg across ${fmtInt(totalOver)} checks.`,
    tone: balance.tone,
    href: "/products/table",
  });

  if (single) {
    if (single.TargetWt && single.TargetWt > 0 && single.AvgWt !== null) {
      const gapKg = single.AvgWt - single.TargetWt;
      const gapPct = (gapKg / single.TargetWt) * 100;
      const inBand = Math.abs(gapPct) <= tolerancePercent;
      findings.push({
        category: "Target Check",
        headline: inBand
          ? `Actual average (${fmtKg(single.AvgWt)}) aligns with target (${fmtKg(single.TargetWt)}).`
          : `Actual average (${fmtKg(single.AvgWt)}) runs ${fmtItemGap(gapKg)} (${fmtSignedPctVal(gapPct)}) off target.`,
        detail: `Allowed tolerance band: ${fmtKg(single.TargetWt * (1 - tolerancePercent / 100))} to ${fmtKg(single.TargetWt * (1 + tolerancePercent / 100))}.${single.LocInfo ? ` Line/location: ${single.LocInfo}.` : ""}`,
        tone: inBand ? "success" : gapKg > 0 ? "warning" : "danger",
      });
      actions.push({
        priority: inBand ? "low" : "high",
        text: inBand
          ? `Keep monitoring ${single.PrdCode} for shift-level drift.`
          : gapKg > 0
            ? `Adjust filling target downward by ~${fmtItemGap(Math.abs(gapKg), false)} for ${single.PrdCode} to recover giveaway.`
            : `Increase fill calibration by ~${fmtItemGap(Math.abs(gapKg), false)} for ${single.PrdCode} to close shortfall.`,
        metric: fmtSignedPctVal(gapPct),
        href: "/products/table",
      });
    }
  } else {
    const byImpact = [...products]
      .map((p) => ({ ...p, impactKg: p.UnderDeficitKg + p.OverExcessKg }))
      .sort((a, b) => b.impactKg - a.impactKg);
    const top3Impact = byImpact.slice(0, 3).reduce((a, p) => a + p.impactKg, 0);
    const top3Share = combinedKg > 0 ? pctOf(top3Impact, combinedKg) : 0;

    const worstDef = [...products].sort((a, b) => b.UnderDeficitKg - a.UnderDeficitKg)[0];
    const worstExc = [...products].sort((a, b) => b.OverExcessKg - a.OverExcessKg)[0];
    const qualPool = products.filter((p) => p.ValidMapped >= 5 && p.withinRangePct !== null);
    const bestSku =
      [...(qualPool.length > 0 ? qualPool : products.filter((p) => p.withinRangePct !== null))].sort(
        (a, b) => (b.withinRangePct ?? 0) - (a.withinRangePct ?? 0)
      )[0] ?? null;
    const riskSku = byImpact[0];

    if (riskSku && riskSku.impactKg > 0) {
      findings.push({
        category: "Impact Focus",
        headline: `Top 3 SKUs generate ${top3Share.toFixed(1)}% of all weight drift (${fmtKgBare(top3Impact)} of ${fmtKgBare(combinedKg)} kg).`,
        detail: `Biggest combined impact: ${riskSku.PrdCode}${riskSku.PrdName ? ` (${riskSku.PrdName})` : ""} at ${fmtKgBare(riskSku.impactKg)} kg (${fmtPct(riskSku.withinRangePct)} in range).`,
        tone: "warning",
        href: "/products/table",
      });
    }

    if (worstDef && worstDef.UnderDeficitKg > 0) {
      actions.push({
        priority: "high",
        text: `Fix shortfall on ${worstDef.PrdCode}${worstDef.PrdName ? ` (${worstDef.PrdName})` : ""} — ${fmtKgBare(worstDef.UnderDeficitKg)} kg missing across ${fmtInt(worstDef.UnderCnt)} checks.`,
        metric: `-${fmtKgBare(worstDef.UnderDeficitKg)} kg`,
        href: "/products/table",
      });
    }
    if (worstExc && worstExc.OverExcessKg > 0) {
      actions.push({
        priority: worstExc.OverExcessKg >= (worstDef?.UnderDeficitKg ?? 0) ? "high" : "medium",
        text: `Reduce giveaway on ${worstExc.PrdCode}${worstExc.PrdName ? ` (${worstExc.PrdName})` : ""} — ${fmtKgBare(worstExc.OverExcessKg)} kg extra across ${fmtInt(worstExc.OverCnt)} checks.`,
        metric: `+${fmtKgBare(worstExc.OverExcessKg)} kg`,
        href: "/products/table",
      });
    }
    if (bestSku) {
      findings.push({
        category: "Benchmark",
        headline: `${bestSku.PrdCode}${bestSku.PrdName ? ` (${bestSku.PrdName})` : ""} is the top-performing SKU at ${fmtPct(bestSku.withinRangePct)}.`,
        detail: `${fmtInt(bestSku.TotalWeighings)} readings with avg variance of ${fmtSignedPctVal(bestSku.AvgVarPct)} — use as the calibration benchmark.`,
        tone: "success",
      });
    }
    const lowSpecCount = products.filter((p) => p.ValidMapped >= 5 && (p.withinRangePct ?? 100) < 50).length;
    if (lowSpecCount > 0) {
      findings.push({
        category: "Risk Count",
        headline: `${fmtInt(lowSpecCount)} SKU(s) are below 50% tolerance compliance.`,
        detail: `Filtered to products with at least 5 valid readings. Prioritize these SKUs in the Product Comparison Table.`,
        tone: "danger",
        href: "/products/table",
      });
    }
  }

  if (actions.length === 0) {
    actions.push({
      priority: "low",
      text: "No critical SKU drift detected. Continue routine target weight verification.",
      metric: fmtPct(overallAccuracy),
    });
  }

  const unmappedCount = totalWeighings - totalValid;
  if (unmappedCount > 0) {
    dataNotes.push(`${fmtInt(unmappedCount)} reading(s) excluded from accuracy metrics (unmapped target weight or extreme outlier).`);
  }

  const base: Omit<ReportData, "plainText"> = {
    mode: isSingleProduct ? "single_product" : "overall",
    scopeLabel,
    status: {
      level: health.level,
      label: health.label,
      summary: statusSummary,
    },
    metrics,
    distribution,
    findings: findings.slice(0, 6),
    actions: actions.slice(0, 4),
    dataNotes,
  };

  return {
    ...base,
    plainText: buildPlainText(base, "Product Summary", periodLabel, tolerancePercent),
  };
}
