"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Clock,
  Moon,
  RefreshCw,
  Sun,
} from "lucide-react";
import {
  Button,
  ErrorBanner,
  PageHeader,
  Panel,
  PanelHeader,
  Select,
} from "@/components/ui/primitives";
import { KPIStatCard } from "@/components/ui/KPIStatCard";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { SectionFooterLinks } from "@/components/ui/SubBreadcrumbBar";
import { ChartContainer, ChartInsightBar, chartTooltipStyle } from "@/components/ui/ChartFrame";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { fmtDateOnly, fmtInt, fmtKg, fmtKgBare, fmtPct, fmtSignedPct } from "@/lib/format";

interface ShiftSummary {
  shiftId: "morning" | "night";
  label: string;
  windowLabel: string;
  totalWeighings: number;
  validMapped: number;
  distinctProducts: number;
  totalWeightKg: number;
  avgWeightKg: number | null;
  avgVariationPct: number | null;
  underweightCount: number;
  overweightCount: number;
  withinRangeCount: number;
  underweightPct: number | null;
  overweightPct: number | null;
  withinRangePct: number | null;
  underweightImpactKg: number;
  overweightImpactKg: number;
  employees: number;
  batches: number;
}

interface ShiftApiResponse {
  serverTime: string;
  scheduleNote: string;
  morning: ShiftSummary;
  night: ShiftSummary;
  intervals: Array<{
    SlotIdx: number;
    Weighings: number;
    TotalWtKg: number;
    AvgVarPct: number | null;
    UnderCnt: number;
    OverCnt: number;
    DistinctPrds: number;
  }>;
}

function periodText(startIso: string, endIso: string): string {
  if (startIso === endIso) return fmtDateOnly(startIso);
  return `${fmtDateOnly(startIso).replace(/\s+\d{4}$/, "")} – ${fmtDateOnly(endIso)}`;
}

