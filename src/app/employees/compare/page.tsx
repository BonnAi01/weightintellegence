"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { GitCompareArrows, RefreshCw } from "lucide-react";
import {
  Button,
  ErrorBanner,
  PageHeader,
  Panel,
  PanelHeader,
  Select,
} from "@/components/ui/primitives";
import { SubBreadcrumbBar } from "@/components/ui/SubBreadcrumbBar";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { ChartContainer, ChartInsightBar, chartTooltipStyle } from "@/components/ui/ChartFrame";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { empLabel, fmtDateOnly, fmtInt, fmtKgBare, fmtPct } from "@/lib/format";

interface EmpRow {
  EmpCode: string;
  TotalWeighings: number;
  TotalWtKg: number;
  WithinCnt: number;
  UnderCnt: number;
  OverCnt: number;
  UnderDeficitKg: number;
  OverExcessKg: number;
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

export default function EmployeeComparePage() {
  const { settings, filters, buildQueryString } = usePortal();
  const [data, setData] = useState<EmpApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [empA, setEmpA] = useState("");
  const [empB, setEmpB] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v2/employees?${buildQueryString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load employees");
      const parsed = json as EmpApiResponse;
      setData(parsed);
      setErr(null);
      if (parsed.employees[0]) setEmpA((prev) => prev || parsed.employees[0].EmpCode || "__BLANK__");
      if (parsed.employees[1]) setEmpB((prev) => prev || parsed.employees[1].EmpCode || "__BLANK__");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load employees");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void load();
  }, [load]);

  const rowA = data?.employees.find((e) => (e.EmpCode || "__BLANK__") === empA) ?? null;
  const rowB = data?.employees.find((e) => (e.EmpCode || "__BLANK__") === empB) ?? null;

  const cmpChart =
    rowA && rowB
      ? [
          {
            metric: "Within Range %",
            [empLabel(rowA.EmpCode)]: Number((rowA.withinRangePct ?? 0).toFixed(1)),
            [empLabel(rowB.EmpCode)]: Number((rowB.withinRangePct ?? 0).toFixed(1)),
          },
          {
            metric: "Underweight %",
            [empLabel(rowA.EmpCode)]: Number((rowA.underweightPct ?? 0).toFixed(1)),
            [empLabel(rowB.EmpCode)]: Number((rowB.underweightPct ?? 0).toFixed(1)),
          },
          {
            metric: "Overweight %",
            [empLabel(rowA.EmpCode)]: Number((rowA.overweightPct ?? 0).toFixed(1)),
            [empLabel(rowB.EmpCode)]: Number((rowB.overweightPct ?? 0).toFixed(1)),
          },
        ]
      : [];

