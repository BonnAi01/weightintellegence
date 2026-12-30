"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Pause, Play, RefreshCw } from "lucide-react";
import {
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  KpiMetric,
  PageHeader,
  Panel,
  PanelHeader,
  StatusBadge,
  TableSkeleton,
} from "@/components/ui/primitives";
import { GlobalFilterBar } from "@/components/filters/GlobalFilterBar";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { TransactionDrawer } from "@/components/transactions/TransactionDrawer";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import {
  batchLabel,
  cn,
  empLabel,
  fmtDurationSec,
  fmtInt,
  fmtKg,
  fmtKgBare,
  fmtSignedPct,
  fmtTimeOnly,
  fmtWallClock,
} from "@/lib/format";
import type { TransactionRow } from "@/lib/types";

interface LiveV2Row {
  WgtAid: number;
  AppTime: string;
  DbTime: string;
  DelaySec: number;
  EmpCode: string;
  PrdCode: string;
  PrdName: string | null;
  LocInfo: string | null;
  Batch: string;
  ActualWt: number;
  TargetWt: number | null;
  VarPct: number | null;
  Status: "underweight" | "within_range" | "overweight" | "unmatched";
  ShiftId: string;
  BtryPer: number | null;
}

interface LiveV2Response {
  serverTime: string;
  latest: {
    WgtAid: number;
    EmpCode: string;
    PrdCode: string;
    PrdName: string | null;
    Batch: string;
    ActualWt: number;
    TargetWt: number | null;
    AppTime: string;
    DbTime: string;
    SecSinceInsert: number | null;
    BtryPer: number | null;
  } | null;
  todayStrip: {
    TotalWeighings: number;
    TotalWtKg: number;
    UnderCnt: number;
    OverCnt: number;
    WithinCnt: number;
  };
  total: number;
  page: number;
  pageSize: number;
  rows: LiveV2Row[];
}