export default function ShiftsPage() {
  const { settings, filters, buildQueryString } = usePortal();
  const [intervalCount, setIntervalCount] = useState(4);
  const [data, setData] = useState<ShiftApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v2/shifts?${buildQueryString({ intervals: String(intervalCount) })}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load shift analytics");
      setData(json as ShiftApiResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load shift analytics");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, intervalCount]);

  useEffect(() => {
    void load();
  }, [load]);

  const m = data?.morning;
  const n = data?.night;
  const totalWeighings = (m?.totalWeighings ?? 0) + (n?.totalWeighings ?? 0);
  const totalDeficit = (m?.underweightImpactKg ?? 0) + (n?.underweightImpactKg ?? 0);
  const totalExcess = (m?.overweightImpactKg ?? 0) + (n?.overweightImpactKg ?? 0);
  const combinedImpact = totalDeficit + totalExcess;

  const betterShift =
    m && n && (m.withinRangePct !== null || n.withinRangePct !== null)
      ? (m.withinRangePct ?? -1) >= (n.withinRangePct ?? -1)
        ? `Morning (${settings.morningStart}–${settings.nightStart})`
        : `Night (${settings.nightStart}–${settings.morningStart})`
      : null;

  const accuracyGap =
    m && n && m.withinRangePct !== null && n.withinRangePct !== null
      ? Math.abs(m.withinRangePct - n.withinRangePct)
      : null;

  const groupedChart =
    m && n
      ? [
          { metric: "Weighings", Morning: m.totalWeighings, Night: n.totalWeighings },
          { metric: "Within Range", Morning: m.withinRangeCount, Night: n.withinRangeCount },
          { metric: "Underweight", Morning: m.underweightCount, Night: n.underweightCount },
          { metric: "Overweight", Morning: m.overweightCount, Night: n.overweightCount },
        ]
      : [];

  const tol = settings.tolerancePercent;
  const periodLabel = periodText(filters.startDate, filters.endDate);

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!m || !n || totalWeighings === 0) return null;
    return {
      page: "Shift Analytics",
      period: periodLabel,
      tolerancePercent: tol,
      context: `Schedule: Morning ${settings.morningStart}-${settings.nightStart}, Night ${settings.nightStart}-${settings.morningStart}; better shift=${betterShift ?? "tie"}; gap=${accuracyGap?.toFixed(1) ?? 0} pts`,
      cards: [
        { id: "totalShift", label: "Total Shift Weighings", value: fmtInt(totalWeighings), note: `Morning ${m.totalWeighings}, Night ${n.totalWeighings}` },
        { id: "morningAcc", label: "Morning Accuracy", value: fmtPct(m.withinRangePct), note: `${m.totalWeighings} readings, avg var ${fmtSignedPct(m.avgVariationPct)}` },
        { id: "nightAcc", label: "Night Accuracy", value: fmtPct(n.withinRangePct), note: `${n.totalWeighings} readings, avg var ${fmtSignedPct(n.avgVariationPct)}` },
        { id: "combinedImpact", label: "Combined Weight Impact", value: fmtKg(combinedImpact), note: `deficit ${fmtKgBare(totalDeficit)} kg, excess ${fmtKgBare(totalExcess)} kg` },
      ],
      charts: [
        {
          id: "shiftCompare",
          label: "Morning vs Night Comparison",
          data: `Morning(within=${m.withinRangeCount}, under=${m.underweightCount}, over=${m.overweightCount}) vs Night(within=${n.withinRangeCount}, under=${n.underweightCount}, over=${n.overweightCount})`,
        },
        {
          id: "intervals",
          label: "Equal-Interval Subdivision",
          data: (data?.intervals ?? []).map((iv) => `S${iv.SlotIdx + 1}(u=${iv.UnderCnt},o=${iv.OverCnt})`).join(", "),
        },
      ],
    };
  }, [m, n, totalWeighings, totalDeficit, totalExcess, combinedImpact, betterShift, accuracyGap, data?.intervals, periodLabel, tol, settings.morningStart, settings.nightStart]);

  const ai = useAiInsights(aiPayload);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Shift Analytics"
        description={`Morning (${settings.morningStart}–${settings.nightStart}) vs Night (${settings.nightStart}–${settings.morningStart}) performance comparison.`}
        actions={
          <>
            <Link
              href="/settings"
              className="inline-flex h-9 items-center rounded-[2px] border border-border-strong bg-surface px-3.5 text-[12.75px] font-medium text-text-primary hover:bg-[var(--fy-soft)]"
            >
              Shift Timing Settings
            </Link>
            <Button variant="secondary" size="md" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
          </>
        }
      />

      <GlobalFilterBar />

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      {/* Best 4 Feature-Engineered Shift KPIs */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KPIStatCard
          hero
          href="/shifts/table"
          icon={Clock}
          label="Total Shift Weighings"
          value={data ? fmtInt(totalWeighings) : "—"}
          loading={loading && !data}
          supporting={
            m && n
              ? `Morning ${fmtInt(m.totalWeighings)} · Night ${fmtInt(n.totalWeighings)}`
              : "Both shifts combined"
          }
          insight={ai.cards.totalShift}
          insightLoading={ai.loading && totalWeighings > 0}
          tooltip="Combined readings across Morning and Night shifts for the active filters"
        />
        <KPIStatCard
          icon={Sun}
          label="Morning Accuracy"
          value={m ? fmtPct(m.withinRangePct) : "—"}
          loading={loading && !data}
          valueTone="success"
          progressPct={m?.withinRangePct ?? null}
          supporting={
            m
              ? `${fmtInt(m.totalWeighings)} readings · Avg var ${fmtSignedPct(m.avgVariationPct)}`
              : `${settings.morningStart}–${settings.nightStart}`
          }
          insight={ai.cards.morningAcc}
          insightLoading={ai.loading && totalWeighings > 0}
          tooltip="Percentage of Morning shift readings inside tolerance"
        />
        <KPIStatCard
          icon={Moon}
          label="Night Accuracy"
          value={n ? fmtPct(n.withinRangePct) : "—"}
          loading={loading && !data}
          progressPct={n?.withinRangePct ?? null}
          supporting={
            n
              ? `${fmtInt(n.totalWeighings)} readings · Avg var ${fmtSignedPct(n.avgVariationPct)}`
              : `${settings.nightStart}–${settings.morningStart}`
          }
          insight={ai.cards.nightAcc}
          insightLoading={ai.loading && totalWeighings > 0}
          tooltip="Percentage of Night shift readings inside tolerance"
        />
        <KPIStatCard
          icon={AlertTriangle}
          label="Combined Weight Impact"
          value={data ? fmtKg(combinedImpact) : "—"}
          loading={loading && !data}
          valueTone="warning"
          supporting={
            data
              ? `Deficit ${fmtKgBare(totalDeficit)} · Excess ${fmtKgBare(totalExcess)} kg`
              : "Shortfall + excess combined"
          }
          insight={ai.cards.combinedImpact}
          insightLoading={ai.loading && totalWeighings > 0}
          tooltip="Total underweight deficit plus overweight excess across both shifts"
        />
      </div>

      {/* Simple-Language Dynamic Summary */}
      <SummaryBox
        title="Shift Summary"
        badge={`${periodLabel} · ±${tol.toFixed(1)}%`}
        source={ai.source}
        model={ai.model}
        loading={(loading && !data) || (ai.loading && !ai.summary)}
        emptyMessage={
          !loading && totalWeighings === 0
            ? "No shift activity matched the selected filters. Adjust the date range or reset filters above."
            : undefined
        }
        action={{ label: "Shift Variance Table", href: "/shifts/table" }}
        lines={
          ai.summary ??
          (m && n && totalWeighings > 0
            ? [
                <>
                  Morning handled <strong className="font-semibold text-text-primary">{fmtInt(m.totalWeighings)} weighings</strong> ({fmtPct(m.withinRangePct)} on target) and Night handled <strong className="font-semibold text-text-primary">{fmtInt(n.totalWeighings)} weighings</strong> ({fmtPct(n.withinRangePct)} on target).
                </>,
                <>
                  Shortfall totalled <strong className="text-[var(--fy-rose)]">{fmtKgBare(totalDeficit)} kg</strong> and excess giveaway <strong className="text-[var(--fy-amber)]">{fmtKgBare(totalExcess)} kg</strong> across both shifts.
                </>,
              ]
            : [])
        }
      />

      {/* Focused Visual Comparison */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="overflow-hidden xl:col-span-6">
          <PanelHeader
            icon={Clock}
            title="Morning vs Night Comparison"
            description="Grouped reading counts for active filter scope"
          />
          <ChartContainer loading={loading && !data} empty={!m && !n} height={260}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={groupedChart}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="metric" tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} width={48} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11.5 }} />
                <Bar dataKey="Morning" fill="var(--chart-1)" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Night" fill="var(--chart-5)" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartContainer>
          <ChartInsightBar insight={ai.charts.shiftCompare} loading={ai.loading && totalWeighings > 0} />
        </Panel>

        <Panel className="overflow-hidden xl:col-span-6">
          <PanelHeader
            icon={Sun}
            title="Equal-Interval Subdivision"
            description="Readings and variance across equal slices of the selected period"
            actions={
              <Select
                aria-label="Interval count"
                value={intervalCount}
                onChange={(e) => setIntervalCount(Number(e.target.value))}
                className="h-7 text-[11.73px]"
              >
                <option value={2}>2 intervals</option>
                <option value={3}>3 intervals</option>
                <option value={4}>4 intervals</option>
                <option value={6}>6 intervals</option>
                <option value={8}>8 intervals</option>
              </Select>
            }
          />
          <ChartContainer loading={loading && !data} empty={!loading && (data?.intervals.length ?? 0) === 0} height={260}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(data?.intervals ?? []).map((iv) => ({
                  label: `Slice ${iv.SlotIdx + 1}`,
                  Underweight: iv.UnderCnt,
                  Overweight: iv.OverCnt,
                  Weighings: iv.Weighings,
                }))}
              >
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} width={44} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11.5 }} />
                <Bar dataKey="Underweight" fill="var(--danger)" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Overweight" fill="var(--warning)" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartContainer>
          <ChartInsightBar insight={ai.charts.intervals} loading={ai.loading && totalWeighings > 0} />
        </Panel>
      </div>

      {/* Footer Navigation Buttons */}
      <SectionFooterLinks
        label="Shift Tables & Tools"
        items={[
          {
            label: "Shift Variance Table",
            href: "/shifts/table",
            description: "Clean full-width table of highest-variance products by shift",
          },
          {
            label: "Custom Time Intervals",
            href: "/intervals",
            description: "Open custom LAG() interval breakdown tool",
          },
        ]}
      />
    </div>
  );
}
