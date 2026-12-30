"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  Flame,
  Package,
  RefreshCw,
  Scale,
  Timer,
  TrendingDown,
  Users,
  X,
} from "lucide-react";
import { Button, ErrorBanner, Input, Select, StatusBadge } from "@/components/ui/primitives";
import { KPIStatCard } from "@/components/ui/KPIStatCard";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { IntelligenceInsightCard } from "@/components/ui/IntelligenceInsightCard";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { DataFreshnessIndicator } from "@/components/ui/DataFreshnessIndicator";
import { QuickDatePresets } from "@/components/filters/QuickDatePresets";
import { IntervalTimelineChart } from "@/components/intervals/IntervalTimelineChart";
import { IntervalBreakdownTable } from "@/components/intervals/IntervalBreakdownTable";
import { TransactionDrawer } from "@/components/transactions/TransactionDrawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/LoadingSkeleton";
import { usePortal } from "@/components/providers/PortalContext";
import { useOptions } from "@/lib/useOptions";
import {
  batchLabel,
  cn,
  empLabel,
  fmtDeltaPct,
  fmtDurationSec,
  fmtInt,
  fmtKg,
  fmtKgBare,
  fmtSignedPct,
  fmtTimeOnly,
  fmtWallClock,
} from "@/lib/format";
import type { IntervalsResponse, IntervalWindowRow, TransactionRow } from "@/lib/types";

const WINDOW_PRESETS = [
  { id: "morning", label: "Morning Shift", start: "06:00", end: "18:00", mins: 120 },
  { id: "night", label: "Night Shift", start: "18:00", end: "06:00", mins: 120 },
  { id: "13_16", label: "1 PM – 4 PM", start: "13:00", end: "16:00", mins: 30 },
  { id: "08_16", label: "8 AM – 4 PM", start: "08:00", end: "16:00", mins: 60 },
  { id: "full", label: "Full Day", start: "00:00", end: "23:59", mins: 60 },
  { id: "13_01", label: "1 PM – 1 AM (3h)", start: "13:00", end: "01:00", mins: 180 },
] as const;

