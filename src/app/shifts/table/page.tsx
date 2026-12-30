"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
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
import { fmtInt, fmtSignedPct } from "@/lib/format";

interface ShiftVarianceResponse {
  topVarianceByShift: Array<{
    ShiftId: string;
    PrdCode: string;
    PrdName: string | null;
    Weighings: number;
    AvgVarPct: number | null;
    UnderCnt: number;
    OverCnt: number;
  }>;
}

export default function ShiftsTablePage() {
  const { settings, buildQueryString } = usePortal();
  const [data, setData] = useState<ShiftVarianceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v2/shifts?${buildQueryString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load shift variance table");
      setData(json as ShiftVarianceResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load shift variance table");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <SubBreadcrumbBar
        parent={{ label: "Shift Analytics", href: "/shifts" }}
        items={[
          { label: "Shift Variance Table", href: "/shifts/table", active: true },
        ]}
      />

      <PageHeader
        title="Highest-Variance Products by Shift"
        description={`Morning ${settings.morningStart}–${settings.nightStart} vs Night ${settings.nightStart}–${settings.morningStart} (min 5 weighings per shift, tolerance ±${settings.tolerancePercent.toFixed(1)}%).`}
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
          title={`Shift Variance Rows (${fmtInt(data?.topVarianceByShift.length ?? 0)})`}
          description="Products deviating furthest from target weight within each shift"
        />
        <div className="overflow-x-auto">
          {loading && !data ? (
            <TableSkeleton rows={10} cols={5} />
          ) : (data?.topVarianceByShift.length ?? 0) === 0 ? (
            <EmptyState title="No shift variance rows" description="Widen the date range or clear filters." />
          ) : (
            <table className="w-full border-collapse text-left text-[12.75px]">
              <thead className="bg-surface-elevated border-b border-border text-[11.73px] font-semibold uppercase tracking-[0.03em] text-text-secondary">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Shift</th>
                  <th scope="col" className="px-2 py-2.5">Product</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Weighings</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Under / Over</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Avg Var %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {(data?.topVarianceByShift ?? []).map((p, i) => (
                  <tr key={`${p.ShiftId}-${p.PrdCode}-${i}`} className="hover:bg-surface-hover transition-colors">
                    <td className="px-4 py-2 capitalize font-medium">{p.ShiftId}</td>
                    <td className="px-2 py-2 max-w-[320px] truncate">
                      <span className="font-mono text-text-secondary">{p.PrdCode}</span> {p.PrdName ?? "—"}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">{fmtInt(p.Weighings)}</td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      <span className="text-danger-text">{fmtInt(p.UnderCnt)}</span>
                      <span className="text-text-disabled"> / </span>
                      <span className="text-warning-text">{fmtInt(p.OverCnt)}</span>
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
