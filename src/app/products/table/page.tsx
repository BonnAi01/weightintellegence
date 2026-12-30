"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, RefreshCw, Search } from "lucide-react";
import {
  Button,
  Drawer,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Panel,
  PanelHeader,
  StatusBadge,
  TableSkeleton,
} from "@/components/ui/primitives";
import { SubBreadcrumbBar } from "@/components/ui/SubBreadcrumbBar";
import { ChartContainer, chartTooltipStyle } from "@/components/ui/ChartFrame";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import {
  batchLabel,
  cn,
  empLabel,
  fmtInt,
  fmtKgBare,
  fmtPct,
  fmtSignedPct,
  fmtTimeOnly,
} from "@/lib/format";

interface ProductRow {
  PrdCode: string;
  PrdName: string | null;
  PrdAsgnCode: string | null;
  LocInfo: string | null;
  TargetWt: number | null;
  TotalWeighings: number;
  ValidMapped: number;
  Outliers: number;
  TotalWtKg: number;
  AvgWt: number | null;
  MinWt: number | null;
  MaxWt: number | null;
  AvgVarPct: number | null;
  UnderCnt: number;
  OverCnt: number;
  WithinCnt: number;
  UnderDeficitKg: number;
  OverExcessKg: number;
  Batches: number;
  Employees: number;
  withinRangePct: number | null;
  underweightPct: number | null;
  overweightPct: number | null;
}

interface ProductsApiResponse {
  serverTime: string;
  products: ProductRow[];
  topOverweight: ProductRow[];
  topUnderweight: ProductRow[];
  bestPerforming: ProductRow[];
  detail: null | {
    prdCode: string;
    daily: Array<{ Day: string; Weighings: number; AvgWt: number; AvgVarPct: number; UnderCnt: number; OverCnt: number }>;
    byShift: Array<{ ShiftId: string; Weighings: number; AvgWt: number; AvgVarPct: number; UnderCnt: number; OverCnt: number }>;
    byEmployee: Array<{ EmpCode: string; Weighings: number; AvgWt: number; UnderCnt: number; OverCnt: number }>;
    byBatch: Array<{ Batch: string; Weighings: number; AvgWt: number; MinWt: number; MaxWt: number }>;
    recentRecords: Array<{ WgtAid: number; AppTime: string; EmpCode: string; Batch: string; ActualWt: number; TargetWt: number; VarPct: number; Status: string }>;
  };
}

