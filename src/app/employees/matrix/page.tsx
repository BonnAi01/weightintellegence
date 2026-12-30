"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw, Search } from "lucide-react";
import {
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Panel,
  PanelHeader,
  TableSkeleton,
} from "@/components/ui/primitives";
import { SubBreadcrumbBar } from "@/components/ui/SubBreadcrumbBar";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import { empLabel, fmtInt, fmtKgBare, fmtPct } from "@/lib/format";

interface MatrixRow {
  EmpCode: string;
  PrdCode: string;
  PrdName: string | null;
  Weighings: number;
  AvgWt: number | null;
  UnderCnt: number;
  OverCnt: number;
  WithinCnt: number;
}

interface MatrixApiResponse {
  serverTime: string;
  matrix: MatrixRow[];
}

export default function EmployeeProductMatrixPage() {
  const { settings, buildQueryString } = usePortal();
  const [data, setData] = useState<MatrixApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v2/employees?${buildQueryString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load matrix");
      setData(json as MatrixApiResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load matrix");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => {
    const base = data?.matrix ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (m) =>
        empLabel(m.EmpCode).toLowerCase().includes(q) ||
        m.PrdCode.toLowerCase().includes(q) ||
        (m.PrdName ?? "").toLowerCase().includes(q)
    );
  }, [data, search]);

  const exportCsv = () => {
    const header = ["EmpCode", "PrdCode", "PrdName", "Weighings", "AvgKG", "WithinCnt", "UnderCnt", "OverCnt"];
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
    };
    const lines = [
      header.join(","),
      ...rows.map((m) =>
        [
          empLabel(m.EmpCode),
          m.PrdCode,
          m.PrdName,
          m.Weighings,
          m.AvgWt?.toFixed(3) ?? "",
          m.WithinCnt,
          m.UnderCnt,
          m.OverCnt,
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bonn-employee-product-matrix.csv";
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
          { label: "Employee Summary Table", href: "/employees/table", icon: "table" },
          { label: "Employee × Product Matrix", href: "/employees/matrix", icon: "matrix", active: true },
        ]}
      />

      <PageHeader
        title="Employee × Product Matrix"
        description={`Top 60 employee–product pairings in selected scope (tolerance ±${settings.tolerancePercent.toFixed(1)}%).`}
        actions={
          <>
            <Button variant="secondary" size="md" onClick={exportCsv} disabled={rows.length === 0}>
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
          title={`Pairings (${fmtInt(rows.length)})`}
          description="Operator output and weight status split by individual SKU"
          actions={
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee or SKU…"
                aria-label="Search matrix"
                className="h-8 w-52 pl-8 text-[12.24px]"
              />
            </div>
          }
        />
        <div className="overflow-x-auto">
          {loading && !data ? (
            <TableSkeleton rows={12} cols={7} />
          ) : rows.length === 0 ? (
            <EmptyState title="No pairings match filters" description="Adjust filters or clear your search query." />
          ) : (
            <table className="w-full border-collapse text-left text-[12.75px]">
              <thead className="bg-surface-elevated border-b border-border text-[11.73px] font-semibold uppercase tracking-[0.03em] text-text-secondary">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Employee</th>
                  <th scope="col" className="px-2 py-2.5">Product</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Weighings</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Avg KG</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Within %</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Under</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Over</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {rows.map((m, idx) => {
                  const total = m.WithinCnt + m.UnderCnt + m.OverCnt;
                  const withinPct = total > 0 ? (m.WithinCnt / total) * 100 : null;
                  return (
                    <tr key={`${m.EmpCode}-${m.PrdCode}-${idx}`} className="hover:bg-surface-hover transition-colors">
                      <td className="px-4 py-2 font-mono font-medium">{empLabel(m.EmpCode)}</td>
                      <td className="px-2 py-2 max-w-[320px] truncate">
                        <span className="font-mono text-text-secondary">{m.PrdCode}</span> {m.PrdName ?? "—"}
                      </td>
                      <td className="px-2 py-2 text-right font-mono tabular font-medium">{fmtInt(m.Weighings)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular">{fmtKgBare(m.AvgWt)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular text-success-text">{fmtPct(withinPct)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular text-danger-text">{fmtInt(m.UnderCnt)}</td>
                      <td className="px-4 py-2 text-right font-mono tabular text-warning-text">{fmtInt(m.OverCnt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </Panel>
    </div>
  );
}
