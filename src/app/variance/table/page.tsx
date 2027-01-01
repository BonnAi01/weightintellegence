"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
} from "lucide-react";
import {
  Button,
  Drawer,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Panel,
  PanelHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from "@/components/ui/primitives";
import { SubBreadcrumbBar } from "@/components/ui/SubBreadcrumbBar";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { TransactionDrawer } from "@/components/transactions/TransactionDrawer";
import { usePortal } from "@/components/providers/PortalContext";
import {
  batchLabel,
  empLabel,
  fmtDateOnly,
  fmtDurationSec,
  fmtInt,
  fmtKg,
  fmtKgBare,
  fmtSignedKg,
  fmtSignedPct,
  fmtWallClock,
} from "@/lib/format";
import type { TransactionRow } from "@/lib/types";
import type { VarianceRawRow, VarianceRawSort } from "@/lib/kpi-engine";

interface ProductImpactRow {
  PrdCode: string;
  PrdName: string | null;
  TotalWeighings: number;
  UnderCnt: number;
  OverCnt: number;
  WithinCnt: number;
  UnderDeficitKg: number;
  OverExcessKg: number;
  AvgVarPct: number | null;
}

interface VarianceTableResponse {
  productImpact: ProductImpactRow[];
}

type DrillStatus = "all" | "underweight" | "within_range" | "overweight";

interface VarianceRawApiResponse {
  serverTime: string;
  page: number;
  pageSize: number;
  tolerancePercent: number;
  excludeOutliers: boolean;
  counts: {
    all: number;
    underweight: number;
    within_range: number;
    overweight: number;
  };
  totals: {
    totalRows: number;
    distinctWeighings: number;
    underCnt: number;
    withinCnt: number;
    overCnt: number;
    totalActualWtKg: number;
    totalTargetWtKg: number;
    avgActualWtKg: number | null;
    minWtKg: number | null;
    maxWtKg: number | null;
    targetWtKg: number | null;
    allowedMinKg: number | null;
    allowedMaxKg: number | null;
    totalDeficitKg: number;
    totalExcessKg: number;
    avgVarPct: number | null;
  };
  rows: VarianceRawRow[];
}

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function toTransactionRow(r: VarianceRawRow): TransactionRow {
  const flags: TransactionRow["flags"] = ["matched"];
  if (!r.empCode) flags.push("blank_employee");
  if (!r.batch) flags.push("blank_batch");
  if (r.isOutlier) flags.push("extreme_weight");
  if (r.delaySec > 3600) flags.push("delayed_upload");
  if (r.delaySec < 0) flags.push("clock_skew");

  return {
    wgtAid: r.wgtAid,
    empCode: r.empCode,
    prdCode: r.prdCode,
    prdName: r.prdName,
    prdAsgnCode: r.prdAsgnCode,
    locInfo: r.locInfo,
    batch: r.batch,
    actualWeight: r.actualWeight,
    stdWeight: r.targetWeight,
    weightDiff: r.diffKg,
    weightDevPct: r.varPct,
    appTime: r.appTime,
    dbTime: r.dbTime,
    ingestionDelaySec: r.delaySec,
    batteryPct: r.batteryPct,
    prdType: r.prdType,
    matched: true,
    isExtremeWeight: r.isOutlier,
    flags,
  };
}

export default function VarianceTablePage() {
  const { settings, filters, buildQueryString } = usePortal();
  const [data, setData] = useState<VarianceTableResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // Raw verification drawer state
  const [selectedProduct, setSelectedProduct] = useState<ProductImpactRow | null>(null);
  const [drillStatus, setDrillStatus] = useState<DrillStatus>("all");
  const [drillSearch, setDrillSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [drillSort, setDrillSort] = useState<VarianceRawSort>("latest_app");
  const [drillPage, setDrillPage] = useState(1);
  const [rawData, setRawData] = useState<VarianceRawApiResponse | null>(null);
  const [rawLoading, setRawLoading] = useState(false);
  const [rawErr, setRawErr] = useState<string | null>(null);
  const [exportingRaw, setExportingRaw] = useState(false);
  const [selectedTx, setSelectedTx] = useState<TransactionRow | null>(null);

  const pageSize = 100;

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

  // Debounce search inside drawer
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(drillSearch.trim());
      setDrillPage(1);
    }, 250);
    return () => window.clearTimeout(t);
  }, [drillSearch]);

  const buildRawQuery = useCallback(
    (extra?: Record<string, string>) => {
      if (!selectedProduct) return "";
      const qs = new URLSearchParams(
        buildQueryString({
          prdCode: selectedProduct.PrdCode,
          weightStatus: drillStatus,
          sort: drillSort,
          page: String(drillPage),
          pageSize: String(pageSize),
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          ...(extra ?? {}),
        })
      );
      return qs.toString();
    },
    [selectedProduct, buildQueryString, drillStatus, drillSort, drillPage, debouncedSearch]
  );

  const loadRaw = useCallback(async () => {
    if (!selectedProduct) return;
    setRawLoading(true);
    try {
      const res = await fetch(`/api/v2/variance/raw?${buildRawQuery()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load raw verification records");
      setRawData(json as VarianceRawApiResponse);
      setRawErr(null);
    } catch (e) {
      setRawErr(e instanceof Error ? e.message : "Failed to load raw verification records");
    } finally {
      setRawLoading(false);
    }
  }, [selectedProduct, buildRawQuery]);

  useEffect(() => {
    if (selectedProduct) {
      void loadRaw();
    }
  }, [selectedProduct, loadRaw]);

  const openDrilldown = (product: ProductImpactRow, status: DrillStatus) => {
    setSelectedProduct(product);
    setDrillStatus(status);
    setDrillSearch("");
    setDebouncedSearch("");
    setDrillSort(status === "overweight" || status === "underweight" ? "impact_desc" : "latest_app");
    setDrillPage(1);
    setRawData(null);
    setRawErr(null);
  };

  const closeDrilldown = () => {
    setSelectedProduct(null);
    setRawData(null);
    setRawErr(null);
  };

  const exportCsv = () => {
    const rows = data?.productImpact ?? [];
    const header = ["PrdCode", "PrdName", "Weighings", "Under", "Within", "Over", "DeficitKG", "ExcessKG", "AvgVarPct"];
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
          .map(csvEscape)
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

  const exportRawCsv = async () => {
    if (!selectedProduct) return;
    setExportingRaw(true);
    try {
      const res = await fetch(`/api/v2/variance/raw?${buildRawQuery({ exportAll: "true" })}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to export raw rows");
      const allRows = (json as VarianceRawApiResponse).rows;
      const header = [
        "WgtAid",
        "AppTime",
        "DbTime",
        "DelaySec",
        "EmpCode",
        "PrdCode",
        "PrdName",
        "LocInfo",
        "Batch",
        "ActualWeightKG",
        "TargetWeightKG",
        "AllowedMinKG",
        "AllowedMaxKG",
        "DiffKG",
        "VarPct",
        "DeficitKG",
        "ExcessKG",
        "Status",
        "BatteryPct",
        "Outlier",
      ];
      const lines = [
        header.join(","),
        ...allRows.map((r) =>
          [
            r.wgtAid,
            r.appTime,
            r.dbTime,
            r.delaySec,
            r.empCode,
            r.prdCode,
            r.prdName ?? "",
            r.locInfo ?? "",
            r.batch,
            r.actualWeight.toFixed(3),
            r.targetWeight.toFixed(3),
            r.allowedMinKg.toFixed(3),
            r.allowedMaxKg.toFixed(3),
            r.diffKg.toFixed(3),
            r.varPct.toFixed(2),
            r.deficitKg.toFixed(3),
            r.excessKg.toFixed(3),
            r.status,
            r.batteryPct ?? "",
            r.isOutlier ? "YES" : "NO",
          ]
            .map(csvEscape)
            .join(",")
        ),
      ];
      const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `variance-raw-${selectedProduct.PrdCode}-${drillStatus}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setRawErr(e instanceof Error ? e.message : "Failed to export raw rows");
    } finally {
      setExportingRaw(false);
    }
  };

  const rangeLabel =
    filters.startDate === filters.endDate
      ? fmtDateOnly(filters.startDate)
      : `${fmtDateOnly(filters.startDate).replace(/\s+\d{4}$/, "")} – ${fmtDateOnly(filters.endDate)}`;

  const isReconciled =
    Boolean(selectedProduct && rawData && !debouncedSearch && drillStatus === "all") &&
    selectedProduct !== null &&
    rawData !== null &&
    rawData.totals.distinctWeighings === selectedProduct.TotalWeighings &&
    Math.abs(rawData.totals.totalDeficitKg - selectedProduct.UnderDeficitKg) < 0.001 &&
    Math.abs(rawData.totals.totalExcessKg - selectedProduct.OverExcessKg) < 0.001;

  const totalPages = rawData ? Math.max(1, Math.ceil(rawData.totals.totalRows / rawData.pageSize)) : 1;
  const startIdx = rawData && rawData.totals.totalRows > 0 ? (rawData.page - 1) * rawData.pageSize + 1 : 0;
  const endIdx = rawData ? Math.min(rawData.page * rawData.pageSize, rawData.totals.totalRows) : 0;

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
          description="Click any product row or count (Weighings, Under, Within, Over, Deficit, Excess) to verify raw records"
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
                  <tr
                    key={p.PrdCode}
                    onClick={() => openDrilldown(p, "all")}
                    className="group hover:bg-surface-hover transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-2 max-w-[320px] truncate">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrilldown(p, "all");
                        }}
                        className="inline-flex max-w-full items-center gap-1.5 text-left hover:underline cursor-pointer"
                        title={`Verify all ${fmtInt(p.TotalWeighings)} raw readings for ${p.PrdCode}`}
                      >
                        <span className="truncate">
                          <span className="font-mono text-text-secondary">{p.PrdCode}</span>{" "}
                          <span className="font-medium text-text-primary">{p.PrdName ?? "—"}</span>
                        </span>
                        <ExternalLink
                          className="h-3 w-3 shrink-0 text-text-muted opacity-0 transition-opacity group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </button>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrilldown(p, "all");
                        }}
                        title="View all raw readings"
                        className="rounded-[2px] px-1.5 py-0.5 hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] hover:underline cursor-pointer"
                      >
                        {fmtInt(p.TotalWeighings)}
                      </button>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrilldown(p, "underweight");
                        }}
                        title="View underweight raw readings"
                        className="rounded-[2px] px-1.5 py-0.5 text-danger-text hover:bg-[var(--danger-subtle)] hover:underline cursor-pointer"
                      >
                        {fmtInt(p.UnderCnt)}
                      </button>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrilldown(p, "within_range");
                        }}
                        title="View within-range raw readings"
                        className="rounded-[2px] px-1.5 py-0.5 text-success-text hover:bg-[var(--fy-soft)] hover:underline cursor-pointer"
                      >
                        {fmtInt(p.WithinCnt)}
                      </button>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrilldown(p, "overweight");
                        }}
                        title="View overweight raw readings"
                        className="rounded-[2px] px-1.5 py-0.5 text-warning-text hover:bg-[var(--warning-subtle)] hover:underline cursor-pointer"
                      >
                        {fmtInt(p.OverCnt)}
                      </button>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular font-medium">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrilldown(p, "underweight");
                        }}
                        title="Verify underweight readings contributing to Deficit KG"
                        className="rounded-[2px] px-1.5 py-0.5 text-danger-text hover:bg-[var(--danger-subtle)] hover:underline cursor-pointer"
                      >
                        {fmtKgBare(p.UnderDeficitKg)}
                      </button>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular font-medium">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrilldown(p, "overweight");
                        }}
                        title="Verify overweight readings contributing to Excess KG"
                        className="rounded-[2px] px-1.5 py-0.5 text-warning-text hover:bg-[var(--warning-subtle)] hover:underline cursor-pointer"
                      >
                        {fmtKgBare(p.OverExcessKg)}
                      </button>
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrilldown(p, "all");
                        }}
                        title="Verify raw readings contributing to Avg Var %"
                        className="rounded-[2px] px-1.5 py-0.5 hover:bg-[var(--fy-soft)] hover:underline cursor-pointer"
                      >
                        {fmtSignedPct(p.AvgVarPct)}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Panel>

      {/* Full Raw Data Verification Drawer */}
      <Drawer
        open={Boolean(selectedProduct)}
        onClose={() => {
          if (!selectedTx) closeDrilldown();
        }}
        maxWidthClassName="max-w-[1160px]"
        title={
          selectedProduct
            ? `Raw Verification · ${selectedProduct.PrdCode} ${selectedProduct.PrdName ?? ""}`
            : "Raw Verification"
        }
        subtitle={
          selectedProduct
            ? `${rangeLabel} · Tolerance ±${settings.tolerancePercent.toFixed(1)}%${filters.shift !== "ALL" ? ` · ${filters.shift} shift` : ""}${filters.location !== "ALL" ? ` · Loc ${filters.location}` : ""}${filters.empCode !== "ALL" ? ` · Op ${empLabel(filters.empCode)}` : ""}${filters.batch.trim() ? ` · Batch "${filters.batch.trim()}"` : ""}`
            : undefined
        }
      >
        <div className="space-y-3">
          {/* Reconciliation Verification Strip */}
          {rawData ? (
            <div className="border border-border bg-surface-elevated">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-3 py-2 text-[11.5px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold uppercase tracking-[0.04em] text-text-muted">
                    Reconciliation Totals
                  </span>
                  {isReconciled ? (
                    <StatusBadge tone="success">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Matches Table Row
                    </StatusBadge>
                  ) : debouncedSearch ? (
                    <StatusBadge tone="neutral">Filtered by search</StatusBadge>
                  ) : drillStatus !== "all" ? (
                    <StatusBadge tone="info">
                      Filtered: {drillStatus.replace("_", " ")}
                    </StatusBadge>
                  ) : null}
                </div>
                <span className="font-mono text-[11px] text-text-muted tabular">
                  {rawData.excludeOutliers ? "Extreme ≥5kg excluded" : "Raw outliers included"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-px bg-border-subtle sm:grid-cols-3 lg:grid-cols-6">
                <SummaryStat
                  label="Target (Allowed)"
                  value={rawData.totals.targetWtKg !== null ? fmtKg(rawData.totals.targetWtKg) : "—"}
                  sub={
                    rawData.totals.allowedMinKg !== null && rawData.totals.allowedMaxKg !== null
                      ? `${fmtKgBare(rawData.totals.allowedMinKg)} – ${fmtKgBare(rawData.totals.allowedMaxKg)} kg`
                      : undefined
                  }
                />
                <SummaryStat
                  label="Actual Avg (Range)"
                  value={rawData.totals.avgActualWtKg !== null ? fmtKg(rawData.totals.avgActualWtKg) : "—"}
                  sub={
                    rawData.totals.minWtKg !== null && rawData.totals.maxWtKg !== null
                      ? `${fmtKgBare(rawData.totals.minWtKg)} – ${fmtKgBare(rawData.totals.maxWtKg)} kg`
                      : undefined
                  }
                />
                <SummaryStat
                  label="Matching Readings"
                  value={fmtInt(rawData.totals.distinctWeighings)}
                  sub={`Total ${fmtKgBare(rawData.totals.totalActualWtKg)} kg`}
                />
                <SummaryStat
                  label="Sum Deficit KG"
                  value={fmtKgBare(rawData.totals.totalDeficitKg)}
                  sub={`${fmtInt(rawData.totals.underCnt)} underweight`}
                  valueClass="text-danger-text"
                />
                <SummaryStat
                  label="Sum Excess KG"
                  value={fmtKgBare(rawData.totals.totalExcessKg)}
                  sub={`${fmtInt(rawData.totals.overCnt)} overweight`}
                  valueClass="text-warning-text"
                />
                <SummaryStat
                  label="Avg Var %"
                  value={fmtSignedPct(rawData.totals.avgVarPct)}
                  sub={`${fmtInt(rawData.totals.withinCnt)} in range`}
                />
              </div>
            </div>
          ) : null}

          {/* Status Tabs + Search + Sort + Export Raw CSV */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Filter by weight status">
              {(
                [
                  { id: "all", label: "All", count: rawData?.counts.all ?? selectedProduct?.TotalWeighings ?? 0 },
                  { id: "underweight", label: "Under", count: rawData?.counts.underweight ?? selectedProduct?.UnderCnt ?? 0 },
                  { id: "within_range", label: "Within", count: rawData?.counts.within_range ?? selectedProduct?.WithinCnt ?? 0 },
                  { id: "overweight", label: "Over", count: rawData?.counts.overweight ?? selectedProduct?.OverCnt ?? 0 },
                ] as const
              ).map((tab) => {
                const active = drillStatus === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setDrillStatus(tab.id);
                      setDrillPage(1);
                    }}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-[2px] border px-2.5 text-[11.75px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "border-[var(--fy-700)]/45 bg-[var(--fy-soft)] text-[var(--fy-text)] font-semibold"
                        : "border-border bg-surface-elevated text-text-secondary hover:border-border-strong hover:text-text-primary"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[11px] tabular opacity-85">
                      {fmtInt(tab.count)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-text-muted"
                  aria-hidden="true"
                />
                <Input
                  value={drillSearch}
                  onChange={(e) => setDrillSearch(e.target.value)}
                  placeholder="WgtAid, operator, batch…"
                  aria-label="Search raw records"
                  className="h-8 w-48 pl-8 text-[12px] font-mono"
                />
              </div>

              <Select
                aria-label="Sort raw records"
                value={drillSort}
                onChange={(e) => {
                  setDrillSort(e.target.value as VarianceRawSort);
                  setDrillPage(1);
                }}
                className="h-8 text-[12px]"
              >
                <option value="latest_app">Latest App Time</option>
                <option value="oldest_app">Oldest App Time</option>
                <option value="impact_desc">Highest Impact KG</option>
                <option value="var_desc">Highest Var %</option>
                <option value="var_asc">Lowest Var %</option>
                <option value="weight_desc">Heaviest First</option>
                <option value="weight_asc">Lightest First</option>
              </Select>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => void exportRawCsv()}
                disabled={exportingRaw || (rawData?.totals.totalRows ?? 0) === 0}
                className="h-8"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {exportingRaw ? "Exporting…" : "Export Raw CSV"}
              </Button>
            </div>
          </div>

          {rawErr ? <ErrorBanner message={rawErr} onRetry={() => void loadRaw()} /> : null}

          {/* Raw Verification Table */}
          <div className="overflow-x-auto border border-border bg-surface">
            {rawLoading && !rawData ? (
              <TableSkeleton rows={10} cols={10} />
            ) : (rawData?.rows.length ?? 0) === 0 ? (
              <EmptyState
                title="No matching raw records"
                description="Try switching the status tab to All or clearing the search box."
              />
            ) : (
              <table className="w-full border-collapse text-left text-[12px]">
                <thead className="sticky top-0 z-10 border-b border-border bg-surface-elevated text-[10.8px] font-semibold uppercase tracking-[0.03em] text-text-secondary">
                  <tr>
                    <th scope="col" className="px-2.5 py-2">WgtAid</th>
                    <th scope="col" className="px-2.5 py-2">App Time</th>
                    <th scope="col" className="px-2 py-2">Operator</th>
                    <th scope="col" className="px-2 py-2">Batch</th>
                    <th scope="col" className="px-2 py-2 text-right">Actual (kg)</th>
                    <th scope="col" className="px-2 py-2 text-right">Target (kg)</th>
                    <th scope="col" className="px-2 py-2 text-right">Diff (kg)</th>
                    <th scope="col" className="px-2 py-2 text-right">Var %</th>
                    <th scope="col" className="px-2 py-2 text-right">Deficit / Excess</th>
                    <th scope="col" className="px-2.5 py-2">Status</th>
                    <th scope="col" className="px-2.5 py-2 text-right">Bat %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {(rawData?.rows ?? []).map((r, idx) => {
                    const hasLagWarning = r.delaySec > 3600 || r.delaySec < 0;
                    return (
                      <tr
                        key={`${r.wgtAid}-${idx}`}
                        onClick={() => setSelectedTx(toTransactionRow(r))}
                        className="hover:bg-surface-hover transition-colors cursor-pointer"
                        title="Click for full database record detail"
                      >
                        <td className="px-2.5 py-1.5 font-mono font-medium text-[var(--fy-text)] hover:underline whitespace-nowrap">
                          {r.wgtAid}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-text-primary whitespace-nowrap tabular">
                          {fmtWallClock(r.appTime)}
                          {hasLagWarning ? (
                            <span
                              className="ml-1.5 text-[10.5px] text-warning-text"
                              title={`DB Insert: ${fmtWallClock(r.dbTime)} (Lag: ${fmtDurationSec(r.delaySec)})`}
                            >
                              lag {fmtDurationSec(r.delaySec)}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-text-secondary whitespace-nowrap">
                          {empLabel(r.empCode)}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-text-secondary max-w-[140px] truncate" title={batchLabel(r.batch)}>
                          {batchLabel(r.batch)}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono font-semibold text-text-primary tabular whitespace-nowrap">
                          {fmtKgBare(r.actualWeight)}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-text-secondary tabular whitespace-nowrap">
                          {fmtKgBare(r.targetWeight)}
                        </td>
                        <td
                          className={`px-2 py-1.5 text-right font-mono tabular whitespace-nowrap ${
                            r.diffKg < -0.0005
                              ? "text-danger-text"
                              : r.diffKg > 0.0005
                                ? "text-warning-text"
                                : "text-text-secondary"
                          }`}
                        >
                          {fmtSignedKg(r.diffKg).replace(" kg", "")}
                        </td>
                        <td
                          className={`px-2 py-1.5 text-right font-mono tabular whitespace-nowrap ${
                            r.status === "underweight"
                              ? "text-danger-text"
                              : r.status === "overweight"
                                ? "text-warning-text"
                                : "text-success-text"
                          }`}
                        >
                          {fmtSignedPct(r.varPct)}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono font-medium tabular whitespace-nowrap">
                          {r.deficitKg > 0 ? (
                            <span className="text-danger-text">-{fmtKgBare(r.deficitKg)} kg</span>
                          ) : r.excessKg > 0 ? (
                            <span className="text-warning-text">+{fmtKgBare(r.excessKg)} kg</span>
                          ) : (
                            <span className="text-text-muted">0.000 kg</span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap">
                          <StatusBadge
                            dot
                            tone={
                              r.status === "underweight"
                                ? "danger"
                                : r.status === "overweight"
                                  ? "warning"
                                  : "success"
                            }
                          >
                            {r.status === "underweight"
                              ? "Under"
                              : r.status === "overweight"
                                ? "Over"
                                : "Within"}
                          </StatusBadge>
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono text-text-secondary tabular whitespace-nowrap">
                          {r.batteryPct !== null ? `${r.batteryPct}%` : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination & Formula Verification Footnote */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-text-muted">
            <div className="font-mono tabular">
              {rawData && rawData.totals.totalRows > 0
                ? `Showing ${fmtInt(startIdx)}–${fmtInt(endIdx)} of ${fmtInt(rawData.totals.totalRows)} row(s)`
                : "0 rows"}
              {rawLoading && rawData ? " · Updating…" : ""}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDrillPage((p) => Math.max(1, p - 1))}
                disabled={drillPage <= 1 || rawLoading}
                className="h-7 px-2"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Prev
              </Button>
              <span className="px-1.5 font-mono tabular text-text-secondary">
                Page {drillPage} / {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDrillPage((p) => Math.min(totalPages, p + 1))}
                disabled={drillPage >= totalPages || rawLoading}
                className="h-7 px-2"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <p className="border-t border-border-subtle pt-2 font-mono text-[11px] leading-4 text-text-muted">
            Verification formulas (±{settings.tolerancePercent.toFixed(1)}%): Underweight = Actual &lt; Target × (1 − tol) → Deficit = Target − Actual · Overweight = Actual &gt; Target × (1 + tol) → Excess = Actual − Target · Var % = ((Actual − Target) / Target) × 100. Click any raw row to inspect full DB timestamps &amp; metadata.
          </p>
        </div>
      </Drawer>

      {/* Nested single-record inspector */}
      <TransactionDrawer tx={selectedTx} onClose={() => setSelectedTx(null)} />
    </div>
  );
}

function SummaryStat({
  label,
  value,
  sub,
  valueClass = "text-text-primary",
}: {
  label: string;
  value: string;
  sub?: string;
  valueClass?: string;
}) {
  return (
    <div className="bg-surface px-3 py-2">
      <div className="text-[10.2px] font-semibold uppercase tracking-[0.04em] text-text-muted">
        {label}
      </div>
      <div className={`mt-0.5 font-mono text-[14.5px] font-semibold tabular ${valueClass}`}>
        {value}
      </div>
      {sub ? <div className="truncate font-mono text-[10.8px] text-text-secondary tabular">{sub}</div> : null}
    </div>
  );
}
