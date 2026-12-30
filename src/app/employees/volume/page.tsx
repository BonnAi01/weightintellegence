"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, RefreshCw } from "lucide-react";
import {
  Button,
  ErrorBanner,
  PageHeader,
  Panel,
  PanelHeader,
} from "@/components/ui/primitives";
import { SubBreadcrumbBar } from "@/components/ui/SubBreadcrumbBar";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { ChartContainer, ChartInsightBar, chartTooltipStyle } from "@/components/ui/ChartFrame";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { empLabel, fmtDateOnly, fmtInt, fmtPct } from "@/lib/format";

interface EmpRow {
  EmpCode: string;
  TotalWeighings: number;
  TotalWtKg: number;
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

export default function EmployeeVolumePage() {
  const { settings, filters, buildQueryString } = usePortal();
  const [data, setData] = useState<EmpApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v2/employees?${buildQueryString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load operator volume");
      setData(json as EmpApiResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load operator volume");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void load();
  }, [load]);

  const chartData = useMemo(
    () =>
      [...(data?.employees ?? [])]
        .sort((a, b) => b.TotalWeighings - a.TotalWeighings)
        .map((e) => ({
          label: empLabel(e.EmpCode),
          Weighings: e.TotalWeighings,
          TotalKg: Number(e.TotalWtKg.toFixed(1)),
          WithinPct: Number((e.withinRangePct ?? 0).toFixed(1)),
        })),
    [data]
  );

  const tol = settings.tolerancePercent;
  const periodLabel = periodText(filters.startDate, filters.endDate);
  const totalReadings = chartData.reduce((a, r) => a + r.Weighings, 0);

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (chartData.length === 0) return null;
    const top = chartData[0];
    const share = totalReadings > 0 ? ((top.Weighings / totalReadings) * 100).toFixed(1) : "0";
    return {
      page: "Weighing Volume by Operator",
      period: periodLabel,
      tolerancePercent: tol,
      context: `Total readings=${totalReadings}, operators=${chartData.length}, top operator=${top.label} (${share}% share)`,
      cards: [],
      charts: [
        {
          id: "volumeChart",
          label: "Weighing Volume by Operator",
          data: chartData.slice(0, 6).map((r) => `${r.label}:${r.Weighings}(${r.WithinPct}%)`).join(", "),
        },
      ],
    };
  }, [chartData, totalReadings, periodLabel, tol]);

  const ai = useAiInsights(aiPayload);

  return (
    <div className="space-y-4">
      <SubBreadcrumbBar
        parent={{ label: "Employee Performance", href: "/employees" }}
        items={[
          { label: "Employee A vs B Comparison", href: "/employees/compare", icon: "compare" },
          { label: "Weighing Volume by Operator", href: "/employees/volume", icon: "chart", active: true },
          { label: "Employee Summary Table", href: "/employees/table", icon: "table" },
          { label: "Employee × Product Matrix", href: "/employees/matrix", icon: "matrix" },
        ]}
      />

      <PageHeader
        title="Weighing Volume by Operator"
        description="Total readings completed per operator in active filter scope. High share can indicate line concentration."
        actions={
          <Button variant="secondary" size="md" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <GlobalFilterBar />

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      <Panel className="overflow-hidden">
        <PanelHeader
          icon={BarChart3}
          title={`Operator Volume (${fmtInt(totalReadings)} total readings)`}
          description="Sorted from highest to lowest reading count"
        />
        <ChartContainer
          loading={loading && !data}
          empty={!loading && chartData.length === 0}
          height={360}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} width={48} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Bar dataKey="Weighings" name="Weighings" fill="var(--accent)" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
        <ChartInsightBar insight={ai.charts.volumeChart} loading={ai.loading && chartData.length > 0} />
      </Panel>

      <SummaryBox
        title="Volume Distribution Summary"
        badge={`${periodLabel} · ±${tol.toFixed(1)}%`}
        source={ai.source}
        model={ai.model}
        loading={(loading && !data) || (ai.loading && !ai.summary)}
        emptyMessage={!loading && chartData.length === 0 ? "No operator readings matched the active filters." : undefined}
        lines={
          ai.summary ??
          (chartData.length > 0
            ? [
                `${chartData.length} operators recorded ${fmtInt(totalReadings)} weighings; lead operator ${chartData[0].label} completed ${fmtInt(chartData[0].Weighings)} (${fmtPct(chartData[0].WithinPct)} within range).`,
                "Review whether workload concentration matches shift staffing and line assignments.",
              ]
            : [])
        }
      />
    </div>
  );
}
