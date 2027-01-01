"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  Gauge,
  Package,
  RefreshCw,
  Scale,
  TrendingDown,
  TrendingUp,
  Activity,
} from "lucide-react";
import {
  Button,
  ErrorBanner,
  PageHeader,
  Panel,
} from "@/components/ui/primitives";
import { KPIStatCard } from "@/components/ui/KPIStatCard";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { CollapsibleChartCard, chartTooltipStyle } from "@/components/ui/ChartFrame";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { buildOverviewReport } from "@/lib/report-builder";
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

interface OverviewV2Response {
  serverTime: string;
  current: CoreKpiBlock;
  comparison: CoreKpiBlock | null;
  trend: Array<{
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
  }>;
  topProducts: Array<{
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
  }>;
  topEmployees: Array<{
    EmpCode: string;
    TotalWeighings: number;
    DistinctPrds: number;
    TotalWtKg: number;
    AvgVarPct: number | null;
    UnderCnt: number;
    OverCnt: number;
    WithinCnt: number;
  }>;
  latest: {
    WgtAid: number;
    AppTime: string;
    DbTime: string;
    SecSinceInsert: number | null;
    BtryPer: number | null;
  } | null;
}

function getDeltaDirection(
  curr: number,
  prev: number | null | undefined
): "up" | "down" | "flat" | undefined {
  if (prev === null || prev === undefined || prev === 0 || !Number.isFinite(prev)) return undefined;
  if (curr > prev) return "up";
  if (curr < prev) return "down";
  return "flat";
}

function formatPeriodLabel(startIso: string, endIso: string): string {
  if (startIso === endIso) return fmtDateOnly(startIso);
  const s = fmtDateOnly(startIso);
  const e = fmtDateOnly(endIso);
  if (startIso.slice(0, 4) === endIso.slice(0, 4)) {
    return `${s.replace(/\s+\d{4}$/, "")} – ${e}`;
  }
  return `${s} – ${e}`;
}