  const tol = settings.tolerancePercent;
  const periodLabel = periodText(filters.startDate, filters.endDate);

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!rowA || !rowB) return null;
    return {
      page: "Employee A vs B Comparison",
      period: periodLabel,
      tolerancePercent: tol,
      context: `${empLabel(rowA.EmpCode)}: ${rowA.TotalWeighings} readings, ${fmtKgBare(rowA.TotalWtKg)} kg, ${fmtPct(rowA.withinRangePct)} within, ${fmtPct(rowA.underweightPct)} under, ${fmtPct(rowA.overweightPct)} over vs ${empLabel(rowB.EmpCode)}: ${rowB.TotalWeighings} readings, ${fmtKgBare(rowB.TotalWtKg)} kg, ${fmtPct(rowB.withinRangePct)} within, ${fmtPct(rowB.underweightPct)} under, ${fmtPct(rowB.overweightPct)} over`,
      cards: [],
      charts: [
        {
          id: "compareChart",
          label: "Employee A vs B Comparison",
          data: `${empLabel(rowA.EmpCode)}(within=${fmtPct(rowA.withinRangePct)}, under=${fmtPct(rowA.underweightPct)}, over=${fmtPct(rowA.overweightPct)}) vs ${empLabel(rowB.EmpCode)}(within=${fmtPct(rowB.withinRangePct)}, under=${fmtPct(rowB.underweightPct)}, over=${fmtPct(rowB.overweightPct)})`,
        },
      ],
    };
  }, [rowA, rowB, periodLabel, tol]);

  const ai = useAiInsights(aiPayload);

  return (
    <div className="space-y-4">
      <SubBreadcrumbBar
        parent={{ label: "Employee Performance", href: "/employees" }}
        items={[
          { label: "Employee A vs B Comparison", href: "/employees/compare", icon: "compare", active: true },
          { label: "Weighing Volume by Operator", href: "/employees/volume", icon: "chart" },
          { label: "Employee Summary Table", href: "/employees/table", icon: "table" },
          { label: "Employee × Product Matrix", href: "/employees/matrix", icon: "matrix" },
        ]}
      />

      <PageHeader
        title="Employee A vs B Comparison"
        description={`Head-to-head accuracy and drift comparison between any two operators (tolerance ±${tol.toFixed(1)}%).`}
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
          icon={GitCompareArrows}
          title="Head-to-Head Tolerance Breakdown"
          description="Select two operators below to compare Within Range %, Underweight %, and Overweight %"
          actions={
            <div className="flex items-center gap-2">
              <Select value={empA} onChange={(e) => setEmpA(e.target.value)} aria-label="Employee A" className="h-8 text-[12.24px]">
                {(data?.employees ?? []).map((e) => (
                  <option key={e.EmpCode || "__BLANK__"} value={e.EmpCode || "__BLANK__"}>
                    {empLabel(e.EmpCode)}
                  </option>
                ))}
              </Select>
              <span className="text-[11.73px] font-semibold text-text-muted">vs</span>
              <Select value={empB} onChange={(e) => setEmpB(e.target.value)} aria-label="Employee B" className="h-8 text-[12.24px]">
                {(data?.employees ?? []).map((e) => (
                  <option key={e.EmpCode || "__BLANK__"} value={e.EmpCode || "__BLANK__"}>
                    {empLabel(e.EmpCode)}
                  </option>
                ))}
              </Select>
            </div>
          }
        />
        <ChartContainer
          loading={loading && !data}
          empty={!rowA || !rowB}
          emptyTitle="Select two employees"
          emptyDescription="At least two employees are required in the selected window for comparison."
          height={340}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={cmpChart} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="metric" tick={{ fill: "var(--chart-axis)", fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "var(--chart-axis)", fontSize: 11.5 }} width={42} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {rowA ? <Bar dataKey={empLabel(rowA.EmpCode)} fill="var(--chart-1)" radius={[2, 2, 0, 0]} /> : null}
              {rowB ? <Bar dataKey={empLabel(rowB.EmpCode)} fill="var(--chart-5)" radius={[2, 2, 0, 0]} /> : null}
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
        <ChartInsightBar insight={ai.charts.compareChart} loading={ai.loading && Boolean(rowA && rowB)} />
      </Panel>

      <SummaryBox
        title="Comparison Summary"
        badge={`${periodLabel} · ±${tol.toFixed(1)}%`}
        source={ai.source}
        model={ai.model}
        loading={(loading && !data) || (ai.loading && !ai.summary)}
        emptyMessage={!loading && (!rowA || !rowB) ? "At least two operators are needed for a head-to-head comparison." : undefined}
        lines={
          ai.summary ??
          (rowA && rowB
            ? [
                `${empLabel(rowA.EmpCode)} (${fmtInt(rowA.TotalWeighings)} readings) achieved ${fmtPct(rowA.withinRangePct)} within range vs ${empLabel(rowB.EmpCode)} (${fmtInt(rowB.TotalWeighings)} readings) at ${fmtPct(rowB.withinRangePct)}.`,
                `Compare underweight and overweight shares alongside product mix before coaching.`,
              ]
            : [])
        }
      />
    </div>
  );
}