export default function TimeIntervalAnalyticsPage() {
  const { options } = useOptions();
  const { settings, serverToday } = usePortal();

  const [date, setDate] = useState(serverToday || "2026-12-29");
  const [startTime, setStartTime] = useState("13:00");
  const [endTime, setEndTime] = useState("01:00");
  const [intervalMinutes, setIntervalMinutes] = useState(180);
  const [customMinutes, setCustomMinutes] = useState(45);
  const [useCustomMin, setUseCustomMin] = useState(false);
  const [empCode, setEmpCode] = useState("ALL");
  const [prdCode, setPrdCode] = useState("ALL");
  const [batch, setBatch] = useState("");
  const [sessionGapMinutes, setSessionGapMinutes] = useState(settings.sessionGapMinutes || 15);
  const [activePreset, setActivePreset] = useState<string>("13_01");

  const [data, setData] = useState<IntervalsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // Clicked interval drill-down (uses existing /api/transactions endpoint)
  const [selectedWindow, setSelectedWindow] = useState<IntervalWindowRow | null>(null);
  const [drillRows, setDrillRows] = useState<TransactionRow[]>([]);
  const [drillTotal, setDrillTotal] = useState(0);
  const [drillLoading, setDrillLoading] = useState(false);
  const [selectedTx, setSelectedTx] = useState<TransactionRow | null>(null);

  const effectiveMinutes = useCustomMin ? Math.max(5, Math.min(720, customMinutes)) : intervalMinutes;
  const crossesMidnight = endTime <= startTime && !(startTime === "00:00" && endTime === "23:59");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        date,
        startTime,
        endTime,
        intervalMinutes: String(effectiveMinutes),
        sessionGapMinutes: String(sessionGapMinutes),
        tolerancePercent: String(settings.tolerancePercent),
        empCode,
        prdCode,
      });
      if (batch.trim()) qs.set("batch", batch.trim());

      const res = await fetch(`/api/intervals?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to calculate interval windows");
      setData(json as IntervalsResponse);
      setErr(null);
      setSelectedWindow(null);
      setDrillRows([]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to calculate interval windows");
    } finally {
      setLoading(false);
    }
  }, [date, startTime, endTime, effectiveMinutes, sessionGapMinutes, settings.tolerancePercent, empCode, prdCode, batch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSelectWindow = useCallback(
    async (w: IntervalWindowRow) => {
      setSelectedWindow(w);
      setDrillLoading(true);
      try {
        const qs = new URLSearchParams({
          from: w.windowStart.replace("T", " "),
          to: w.windowEnd.replace("T", " "),
          page: "1",
          pageSize: "50",
          sort: "latest_app",
        });
        if (empCode !== "ALL") qs.set("empCode", empCode);
        if (prdCode !== "ALL") qs.set("prdCode", prdCode);
        if (batch.trim()) qs.set("batch", batch.trim());
        const res = await fetch(`/api/transactions?${qs.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (res.ok) {
          setDrillRows((json.rows ?? []) as TransactionRow[]);
          setDrillTotal(Number(json.total ?? 0));
        }
      } finally {
        setDrillLoading(false);
      }
    },
    [empCode, prdCode, batch]
  );

  const applyPreset = (id: string) => {
    const p = WINDOW_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setActivePreset(id);
    setStartTime(id === "morning" ? settings.morningStart : id === "night" ? settings.nightStart : p.start);
    setEndTime(id === "morning" ? settings.nightStart : id === "night" ? settings.morningStart : p.end);
    setUseCustomMin(false);
    setIntervalMinutes(p.mins);
  };

  const t = data?.totals;
  const checksDelta =
    t && t.prevPeriodChecks !== null && t.prevPeriodChecks !== undefined
      ? fmtDeltaPct(t.checks, t.prevPeriodChecks)
      : null;

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!t || t.checks === 0) return null;
    return {
      page: "Time Interval Analysis",
      period: `${date} ${startTime}–${endTime}`,
      tolerancePercent: settings.tolerancePercent,
      context: `Session gap threshold=${sessionGapMinutes}m, interval=${effectiveMinutes}m, longest gap=${fmtDurationSec(t.longestGapSec)}`,
      cards: [
        { id: "checks", label: "Total Checks", value: fmtInt(t.checks), note: checksDelta ? `${checksDelta} vs prev` : undefined },
        { id: "emps", label: "Active Employees", value: fmtInt(t.uniqueEmployees), note: t.topEmployee ? `lead ${empLabel(t.topEmployee.empCode)}` : undefined },
        { id: "prds", label: "Products Processed", value: fmtInt(t.uniqueProducts), note: `${t.uniqueBatches} batches` },
        { id: "wt", label: "Total Weight", value: `${fmtKgBare(t.totalWeightKg)} kg`, note: `avg ${fmtKg(t.avgWeight)}` },
        { id: "gap", label: "Avg Inactivity Gap", value: fmtDurationSec(t.avgGapSec), note: `longest ${fmtDurationSec(t.longestGapSec)}` },
        { id: "activeTime", label: "Active Time Est", value: t.activeMinutesEstimate !== null && t.activeMinutesEstimate !== undefined ? fmtDurationSec(t.activeMinutesEstimate * 60) : "—" },
      ],
    };
  }, [t, date, startTime, endTime, settings.tolerancePercent, sessionGapMinutes, effectiveMinutes, checksDelta]);

  const ai = useAiInsights(aiPayload);

  // Compute real SQL-grounded insights strictly from returned response
  const insightCards = useMemo(() => {
    if (!data) return [];
    const active = data.windows.filter((w) => w.checks > 0);
    const cards: Array<{
      id: string;
      icon: typeof Activity;
      label: string;
      value: string;
      detail: string;
      tone: "default" | "accent" | "success" | "warning" | "danger";
      window?: IntervalWindowRow;
    }> = [];

    if (active.length > 0) {
      const peak = [...active].sort((a, b) => b.checks - a.checks)[0];
      cards.push({
        id: "peak",
        icon: Flame,
        label: "Peak Activity Interval",
        value: peak.label,
        detail: `${fmtInt(peak.checks)} checks · ${fmtKgBare(peak.totalWeightKg ?? 0)} kg processed`,
        tone: "accent",
        window: peak,
      });

      const lowest = [...active].sort((a, b) => a.checks - b.checks)[0];
      if (lowest.windowIndex !== peak.windowIndex) {
        cards.push({
          id: "low",
          icon: TrendingDown,
          label: "Lowest Active Interval",
          value: lowest.label,
          detail: `${fmtInt(lowest.checks)} checks across ${fmtInt(lowest.uniqueProducts)} product(s)`,
          tone: "default",
          window: lowest,
        });
      }

      const longestGapWin = [...active].sort((a, b) => (b.longestGapSec ?? 0) - (a.longestGapSec ?? 0))[0];
      if (longestGapWin && (longestGapWin.longestGapSec ?? 0) > 0) {
        cards.push({
          id: "gap",
          icon: Timer,
          label: "Longest Inactivity Gap",
          value: fmtDurationSec(longestGapWin.longestGapSec),
          detail: `Occurred in ${longestGapWin.label} (threshold ${data.sessionGapMinutes}m)`,
          tone: (longestGapWin.longestGapSec ?? 0) > data.sessionGapMinutes * 60 ? "warning" : "default",
          window: longestGapWin,
        });
      }

      const highestVar = [...active]
        .filter((w) => w.avgDevPct !== null)
        .sort((a, b) => Math.abs(b.avgDevPct ?? 0) - Math.abs(a.avgDevPct ?? 0))[0];
      if (highestVar) {
        cards.push({
          id: "var",
          icon: Scale,
          label: "Highest Weight Variation",
          value: `${highestVar.label} (${fmtSignedPct(highestVar.avgDevPct)})`,
          detail: `${fmtInt(highestVar.underweightCount ?? 0)} under · ${fmtInt(highestVar.overweightCount ?? 0)} over`,
          tone: Math.abs(highestVar.avgDevPct ?? 0) > settings.tolerancePercent ? "danger" : "success",
          window: highestVar,
        });
      }

      const topOver = [...active].sort((a, b) => (b.overweightImpactKg ?? 0) - (a.overweightImpactKg ?? 0))[0];
      if (topOver && (topOver.overweightImpactKg ?? 0) > 0) {
        cards.push({
          id: "over",
          icon: ArrowUpRight,
          label: "Top Overweight Impact",
          value: `${fmtKgBare(topOver.overweightImpactKg ?? 0)} kg excess`,
          detail: `${topOver.label} · ${fmtInt(topOver.overweightCount ?? 0)} overweight reading(s)`,
          tone: "warning",
          window: topOver,
        });
      }

      const topUnder = [...active].sort((a, b) => (b.underweightImpactKg ?? 0) - (a.underweightImpactKg ?? 0))[0];
      if (topUnder && (topUnder.underweightImpactKg ?? 0) > 0) {
        cards.push({
          id: "under",
          icon: ArrowDownRight,
          label: "Top Underweight Impact",
          value: `${fmtKgBare(topUnder.underweightImpactKg ?? 0)} kg deficit`,
          detail: `${topUnder.label} · ${fmtInt(topUnder.underweightCount ?? 0)} underweight reading(s)`,
          tone: "danger",
          window: topUnder,
        });
      }
    }

    if (data.totals.topEmployee) {
      cards.push({
        id: "emp",
        icon: Users,
        label: "Most Active Employee",
        value: empLabel(data.totals.topEmployee.empCode),
        detail: `${fmtInt(data.totals.topEmployee.checks)} checks in window (volume ≠ efficiency alone)`,
        tone: "default",
      });
    }

    if (data.totals.topProduct) {
      cards.push({
        id: "prd",
        icon: Package,
        label: "Most Processed Product",
        value: data.totals.topProduct.prdCode,
        detail: `${data.totals.topProduct.prdName ?? "Unmatched"} · ${fmtInt(data.totals.topProduct.checks)} checks`,
        tone: "default",
      });
    }

    return cards;
  }, [data, settings.tolerancePercent]);

  return (
    <div className="space-y-4">
      {/* A. Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[21.42px] font-semibold leading-7 tracking-[-0.02em] text-text-primary">
            Time Interval Analytics
          </h1>
          <p className="mt-0.5 text-[13.39px] leading-[18px] text-text-secondary">
            Understand weighing activity, production intensity and weight performance across custom time windows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DataFreshnessIndicator timestamp={data?.serverTime} label="Calculated" refreshing={loading} />
          <Button variant="primary" size="md" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
            Calculate Windows
          </Button>
        </div>
      </div>

      {/* B. Compact Two-Row Enterprise Filter Toolbar */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface px-4 py-3 shadow-[var(--shadow-card)] space-y-2.5">
        {/* Preset Segmented Control */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <QuickDatePresets
            ariaLabel="Time window presets"
            activeId={activePreset}
            onSelect={applyPreset}
            options={WINDOW_PRESETS.map((p) => ({ id: p.id, label: p.label }))}
          />
          {crossesMidnight ? (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-badge)] border border-accent/25 bg-accent-subtle px-2 py-0.5 font-mono text-[11.25px] font-medium text-accent-text">
              Crosses midnight → next day {endTime}
            </span>
          ) : null}
        </div>

        {/* Row 1: Date, Time Range & Duration */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <label className="flex flex-col gap-1 text-[11.78px] font-medium text-text-muted">
            Start Date
            <Input
              type="date"
              min="2026-01-01"
              value={date}
              onChange={(e) => {
                setActivePreset("custom");
                setDate(e.target.value);
              }}
              className="font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11.78px] font-medium text-text-muted">
            Start Time
            <Input
              type="time"
              value={startTime}
              onChange={(e) => {
                setActivePreset("custom");
                setStartTime(e.target.value);
              }}
              className="font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11.78px] font-medium text-text-muted">
            End Time {crossesMidnight ? "(+1d)" : ""}
            <Input
              type="time"
              value={endTime}
              onChange={(e) => {
                setActivePreset("custom");
                setEndTime(e.target.value);
              }}
              className="font-mono"
            />
          </label>
          <div className="flex flex-col gap-1 text-[11.78px] font-medium text-text-muted">
            <span>Interval Duration</span>
            <div className="flex gap-1.5">
              <Select
                aria-label="Interval duration"
                value={useCustomMin ? "custom" : String(intervalMinutes)}
                onChange={(e) => {
                  setActivePreset("custom");
                  if (e.target.value === "custom") setUseCustomMin(true);
                  else {
                    setUseCustomMin(false);
                    setIntervalMinutes(Number(e.target.value));
                  }
                }}
                className="flex-1"
              >
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
                <option value="120">2 hours</option>
                <option value="180">3 hours</option>
                <option value="custom">Custom (min)</option>
              </Select>
              {useCustomMin ? (
                <Input
                  type="number"
                  min={5}
                  max={720}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Number(e.target.value))}
                  aria-label="Custom duration in minutes"
                  className="w-20 font-mono"
                />
              ) : null}
            </div>
          </div>
        </div>

        {/* Row 2: Entity & Session Filters */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-border-subtle pt-2.5 sm:grid-cols-4">
          <label className="flex flex-col gap-1 text-[11.78px] font-medium text-text-muted">
            Employee
            <Select value={empCode} onChange={(e) => setEmpCode(e.target.value)}>
              <option value="ALL">All Employees</option>
              {(options?.employees ?? []).map((e) => (
                <option key={e.empCode || "__BLANK__"} value={e.empCode || "__BLANK__"}>
                  {empLabel(e.empCode)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-[11.78px] font-medium text-text-muted">
            Product
            <Select value={prdCode} onChange={(e) => setPrdCode(e.target.value)}>
              <option value="ALL">All Active F Products</option>
              {(options?.products ?? []).map((p) => (
                <option key={p.prdCode} value={p.prdCode}>
                  {p.prdCode} — {p.prdName}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-[11.78px] font-medium text-text-muted">
            Batch
            <Input
              placeholder="e.g. 29KS or D1"
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              className="font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11.78px] font-medium text-text-muted">
            Inactivity Threshold (minutes)
            <Input
              type="number"
              min={1}
              max={180}
              value={sessionGapMinutes}
              onChange={(e) => setSessionGapMinutes(Math.max(1, Math.min(180, Number(e.target.value) || 15)))}
              className="font-mono"
            />
          </label>
        </div>
      </section>

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      {/* C. Six Compact Premium KPI Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KPIStatCard
          icon={Activity}
          label="Total Checks"
          value={fmtInt(t?.checks)}
          supporting={
            t && t.prevPeriodChecks !== null && t.prevPeriodChecks !== undefined
              ? `Prev period: ${fmtInt(t.prevPeriodChecks)}`
              : "Unique WgtAid"
          }
          delta={checksDelta}
          deltaDirection={checksDelta?.startsWith("+") ? "up" : checksDelta?.startsWith("-") ? "down" : "flat"}
          deltaTone={checksDelta?.startsWith("+") ? "success" : checksDelta?.startsWith("-") ? "warning" : "default"}
          insight={ai.cards.checks}
          insightLoading={ai.loading && Boolean(t)}
          tooltip="COUNT(DISTINCT WgtAid) inside the selected time window (F-category, 2026+)."
          loading={loading && !t}
        />
        <KPIStatCard
          icon={Users}
          label="Active Employees"
          value={fmtInt(t?.uniqueEmployees)}
          supporting={
            t?.topEmployee ? `Lead: ${empLabel(t.topEmployee.empCode)} (${fmtInt(t.topEmployee.checks)})` : "Distinct emp codes"
          }
          insight={ai.cards.emps}
          insightLoading={ai.loading && Boolean(t)}
          tooltip="COUNT(DISTINCT WgtEmpCode) participating in the window."
          loading={loading && !t}
        />
        <KPIStatCard
          icon={Package}
          label="Products Processed"
          value={fmtInt(t?.uniqueProducts)}
          supporting={t ? `${fmtInt(t.uniqueBatches)} unique batch(es)` : undefined}
          insight={ai.cards.prds}
          insightLoading={ai.loading && Boolean(t)}
          tooltip="Distinct active F-category products weighed in this window."
          loading={loading && !t}
        />
        <KPIStatCard
          icon={Scale}
          label="Total Weight"
          value={`${fmtKgBare(t?.totalWeightKg ?? 0)} kg`}
          supporting={t ? `Avg: ${fmtKg(t.avgWeight)} / check` : undefined}
          insight={ai.cards.wt}
          insightLoading={ai.loading && Boolean(t)}
          tooltip="Total weight processed (excl. extreme >=5 kg spikes) and average per check."
          loading={loading && !t}
        />
        <KPIStatCard
          icon={Timer}
          label="Avg Inactivity Gap"
          value={fmtDurationSec(t?.avgGapSec)}
          supporting={t ? `Longest: ${fmtDurationSec(t.longestGapSec)}` : undefined}
          valueTone={t && (t.longestGapSec ?? 0) > sessionGapMinutes * 60 ? "warning" : "default"}
          insight={ai.cards.gap}
          insightLoading={ai.loading && Boolean(t)}
          tooltip="Calculated with SQL LAG() over each employee's consecutive WgtCreatedOnApp timestamps."
          loading={loading && !t}
        />
        <KPIStatCard
          icon={Clock}
          label="Active Time (Est.)"
          value={
            t?.activeMinutesEstimate !== null && t?.activeMinutesEstimate !== undefined
              ? fmtDurationSec(t.activeMinutesEstimate * 60)
              : "—"
          }
          supporting={`Gaps ≤ ${sessionGapMinutes}m threshold`}
          insight={ai.cards.activeTime}
          insightLoading={ai.loading && Boolean(t)}
          tooltip={`Sum of consecutive gaps ≤ ${sessionGapMinutes}m. First-to-last reading span is not treated as working time.`}
          loading={loading && !t}
        />
      </div>

      <SummaryBox
        title="Interval Summary"
        badge={`${startTime}–${endTime} · ${effectiveMinutes}m`}
        source={ai.source}
        model={ai.model}
        loading={(loading && !t) || (ai.loading && !ai.summary)}
        lines={
          ai.summary ??
          (t
            ? [
                `Processed ${fmtInt(t.checks)} checks (${fmtKgBare(t.totalWeightKg)} kg) across ${fmtInt(t.uniqueProducts)} products and ${fmtInt(t.uniqueEmployees)} employees.`,
                `Average gap between readings was ${fmtDurationSec(t.avgGapSec)} with a longest pause of ${fmtDurationSec(t.longestGapSec)}.`,
                "Inspect windows with elevated gaps to verify breaks, changeovers, or delayed scale sync.",
              ]
            : [])
        }
      />

      {/* D. Interval Performance Timeline (Centerpiece) */}
      <IntervalTimelineChart
        windows={data?.windows ?? []}
        loading={loading}
        selectedWindowIndex={selectedWindow?.windowIndex ?? null}
        onSelectWindow={(w) => void handleSelectWindow(w)}
        anchorLabel={data ? `${fmtWallClock(data.anchorStart)} → ${fmtWallClock(data.anchorEnd)}` : undefined}
        intervalMinutes={data?.intervalMinutes}
        tolerancePercent={settings.tolerancePercent}
      />

      {/* E. Interval Breakdown Table */}
      <IntervalBreakdownTable
        windows={data?.windows ?? []}
        loading={loading}
        selectedWindowIndex={selectedWindow?.windowIndex ?? null}
        onSelectWindow={(w) => void handleSelectWindow(w)}
        dateLabel={date}
      />

      {/* Clicked-Interval Record Drill-down */}
      {selectedWindow ? (
        <section className="overflow-hidden rounded-[var(--radius-card)] border border-accent/35 bg-surface shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-accent-subtle/40 px-4 py-2.5">
            <div>
              <h3 className="text-[13.92px] font-semibold text-text-primary">
                Records in {selectedWindow.label}{" "}
                <span className="font-mono font-normal text-text-muted">({selectedWindow.windowStart.slice(0, 10)})</span>
              </h3>
              <p className="text-[12.32px] text-text-secondary">
                Showing {fmtInt(drillRows.length)} of {fmtInt(drillTotal)} transactions · Click any row for full timestamp & master details
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setSelectedWindow(null)}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Close
            </Button>
          </div>
          <div className="overflow-x-auto max-h-[320px]">
            {drillLoading ? (
              <TableSkeleton rows={5} cols={7} />
            ) : drillRows.length === 0 ? (
              <EmptyState title="No records in this window" description="Zero weighings occurred during this interval for the selected filters." />
            ) : (
              <table className="w-full border-collapse text-left text-[12.85px]">
                <thead className="sticky top-0 z-10 border-b border-border bg-surface-elevated text-[11.78px] font-medium text-text-secondary">
                  <tr>
                    <th scope="col" className="pl-4 pr-2 py-2">WgtAid</th>
                    <th scope="col" className="px-2 py-2">App Time</th>
                    <th scope="col" className="px-2 py-2">Employee</th>
                    <th scope="col" className="px-2 py-2">Product</th>
                    <th scope="col" className="px-2 py-2">Batch</th>
                    <th scope="col" className="px-2 py-2 text-right">Actual / Target</th>
                    <th scope="col" className="pl-2 pr-4 py-2 text-right">Var %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {drillRows.map((r) => (
                    <tr
                      key={r.wgtAid}
                      onClick={() => setSelectedTx(r)}
                      className="cursor-pointer hover:bg-surface-hover transition-colors"
                    >
                      <td className="pl-4 pr-2 py-1.5 font-mono tabular text-text-secondary">{r.wgtAid}</td>
                      <td className="px-2 py-1.5 font-mono tabular whitespace-nowrap">{fmtTimeOnly(r.appTime)}</td>
                      <td className="px-2 py-1.5 font-mono">{empLabel(r.empCode)}</td>
                      <td className="px-2 py-1.5 max-w-[230px] truncate">
                        <span className="font-mono text-text-secondary">{r.prdCode}</span> {r.prdName ?? "Unmatched"}
                      </td>
                      <td className="px-2 py-1.5 font-mono text-text-muted max-w-[160px] truncate">
                        {batchLabel(r.batch)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular whitespace-nowrap">
                        <span className="font-medium text-text-primary">{fmtKgBare(r.actualWeight)}</span>{" "}
                        <span className="text-text-muted">/ {r.stdWeight !== null ? fmtKgBare(r.stdWeight) : "—"}</span>
                      </td>
                      <td className="pl-2 pr-4 py-1.5 text-right">
                        {r.weightDevPct !== null ? (
                          <StatusBadge
                            dot={false}
                            tone={
                              r.weightDevPct < -settings.tolerancePercent
                                ? "danger"
                                : r.weightDevPct > settings.tolerancePercent
                                ? "warning"
                                : "success"
                            }
                          >
                            {fmtSignedPct(r.weightDevPct)}
                          </StatusBadge>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      ) : null}

      {/* F. Intelligence Insights (horizontal compact grid, 100% SQL-derived) */}
      {insightCards.length > 0 ? (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13.92px] font-semibold text-text-primary">Intelligence Insights</h2>
            <span className="inline-flex items-center gap-1 text-[11.78px] text-text-muted">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              Derived strictly from live SQL Server data (click interval insights to drill down)
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {insightCards.map((c) => (
              <IntelligenceInsightCard
                key={c.id}
                icon={c.icon}
                label={c.label}
                value={c.value}
                detail={c.detail}
                tone={c.tone}
                onClick={c.window ? () => void handleSelectWindow(c.window!) : undefined}
              />
            ))}
          </div>
        </section>
      ) : null}

      <TransactionDrawer tx={selectedTx} onClose={() => setSelectedTx(null)} />
    </div>
  );
}
