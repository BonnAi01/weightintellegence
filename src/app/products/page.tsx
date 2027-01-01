"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  Package,
  RefreshCw,
} from "lucide-react";
import {
  Button,
  ErrorBanner,
  PageHeader,
  TableSkeleton,
} from "@/components/ui/primitives";
import { KPIStatCard } from "@/components/ui/KPIStatCard";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { SectionFooterLinks } from "@/components/ui/SubBreadcrumbBar";
import { CollapsibleChartCard, chartTooltipStyle } from "@/components/ui/ChartFrame";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { buildProductsReport } from "@/lib/report-builder";
import { fmtDateOnly, fmtInt, fmtKg, fmtKgBare, fmtPct } from "@/lib/format";

interface ProductRow {
  PrdCode: string;
  PrdName: string | null;
  LocInfo: string | null;
  TargetWt: number | null;
  TotalWeighings: number;
  ValidMapped: number;
  TotalWtKg: number;
  AvgWt: number | null;
  AvgVarPct: number | null;
  UnderCnt: number;
  OverCnt: number;
  WithinCnt: number;
  UnderDeficitKg: number;
  OverExcessKg: number;
  withinRangePct: number | null;
}

interface ProductsApiResponse {
  serverTime: string;
  products: ProductRow[];
}

function periodText(startIso: string, endIso: string): string {
  if (startIso === endIso) return fmtDateOnly(startIso);
  return `${fmtDateOnly(startIso).replace(/\s+\d{4}$/, "")} – ${fmtDateOnly(endIso)}`;
}

