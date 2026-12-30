"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  RefreshCw,
  Scale,
  TrendingDown,
} from "lucide-react";
import {
  Button,
  ErrorBanner,
  PageHeader,
  Panel,
  PanelHeader,
} from "@/components/ui/primitives";
import { KPIStatCard } from "@/components/ui/KPIStatCard";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { SectionFooterLinks } from "@/components/ui/SubBreadcrumbBar";
import { ChartContainer, ChartInsightBar, chartTooltipStyle } from "@/components/ui/ChartFrame";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { cn, fmtDateOnly, fmtInt, fmtKg, fmtKgBare, fmtPct } from "@/lib/format";
import type { CoreKpiBlock } from "@/lib/kpi-engine";

interface VarianceResponse {
  serverTime: string;
  summary: CoreKpiBlock;
  histogram: Array<{ Bucket: string; MinPct: number; Cnt: number }>;
  productImpact: Array<{
    PrdCode: string;
    PrdName: string | null;
    TotalWeighings: number;
    UnderCnt: number;
    OverCnt: number;
    WithinCnt: number;
    UnderDeficitKg: number;
    OverExcessKg: number;
    AvgVarPct: number | null;
  }>;
  dailyTrend: Array<{
    Day: string;
    TotalWeighings: number;
    UnderCnt: number;
    OverCnt: number;
    WithinCnt: number;
    OutsidePct: number | null;
    UnderDeficitKg: number;
    OverExcessKg: number;
  }>;
}

const TOL_PRESETS = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0];

function periodText(startIso: string, endIso: string): string {
  if (startIso === endIso) return fmtDateOnly(startIso);
  return `${fmtDateOnly(startIso).replace(/\s+\d{4}$/, "")} – ${fmtDateOnly(endIso)}`;
}