export default function LiveActivityPage() {
  const { settings, buildQueryString } = usePortal();
  const [data, setData] = useState<LiveV2Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [wgtAidSearch, setWgtAidSearch] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"connected" | "reconnecting" | "error">("reconnecting");
  const [selectedTx, setSelectedTx] = useState<TransactionRow | null>(null);

  const load = useCallback(async () => {
    try {
      const extra: Record<string, string> = { page: String(page), pageSize: "50" };
      if (wgtAidSearch.trim()) extra.wgtAid = wgtAidSearch.trim();
      const res = await fetch(`/api/v2/live?${buildQueryString(extra)}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Live query failed");
      setData(json as LiveV2Response);
      setErr(null);
      setStatus("connected");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Live query failed");
      setStatus("error");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, page, wgtAidSearch]);

  useEffect(() => {
    setPage(1);
  }, [wgtAidSearch]);

  useEffect(() => {
    void load();
    if (paused) return;
    const id = window.setInterval(() => void load(), Math.max(3, settings.refreshSeconds) * 1000);
    return () => window.clearInterval(id);
  }, [load, paused, settings.refreshSeconds]);

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 50)));
  const lt = data?.latest;
  const st = data?.todayStrip;

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!lt && !st) return null;
    return {
      page: "Live Activity",
      period: "Live Stream",
      tolerancePercent: settings.tolerancePercent,
      context: `Latest WgtAid=${lt?.WgtAid ?? "—"}, DB lag=${fmtDurationSec(lt?.SecSinceInsert)}, battery=${lt?.BtryPer ?? "—"}%, filtered total=${data?.total ?? 0}`,
      cards: [
        { id: "latestTime", label: "Latest Weighing", value: lt ? fmtTimeOnly(lt.AppTime) : "—", note: lt ? `lag ${fmtDurationSec(lt.SecSinceInsert)}` : undefined },
        { id: "latestEmp", label: "Latest Employee", value: lt ? empLabel(lt.EmpCode) : "—" },
        { id: "latestPrd", label: "Latest Product", value: lt ? lt.PrdCode : "—", note: lt?.PrdName ?? undefined },
        { id: "latestWt", label: "Latest Weight", value: lt ? fmtKg(lt.ActualWt) : "—", note: lt?.BtryPer !== null && lt?.BtryPer !== undefined ? `battery ${lt.BtryPer}%` : undefined },
        { id: "todayWeighings", label: "Today Weighings", value: st ? fmtInt(st.TotalWeighings) : "—" },
        { id: "todayKg", label: "Today Total KG", value: st ? `${fmtKgBare(st.TotalWtKg)} kg` : "—" },
        { id: "todayUnder", label: "Today Underweight", value: st ? fmtInt(st.UnderCnt) : "—" },
        { id: "todayOver", label: "Today Overweight", value: st ? fmtInt(st.OverCnt) : "—" },
      ],
    };
  }, [lt, st, data?.total, settings.tolerancePercent]);

  const ai = useAiInsights(aiPayload);

  const openDrawer = (r: LiveV2Row) => {
    const std = r.TargetWt;
    const diff = std !== null ? r.ActualWt - std : null;
    setSelectedTx({
      wgtAid: r.WgtAid,
      empCode: r.EmpCode,
      prdCode: r.PrdCode,
      prdName: r.PrdName,
      prdAsgnCode: null,
      locInfo: r.LocInfo,
      batch: r.Batch,
      actualWeight: r.ActualWt,
      stdWeight: std,
      weightDiff: diff,
      weightDevPct: r.VarPct,
      appTime: r.AppTime,
      dbTime: r.DbTime,
      ingestionDelaySec: r.DelaySec,
      batteryPct: r.BtryPer,
      prdType: "F",
      matched: r.Status !== "unmatched",
      isExtremeWeight: r.ActualWt >= 5,
      flags: [],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live Activity Terminal"
        description={`Real-time SQL Server polling every ${settings.refreshSeconds}s · SQL receipts do not prove live Bluetooth link without a device heartbeat.`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge tone={status === "connected" ? "success" : status === "reconnecting" ? "info" : "danger"}>
              {status === "connected" ? "Connected" : status === "reconnecting" ? "Reconnecting" : "Connection error"}
            </StatusBadge>
            <Button variant="secondary" size="md" onClick={() => setPaused((p) => !p)}>
              {paused ? (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" /> Resume
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pause
                </>
              )}
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                window.location.href = `/api/transactions/export?${buildQueryString({ limit: "200" })}`;
              }}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
            </Button>
          </div>
        }
      />

      <GlobalFilterBar />

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      {/* 8-item Live KPI Strip */}
      <Panel className="overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-y divide-border-subtle md:grid-cols-4 xl:grid-cols-8 xl:divide-y-0">
          <KpiMetric
            label="Latest Weighing"
            value={lt ? fmtTimeOnly(lt.AppTime) : "…"}
            subtext={lt ? `DB lag ${fmtDurationSec(lt.SecSinceInsert)}` : undefined}
            insight={ai.cards.latestTime}
            insightLoading={ai.loading && Boolean(lt)}
          />
          <KpiMetric
            label="Latest Employee"
            value={lt ? empLabel(lt.EmpCode) : "…"}
            subtext={lt ? `WgtAid ${lt.WgtAid}` : undefined}
            insight={ai.cards.latestEmp}
            insightLoading={ai.loading && Boolean(lt)}
          />
          <KpiMetric
            label="Latest Product"
            value={lt ? lt.PrdCode : "…"}
            subtext={lt?.PrdName ?? undefined}
            insight={ai.cards.latestPrd}
            insightLoading={ai.loading && Boolean(lt)}
          />
          <KpiMetric
            label="Latest Weight"
            value={lt ? fmtKg(lt.ActualWt) : "…"}
            subtext={lt?.BtryPer !== null && lt?.BtryPer !== undefined ? `Battery ${lt.BtryPer}%` : undefined}
            insight={ai.cards.latestWt}
            insightLoading={ai.loading && Boolean(lt)}
          />
          <KpiMetric
            label="Today Weighings"
            value={st ? fmtInt(st.TotalWeighings) : "…"}
            subtext="Filtered today"
            insight={ai.cards.todayWeighings}
            insightLoading={ai.loading && Boolean(st)}
          />
          <KpiMetric
            label="Today Total KG"
            value={st ? `${fmtKgBare(st.TotalWtKg)} kg` : "…"}
            insight={ai.cards.todayKg}
            insightLoading={ai.loading && Boolean(st)}
          />
          <KpiMetric
            label="Today Underweight"
            value={st ? fmtInt(st.UnderCnt) : "…"}
            tone="danger"
            insight={ai.cards.todayUnder}
            insightLoading={ai.loading && Boolean(st)}
          />
          <KpiMetric
            label="Today Overweight"
            value={st ? fmtInt(st.OverCnt) : "…"}
            tone="warning"
            insight={ai.cards.todayOver}
            insightLoading={ai.loading && Boolean(st)}
          />
        </div>
      </Panel>

      <SummaryBox
        title="Live Activity Summary"
        badge={`±${settings.tolerancePercent.toFixed(1)}%`}
        source={ai.source}
        model={ai.model}
        loading={(loading && !data) || (ai.loading && !ai.summary)}
        lines={
          ai.summary ??
          (st
            ? [
                `Latest reading arrived from ${lt ? empLabel(lt.EmpCode) : "—"} on ${lt?.PrdCode ?? "—"} with ${lt ? fmtDurationSec(lt.SecSinceInsert) : "—"} DB lag.`,
                `Today logged ${fmtInt(st.TotalWeighings)} weighings (${fmtKgBare(st.TotalWtKg)} kg): ${fmtInt(st.UnderCnt)} underweight and ${fmtInt(st.OverCnt)} overweight.`,
                "Watch live DB lag and battery % closely to catch buffered app uploads early.",
              ]
            : [])
        }
      />

      {/* Search + Live Transaction Table */}
      <Panel className="overflow-hidden">
        <PanelHeader
          title="Live Transactions"
          description={
            data
              ? `Showing ${fmtInt(data.rows.length)} of ${fmtInt(data.total)} records · Last poll ${fmtTimeOnly(data.serverTime)} IST`
              : "Connecting…"
          }
          actions={
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search WgtAid…"
                value={wgtAidSearch}
                onChange={(e) => setWgtAidSearch(e.target.value)}
                aria-label="Search by WgtAid"
                className="h-7 w-36 font-mono text-[12.32px]"
              />
              <Button variant="secondary" size="sm" onClick={() => void load()}>
                <RefreshCw className="h-3 w-3" aria-hidden="true" /> Refresh
              </Button>
            </div>
          }
        />
        <div className="overflow-x-auto">
          {loading && !data ? (
            <TableSkeleton rows={10} cols={8} />
          ) : (data?.rows.length ?? 0) === 0 ? (
            <EmptyState title="No matching transactions" description="Clear filters or WgtAid search." />
          ) : (
            <table className="w-full border-collapse text-left text-[12.85px]">
              <thead className="bg-surface-elevated border-b border-border text-[11.78px] font-medium text-text-secondary">
                <tr>
                  <th scope="col" className="px-4 py-2">Time (App / DB)</th>
                  <th scope="col" className="px-2 py-2">Employee</th>
                  <th scope="col" className="px-2 py-2">Product</th>
                  <th scope="col" className="px-2 py-2">Batch</th>
                  <th scope="col" className="px-2 py-2 text-right">Actual KG</th>
                  <th scope="col" className="px-2 py-2 text-right">Target KG</th>
                  <th scope="col" className="px-2 py-2 text-right">Variation</th>
                  <th scope="col" className="px-4 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {data?.rows.map((r) => (
                  <tr
                    key={r.WgtAid}
                    tabIndex={0}
                    onClick={() => openDrawer(r)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openDrawer(r);
                      }
                    }}
                    className={cn(
                      "cursor-pointer hover:bg-surface-hover transition-colors",
                      r.Status === "underweight" && "bg-danger-subtle/35",
                      r.Status === "overweight" && "bg-warning-subtle/30"
                    )}
                  >
                    <td className="px-4 py-1.5 font-mono tabular whitespace-nowrap">
                      <div>{fmtWallClock(r.AppTime)}</div>
                      <div className="text-[11.25px] text-text-muted">
                        #{r.WgtAid} · DB {fmtTimeOnly(r.DbTime)}
                      </div>
                    </td>
                    <td className="px-2 py-1.5 font-mono">{empLabel(r.EmpCode)}</td>
                    <td className="px-2 py-1.5 max-w-[230px] truncate">
                      <span className="font-mono text-text-secondary">{r.PrdCode}</span> {r.PrdName ?? "Unmatched"}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-text-secondary max-w-[170px] truncate">
                      {batchLabel(r.Batch)}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular font-medium">{fmtKgBare(r.ActualWt)}</td>
                    <td className="px-2 py-1.5 text-right font-mono tabular text-text-secondary">{fmtKgBare(r.TargetWt)}</td>
                    <td className="px-2 py-1.5 text-right font-mono tabular">{fmtSignedPct(r.VarPct)}</td>
                    <td className="px-4 py-1.5 text-right">
                      <StatusBadge
                        tone={
                          r.Status === "within_range"
                            ? "success"
                            : r.Status === "underweight"
                            ? "danger"
                            : r.Status === "overweight"
                            ? "warning"
                            : "neutral"
                        }
                      >
                        {r.Status.replace("_", " ")}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-border-subtle px-4 py-2 text-[12.32px] text-text-muted">
          <span className="font-mono tabular">
            Page {page} of {totalPages} · {fmtInt(data?.total)} total
          </span>
          <div className="flex items-center gap-1.5">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      </Panel>

      <TransactionDrawer tx={selectedTx} onClose={() => setSelectedTx(null)} />
    </div>
  );
}