function ProductTableContent() {
  const sp = useSearchParams();
  const { settings, buildQueryString } = usePortal();
  const [tab, setTab] = useState<"all" | "over" | "under" | "best">("all");
  const [search, setSearch] = useState("");
  const [detailCode, setDetailCode] = useState<string | null>(sp.get("detail") ?? sp.get("prdCode"));
  const [data, setData] = useState<ProductsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQueryString(detailCode ? { detailPrdCode: detailCode } : undefined);
      const res = await fetch(`/api/v2/products?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load products");
      setData(json as ProductsApiResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, detailCode]);

  useEffect(() => {
    void load();
  }, [load]);

  const baseRows = useMemo(() => {
    if (tab === "over") return data?.topOverweight ?? [];
    if (tab === "under") return data?.topUnderweight ?? [];
    if (tab === "best") return data?.bestPerforming ?? [];
    return data?.products ?? [];
  }, [tab, data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return baseRows;
    return baseRows.filter(
      (p) =>
        p.PrdCode.toLowerCase().includes(q) ||
        (p.PrdName ?? "").toLowerCase().includes(q) ||
        (p.LocInfo ?? "").toLowerCase().includes(q)
    );
  }, [baseRows, search]);

  const exportCsv = () => {
    const header = ["PrdCode", "PrdName", "Location", "TargetKG", "Weighings", "TotalKG", "AvgKG", "MinKG", "MaxKG", "AvgVarPct", "Underweight", "Overweight", "WithinRange", "DeficitKG", "ExcessKG", "Batches", "Employees"];
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
    };
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.PrdCode,
          r.PrdName,
          r.LocInfo,
          r.TargetWt?.toFixed(3) ?? "",
          r.TotalWeighings,
          r.TotalWtKg.toFixed(3),
          r.AvgWt?.toFixed(3) ?? "",
          r.MinWt?.toFixed(3) ?? "",
          r.MaxWt?.toFixed(3) ?? "",
          r.AvgVarPct?.toFixed(2) ?? "",
          r.UnderCnt,
          r.OverCnt,
          r.WithinCnt,
          r.UnderDeficitKg.toFixed(3),
          r.OverExcessKg.toFixed(3),
          r.Batches,
          r.Employees,
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bonn-product-comparison-${tab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedProduct = data?.products.find((p) => p.PrdCode === detailCode) ?? null;

  return (
    <div className="space-y-4">
      <SubBreadcrumbBar
        parent={{ label: "Product Intelligence", href: "/products" }}
        items={[
          { label: "Product Comparison Table", href: "/products/table", active: true },
        ]}
      />

      <PageHeader
        title="Product Comparison Table"
        description={`Full product-wise breakdown against active F-category target weights (tolerance ±${settings.tolerancePercent.toFixed(1)}%). Click any row for daily, shift, and operator drill-down.`}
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
          title={`Products (${fmtInt(rows.length)})`}
          description="Click any product row to inspect daily, shift, employee, batch, and transaction-level breakdown"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SKU or name…"
                  aria-label="Search products"
                  className="h-8 w-44 pl-8 text-[12.24px]"
                />
              </div>
              <div className="inline-flex rounded-[2px] border border-border bg-surface-elevated p-0.5">
                {(
                  [
                    ["all", `All (${data?.products.length ?? 0})`],
                    ["over", "Top 10 Overweight"],
                    ["under", "Top 10 Underweight"],
                    ["best", "Best Within Range"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={cn(
                      "h-6 rounded-[2px] px-2.5 text-[11.73px] font-medium cursor-pointer transition-colors",
                      tab === id ? "fy-primary text-[#f2f8f4]" : "text-text-secondary hover:text-text-primary"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          }
        />
        <div className="overflow-x-auto">
          {loading && !data ? (
            <TableSkeleton rows={12} cols={10} />
          ) : rows.length === 0 ? (
            <EmptyState title="No products match filters" description="Widen the date range or clear search/filters." />
          ) : (
            <table className="w-full border-collapse text-left text-[12.75px]">
              <thead className="bg-surface-elevated border-b border-border text-[11.73px] font-semibold uppercase tracking-[0.03em] text-text-secondary">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Product</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Count</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Total KG</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Target</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Avg (Min–Max)</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Var %</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Under / Within / Over</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Deficit KG</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Excess KG</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Btc / Emp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {rows.map((p) => (
                  <tr
                    key={p.PrdCode}
                    tabIndex={0}
                    onClick={() => setDetailCode(p.PrdCode)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setDetailCode(p.PrdCode);
                      }
                    }}
                    className="cursor-pointer hover:bg-surface-hover transition-colors"
                  >
                    <td className="px-4 py-2 max-w-[280px]">
                      <div className="truncate font-medium text-text-primary">
                        <span className="font-mono text-text-secondary">{p.PrdCode}</span> {p.PrdName ?? "Unmatched"}
                      </div>
                      <div className="text-[11.22px] font-mono text-text-muted">
                        {p.LocInfo ?? "—"} · Within {fmtPct(p.withinRangePct)}
                      </div>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular font-medium">{fmtInt(p.TotalWeighings)}</td>
                    <td className="px-2 py-2 text-right font-mono tabular">{fmtKgBare(p.TotalWtKg)}</td>
                    <td className="px-2 py-2 text-right font-mono tabular text-text-secondary">{fmtKgBare(p.TargetWt)}</td>
                    <td className="px-2 py-2 text-right font-mono tabular whitespace-nowrap">
                      {fmtKgBare(p.AvgWt)}{" "}
                      <span className="text-[11.22px] text-text-muted">
                        ({fmtKgBare(p.MinWt)}–{fmtKgBare(p.MaxWt)})
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">{fmtSignedPct(p.AvgVarPct)}</td>
                    <td className="px-2 py-2 text-right font-mono tabular whitespace-nowrap">
                      <span className="text-danger-text">{fmtInt(p.UnderCnt)}</span>
                      <span className="text-text-disabled"> / </span>
                      <span className="text-success-text">{fmtInt(p.WithinCnt)}</span>
                      <span className="text-text-disabled"> / </span>
                      <span className="text-warning-text">{fmtInt(p.OverCnt)}</span>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular text-danger-text">
                      {fmtKgBare(p.UnderDeficitKg)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular text-warning-text">
                      {fmtKgBare(p.OverExcessKg)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular text-text-secondary whitespace-nowrap">
                      {fmtInt(p.Batches)} / {fmtInt(p.Employees)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Panel>

      {/* Product Detail Drawer */}
      <Drawer
        open={Boolean(detailCode)}
        onClose={() => setDetailCode(null)}
        title={selectedProduct ? `${selectedProduct.PrdCode} — ${selectedProduct.PrdName}` : `Product ${detailCode ?? ""}`}
        subtitle={
          selectedProduct
            ? `Target ${fmtKgBare(selectedProduct.TargetWt)} kg · ${fmtInt(selectedProduct.TotalWeighings)} weighings · Within ${fmtPct(selectedProduct.withinRangePct)}`
            : "Loading detail…"
        }
      >
        {!data?.detail || data.detail.prdCode !== detailCode ? (
          <TableSkeleton rows={6} cols={3} />
        ) : (
          <div className="space-y-4">
            <div className="rounded-none border border-border bg-surface-elevated">
              <div className="border-b border-border-subtle px-3 py-2 text-[12.75px] font-medium">
                Daily Weighings
              </div>
              <ChartContainer loading={false} empty={data.detail.daily.length === 0} height={170}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.detail.daily}>
                    <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="Day" tick={{ fill: "var(--chart-axis)", fontSize: 10.5 }} tickFormatter={(v) => String(v).slice(5)} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "var(--chart-axis)", fontSize: 10.5 }} width={34} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={chartTooltipStyle} />
                    <Bar dataKey="Weighings" fill="var(--accent)" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>

            <div className="rounded-none border border-border">
              <div className="border-b border-border-subtle px-3 py-2 text-[12.75px] font-medium">By Shift</div>
              <table className="w-full text-[12.24px]">
                <thead className="bg-surface-elevated text-text-muted">
                  <tr>
                    <th className="px-3 py-1.5 text-left">Shift</th>
                    <th className="px-2 py-1.5 text-right">Count</th>
                    <th className="px-2 py-1.5 text-right">Avg KG</th>
                    <th className="px-3 py-1.5 text-right">U / O</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.detail.byShift.map((s) => (
                    <tr key={s.ShiftId}>
                      <td className="px-3 py-1.5 capitalize">{s.ShiftId}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmtInt(s.Weighings)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmtKgBare(s.AvgWt)}</td>
                      <td className="px-3 py-1.5 text-right font-mono">
                        <span className="text-danger-text">{s.UnderCnt}</span> / <span className="text-warning-text">{s.OverCnt}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-none border border-border">
              <div className="border-b border-border-subtle px-3 py-2 text-[12.75px] font-medium">By Employee</div>
              <table className="w-full text-[12.24px]">
                <thead className="bg-surface-elevated text-text-muted">
                  <tr>
                    <th className="px-3 py-1.5 text-left">Employee</th>
                    <th className="px-2 py-1.5 text-right">Count</th>
                    <th className="px-2 py-1.5 text-right">Avg KG</th>
                    <th className="px-3 py-1.5 text-right">U / O</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.detail.byEmployee.map((e) => (
                    <tr key={e.EmpCode || "__BLANK__"}>
                      <td className="px-3 py-1.5 font-mono">{empLabel(e.EmpCode)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmtInt(e.Weighings)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmtKgBare(e.AvgWt)}</td>
                      <td className="px-3 py-1.5 text-right font-mono">
                        <span className="text-danger-text">{e.UnderCnt}</span> / <span className="text-warning-text">{e.OverCnt}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-none border border-border">
              <div className="border-b border-border-subtle px-3 py-2 text-[12.75px] font-medium">Recent Records</div>
              <div className="divide-y divide-border-subtle max-h-[260px] overflow-y-auto">
                {data.detail.recentRecords.map((r) => (
                  <div key={r.WgtAid} className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11.73px] font-mono">
                    <div className="min-w-0">
                      <div className="text-text-primary">
                        {fmtTimeOnly(r.AppTime)} · {empLabel(r.EmpCode)}
                      </div>
                      <div className="truncate text-text-muted">{batchLabel(r.Batch)}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span>{fmtKgBare(r.ActualWt)} kg</span>
                      <StatusBadge
                        tone={r.Status === "within_range" ? "success" : r.Status === "underweight" ? "danger" : "warning"}
                      >
                        {fmtSignedPct(r.VarPct)}
                      </StatusBadge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}

export default function ProductTablePage() {
  return (
    <Suspense fallback={<TableSkeleton rows={10} cols={6} />}>
      <ProductTableContent />
    </Suspense>
  );
}