export default function VariancePage() {
  const { settings, filters, updateSettings, buildQueryString } = usePortal();
  const [data, setData] = useState<VarianceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v2/variance?${buildQueryString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load weight variance");
      setData(json as VarianceResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load weight variance");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void load();
  }, [load]);

  const s = data?.summary;
  const tol = settings.tolerancePercent;
  const topImpactPrd = data?.productImpact[0] ?? null;
  const outsidePct =
    s && s.validMappedWeighings > 0
      ? ((s.underweightCount + s.overweightCount) / s.validMappedWeighings) * 100
      : null;
  const periodLabel = periodText(filters.startDate, filters.endDate);

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!s || s.validMappedWeighings === 0) return null;
    return {
      page: "Weight Variance",
      period: periodLabel,
      tolerancePercent: tol,
      context: `Outside tolerance=${fmtPct(outsidePct)}; top impact product=${topImpactPrd ? `${topImpactPrd.PrdCode} ${topImpactPrd.PrdName ?? ""} (${(topImpactPrd.UnderDeficitKg + topImpactPrd.OverExcessKg).toFixed(3)} kg)` : "none"}`,
      cards: [
        { id: "inTolRate", label: "In-Tolerance Rate", value: fmtPct(s.withinRangePct), note: `${s.withinRangeCount} of ${s.validMappedWeighings}` },
        { id: "underRate", label: "Underweight Rate", value: fmtPct(s.underweightPct), note: `${s.underweightCount} below -${tol}%` },
        { id: "deficitImpact", label: "Total Deficit Impact", value: fmtKg(s.underweightImpactKg), note: "shortfall kg" },
        { id: "excessImpact", label: "Total Excess Impact", value: fmtKg(s.overweightImpactKg), note: "giveaway kg" },
      ],
      charts: [
        {
          id: "histogram",
          label: "Weight Variation Distribution",
          data: (data?.histogram ?? []).slice(0, 6).map((h) => `${h.Bucket}:${h.Cnt}`).join(", "),
        },
        {
          id: "dailyTrend",
          label: "Daily Outside-Tolerance Trend",
          data: (data?.dailyTrend ?? []).slice(-5).map((d) => `${d.Day.slice(5)}(${d.OutsidePct?.toFixed(1) ?? 0}%)`).join(", "),
        },
      ],
    };
  }, [s, outsidePct, topImpactPrd, data?.histogram, data?.dailyTrend, periodLabel, tol]);

  const ai = useAiInsights(aiPayload);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Weight Variance"
        description="Tolerance classification and shortfall vs giveaway impact against each product's standard target weight."
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-[2px] border border-border bg-surface-elevated p-0.5">
              {TOL_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => updateSettings({ tolerancePercent: p })}
                  className={cn(
                    "h-7 rounded-[2px] px-2 text-[11.73px] font-mono font-medium cursor-pointer transition-colors",
                    Math.abs(tol - p) < 0.001
                      ? "fy-primary text-[#f2f8f4]"
                      : "text-text-secondary hover:text-text-primary"
                  )}
                >
                  ±{p.toFixed(1)}%
                </button>
              ))}
            </div>
            <Button variant="secondary" size="md" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
          </div>
        }
      />

      <GlobalFilterBar />

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      {/* Best 4 Feature-Engineered Variance KPIs */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KPIStatCard
          hero
          href="/variance/table"
          icon={CheckCircle2}
          label="In-Tolerance Rate"
          value={s ? fmtPct(s.withinRangePct) : "—"}
          loading={loading && !s}
          progressPct={s?.withinRangePct ?? null}
          supporting={
            s
              ? `${fmtInt(s.withinRangeCount)} of ${fmtInt(s.validMappedWeighings)} within ±${tol.toFixed(1)}%`
              : `Tolerance ±${tol.toFixed(1)}%`
          }
          insight={ai.cards.inTolRate}
          insightLoading={ai.loading && Boolean(s)}
          tooltip="Share of valid weighings falling inside Target × (1 ± tolerance)"
        />
        <KPIStatCard
          icon={TrendingDown}
          label="Underweight Rate"
          value={s ? fmtPct(s.underweightPct) : "—"}
          loading={loading && !s}
          valueTone="danger"
          progressPct={s?.underweightPct ?? null}
          supporting={
            s ? `${fmtInt(s.underweightCount)} readings below −${tol.toFixed(1)}%` : "Below tolerance limit"
          }
          insight={ai.cards.underRate}
          insightLoading={ai.loading && Boolean(s)}
          tooltip="Share of valid weighings strictly below Target × (1 − tolerance)"
        />
        <KPIStatCard
          icon={ArrowDownToLine}
          label="Total Deficit Impact"
          value={s ? fmtKg(s.underweightImpactKg) : "—"}
          loading={loading && !s}
          valueTone="danger"
          supporting="SUM(Target − Actual) shortfall"
          insight={ai.cards.deficitImpact}
          insightLoading={ai.loading && Boolean(s)}
          tooltip="Cumulative weight missing below target across underweight readings only"
        />
        <KPIStatCard
          icon={ArrowUpFromLine}
          label="Total Excess Impact"
          value={s ? fmtKg(s.overweightImpactKg) : "—"}
          loading={loading && !s}
          valueTone="warning"
          supporting="SUM(Actual − Target) giveaway"
          insight={ai.cards.excessImpact}
          insightLoading={ai.loading && Boolean(s)}
          tooltip="Cumulative extra weight above target across overweight readings only"
        />
      </div>

      {/* Simple-Language Dynamic Summary */}
      <SummaryBox
        title="Variance Summary"
        badge={`${periodLabel} · ±${tol.toFixed(1)}%`}
        source={ai.source}
        model={ai.model}
        loading={(loading && !s) || (ai.loading && !ai.summary)}
        emptyMessage={
          !loading && (!s || s.validMappedWeighings === 0)
            ? "No mapped weight readings matched the selected filters. Adjust the date range or reset filters above."
            : undefined
        }
        action={{ label: "Product Impact Table", href: "/variance/table" }}
        lines={
          ai.summary ??
          (s && s.validMappedWeighings > 0
            ? [
                <>
                  Out of <strong className="font-semibold text-text-primary">{fmtInt(s.validMappedWeighings)} readings</strong>, <strong className="text-[var(--fy-text)]">{fmtPct(s.withinRangePct)}</strong> stayed on target and <strong className="text-[var(--fy-amber)]">{fmtPct(outsidePct)}</strong> fell outside ±{tol.toFixed(1)}%.
                </>,
                <>
                  Shortfall: <strong className="text-[var(--fy-rose)]">{fmtKgBare(s.underweightImpactKg)} kg</strong> · Giveaway: <strong className="text-[var(--fy-amber)]">{fmtKgBare(s.overweightImpactKg)} kg</strong>.
                </>,
              ]
            : [])
        }
      />

      {/* Focused Visual Charts (Table lives on /variance/table) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel className="overflow-hidden">
          <PanelHeader
            icon={Scale}
            title="Weight Variation Distribution"
            description="Red = below −tol · Green = within ±tol · Amber = above +tol"
          />
          <ChartContainer loading={loading && !data} empty={!loading && (data?.histogram.length ?? 0) === 0} height={270}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.histogram ?? []} margin={{ top: 6, right: 12, left: 0, bottom: 10 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="Bucket" tick={{ fill: "var(--chart-axis)", fontSize: 10.5 }} axisLine={false} tickLine={false} angle={-20} textAnchor="end" height={42} />
                <YAxis tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} width={46} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Bar dataKey="Cnt" name="Readings" radius={[2, 2, 0, 0]}>
                  {(data?.histogram ?? []).map((h, i) => {
                    const color =
                      h.MinPct + 0.5 < -tol
                        ? "var(--danger)"
                        : h.MinPct >= tol
                        ? "var(--warning)"
                        : "var(--success)";
                    return <Cell key={i} fill={color} fillOpacity={0.85} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartContainer>
          <ChartInsightBar insight={ai.charts.histogram} loading={ai.loading && Boolean(s)} />
        </Panel>

        <Panel className="overflow-hidden">
          <PanelHeader
            icon={Activity}
            title="Daily Outside-Tolerance Trend"
            description="Deficit/Excess KG bars + Outside-Tolerance % line"
          />
          <ChartContainer loading={loading && !data} empty={!loading && (data?.dailyTrend.length ?? 0) === 0} height={270}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data?.dailyTrend ?? []} margin={{ top: 6, right: 12, left: 0, bottom: 2 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="Day" tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} axisLine={false} tickLine={false} />
                <YAxis yAxisId="l" tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} width={42} axisLine={false} tickLine={false} />
                <YAxis yAxisId="r" orientation="right" tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} width={42} axisLine={false} tickLine={false} tickFormatter={(v) => `${Number(v).toFixed(0)}%`} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Bar yAxisId="l" dataKey="UnderDeficitKg" name="Deficit (kg)" fill="var(--danger)" radius={[2, 2, 0, 0]} />
                <Bar yAxisId="l" dataKey="OverExcessKg" name="Excess (kg)" fill="var(--warning)" radius={[2, 2, 0, 0]} />
                <Line yAxisId="r" type="monotone" dataKey="OutsidePct" name="Outside Tol %" stroke="var(--accent)" strokeWidth={2} dot={{ r: 2.5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartContainer>
          <ChartInsightBar insight={ai.charts.dailyTrend} loading={ai.loading && Boolean(s)} />
        </Panel>
      </div>

      {/* Footer Navigation Button to Dedicated Table Sub-Page */}
      <SectionFooterLinks
        label="Variance Data Table"
        items={[
          {
            label: "Product Impact Table",
            href: "/variance/table",
            description: "Clean full-width table of Top 15 products by combined Deficit + Excess KG",
          },
        ]}
      />
    </div>
  );
}
