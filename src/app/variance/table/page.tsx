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
import { fmtInt, fmtKgBare, fmtSignedPct } from "@/lib/format";

interface VarianceTableResponse {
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
}

export default function VarianceTablePage() {
  const { settings, buildQueryString } = usePortal();
  const [data, setData] = useState<VarianceTableResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v2/variance?${buildQueryString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load variance impact table");
      setData(json as VarianceTableResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load variance impact table");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void load();
  }, [load]);

  const exportCsv = () => {
    const rows = data?.productImpact ?? [];
    const header = ["PrdCode", "PrdName", "Weighings", "Under", "Within", "Over", "DeficitKG", "ExcessKG", "AvgVarPct"];
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
    };
    const lines = [
      header.join(","),
      ...rows.map((p) =>
        [
          p.PrdCode,
          p.PrdName,
          p.TotalWeighings,
          p.UnderCnt,
          p.WithinCnt,
          p.OverCnt,
          p.UnderDeficitKg.toFixed(3),
          p.OverExcessKg.toFixed(3),
          p.AvgVarPct?.toFixed(2) ?? "",
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bonn-product-impact-variance.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <SubBreadcrumbBar
        parent={{ label: "Weight Variance", href: "/variance" }}
        items={[
          { label: "Product Impact Table", href: "/variance/table", active: true },
        ]}
      />

      <PageHeader
        title="Product-Wise Weight Impact Table"
        description={`Top 15 products by combined Deficit + Excess KG (tolerance ±${settings.tolerancePercent.toFixed(1)}%).`}
        actions={
          <>
            <Button variant="secondary" size="md" onClick={exportCsv} disabled={(data?.productImpact.length ?? 0) === 0}>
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
          title={`Product Impact (${fmtInt(data?.productImpact.length ?? 0)})`}
          description="Never mixes total actual weight with deficit or excess weight"
        />
        <div className="overflow-x-auto">
          {loading && !data ? (
            <TableSkeleton rows={10} cols={8} />
          ) : (data?.productImpact.length ?? 0) === 0 ? (
            <EmptyState title="No product impact records" description="Adjust filters to inspect variance impact." />
          ) : (
            <table className="w-full border-collapse text-left text-[12.75px]">
              <thead className="bg-surface-elevated border-b border-border text-[11.73px] font-semibold uppercase tracking-[0.03em] text-text-secondary">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Product</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Weighings</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Under</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Within</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Over</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Deficit KG</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Excess KG</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Avg Var %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {(data?.productImpact ?? []).map((p) => (
                  <tr key={p.PrdCode} className="hover:bg-surface-hover transition-colors">
                    <td className="px-4 py-2 max-w-[300px] truncate">
                      <span className="font-mono text-text-secondary">{p.PrdCode}</span> {p.PrdName ?? "—"}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">{fmtInt(p.TotalWeighings)}</td>
                    <td className="px-2 py-2 text-right font-mono tabular text-danger-text">{fmtInt(p.UnderCnt)}</td>
                    <td className="px-2 py-2 text-right font-mono tabular text-success-text">{fmtInt(p.WithinCnt)}</td>
                    <td className="px-2 py-2 text-right font-mono tabular text-warning-text">{fmtInt(p.OverCnt)}</td>
                    <td className="px-2 py-2 text-right font-mono tabular font-medium text-danger-text">
                      {fmtKgBare(p.UnderDeficitKg)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular font-medium text-warning-text">
                      {fmtKgBare(p.OverExcessKg)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular">{fmtSignedPct(p.AvgVarPct)}</td>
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
