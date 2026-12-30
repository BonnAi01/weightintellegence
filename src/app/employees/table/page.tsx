"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import {
  Button,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Panel,
  PanelHeader,
  TableSkeleton,
} from "@/components/ui/primitives";
import { SubBreadcrumbBar } from "@/components/ui/SubBreadcrumbBar";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import { empLabel, fmtInt, fmtKgBare, fmtPct, fmtSignedPct } from "@/lib/format";

interface EmpRow {
  EmpCode: string;
  TotalWeighings: number;
  ValidMapped: number;
  DistinctPrds: number;
  TotalWtKg: number;
  AvgWt: number | null;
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

export default function EmployeeSummaryTablePage() {
  const { settings, updateFilters, buildQueryString } = usePortal();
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

  const exportCsv = () => {
    const rows = data?.employees ?? [];
    const header = ["EmpCode", "Weighings", "Products", "Batches", "TotalKG", "AvgVarPct", "UnderCnt", "WithinCnt", "OverCnt", "WithinPct", "DeficitKG", "ExcessKG"];
    const lines = [
      header.join(","),
      ...rows.map((e) =>
        [
          empLabel(e.EmpCode),
          e.TotalWeighings,
          e.DistinctPrds,
          e.Batches,
          e.TotalWtKg.toFixed(3),
          e.AvgVarPct?.toFixed(2) ?? "",
          e.UnderCnt,
          e.WithinCnt,
          e.OverCnt,
          e.withinRangePct?.toFixed(1) ?? "",
          e.UnderDeficitKg.toFixed(3),
          e.OverExcessKg.toFixed(3),
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bonn-employee-summary.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <SubBreadcrumbBar
        parent={{ label: "Employee Performance", href: "/employees" }}
        items={[
          { label: "Employee A vs B Comparison", href: "/employees/compare", icon: "compare" },
          { label: "Weighing Volume by Operator", href: "/employees/volume", icon: "chart" },
          { label: "Employee Summary Table", href: "/employees/table", icon: "table", active: true },
          { label: "Employee × Product Matrix", href: "/employees/matrix", icon: "matrix" },
        ]}
      />

      <PageHeader
        title="Employee Summary Table"
        description={`Tolerance ±${settings.tolerancePercent.toFixed(1)}%. Click any employee code to apply them as a global filter across the portal.`}
        actions={
          <>
            <Button variant="secondary" size="md" onClick={exportCsv} disabled={(data?.employees.length ?? 0) === 0}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </Button>
            <Button variant="secondary" size="md" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
          </>
        }
      />

      <GlobalFilterBar />

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      <Panel className="overflow-hidden">
        <PanelHeader
          title={`Operators (${fmtInt(data?.employees.length ?? 0)})`}
          description="Counts reflect workload & product mix, not efficiency alone"
        />
        <div className="overflow-x-auto">
          {loading && !data ? (
            <TableSkeleton rows={10} cols={10} />
          ) : (data?.employees.length ?? 0) === 0 ? (
            <EmptyState title="No employee activity" description="Adjust filters to inspect employees." />
          ) : (
            <table className="w-full border-collapse text-left text-[12.75px]">
              <thead className="bg-surface-elevated border-b border-border text-[11.73px] font-semibold uppercase tracking-[0.03em] text-text-secondary">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Employee</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Weighings</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Products</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Batches</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Total KG</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Avg Var %</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Under</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Within</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Over</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Deficit / Excess KG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {data?.employees.map((e) => (
                  <tr key={e.EmpCode || "__BLANK__"} className="hover:bg-surface-hover transition-colors">
                    <td className="px-4 py-2.5 font-mono font-medium">
                      <button
                        type="button"
                        onClick={() => updateFilters({ empCode: e.EmpCode || "__BLANK__" })}
                        className="text-accent-text hover:underline cursor-pointer"
                      >
                        {empLabel(e.EmpCode)}
                      </button>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular font-medium">{fmtInt(e.TotalWeighings)}</td>
                    <td className="px-2 py-2.5 text-right font-mono tabular text-text-secondary">{fmtInt(e.DistinctPrds)}</td>
                    <td className="px-2 py-2.5 text-right font-mono tabular text-text-secondary">{fmtInt(e.Batches)}</td>
                    <td className="px-2 py-2.5 text-right font-mono tabular">{fmtKgBare(e.TotalWtKg)}</td>
                    <td className="px-2 py-2.5 text-right font-mono tabular">{fmtSignedPct(e.AvgVarPct)}</td>
                    <td className="px-2 py-2.5 text-right font-mono tabular text-danger-text">
                      {fmtInt(e.UnderCnt)} <span className="text-[11.22px]">({fmtPct(e.underweightPct)})</span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular text-success-text">
                      {fmtInt(e.WithinCnt)} <span className="text-[11.22px]">({fmtPct(e.withinRangePct)})</span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular text-warning-text">
                      {fmtInt(e.OverCnt)} <span className="text-[11.22px]">({fmtPct(e.overweightPct)})</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular whitespace-nowrap">
                      <span className="text-danger-text">{fmtKgBare(e.UnderDeficitKg)}</span>
                      <span className="text-text-disabled"> / </span>
                      <span className="text-warning-text">{fmtKgBare(e.OverExcessKg)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Panel>
    </div>
  );
}