export default function OverviewPage() {
  const { settings, filters, buildQueryString, setServerToday } = usePortal();
  const [data, setData] = useState<OverviewV2Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [openQuality, setOpenQuality] = useState<Record<string, boolean>>({});
  const [openVisuals, setOpenVisuals] = useState<Record<string, boolean>>({});
  const [weighingBurst, setWeighingBurst] = useState<{ id: number; delta: number } | null>(null);
  const lastCountRef = useRef<{ key: string; count: number | null }>({ key: "", count: null });
  const burstTimerRef = useRef<number | null>(null);

  const qualityKeys = [
    "withinRange",
    "underweightCount",
    "overweightCount",
    "underweightImpact",
    "overweightImpact",
    "netWeightImpact",
  ] as const;
  const allQualityOpen = qualityKeys.every((k) => openQuality[k]);
  const toggleQualityCard = useCallback((key: string) => {
    setOpenQuality((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);
  const toggleAllQuality = useCallback(() => {
    setOpenQuality((prev) => {
      const nextVal = !qualityKeys.every((k) => prev[k]);
      return Object.fromEntries(qualityKeys.map((k) => [k, nextVal]));
    });
  }, []);

  const visualKeys = ["range", "trend", "classification", "impact"] as const;
  const allVisualsOpen = visualKeys.every((k) => openVisuals[k]);
  const toggleVisual = useCallback((key: string) => {
    setOpenVisuals((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);
  const toggleAllVisuals = useCallback(() => {
    setOpenVisuals((prev) => {
      const nextVal = !visualKeys.every((k) => prev[k]);
      return Object.fromEntries(visualKeys.map((k) => [k, nextVal]));
    });
  }, []);

  const queryKey = buildQueryString();

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
    };
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch(`/api/v2/overview?${queryKey}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load overview");
      const parsed = json as OverviewV2Response;
      if (parsed.serverTime) setServerToday(parsed.serverTime.slice(0, 10));
      const nextCount = parsed.current?.totalWeighings ?? 0;

      if (lastCountRef.current.key !== queryKey) {
        lastCountRef.current = { key: queryKey, count: nextCount };
        setWeighingBurst(null);
      } else if (lastCountRef.current.count !== null && nextCount > lastCountRef.current.count) {
        const diff = nextCount - lastCountRef.current.count;
        lastCountRef.current = { key: queryKey, count: nextCount };
        setWeighingBurst({ id: Date.now(), delta: diff });
        if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
        burstTimerRef.current = window.setTimeout(() => {
          setWeighingBurst(null);
        }, 3600);
      } else {
        lastCountRef.current = { key: queryKey, count: nextCount };
      }

      setData(parsed);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load overview");
    } finally {
      setLoading(false);
    }
  }, [queryKey, setServerToday]);

  useEffect(() => {
    setLoading(true);
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const kpiId = window.setInterval(() => void loadOverview(), 20000);
    return () => {
      window.clearInterval(kpiId);
    };
  }, [loadOverview]);

  const c = data?.current;
  const p = data?.comparison;
  const avgWeightByBatch = c?.avgWeightByBatchKg ?? null;
  const cmpAvgWeightByBatch = p?.avgWeightByBatchKg ?? null;
  const netImpactKg = c ? c.overweightImpactKg - c.underweightImpactKg : null;
  const cmpNetImpactKg = p ? p.overweightImpactKg - p.underweightImpactKg : null;
  const formatSignedKg = (v: number) =>
    `${v > 0 ? "+" : v < 0 ? "-" : ""}${fmtKgBare(Math.abs(v))} kg`;

  const statusDistData = c
    ? [
        { name: "Within Range", count: c.withinRangeCount, fill: "var(--success)" },
        { name: "Underweight", count: c.underweightCount, fill: "var(--danger)" },
        { name: "Overweight", count: c.overweightCount, fill: "var(--warning)" },
      ]
    : [];

  const summary = useMemo(() => {
    if (!c) return null;
    const topPrd = data?.topProducts[0] ?? null;
    const topEmp = data?.topEmployees[0] ?? null;
    const highestRiskPrd =
      data?.topProducts
        .map((pr) => ({ ...pr, impactKg: (pr.UnderDeficitKg ?? 0) + (pr.OverExcessKg ?? 0) }))
        .sort((a, b) => b.impactKg - a.impactKg)[0] ?? null;
    const volDelta = p && filters.compareMode !== "none" ? fmtDeltaPct(c.totalWeighings, p.totalWeighings) : null;
    return { topPrd, topEmp, highestRiskPrd, volDelta };
  }, [c, p, data?.topProducts, data?.topEmployees, filters.compareMode]);

  const periodLabel = formatPeriodLabel(filters.startDate, filters.endDate);
  const isSingleDay = filters.startDate === filters.endDate;

  const filterSummaryParts = useMemo(() => {
    const parts: string[] = [];
    if (filters.empCode !== "ALL") parts.push(`Operator ${empLabel(filters.empCode)}`);
    if (filters.shift !== "ALL") parts.push(`${filters.shift === "morning" ? "Morning" : "Night"} shift`);
    if (filters.location !== "ALL") parts.push(`Loc ${filters.location}`);
    if (filters.batch.trim()) parts.push(`Batch "${filters.batch.trim()}"`);
    if (filters.weightStatus !== "all") parts.push(`Status: ${filters.weightStatus.replaceAll("_", " ")}`);
    return parts;
  }, [filters.empCode, filters.shift, filters.location, filters.batch, filters.weightStatus]);

  const overviewReport = useMemo(() => {
    if (!c) return null;
    return buildOverviewReport({
      current: c,
      comparison: p ?? null,
      trend: data?.trend ?? [],
      topProducts: data?.topProducts ?? [],
      topEmployees: data?.topEmployees ?? [],
      periodLabel,
      isSingleDay,
      tolerancePercent: settings.tolerancePercent,
      compareActive: filters.compareMode !== "none",
      excludeOutliers: settings.excludeOutliers,
      selectedPrdCode: filters.prdCode,
      filterSummaryParts,
    });
  }, [
    c,
    p,
    data?.trend,
    data?.topProducts,
    data?.topEmployees,
    periodLabel,
    isSingleDay,
    settings.tolerancePercent,
    settings.excludeOutliers,
    filters.compareMode,
    filters.prdCode,
    filterSummaryParts,
  ]);

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!c || c.totalWeighings === 0) return null;
    const peakBucket =
      data?.trend && data.trend.length > 0
        ? [...data.trend].sort((a, b) => b.totalWeighings - a.totalWeighings)[0]
        : null;
    const isSingleProduct = filters.prdCode !== "ALL" || c.distinctProducts === 1;
    return {
      page: "Overview",
      period: periodLabel,
      tolerancePercent: settings.tolerancePercent,
      context: [
        isSingleProduct
          ? `Scope: single product (${summary?.topPrd ? `${summary.topPrd.PrdCode} ${summary.topPrd.PrdName ?? ""}` : filters.prdCode})`
          : `Scope: overall portfolio (${c.distinctProducts} products)`,
        `Period type: ${isSingleDay ? "single day" : "multi-day range"}`,
        filterSummaryParts.length > 0 ? `Filters: ${filterSummaryParts.join(", ")}` : "",
        summary?.topPrd
          ? `Top product: ${summary.topPrd.PrdCode} ${summary.topPrd.PrdName ?? ""} (${summary.topPrd.TotalWeighings} readings, target ${summary.topPrd.TargetWt ?? "N/A"} kg, avg ${summary.topPrd.AvgWt?.toFixed(3) ?? "N/A"} kg, deficit ${summary.topPrd.UnderDeficitKg.toFixed(3)} kg, excess ${summary.topPrd.OverExcessKg.toFixed(3)} kg)`
          : "",
        summary?.highestRiskPrd
          ? `Highest impact product: ${summary.highestRiskPrd.PrdCode} ${summary.highestRiskPrd.PrdName ?? ""} (${summary.highestRiskPrd.impactKg.toFixed(3)} kg)`
          : "",
        summary?.topEmp ? `Lead operator: ${empLabel(summary.topEmp.EmpCode)} (${summary.topEmp.TotalWeighings} readings, avg var ${summary.topEmp.AvgVarPct?.toFixed(2) ?? "N/A"}%)` : "",
        c.unmatchedWeighings > 0 ? `Unmatched rows excluded: ${c.unmatchedWeighings}` : "",
        p && filters.compareMode !== "none"
          ? `Comparison period weighings=${p.totalWeighings}, withinPct=${p.withinRangePct?.toFixed(1) ?? "N/A"}%, under=${p.underweightCount}, over=${p.overweightCount}`
          : "",
      ]
        .filter(Boolean)
        .join("; "),
      cards: [
        { id: "totalWeighings", label: "Total Weighings", value: fmtInt(c.totalWeighings), note: summary?.volDelta ? `${summary.volDelta} vs previous` : `${c.outlierWeighings} outliers` },
        { id: "distinctProducts", label: "Distinct Products", value: fmtInt(c.distinctProducts), note: p ? `previous ${p.distinctProducts}` : "active products" },
        { id: "avgWeightByBatch", label: "Average Weight by Batch", value: fmtKg(avgWeightByBatch), note: `${c.validBatches} active batches` },
        { id: "withinRange", label: "Within Range", value: `${fmtInt(c.withinRangeCount)} (${fmtPct(c.withinRangePct)})`, note: `±${settings.tolerancePercent}%` },
        { id: "underweightCount", label: "Underweight Count", value: `${fmtInt(c.underweightCount)} (${fmtPct(c.underweightPct)})`, note: p ? `previous ${p.underweightCount}` : undefined },
        { id: "overweightCount", label: "Overweight Count", value: `${fmtInt(c.overweightCount)} (${fmtPct(c.overweightPct)})`, note: p ? `previous ${p.overweightCount}` : undefined },
        { id: "underweightImpact", label: "Underweight Impact", value: fmtKg(c.underweightImpactKg), note: `actual ${fmtKgBare(c.underweightActualKg)} kg` },
        { id: "overweightImpact", label: "Overweight Impact", value: fmtKg(c.overweightImpactKg), note: `actual ${fmtKgBare(c.overweightActualKg)} kg` },
        { id: "netWeightImpact", label: "Net Weight Impact", value: netImpactKg !== null ? formatSignedKg(netImpactKg) : "—", note: "Overweight minus Underweight" },
      ],
      charts: [
        {
          id: "trend",
          label: "Weighing & Variation Trend",
          data: peakBucket
            ? `Peak bucket ${peakBucket.label} with ${peakBucket.totalWeighings} readings, avg var ${peakBucket.avgVariationPct?.toFixed(2) ?? "N/A"}%; buckets=${data?.trend.length ?? 0}`
            : "No buckets",
        },
        {
          id: "classification",
          label: "Weight Classification",
          data: `Within=${c.withinRangeCount} (${fmtPct(c.withinRangePct)}), Under=${c.underweightCount} (${fmtPct(c.underweightPct)}), Over=${c.overweightCount} (${fmtPct(c.overweightPct)})`,
        },
        {
          id: "impact",
          label: "Weight Impact Trend",
          data: `Deficit=${fmtKgBare(c.underweightImpactKg)} kg vs Excess=${fmtKgBare(c.overweightImpactKg)} kg`,
        },
      ],
    };
  }, [c, p, data?.trend, summary, periodLabel, isSingleDay, filterSummaryParts, settings.tolerancePercent, filters.compareMode, filters.prdCode]);

  const ai = useAiInsights(aiPayload);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Overview"
        description="Active F-category products (2026+) · output & tolerance summary."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadOverview()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <GlobalFilterBar showCompare />

      {err ? <ErrorBanner message={err} onRetry={() => void loadOverview()} /> : null}

      {/* Core Production Output KPIs (5 Premium Cards) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[11.22px] font-semibold uppercase tracking-[0.06em] text-text-muted">
            Production Output
          </h2>
          {c && c.unmatchedWeighings > 0 ? (
            <Link
              href="/data-quality"
              className="text-[11.78px] font-medium text-warning-text hover:underline"
            >
              {fmtInt(c.unmatchedWeighings)} unmatched mapping(s) excluded · Review Data Quality →
            </Link>
          ) : null}
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <KPIStatCard
            hero
            href="/live"
            icon={Scale}
            label="Total Weighings"
            value={fmtInt(c?.totalWeighings)}
            liveDelta={weighingBurst}
            loading={loading && !c}
            supporting={
              p
                ? `Previous: ${fmtInt(p.totalWeighings)}`
                : c && c.outlierWeighings > 0
                ? `${fmtInt(c.outlierWeighings)} outliers flagged`
                : "Unique weighing records"
            }
            delta={c && p ? fmtDeltaPct(c.totalWeighings, p.totalWeighings) : null}
            deltaDirection={c && p ? getDeltaDirection(c.totalWeighings, p.totalWeighings) : undefined}
            insight={ai.cards.totalWeighings}
            insightLoading={ai.loading && Boolean(c)}
            tooltip="COUNT(DISTINCT WgtAid) in active filters"
          />
          <KPIStatCard
            href="/products"
            icon={Package}
            label="Distinct Products"
            value={fmtInt(c?.distinctProducts)}
            loading={loading && !c}
            supporting={p ? `Previous: ${fmtInt(p.distinctProducts)}` : "Active products matched"}
            delta={c && p ? fmtDeltaPct(c.distinctProducts, p.distinctProducts) : null}
            deltaDirection={c && p ? getDeltaDirection(c.distinctProducts, p.distinctProducts) : undefined}
            insight={ai.cards.distinctProducts}
            insightLoading={ai.loading && Boolean(c)}
            tooltip="COUNT(DISTINCT WgtPrdCode) matched to V_PrdMstB10"
          />
          <KPIStatCard
            icon={Gauge}
            label="Average Weight by Batch"
            value={fmtKg(avgWeightByBatch)}
            loading={loading && !c}
            supporting={
              c && c.validBatches > 0
                ? `Across ${fmtInt(c.validBatches)} active batch(es)`
                : "No active batches"
            }
            delta={
              avgWeightByBatch !== null && cmpAvgWeightByBatch !== null
                ? fmtDeltaPct(avgWeightByBatch, cmpAvgWeightByBatch)
                : null
            }
            deltaDirection={
              avgWeightByBatch !== null && cmpAvgWeightByBatch !== null
                ? getDeltaDirection(avgWeightByBatch, cmpAvgWeightByBatch)
                : undefined
            }
            insight={ai.cards.avgWeightByBatch}
            insightLoading={ai.loading && Boolean(c)}
            tooltip="Average of per-batch average weights across valid non-blank batches"
          />
        </div>
      </div>

      {/* Weight Quality & Impact — 6 Separate Hide/Show Card Buttons with Title */}
      <section aria-label="Weight quality and impact" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <h2 className="text-[11.73px] font-semibold uppercase tracking-[0.06em] text-text-muted">
              Weight Quality &amp; Impact
            </h2>
            <span className="font-mono text-[11.22px] text-text-muted">
              · Tolerance ±{settings.tolerancePercent.toFixed(1)}%
            </span>
          </div>
          <button
            type="button"
            onClick={toggleAllQuality}
            className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-border bg-surface px-2 text-[11.22px] font-medium text-text-secondary transition-colors hover:border-[var(--fy-700)]/40 hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] cursor-pointer"
          >
            {allQualityOpen ? (
              <>
                <EyeOff className="h-3 w-3" aria-hidden="true" />
                Hide all
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" aria-hidden="true" />
                Show all
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              key: "withinRange",
              title: "Within Range",
              subline: "Items matching target weight",
              icon: CheckCircle2,
              iconCls: "border-[var(--fy-700)]/25 bg-[var(--fy-soft)] text-[var(--fy-text)]",
              card: (
                <KPIStatCard
                  href="/variance"
                  icon={CheckCircle2}
                  label="Within Range"
                  value={fmtInt(c?.withinRangeCount)}
                  loading={loading && !c}
                  valueTone="success"
                  progressPct={c?.withinRangePct ?? null}
                  supporting={
                    p
                      ? `Previous: ${fmtInt(p.withinRangeCount)} (${fmtPct(p.withinRangePct)})`
                      : `Within ±${settings.tolerancePercent.toFixed(1)}% target band`
                  }
                  delta={c && p ? fmtDeltaPct(c.withinRangeCount, p.withinRangeCount) : null}
                  deltaDirection={c && p ? getDeltaDirection(c.withinRangeCount, p.withinRangeCount) : undefined}
                  deltaTone={c && p && c.withinRangeCount >= p.withinRangeCount ? "success" : "warning"}
                  insight={ai.cards.withinRange}
                  insightLoading={ai.loading && Boolean(c)}
                  tooltip="Actual within Target × (1 ± tolerance)"
                />
              ),
            },
            {
              key: "underweightCount",
              title: "Underweight Count",
              subline: "Items lighter than target",
              icon: TrendingDown,
              iconCls: "border-[var(--fy-rose)]/30 bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
              card: (
                <KPIStatCard
                  href="/variance"
                  icon={TrendingDown}
                  label="Underweight Count"
                  value={fmtInt(c?.underweightCount)}
                  loading={loading && !c}
                  valueTone="danger"
                  progressPct={c?.underweightPct ?? null}
                  supporting={
                    p
                      ? `Previous: ${fmtInt(p.underweightCount)} (${fmtPct(p.underweightPct)})`
                      : "Below lower tolerance limit"
                  }
                  delta={c && p ? fmtDeltaPct(c.underweightCount, p.underweightCount) : null}
                  deltaDirection={c && p ? getDeltaDirection(c.underweightCount, p.underweightCount) : undefined}
                  deltaTone={c && p && c.underweightCount > p.underweightCount ? "danger" : "success"}
                  insight={ai.cards.underweightCount}
                  insightLoading={ai.loading && Boolean(c)}
                  tooltip="Actual < Target × (1 − tolerance)"
                />
              ),
            },
            {
              key: "overweightCount",
              title: "Overweight Count",
              subline: "Items heavier than target",
              icon: TrendingUp,
              iconCls: "border-[var(--fy-amber)]/30 bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
              card: (
                <KPIStatCard
                  href="/variance"
                  icon={TrendingUp}
                  label="Overweight Count"
                  value={fmtInt(c?.overweightCount)}
                  loading={loading && !c}
                  valueTone="warning"
                  progressPct={c?.overweightPct ?? null}
                  supporting={
                    p
                      ? `Previous: ${fmtInt(p.overweightCount)} (${fmtPct(p.overweightPct)})`
                      : "Above upper tolerance limit"
                  }
                  delta={c && p ? fmtDeltaPct(c.overweightCount, p.overweightCount) : null}
                  deltaDirection={c && p ? getDeltaDirection(c.overweightCount, p.overweightCount) : undefined}
                  deltaTone={c && p && c.overweightCount > p.overweightCount ? "warning" : "success"}
                  insight={ai.cards.overweightCount}
                  insightLoading={ai.loading && Boolean(c)}
                  tooltip="Actual > Target × (1 + tolerance)"
                />
              ),
            },
            {
              key: "underweightImpact",
              title: "Underweight Impact",
              subline: "Total weight missing below target",
              icon: ArrowDownToLine,
              iconCls: "border-[var(--fy-rose)]/30 bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
              card: (
                <KPIStatCard
                  icon={ArrowDownToLine}
                  label="Underweight Impact"
                  value={fmtKg(c?.underweightImpactKg)}
                  loading={loading && !c}
                  valueTone="danger"
                  supporting={c ? `Actual wt: ${fmtKgBare(c.underweightActualKg)} kg` : undefined}
                  delta={c && p ? fmtDeltaPct(c.underweightImpactKg, p.underweightImpactKg) : null}
                  deltaDirection={c && p ? getDeltaDirection(c.underweightImpactKg, p.underweightImpactKg) : undefined}
                  deltaTone={c && p && c.underweightImpactKg > p.underweightImpactKg ? "danger" : "success"}
                  insight={ai.cards.underweightImpact}
                  insightLoading={ai.loading && Boolean(c)}
                  tooltip="SUM(Target − Actual) for underweight readings only"
                />
              ),
            },
            {
              key: "overweightImpact",
              title: "Overweight Impact",
              subline: "Total extra weight above target",
              icon: ArrowUpFromLine,
              iconCls: "border-[var(--fy-amber)]/30 bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
              card: (
                <KPIStatCard
                  icon={ArrowUpFromLine}
                  label="Overweight Impact"
                  value={fmtKg(c?.overweightImpactKg)}
                  loading={loading && !c}
                  valueTone="warning"
                  supporting={c ? `Actual wt: ${fmtKgBare(c.overweightActualKg)} kg` : undefined}
                  delta={c && p ? fmtDeltaPct(c.overweightImpactKg, p.overweightImpactKg) : null}
                  deltaDirection={c && p ? getDeltaDirection(c.overweightImpactKg, p.overweightImpactKg) : undefined}
                  deltaTone={c && p && c.overweightImpactKg > p.overweightImpactKg ? "warning" : "success"}
                  insight={ai.cards.overweightImpact}
                  insightLoading={ai.loading && Boolean(c)}
                  tooltip="SUM(Actual − Target) for overweight readings only"
                />
              ),
            },
            {
              key: "netWeightImpact",
              title: "Net Weight Impact",
              subline: "Extra giveaway minus shortfall",
              icon: Scale,
              iconCls:
                netImpactKg !== null && netImpactKg < 0
                  ? "border-[var(--fy-rose)]/30 bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                  : netImpactKg !== null && netImpactKg > 0
                  ? "border-[var(--fy-amber)]/30 bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                  : "border-[var(--fy-700)]/25 bg-[var(--fy-soft)] text-[var(--fy-text)]",
              card: (
                <KPIStatCard
                  href="/variance/table"
                  icon={Scale}
                  label="Net Weight Impact"
                  value={netImpactKg !== null ? formatSignedKg(netImpactKg) : "—"}
                  loading={loading && !c}
                  valueTone={
                    netImpactKg === null || Math.abs(netImpactKg) < 0.001
                      ? "success"
                      : netImpactKg > 0
                      ? "warning"
                      : "danger"
                  }
                  supporting={
                    netImpactKg === null
                      ? "Overweight − Underweight"
                      : netImpactKg > 0
                      ? `Net extra giveaway${cmpNetImpactKg !== null ? ` · Previous: ${formatSignedKg(cmpNetImpactKg)}` : ""}`
                      : netImpactKg < 0
                      ? `Net weight shortfall${cmpNetImpactKg !== null ? ` · Previous: ${formatSignedKg(cmpNetImpactKg)}` : ""}`
                      : "Excess and deficit balanced"
                  }
                  insight={ai.cards.netWeightImpact}
                  insightLoading={ai.loading && Boolean(c)}
                  tooltip="Overweight Impact − Underweight Impact (positive = net extra giveaway, negative = net shortfall)"
                />
              ),
            },
          ].map((item) => {
            const isOpen = Boolean(openQuality[item.key]);
            const ItemIcon = item.icon;
            return (
              <div key={item.key} className="min-w-0 space-y-1.5">
                <button
                  type="button"
                  onClick={() => toggleQualityCard(item.key)}
                  aria-expanded={isOpen}
                  className={`group relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-[8px] border bg-surface px-3.5 py-2.5 text-left shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform,background-color] duration-200 cursor-pointer ${
                    isOpen
                      ? "border-[var(--fy-700)]/45 bg-[var(--fy-soft)]/35"
                      : "border-border hover:-translate-y-[1px] hover:border-[var(--fy-700)]/55 hover:bg-gradient-to-br hover:from-surface hover:to-[var(--fy-soft)]/45 hover:shadow-[var(--shadow-card-hover)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--fy-700)] transition-opacity duration-200 ${
                      isOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                    }`}
                  />
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-[2px] border ${item.iconCls}`}
                    >
                      <ItemIcon className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[12.24px] font-semibold uppercase tracking-[0.04em] text-text-primary">
                        {item.title}
                      </div>
                      <div className="truncate text-[10.8px] text-text-muted">
                        {item.subline}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-border bg-surface-elevated px-2 py-0.5 text-[11px] font-medium text-text-secondary transition-colors group-hover:border-[var(--fy-700)]/40 group-hover:text-[var(--fy-text)]">
                    {isOpen ? (
                      <>
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        Show
                      </>
                    )}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {item.card}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* Structured Executive Report Summary Box */}
      <SummaryBox
        title="Report Summary"
        badge={`${periodLabel} · ±${settings.tolerancePercent.toFixed(1)}%`}
        source={ai.source}
        model={ai.model}
        report={overviewReport}
        loading={(loading && !c) || (ai.loading && !ai.summary)}
        emptyMessage={
          !loading && (!c || c.totalWeighings === 0)
            ? `No weighing transactions matched ${periodLabel}. Switch the date preset, clear filters, or inspect live readings in Live Activity.`
            : undefined
        }
        action={{ label: "Open Live Activity", href: "/live" }}
        lines={
          ai.summary ??
          (c
            ? [
                <>
                  <strong className="font-mono tabular font-semibold text-text-primary">{fmtInt(c.totalWeighings)}</strong> weighings ({fmtInt(c.totalWeightKg)} kg) across {fmtInt(c.distinctProducts)} products &amp; {fmtInt(c.totalEmployees)} employees — <strong className="text-[var(--fy-text)]">{fmtPct(c.withinRangePct)}</strong> in range.
                </>,
                <>
                  <strong className="text-[var(--fy-rose)]">{fmtInt(c.underweightCount)}</strong> underweight ({fmtKgBare(c.underweightImpactKg)} kg deficit) and <strong className="text-[var(--fy-amber)]">{fmtInt(c.overweightCount)}</strong> overweight ({fmtKgBare(c.overweightImpactKg)} kg excess).
                </>,
                <>
                  {summary?.highestRiskPrd && summary.highestRiskPrd.impactKg > 0
                    ? `Prioritize ${summary.highestRiskPrd.PrdCode} ${summary.highestRiskPrd.PrdName ?? ""} (${fmtKgBare(summary.highestRiskPrd.impactKg)} kg impact) to lift compliance.`
                    : "All top products stayed near target weight across the selected period."}
                </>,
              ]
            : [])
        }
      />

      {/* Separate Hide/Show + Zoom Buttons for Range Comparison & Each Chart */}
      <section aria-label="Range comparison and trend charts" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <h2 className="text-[11.73px] font-semibold uppercase tracking-[0.06em] text-text-muted">
            Range Comparison &amp; Charts
          </h2>
          <button
            type="button"
            onClick={toggleAllVisuals}
            className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-border bg-surface px-2 text-[11.22px] font-medium text-text-secondary transition-colors hover:border-[var(--fy-700)]/40 hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] cursor-pointer"
          >
            {allVisualsOpen ? (
              <>
                <EyeOff className="h-3 w-3" aria-hidden="true" />
                Hide all
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" aria-hidden="true" />
                Show all
              </>
            )}
          </button>
        </div>

        {/* Separate Range Comparison Toggle Button (when comparison active) */}
        {c && p && filters.compareMode !== "none" ? (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => toggleVisual("range")}
              aria-expanded={Boolean(openVisuals.range)}
              className={`group relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-[8px] border bg-surface px-3.5 py-2.5 text-left shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform,background-color] duration-200 cursor-pointer ${
                openVisuals.range
                  ? "border-[var(--fy-700)]/45 bg-[var(--fy-soft)]/35"
                  : "border-border hover:-translate-y-[1px] hover:border-[var(--fy-700)]/55 hover:bg-gradient-to-br hover:from-surface hover:to-[var(--fy-soft)]/45 hover:shadow-[var(--shadow-card-hover)]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--fy-700)] transition-opacity duration-200 ${
                  openVisuals.range ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                }`}
              />
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[2px] border border-[var(--fy-700)]/20 bg-[var(--fy-soft)] text-[var(--fy-text)]">
                  <Scale className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[12.24px] font-semibold uppercase tracking-[0.04em] text-text-primary">
                    Range Comparison
                  </div>
                  <div className="truncate text-[10.8px] text-text-muted">
                    {formatPeriodLabel(filters.startDate, filters.endDate)} vs {formatPeriodLabel(filters.cmpStartDate, filters.cmpEndDate)}
                  </div>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-border bg-surface-elevated px-2 py-0.5 text-[11px] font-medium text-text-secondary transition-colors group-hover:border-[var(--fy-700)]/40 group-hover:text-[var(--fy-text)]">
                {openVisuals.range ? (
                  <>
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                    Hide
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    Show
                  </>
                )}
              </span>
            </button>

            <AnimatePresence initial={false}>
              {openVisuals.range ? (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Panel className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12.85px]">
                      <div className="font-medium text-text-primary">
                        Range Comparison:{" "}
                        <span className="font-mono text-accent-text">
                          {formatPeriodLabel(filters.startDate, filters.endDate)}
                        </span>{" "}
                        vs{" "}
                        <span className="font-mono text-text-secondary">
                          {formatPeriodLabel(filters.cmpStartDate, filters.cmpEndDate)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 font-mono tabular text-[12.32px]">
                        <span>
                          Weighings:{" "}
                          <strong className="text-text-primary">
                            {c.totalWeighings - p.totalWeighings >= 0 ? "+" : ""}
                            {fmtInt(c.totalWeighings - p.totalWeighings)}
                          </strong>
                        </span>
                        <span>
                          KG:{" "}
                          <strong className="text-text-primary">
                            {c.totalWeightKg - p.totalWeightKg >= 0 ? "+" : ""}
                            {fmtKgBare(c.totalWeightKg - p.totalWeightKg)} kg
                          </strong>
                        </span>
                        <span>
                          Under:{" "}
                          <strong className={c.underweightCount > p.underweightCount ? "text-danger-text" : "text-success-text"}>
                            {c.underweightCount - p.underweightCount >= 0 ? "+" : ""}
                            {fmtInt(c.underweightCount - p.underweightCount)}
                          </strong>
                        </span>
                        <span>
                          Over:{" "}
                          <strong className={c.overweightCount > p.overweightCount ? "text-warning-text" : "text-success-text"}>
                            {c.overweightCount - p.overweightCount >= 0 ? "+" : ""}
                            {fmtInt(c.overweightCount - p.overweightCount)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </Panel>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}

        {/* 3 Separate Hide/Show + Zoom Chart Buttons */}
        <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-3">
          <CollapsibleChartCard
            icon={BarChart3}
            title="Weighing & Variation Trend"
            description="Volume (bars) and avg variation % (line)"
            open={Boolean(openVisuals.trend)}
            onToggle={() => toggleVisual("trend")}
            loading={loading && !data}
            empty={!loading && (data?.trend.length ?? 0) === 0}
            height={260}
            insight={ai.charts.trend}
            insightLoading={ai.loading && Boolean(c)}
            href="/intervals"
            hrefLabel="Open Time Interval Analysis"
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data?.trend ?? []} margin={{ top: 6, right: 12, left: 0, bottom: 2 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--chart-axis)", fontSize: 11.03 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="l" tick={{ fill: "var(--chart-axis)", fontSize: 11.55 }} axisLine={false} tickLine={false} width={44} />
                <YAxis yAxisId="r" orientation="right" tick={{ fill: "var(--chart-axis)", fontSize: 11.55 }} axisLine={false} tickLine={false} width={42} tickFormatter={(v) => `${Number(v).toFixed(1)}%`} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Bar yAxisId="l" dataKey="totalWeighings" name="Weighings" fill="var(--accent)" fillOpacity={0.7} radius={[3, 3, 0, 0]} />
                <Line yAxisId="r" type="monotone" dataKey="avgVariationPct" name="Avg Var %" stroke="var(--warning)" strokeWidth={1.75} dot={{ r: 2 }} connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </CollapsibleChartCard>

          <CollapsibleChartCard
            icon={Scale}
            title="Weight Classification"
            description={`Within, under & over counts (±${settings.tolerancePercent.toFixed(1)}%)`}
            open={Boolean(openVisuals.classification)}
            onToggle={() => toggleVisual("classification")}
            loading={loading && !data}
            empty={!loading && (c?.validMappedWeighings ?? 0) === 0}
            height={260}
            insight={ai.charts.classification}
            insightLoading={ai.loading && Boolean(c)}
            href="/variance"
            hrefLabel="Open Weight Variance"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusDistData} margin={{ top: 8, right: 8, left: 0, bottom: 2 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "var(--chart-axis)", fontSize: 11.03 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--chart-axis)", fontSize: 11.55 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Bar dataKey="count" name="Readings" radius={[4, 4, 0, 0]}>
                  {statusDistData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} fillOpacity={0.88} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CollapsibleChartCard>

          <CollapsibleChartCard
            icon={Activity}
            title="Weight Impact Trend (KG)"
            description="Deficit (red) vs excess (amber) over time"
            open={Boolean(openVisuals.impact)}
            onToggle={() => toggleVisual("impact")}
            loading={loading && !data}
            empty={!loading && (data?.trend.length ?? 0) === 0}
            height={260}
            insight={ai.charts.impact}
            insightLoading={ai.loading && Boolean(c)}
            href="/variance/table"
            hrefLabel="Open Product Weight Impact Table"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.trend ?? []} margin={{ top: 6, right: 12, left: 0, bottom: 2 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--chart-axis)", fontSize: 11.03 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--chart-axis)", fontSize: 11.55 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Bar dataKey="underweightImpactKg" name="Deficit (kg)" fill="var(--danger)" fillOpacity={0.85} radius={[3, 3, 0, 0]} />
                <Bar dataKey="overweightImpactKg" name="Excess (kg)" fill="var(--warning)" fillOpacity={0.85} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CollapsibleChartCard>
        </div>
      </section>
    </div>
  );
}
