"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Award, RefreshCw, Users, Zap } from "lucide-react";
import { Button, ErrorBanner, PageHeader } from "@/components/ui/primitives";
import { KPIStatCard } from "@/components/ui/KPIStatCard";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { SectionFooterLinks } from "@/components/ui/SubBreadcrumbBar";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { empLabel, fmtDateOnly, fmtInt, fmtKg, fmtKgBare, fmtPct } from "@/lib/format";

interface EmpRow {
  EmpCode: string;
  TotalWeighings: number;
  ValidMapped: number;
  DistinctPrds: number;
  TotalWtKg: number;
  AvgVarPct: number | null;
  UnderCnt: number;
  OverCnt: number;
  WithinCnt: number;
  UnderDeficitKg: number;
  OverExcessKg: number;
  Batches: number;
  underweightPct: number | null;
  overweightPct: number | null;
  withinRangePct: number | null;
}

interface EmpApiResponse {
  serverTime: string;
  employees: EmpRow[];
}

function periodText(startIso: string, endIso: string): string {
  if (startIso === endIso) return fmtDateOnly(startIso);
  return `${fmtDateOnly(startIso).replace(/\s+\d{4}$/, "")} – ${fmtDateOnly(endIso)}`;
}

export default function EmployeesPage() {
  const { settings, filters, buildQueryString } = usePortal();
  const [data, setData] = useState<EmpApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v2/employees?${buildQueryString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load employees");
      setData(json as EmpApiResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load employees");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const list = data?.employees ?? [];
    if (list.length === 0) return null;

    const totalWeighings = list.reduce((a, e) => a + e.TotalWeighings, 0);
    const totalKg = list.reduce((a, e) => a + e.TotalWtKg, 0);
    const totalValid = list.reduce((a, e) => a + e.ValidMapped, 0);
    const totalWithin = list.reduce((a, e) => a + e.WithinCnt, 0);
    const overallWithinPct = totalValid > 0 ? (totalWithin / totalValid) * 100 : null;

    const topVolume = [...list].sort((a, b) => b.TotalWeighings - a.TotalWeighings)[0] ?? null;

    const qualifying = list.filter((e) => e.ValidMapped >= 10 && e.withinRangePct !== null);
    const bestPool = qualifying.length > 0 ? qualifying : list.filter((e) => e.withinRangePct !== null);
    const bestAccuracy =
      [...bestPool].sort((a, b) => (b.withinRangePct ?? 0) - (a.withinRangePct ?? 0))[0] ?? null;

    const highestDrift =
      [...list].sort(
        (a, b) => b.UnderDeficitKg + b.OverExcessKg - (a.UnderDeficitKg + a.OverExcessKg)
      )[0] ?? null;

    return {
      count: list.length,
      totalWeighings,
      totalKg,
      overallWithinPct,
      topVolume,
      bestAccuracy,
      highestDrift,
    };
  }, [data]);

  const tol = settings.tolerancePercent;
  const periodLabel = periodText(filters.startDate, filters.endDate);

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!stats) return null;
    return {
      page: "Employee Performance",
      period: periodLabel,
      tolerancePercent: tol,
      context: `Overall accuracy=${fmtPct(stats.overallWithinPct)}; total weighings=${stats.totalWeighings}; product mix affects counts`,
      cards: [
        { id: "activeEmployees", label: "Active Employees", value: fmtInt(stats.count), note: `${stats.totalWeighings} weighings, ${fmtInt(stats.totalKg)} kg` },
        { id: "bestAccuracy", label: "Highest Accuracy Operator", value: stats.bestAccuracy ? fmtPct(stats.bestAccuracy.withinRangePct) : "—", note: stats.bestAccuracy ? empLabel(stats.bestAccuracy.EmpCode) : undefined },
        { id: "topOutput", label: "Top Output Operator", value: stats.topVolume ? fmtInt(stats.topVolume.TotalWeighings) : "—", note: stats.topVolume ? `${empLabel(stats.topVolume.EmpCode)}, ${stats.topVolume.DistinctPrds} SKUs` : undefined },
        { id: "highestGap", label: "Highest Weight Gap", value: stats.highestDrift ? fmtKg(stats.highestDrift.UnderDeficitKg + stats.highestDrift.OverExcessKg) : "—", note: stats.highestDrift ? empLabel(stats.highestDrift.EmpCode) : undefined },
      ],
    };
  }, [stats, periodLabel, tol]);

  const ai = useAiInsights(aiPayload);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Employee Performance"
        description={`Key operator KPIs, AI summary, and drill-down views (tolerance ±${tol.toFixed(1)}%).`}
        actions={
          <Button variant="secondary" size="md" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <GlobalFilterBar />

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      {/* Best 4 Feature-Engineered Employee KPIs */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KPIStatCard
          hero
          href="/employees/table"
          icon={Users}
          label="Active Employees"
          value={stats ? fmtInt(stats.count) : "—"}
          loading={loading && !data}
          supporting={
            stats
              ? `${fmtInt(stats.totalWeighings)} weighings · ${fmtInt(stats.totalKg)} kg`
              : "Operators in scope"
          }
          insight={ai.cards.activeEmployees}
          insightLoading={ai.loading && Boolean(stats)}
          tooltip="Count of unique employees with weighing readings in the filtered window"
        />
        <KPIStatCard
          icon={Award}
          label="Highest Accuracy Operator"
          value={stats?.bestAccuracy ? fmtPct(stats.bestAccuracy.withinRangePct) : "—"}
          loading={loading && !data}
          valueTone="success"
          progressPct={stats?.bestAccuracy?.withinRangePct ?? null}
          supporting={
            stats?.bestAccuracy
              ? `Operator ${empLabel(stats.bestAccuracy.EmpCode)} · ${fmtInt(stats.bestAccuracy.WithinCnt)} on target`
              : "No qualifying operator"
          }
          insight={ai.cards.bestAccuracy}
          insightLoading={ai.loading && Boolean(stats)}
          tooltip="Highest within-range percentage among operators (min 10 valid weighings when available)"
        />
        <KPIStatCard
          icon={Zap}
          label="Top Output Operator"
          value={stats?.topVolume ? fmtInt(stats.topVolume.TotalWeighings) : "—"}
          loading={loading && !data}
          supporting={
            stats?.topVolume
              ? `Operator ${empLabel(stats.topVolume.EmpCode)} · ${fmtInt(stats.topVolume.DistinctPrds)} products`
              : "No output recorded"
          }
          insight={ai.cards.topOutput}
          insightLoading={ai.loading && Boolean(stats)}
          tooltip="Operator who logged the highest number of weighings in the selected window"
        />
        <KPIStatCard
          icon={AlertTriangle}
          label="Highest Weight Gap"
          value={
            stats?.highestDrift
              ? fmtKg(stats.highestDrift.UnderDeficitKg + stats.highestDrift.OverExcessKg)
              : "—"
          }
          loading={loading && !data}
          valueTone="warning"
          supporting={
            stats?.highestDrift
              ? `Operator ${empLabel(stats.highestDrift.EmpCode)} · ${fmtKgBare(stats.highestDrift.UnderDeficitKg)} def / ${fmtKgBare(stats.highestDrift.OverExcessKg)} exc`
              : "No variance gap"
          }
          insight={ai.cards.highestGap}
          insightLoading={ai.loading && Boolean(stats)}
          tooltip="Operator with the largest combined shortfall + excess kg across assigned products"
        />
      </div>

      {/* 3-Line Dynamic AI Summary */}
      <SummaryBox
        title="Employee Summary"
        badge={`${periodLabel} · ±${tol.toFixed(1)}%`}
        source={ai.source}
        model={ai.model}
        loading={(loading && !data) || (ai.loading && !ai.summary)}
        emptyMessage={
          !loading && !stats
            ? "No employee weighing records matched the selected filters. Widen the date range or reset the filters above."
            : undefined
        }
        lines={
          ai.summary ??
          (stats
            ? [
                <>
                  <strong className="font-semibold text-text-primary">{fmtInt(stats.count)} employees</strong> completed <strong className="font-semibold text-text-primary">{fmtInt(stats.totalWeighings)} weighings</strong> ({fmtInt(stats.totalKg)} kg), keeping <strong className="text-[var(--fy-text)]">{fmtPct(stats.overallWithinPct)}</strong> on target.
                </>,
                <>
                  {stats.topVolume ? `Top volume: ${empLabel(stats.topVolume.EmpCode)} (${fmtInt(stats.topVolume.TotalWeighings)}). ` : ""}
                  {stats.bestAccuracy ? `Best accuracy: ${empLabel(stats.bestAccuracy.EmpCode)} (${fmtPct(stats.bestAccuracy.withinRangePct)}).` : ""}
                </>,
              ]
            : [])
        }
      />

      {/* Premium Action Button Cards to Dedicated Sub-Breadcrumb Pages */}
      <SectionFooterLinks
        label="Employee Comparisons & Data Tables"
        items={[
          {
            label: "Employee A vs B Comparison",
            href: "/employees/compare",
            icon: "compare",
            description: "Head-to-head accuracy & drift chart",
          },
          {
            label: "Weighing Volume by Operator",
            href: "/employees/volume",
            icon: "chart",
            description: "Operator output distribution chart",
          },
          {
            label: "Employee Summary Table",
            href: "/employees/table",
            icon: "table",
            description: "Full-width operator KPIs & CSV export",
          },
          {
            label: "Employee × Product Matrix",
            href: "/employees/matrix",
            icon: "matrix",
            description: "Output & status split by SKU",
          },
        ]}
      />
    </div>
  );
}
