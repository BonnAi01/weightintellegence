"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Copy,
  Database,
  FileWarning,
  GitFork,
  Layers,
  RefreshCw,
  Timer,
  UserX,
  Zap,
} from "lucide-react";
import {
  Button,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Panel,
  PanelHeader,
  StatusBadge,
  TableSkeleton,
} from "@/components/ui/primitives";
import { KPIStatCard } from "@/components/ui/KPIStatCard";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { TransactionDrawer } from "@/components/transactions/TransactionDrawer";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { batchLabel, empLabel, fmtDateOnly, fmtInt, fmtKgBare, fmtWallClock } from "@/lib/format";
import type { DataQualityResponse, TransactionRow } from "@/lib/types";

export default function DataQualityPage() {
  const { filters, settings } = usePortal();
  const [data, setData] = useState<DataQualityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<TransactionRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        from: `${filters.startDate} 00:00:00`,
        to: `${filters.endDate} 23:59:59`,
      });
      const res = await fetch(`/api/data-quality?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load data quality audit");
      setData(json as DataQualityResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load data quality audit");
    } finally {
      setLoading(false);
    }
  }, [filters.startDate, filters.endDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const s = data?.summary;
  const periodLabel =
    filters.startDate === filters.endDate
      ? fmtDateOnly(filters.startDate)
      : `${fmtDateOnly(filters.startDate).replace(/\s+\d{4}$/, "")} – ${fmtDateOnly(filters.endDate)}`;

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!s) return null;
    return {
      page: "Data Quality",
      period: periodLabel,
      tolerancePercent: settings.tolerancePercent,
      context: `PK distinct=${s.distinctWgtAid}, negative delay=${s.negativeDelayRows}, dup excess=${s.suspectedDuplicateEventExcessRows}`,
      cards: [
        { id: "totalRows", label: "Total Transactions", value: fmtInt(s.totalRows), note: `${s.distinctWgtAid} distinct PK` },
        { id: "dupPk", label: "Duplicate WgtAid", value: fmtInt(s.duplicateWgtAidCount) },
        { id: "missingMaps", label: "Missing Product Maps", value: fmtInt(s.unmatchedProductRows), note: `${s.unmatchedProductCodes} codes` },
        { id: "ambig", label: "Ambiguous Master Codes", value: fmtInt(s.ambiguousMasterCodes) },
        { id: "outliers", label: "Extreme Spikes", value: fmtInt(s.extremeWeightRows), note: ">=5kg readings" },
        { id: "blankEmp", label: "Blank Employee Codes", value: fmtInt(s.blankEmployeeRows) },
        { id: "blankBatch", label: "Blank Batches", value: fmtInt(s.blankBatchRows) },
        { id: "delay1h", label: "Delayed >1h", value: fmtInt(s.delayedOver1hRows) },
        { id: "delay1d", label: "Delayed >1 Day", value: fmtInt(s.delayedOver1dRows) },
        { id: "dupEvents", label: "Suspected Dup Events", value: fmtInt(s.suspectedDuplicateEventGroups), note: `${s.suspectedDuplicateEventExcessRows} excess` },
      ],
    };
  }, [s, periodLabel, settings.tolerancePercent]);

  const ai = useAiInsights(aiPayload);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Data Quality & Schema Integrity"
        description="Explicit visibility into missing/ambiguous master mappings, duplicate uploads, extreme spikes, blank fields, and upload lag."
        actions={
          <Button variant="secondary" size="md" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Re-run Audit
          </Button>
        }
      />

      <GlobalFilterBar compact />

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      <div className="space-y-3.5">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <KPIStatCard
            hero
            icon={Database}
            label="Total Transactions"
            value={fmtInt(s?.totalRows)}
            loading={loading && !s}
            supporting={s ? `Distinct WgtAid: ${fmtInt(s.distinctWgtAid)}` : undefined}
            insight={ai.cards.totalRows}
            insightLoading={ai.loading && Boolean(s)}
          />
          <KPIStatCard
            icon={Copy}
            label="Duplicate WgtAid"
            value={fmtInt(s?.duplicateWgtAidCount)}
            loading={loading && !s}
            valueTone={s && s.duplicateWgtAidCount > 0 ? "danger" : "success"}
            supporting="Primary key uniqueness check"
            insight={ai.cards.dupPk}
            insightLoading={ai.loading && Boolean(s)}
          />
          <KPIStatCard
            icon={FileWarning}
            label="Missing Product Maps"
            value={fmtInt(s?.unmatchedProductRows)}
            loading={loading && !s}
            valueTone={s && s.unmatchedProductRows > 0 ? "danger" : "success"}
            supporting={s ? `${fmtInt(s.unmatchedProductCodes)} unmapped code(s)` : undefined}
            insight={ai.cards.missingMaps}
            insightLoading={ai.loading && Boolean(s)}
          />
          <KPIStatCard
            icon={GitFork}
            label="Ambiguous Master Codes"
            value={fmtInt(s?.ambiguousMasterCodes)}
            loading={loading && !s}
            valueTone={s && s.ambiguousMasterCodes > 0 ? "danger" : "success"}
            supporting="Inside dbo.V_PrdMstB10"
            insight={ai.cards.ambig}
            insightLoading={ai.loading && Boolean(s)}
          />
          <KPIStatCard
            icon={Zap}
            label="Extreme Spikes (≥5kg)"
            value={fmtInt(s?.extremeWeightRows)}
            loading={loading && !s}
            valueTone={s && s.extremeWeightRows > 0 ? "danger" : "success"}
            supporting="Excluded from avg & impact"
            insight={ai.cards.outliers}
            insightLoading={ai.loading && Boolean(s)}
          />
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <KPIStatCard
            icon={UserX}
            label="Blank Employee Codes"
            value={fmtInt(s?.blankEmployeeRows)}
            loading={loading && !s}
            valueTone={s && s.blankEmployeeRows > 0 ? "warning" : "success"}
            supporting="Missing WgtEmpCode"
            insight={ai.cards.blankEmp}
            insightLoading={ai.loading && Boolean(s)}
          />
          <KPIStatCard
            icon={Layers}
            label="Blank Batches"
            value={fmtInt(s?.blankBatchRows)}
            loading={loading && !s}
            valueTone={s && s.blankBatchRows > 0 ? "warning" : "success"}
            supporting="Missing WgtPrdBatch"
            insight={ai.cards.blankBatch}
            insightLoading={ai.loading && Boolean(s)}
          />
          <KPIStatCard
            icon={Clock}
            label="Delayed >1h"
            value={fmtInt(s?.delayedOver1hRows)}
            loading={loading && !s}
            valueTone={s && s.delayedOver1hRows > 0 ? "warning" : "default"}
            supporting="App to DB ingestion lag"
            insight={ai.cards.delay1h}
            insightLoading={ai.loading && Boolean(s)}
          />
          <KPIStatCard
            icon={Timer}
            label="Delayed >1 Day"
            value={fmtInt(s?.delayedOver1dRows)}
            loading={loading && !s}
            supporting={s ? `Negative skew: ${fmtInt(s.negativeDelayRows)}` : undefined}
            insight={ai.cards.delay1d}
            insightLoading={ai.loading && Boolean(s)}
          />
          <KPIStatCard
            icon={AlertTriangle}
            label="Suspected Dup Events"
            value={fmtInt(s?.suspectedDuplicateEventGroups)}
            loading={loading && !s}
            valueTone={s && s.suspectedDuplicateEventGroups > 0 ? "warning" : "success"}
            supporting={s ? `${fmtInt(s.suspectedDuplicateEventExcessRows)} excess copies` : undefined}
            insight={ai.cards.dupEvents}
            insightLoading={ai.loading && Boolean(s)}
          />
        </div>
      </div>

      <SummaryBox
        title="Data Quality Summary"
        badge={periodLabel}
        source={ai.source}
        model={ai.model}
        loading={(loading && !s) || (ai.loading && !ai.summary)}
        lines={
          ai.summary ??
          (s
            ? [
                `Audited ${fmtInt(s.totalRows)} transactions with ${fmtInt(s.duplicateWgtAidCount)} duplicate keys and ${fmtInt(s.unmatchedProductRows)} unmapped rows.`,
                `Found ${fmtInt(s.extremeWeightRows)} extreme spikes (>=5kg), ${fmtInt(s.delayedOver1hRows)} uploads delayed >1h, and ${fmtInt(s.suspectedDuplicateEventGroups)} suspected duplicate groups.`,
                "Fix unmapped SKU codes and blank employee/batch fields first to improve KPI accuracy.",
              ]
            : [])
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel className="overflow-hidden">
          <PanelHeader title="Missing Active F-Category Mappings" description="Rows preserved via LEFT JOIN; never silently dropped" />
          <div className="overflow-x-auto">
            {(data?.unmatchedProducts.length ?? 0) === 0 ? (
              <EmptyState title="Zero unmatched product codes" description="Every transaction in this range maps cleanly to dbo.V_PrdMstB10." />
            ) : (
              <table className="w-full text-[12.85px]">
                <thead className="bg-surface-elevated border-b border-border text-[11.78px] text-text-secondary">
                  <tr>
                    <th className="px-4 py-2 text-left">PrdCode</th>
                    <th className="px-2 py-2 text-right">Rows</th>
                    <th className="px-4 py-2 text-right">First → Last App</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data?.unmatchedProducts.map((u) => (
                    <tr key={u.prdCode}>
                      <td className="px-4 py-1.5 font-mono text-danger-text">{u.prdCode}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmtInt(u.rows)}</td>
                      <td className="px-4 py-1.5 text-right font-mono text-[11.78px] text-text-muted">
                        {u.firstAppTime.slice(0, 10)} → {u.lastAppTime.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Panel>

        <Panel className="overflow-hidden">
          <PanelHeader title="Extreme Weight Outliers (Top 20)" description="Click any row to inspect raw App vs DB timestamps" />
          <div className="overflow-x-auto max-h-[280px]">
            {loading && !data ? (
              <TableSkeleton rows={5} cols={4} />
            ) : (data?.extremeWeightSamples.length ?? 0) === 0 ? (
              <EmptyState title="No extreme weight spikes" description="No readings >= 5 kg in selected range." />
            ) : (
              <table className="w-full text-[12.85px]">
                <thead className="sticky top-0 bg-surface-elevated border-b border-border text-[11.78px] text-text-secondary">
                  <tr>
                    <th className="px-4 py-2 text-left">WgtAid / Emp</th>
                    <th className="px-2 py-2 text-left">Product</th>
                    <th className="px-2 py-2 text-right">Weight / Std</th>
                    <th className="px-4 py-2 text-right">App Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data?.extremeWeightSamples.map((r) => (
                    <tr key={r.wgtAid} onClick={() => setSelectedTx(r)} className="cursor-pointer hover:bg-surface-hover">
                      <td className="px-4 py-1.5 font-mono">{r.wgtAid} · {empLabel(r.empCode)}</td>
                      <td className="px-2 py-1.5 truncate max-w-[180px]">{r.prdCode} {r.prdName ?? ""}</td>
                      <td className="px-2 py-1.5 text-right font-mono text-danger-text font-medium">
                        {fmtKgBare(r.actualWeight)} / {fmtKgBare(r.stdWeight)}
                      </td>
                      <td className="px-4 py-1.5 text-right font-mono text-[11.78px] text-text-muted">{fmtWallClock(r.appTime)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <PanelHeader
          title="Suspected Duplicate Upload Events"
          description="Same Employee + Product + Batch + Weight + WgtCreatedOnApp with distinct WgtAid (flagged without deleting or hiding via DISTINCT)"
        />
        <div className="overflow-x-auto max-h-[280px]">
          {(data?.duplicateEventSamples.length ?? 0) === 0 ? (
            <EmptyState title="No identical-event duplicates found" description="Try widening the date range to Last 30 days." />
          ) : (
            <table className="w-full text-[12.85px]">
              <thead className="sticky top-0 bg-surface-elevated border-b border-border text-[11.78px] text-text-secondary">
                <tr>
                  <th className="px-4 py-2 text-left">Emp / Product</th>
                  <th className="px-2 py-2 text-left">Batch</th>
                  <th className="px-2 py-2 text-right">Weight</th>
                  <th className="px-2 py-2 text-left">App Time</th>
                  <th className="px-2 py-2 text-right">Copies</th>
                  <th className="px-4 py-2 text-right">WgtAid Range</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {data?.duplicateEventSamples.map((d, i) => (
                  <tr key={i} className="hover:bg-surface-hover">
                    <td className="px-4 py-1.5 font-mono">{empLabel(d.empCode)} · {d.prdCode}</td>
                    <td className="px-2 py-1.5 font-mono text-text-muted max-w-[180px] truncate">{batchLabel(d.batch)}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{fmtKgBare(d.actualWeight)} kg</td>
                    <td className="px-2 py-1.5 font-mono text-[11.78px]">{fmtWallClock(d.appTime)}</td>
                    <td className="px-2 py-1.5 text-right">
                      <StatusBadge tone="warning">{d.copies}× ({d.distinctUploadTimes} upload ts)</StatusBadge>
                    </td>
                    <td className="px-4 py-1.5 text-right font-mono text-[11.78px] text-text-muted">{d.minAid}–{d.maxAid}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <PanelHeader title="DBA Index & Security Recommendations (Read-Only Advisory)" description="No database indexes or schemas have been modified" />
        <div className="divide-y divide-border-subtle">
          {(data?.indexRecommendations ?? []).map((rec, i) => (
            <div key={i} className="flex flex-wrap items-start justify-between gap-2 px-4 py-2.5 text-[12.85px]">
              <div className="min-w-0 flex-1">
                <div className="font-mono font-medium text-text-primary">{rec.table}</div>
                <div className="mt-0.5 text-text-secondary">{rec.recommendation}</div>
              </div>
              <StatusBadge tone="warning">{rec.status}</StatusBadge>
            </div>
          ))}
        </div>
      </Panel>

      <TransactionDrawer tx={selectedTx} onClose={() => setSelectedTx(null)} />
    </div>
  );
}