function ProductsOverviewContent() {
  const { settings, filters, buildQueryString } = usePortal();
  const [data, setData] = useState<ProductsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [openCharts, setOpenCharts] = useState<Record<string, boolean>>({});
  const allChartsOpen = Boolean(openCharts.impact && openCharts.accuracy);
  const toggleChart = (key: "impact" | "accuracy") =>
    setOpenCharts((prev) => ({ ...prev, [key]: !prev[key] }));
  const toggleAllCharts = () =>
    setOpenCharts(allChartsOpen ? {} : { impact: true, accuracy: true });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v2/products?${buildQueryString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load products");
      setData(json as ProductsApiResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const list = data?.products ?? [];
    if (list.length === 0) return null;

    const totalWeighings = list.reduce((a, p) => a + p.TotalWeighings, 0);
    const totalValid = list.reduce((a, p) => a + p.ValidMapped, 0);
    const totalWithin = list.reduce((a, p) => a + p.WithinCnt, 0);
    const totalKg = list.reduce((a, p) => a + p.TotalWtKg, 0);
    const overallAccuracy = totalValid > 0 ? (totalWithin / totalValid) * 100 : null;

    const qualifying = list.filter((p) => p.ValidMapped >= 5 && p.withinRangePct !== null);
    const bestPool = qualifying.length > 0 ? qualifying : list.filter((p) => p.withinRangePct !== null);
    const bestProduct =
      [...bestPool].sort((a, b) => (b.withinRangePct ?? 0) - (a.withinRangePct ?? 0))[0] ?? null;

    const worstDeficit =
      [...list].sort((a, b) => b.UnderDeficitKg - a.UnderDeficitKg)[0] ?? null;
    const worstExcess =
      [...list].sort((a, b) => b.OverExcessKg - a.OverExcessKg)[0] ?? null;

    const impactChart = [...list]
      .map((p) => ({
        label: p.PrdCode,
        name: p.PrdName ?? p.PrdCode,
        Deficit: Number(p.UnderDeficitKg.toFixed(3)),
        Excess: Number(p.OverExcessKg.toFixed(3)),
        total: p.UnderDeficitKg + p.OverExcessKg,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    const accuracyChart = [...list]
      .filter((p) => p.ValidMapped >= 5 && p.withinRangePct !== null)
      .sort((a, b) => b.TotalWeighings - a.TotalWeighings)
      .slice(0, 10)
      .map((p) => ({
        label: p.PrdCode,
        name: p.PrdName ?? p.PrdCode,
        WithinPct: Number((p.withinRangePct ?? 0).toFixed(1)),
      }));

    return {
      count: list.length,
      totalWeighings,
      totalKg,
      overallAccuracy,
      bestProduct,
      worstDeficit,
      worstExcess,
      impactChart,
      accuracyChart,
    };
  }, [data]);

  const tol = settings.tolerancePercent;
  const periodLabel = periodText(filters.startDate, filters.endDate);

  const productsReport = useMemo(() => {
    const list = data?.products ?? [];
    if (list.length === 0) return null;
    return buildProductsReport({
      products: list,
      periodLabel,
      tolerancePercent: tol,
      selectedPrdCode: filters.prdCode,
    });
  }, [data?.products, periodLabel, tol, filters.prdCode]);

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!stats) return null;
    return {
      page: "Product Intelligence",
      period: periodLabel,
      tolerancePercent: tol,
      context: `Overall within-range accuracy ${fmtPct(stats.overallAccuracy)}; total weighings=${stats.totalWeighings}; total kg=${stats.totalKg.toFixed(1)}`,
      cards: [
        { id: "activeProducts", label: "Active Products", value: fmtInt(stats.count), note: `${stats.totalWeighings} weighings, ${fmtInt(stats.totalKg)} kg` },
        { id: "bestSku", label: "Best Within-Range SKU", value: stats.bestProduct ? fmtPct(stats.bestProduct.withinRangePct) : "—", note: stats.bestProduct ? `${stats.bestProduct.PrdCode} ${stats.bestProduct.PrdName ?? ""}` : undefined },
        { id: "worstDeficit", label: "Worst Deficit SKU", value: stats.worstDeficit ? fmtKg(stats.worstDeficit.UnderDeficitKg) : "—", note: stats.worstDeficit ? `${stats.worstDeficit.PrdCode} ${stats.worstDeficit.UnderCnt} under` : undefined },
        { id: "worstExcess", label: "Worst Excess SKU", value: stats.worstExcess ? fmtKg(stats.worstExcess.OverExcessKg) : "—", note: stats.worstExcess ? `${stats.worstExcess.PrdCode} ${stats.worstExcess.OverCnt} over` : undefined },
      ],
      charts: [
        {
          id: "impactChart",
          label: "Top 10 Products by Weight Impact",
          data: stats.impactChart.slice(0, 4).map((p) => `${p.label}(def ${p.Deficit}, exc ${p.Excess})`).join(", "),
        },
        {
          id: "accuracyChart",
          label: "Within-Range Accuracy %",
          data: stats.accuracyChart.slice(0, 4).map((p) => `${p.label}(${p.WithinPct}%)`).join(", "),
        },
      ],
    };
  }, [stats, periodLabel, tol]);

  const ai = useAiInsights(aiPayload);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Product Intelligence"
        description={`Key product performance KPIs and visual comparisons against each active F-category target weight (tolerance ±${tol.toFixed(1)}%).`}
        actions={
          <Button variant="secondary" size="md" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <GlobalFilterBar />

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      {/* Best 4 Feature-Engineered Product KPIs */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KPIStatCard
          hero
          href="/products/table"
          icon={Package}
          label="Active Products"
          value={stats ? fmtInt(stats.count) : "—"}
          loading={loading && !data}
          supporting={
            stats
              ? `${fmtInt(stats.totalWeighings)} weighings · ${fmtInt(stats.totalKg)} kg`
              : "Mapped F-category SKUs"
          }
          insight={ai.cards.activeProducts}
          insightLoading={ai.loading && Boolean(stats)}
          tooltip="Number of active mapped products with weighings in the filtered window"
        />
        <KPIStatCard
          icon={CheckCircle2}
          label="Best Within-Range SKU"
          value={stats?.bestProduct ? fmtPct(stats.bestProduct.withinRangePct) : "—"}
          loading={loading && !data}
          valueTone="success"
          progressPct={stats?.bestProduct?.withinRangePct ?? null}
          supporting={
            stats?.bestProduct
              ? `${stats.bestProduct.PrdCode} ${stats.bestProduct.PrdName ?? ""}`
              : "No qualifying product"
          }
          insight={ai.cards.bestSku}
          insightLoading={ai.loading && Boolean(stats)}
          tooltip="Highest percentage of readings staying within ±tolerance (min 5 weighings when available)"
        />
        <KPIStatCard
          icon={ArrowDownToLine}
          label="Worst Deficit SKU"
          value={stats?.worstDeficit ? fmtKg(stats.worstDeficit.UnderDeficitKg) : "—"}
          loading={loading && !data}
          valueTone="danger"
          supporting={
            stats?.worstDeficit
              ? `${stats.worstDeficit.PrdCode} · ${fmtInt(stats.worstDeficit.UnderCnt)} underweight`
              : "No shortfall recorded"
          }
          insight={ai.cards.worstDeficit}
          insightLoading={ai.loading && Boolean(stats)}
          tooltip="Product with the highest cumulative weight shortfall below target minus tolerance"
        />
        <KPIStatCard
          icon={ArrowUpFromLine}
          label="Worst Excess SKU"
          value={stats?.worstExcess ? fmtKg(stats.worstExcess.OverExcessKg) : "—"}
          loading={loading && !data}
          valueTone="warning"
          supporting={
            stats?.worstExcess
              ? `${stats.worstExcess.PrdCode} · ${fmtInt(stats.worstExcess.OverCnt)} overweight`
              : "No excess giveaway recorded"
          }
          insight={ai.cards.worstExcess}
          insightLoading={ai.loading && Boolean(stats)}
          tooltip="Product with the highest cumulative extra weight above target plus tolerance"
        />
      </div>

      {/* Structured Product Summary Report */}
      <SummaryBox
        title="Product Summary"
        badge={`${periodLabel} · ±${tol.toFixed(1)}%`}
        source={ai.source}
        model={ai.model}
        report={productsReport}
        loading={(loading && !data) || (ai.loading && !ai.summary)}
        emptyMessage={
          !loading && !stats
            ? "No product readings matched the selected filters. Try choosing a wider date range or clearing the filters above."
            : undefined
        }
        action={{ label: "Product Comparison Table", href: "/products/table" }}
        lines={
          ai.summary ??
          (stats
            ? [
                <>
                  During this period, <strong className="font-semibold text-text-primary">{fmtInt(stats.count)} products</strong> were weighed <strong className="font-semibold text-text-primary">{fmtInt(stats.totalWeighings)} times</strong> ({fmtInt(stats.totalKg)} kg total), with <strong className="font-semibold text-[var(--fy-text)]">{fmtPct(stats.overallAccuracy)}</strong> inside ±{tol.toFixed(1)}%.
                </>,
                <>
                  {stats.worstDeficit ? `Biggest shortfall: ${stats.worstDeficit.PrdName ?? stats.worstDeficit.PrdCode} (${fmtKgBare(stats.worstDeficit.UnderDeficitKg)} kg under). ` : ""}
                  {stats.worstExcess ? `Biggest giveaway: ${stats.worstExcess.PrdName ?? stats.worstExcess.PrdCode} (${fmtKgBare(stats.worstExcess.OverExcessKg)} kg over).` : ""}
                </>,
              ]
            : [])
        }
      />

      {/* Separate Hide/Show + Zoom Chart Buttons (Tables live on /products/table) */}
      <section aria-label="Product performance charts" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <h2 className="text-[11.73px] font-semibold uppercase tracking-[0.06em] text-text-muted">
            Product Charts
          </h2>
          <button
            type="button"
            onClick={toggleAllCharts}
            className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-border bg-surface px-2 text-[11.22px] font-medium text-text-secondary transition-colors hover:border-[var(--fy-700)]/40 hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] cursor-pointer"
          >
            {allChartsOpen ? (
              <>
                <EyeOff className="h-3 w-3" aria-hidden="true" />
                Hide all
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" aria-hidden="true" />
                Show all
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          <CollapsibleChartCard
            icon={BarChart3}
            title="Top 10 Products by Weight Impact (KG)"
            description="Shortfall (red) vs extra weight giveaway (amber)"
            open={Boolean(openCharts.impact)}
            onToggle={() => toggleChart("impact")}
            loading={loading && !data}
            empty={!loading && (stats?.impactChart.length ?? 0) === 0}
            height={280}
            insight={ai.charts.impactChart}
            insightLoading={ai.loading && Boolean(stats)}
            href="/products/table"
            hrefLabel="Open Product Comparison Table"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.impactChart ?? []} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--chart-axis)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--chart-axis)", fontSize: 11 }} width={44} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Bar dataKey="Deficit" name="Deficit (kg)" fill="var(--danger)" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Excess" name="Excess (kg)" fill="var(--warning)" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CollapsibleChartCard>

          <CollapsibleChartCard
            icon={CheckCircle2}
            title="Within-Range Accuracy % (Top 10 Volume SKUs)"
            description="Higher bars indicate better consistency inside the tolerance band"
            open={Boolean(openCharts.accuracy)}
            onToggle={() => toggleChart("accuracy")}
            loading={loading && !data}
            empty={!loading && (stats?.accuracyChart.length ?? 0) === 0}
            height={280}
            insight={ai.charts.accuracyChart}
            insightLoading={ai.loading && Boolean(stats)}
            href="/products/table"
            hrefLabel="Open Product Comparison Table"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.accuracyChart ?? []} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--chart-axis)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} width={44} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Bar dataKey="WithinPct" name="Within Range %" fill="var(--accent)" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CollapsibleChartCard>
        </div>
      </section>

      {/* Footer Navigation Button to Dedicated Table Page */}
      <SectionFooterLinks
        label="Product Data Table"
        items={[
          {
            label: "Product Comparison Table",
            href: "/products/table",
            description: "Open clean full-width table with SKU rankings, search, CSV export, and row drill-down",
          },
        ]}
      />
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} cols={4} />}>
      <ProductsOverviewContent />
    </Suspense>
  );
}
