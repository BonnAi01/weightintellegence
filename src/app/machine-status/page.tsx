"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RefreshCw } from "lucide-react";
import {
  Button,
  ErrorBanner,
  KpiMetric,
  PageHeader,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/primitives";
import { ChartContainer, ChartInsightBar, chartTooltipStyle } from "@/components/ui/ChartFrame";
import { SummaryBox } from "@/components/ui/SummaryBox";
import { usePortal } from "@/components/providers/PortalContext";
import { useAiInsights, type AiInsightsPayload } from "@/lib/useAiInsights";
import { fmtDurationSec, fmtInt, fmtWallClock } from "@/lib/format";
import type { MachineStatusResponse } from "@/lib/types";

export default function MachineStatusPage() {
  const { settings } = usePortal();
  const [data, setData] = useState<MachineStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/machine-status", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load machine status");
      setData(json as MachineStatusResponse);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load machine status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(id);
  }, [load]);

  const aiPayload = useMemo<AiInsightsPayload | null>(() => {
    if (!data) return null;
    return {
      page: "Device Health",
      period: "Last 24 Hours",
      tolerancePercent: settings.tolerancePercent,
      context: `Status=${data.statusLabel}; battery range=${data.batteryMin24h ?? "—"}-${data.batteryMax24h ?? "—"}%`,
      cards: [
        { id: "lastRx", label: "Last Transaction Received", value: `${fmtDurationSec(data.secondsSinceLastInsert)} ago` },
        { id: "lastApp", label: "Last App Event", value: `${fmtDurationSec(data.secondsSinceLastEvent)} ago` },
        { id: "battery", label: "Battery BtryPer", value: `${data.latestBatteryPct ?? "—"}%`, note: `24h ${data.batteryMin24h ?? "—"}-${data.batteryMax24h ?? "—"}%` },
        { id: "medianDelay", label: "Median Delay 24h", value: fmtDurationSec(data.medianIngestionDelaySec24h), note: `avg ${fmtDurationSec(data.avgIngestionDelaySec24h)}` },
        { id: "inserted15", label: "Inserted 15m/1h", value: `${fmtInt(data.insertedLast15m)}/${fmtInt(data.insertedLast1h)}` },
        { id: "insertedToday", label: "Inserted Today", value: fmtInt(data.insertedTodayTotal), note: `${data.insertedTodayFromPriorDays} backfill` },
      ],
      charts: [
        {
          id: "batteryChart",
          label: "Battery Level & Upload Activity",
          data: `Latest=${data.latestBatteryPct ?? "—"}%, min=${data.batteryMin24h ?? "—"}%, max=${data.batteryMax24h ?? "—"}%`,
        },
      ],
    };
  }, [data, settings.tolerancePercent]);

  const ai = useAiInsights(aiPayload);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Weighing Machine Status (Single Device)"
        description="Verified telemetry only: last SQL insert time, confirmed BtryPer battery %, and upload ingestion delay."
        actions={
          <div className="flex items-center gap-2">
            {data ? (
              <StatusBadge
                tone={
                  data.statusLabel === "Recent data received"
                    ? "success"
                    : data.statusLabel === "Delayed data"
                    ? "warning"
                    : "danger"
                }
              >
                {data.statusLabel}
              </StatusBadge>
            ) : null}
            <Button variant="secondary" size="md" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
          </div>
        }
      />

      {data ? (
        <div className="rounded-[var(--radius-card)] border border-border bg-surface-elevated px-4 py-2.5 text-[12.85px] text-text-secondary">
          {data.statusNote}
        </div>
      ) : null}

      {err ? <ErrorBanner message={err} onRetry={() => void load()} /> : null}

      <Panel className="overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-y divide-border-subtle md:grid-cols-6 md:divide-y-0">
          <KpiMetric
            label="Last Transaction Received"
            value={data ? `${fmtDurationSec(data.secondsSinceLastInsert)} ago` : "…"}
            subtext={data?.lastDbInsertTime ? fmtWallClock(data.lastDbInsertTime) : undefined}
            insight={ai.cards.lastRx}
            insightLoading={ai.loading && Boolean(data)}
          />
          <KpiMetric
            label="Last App Event"
            value={data ? `${fmtDurationSec(data.secondsSinceLastEvent)} ago` : "…"}
            subtext={data?.lastAppEventTime ? fmtWallClock(data.lastAppEventTime) : undefined}
            insight={ai.cards.lastApp}
            insightLoading={ai.loading && Boolean(data)}
          />
          <KpiMetric
            label="Battery (BtryPer)"
            value={data?.latestBatteryPct !== null && data?.latestBatteryPct !== undefined ? `${data.latestBatteryPct}%` : "…"}
            subtext={data ? `24h: ${data.batteryMin24h ?? "—"}%–${data.batteryMax24h ?? "—"}%` : undefined}
            tone={data?.latestBatteryPct !== null && (data?.latestBatteryPct ?? 100) <= 20 ? "danger" : "default"}
            insight={ai.cards.battery}
            insightLoading={ai.loading && Boolean(data)}
          />
          <KpiMetric
            label="Median Delay (24h)"
            value={data ? fmtDurationSec(data.medianIngestionDelaySec24h) : "…"}
            subtext={data ? `Avg: ${fmtDurationSec(data.avgIngestionDelaySec24h)}` : undefined}
            insight={ai.cards.medianDelay}
            insightLoading={ai.loading && Boolean(data)}
          />
          <KpiMetric
            label="Inserted (15m / 1h)"
            value={data ? `${fmtInt(data.insertedLast15m)} / ${fmtInt(data.insertedLast1h)}` : "…"}
            subtext="By WgtCreatedOn"
            insight={ai.cards.inserted15}
            insightLoading={ai.loading && Boolean(data)}
          />
          <KpiMetric
            label="Inserted Today"
            value={data ? fmtInt(data.insertedTodayTotal) : "…"}
            subtext={
              data
                ? `${fmtInt(data.insertedTodayFromTodayEvents)} today · ${fmtInt(data.insertedTodayFromPriorDays)} backfill`
                : undefined
            }
            insight={ai.cards.insertedToday}
            insightLoading={ai.loading && Boolean(data)}
          />
        </div>
      </Panel>

      <SummaryBox
        title="Device Health Summary"
        badge="Last 24h"
        source={ai.source}
        model={ai.model}
        loading={(loading && !data) || (ai.loading && !ai.summary)}
        lines={
          ai.summary ??
          (data
            ? [
                `Device status: ${data.statusLabel}; last DB insert ${fmtDurationSec(data.secondsSinceLastInsert)} ago at ${data.latestBatteryPct ?? "—"}% battery.`,
                `Median upload delay over 24h is ${fmtDurationSec(data.medianIngestionDelaySec24h)} with ${fmtInt(data.insertedTodayFromPriorDays)} backfilled records today.`,
                "Check charger connection or mobile app sync if battery dips below 20% or lag spikes.",
              ]
            : [])
        }
      />

      <Panel className="overflow-hidden">
        <PanelHeader title="Battery Level & Upload Activity (Last 24 Hours)" description="Hourly average BtryPer from received transactions" />
        <ChartContainer loading={loading && !data} empty={!loading && (data?.batteryHistory.length ?? 0) === 0} height={240}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data?.batteryHistory ?? []}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "var(--chart-axis)", fontSize: 11.55 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fill: "var(--chart-axis)", fontSize: 11.55 }} width={38} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Area type="monotone" dataKey="avgBattery" name="Avg Battery %" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.14} strokeWidth={1.75} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartContainer>
        <ChartInsightBar insight={ai.charts.batteryChart} loading={ai.loading && Boolean(data)} />
      </Panel>

      <Panel className="overflow-hidden">
        <PanelHeader title="Recent Database Upload Batches" description="Grouped by WgtCreatedOn second — reveals buffered app uploads & lag" />
        <div className="overflow-x-auto">
          <table className="w-full text-[12.85px]">
            <thead className="bg-surface-elevated border-b border-border text-[11.78px] text-text-secondary">
              <tr>
                <th className="px-4 py-2 text-left">DB Upload Time</th>
                <th className="px-2 py-2 text-right">Records</th>
                <th className="px-2 py-2 text-left">App Event Span</th>
                <th className="px-2 py-2 text-right">Battery</th>
                <th className="px-4 py-2 text-right">Avg Upload Lag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {(data?.recentUploads ?? []).map((u) => (
                <tr key={u.dbTime} className="hover:bg-surface-hover font-mono">
                  <td className="px-4 py-1.5">{fmtWallClock(u.dbTime)}</td>
                  <td className="px-2 py-1.5 text-right">{fmtInt(u.records)}</td>
                  <td className="px-2 py-1.5 text-[11.78px] text-text-secondary">
                    {fmtWallClock(u.minAppTime)} → {fmtWallClock(u.maxAppTime)}
                  </td>
                  <td className="px-2 py-1.5 text-right">{u.batteryPct !== null ? `${u.batteryPct}%` : "—"}</td>
                  <td className="px-4 py-1.5 text-right text-warning-text">{fmtDurationSec(u.avgDelaySec)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
