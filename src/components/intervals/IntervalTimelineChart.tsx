"use client";

import React, { useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn, fmtInt, fmtKgBare, fmtSignedPct } from "@/lib/format";
import type { IntervalWindowRow } from "@/lib/types";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { EmptyState } from "@/components/ui/EmptyState";

interface TooltipPayloadItem {
  payload?: IntervalWindowRow;
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const w = payload[0].payload;
  return (
    <div className="min-w-[210px] rounded-[8px] border border-border-strong bg-surface p-2.5 text-[12.32px] shadow-[var(--shadow-overlay)]">
      <div className="flex items-center justify-between border-b border-border-subtle pb-1.5 font-mono font-semibold text-text-primary">
        <span>{w.label}</span>
        <span className="text-[10.71px] font-normal text-text-muted">{w.windowStart.slice(5, 10)}</span>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular">
        <span className="text-text-muted">Checks</span>
        <span className="text-right font-semibold text-text-primary">{fmtInt(w.checks)}</span>
        <span className="text-text-muted">Total KG</span>
        <span className="text-right text-text-primary">{fmtKgBare(w.totalWeightKg ?? 0)} kg</span>
        <span className="text-text-muted">Avg KG</span>
        <span className="text-right text-text-primary">{fmtKgBare(w.avgWeight)} kg</span>
        <span className="text-text-muted">Avg Var</span>
        <span className="text-right text-text-secondary">{fmtSignedPct(w.avgDevPct)}</span>
        <span className="text-text-muted">Employees</span>
        <span className="text-right text-text-primary">{fmtInt(w.uniqueEmployees)}</span>
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-1 border-t border-border-subtle pt-1.5 text-center font-mono text-[11.25px]">
        <div className="rounded bg-danger-subtle px-1 py-0.5 text-danger-text">
          U {fmtInt(w.underweightCount ?? 0)}
        </div>
        <div className="rounded bg-success-subtle px-1 py-0.5 text-success-text">
          OK {fmtInt(w.withinRangeCount ?? 0)}
        </div>
        <div className="rounded bg-warning-subtle px-1 py-0.5 text-warning-text">
          O {fmtInt(w.overweightCount ?? 0)}
        </div>
      </div>
      <div className="mt-1.5 text-[10.71px] text-text-muted">Click bar to inspect window transactions</div>
    </div>
  );
}

export function IntervalTimelineChart({
  windows,
  loading,
  selectedWindowIndex,
  onSelectWindow,
  anchorLabel,
  intervalMinutes,
  tolerancePercent,
}: {
  windows: IntervalWindowRow[];
  loading: boolean;
  selectedWindowIndex: number | null;
  onSelectWindow: (w: IntervalWindowRow) => void;
  anchorLabel?: string;
  intervalMinutes?: number;
  tolerancePercent?: number;
}) {
  const [showTarget, setShowTarget] = useState(true);

  return (
    <section className="rounded-[var(--radius-card)] border border-border bg-surface shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
        <div className="min-w-0">
          <h2 className="text-[13.92px] font-semibold leading-5 text-text-primary">
            Interval Performance Timeline
          </h2>
          <p className="text-[12.32px] leading-4 text-text-muted">
            {anchorLabel
              ? `${anchorLabel} · ${intervalMinutes ?? 60}m windows · ±${(tolerancePercent ?? 2).toFixed(1)}% tolerance`
              : "Weighing count bars with average actual weight trend line"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11.78px] text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-accent" aria-hidden="true" />
            Checks
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded bg-success" aria-hidden="true" />
            Avg actual (kg)
          </span>
          <button
            type="button"
            onClick={() => setShowTarget((v) => !v)}
            aria-pressed={showTarget}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[var(--radius-badge)] border px-2 py-0.5 text-[11.78px] transition-colors cursor-pointer",
              showTarget
                ? "border-warning/30 bg-warning-subtle text-warning-text"
                : "border-border bg-surface-elevated text-text-muted"
            )}
          >
            <span className="h-[2px] w-3 border-t-2 border-dashed border-warning" aria-hidden="true" />
            Avg target ref
          </button>
        </div>
      </div>

      <div className="px-3 pt-3 pb-2" style={{ height: 296 }}>
        {loading && windows.length === 0 ? (
          <LoadingSkeleton className="h-full w-full" />
        ) : windows.length === 0 ? (
          <EmptyState
            title="No intervals generated"
            description="Adjust the start date, start/end times, or interval duration above."
          />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={windows}
              margin={{ top: 8, right: 12, left: 0, bottom: 2 }}
              onClick={(state) => {
                const payload = (state as { activePayload?: TooltipPayloadItem[] } | null)?.activePayload;
                if (payload?.[0]?.payload) onSelectWindow(payload[0].payload);
              }}
            >
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--chart-axis)", fontSize: 11.03 }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                yAxisId="left"
                tick={{ fill: "var(--chart-axis)", fontSize: 11.55 }}
                axisLine={false}
                tickLine={false}
                width={44}
                allowDecimals={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fill: "var(--chart-axis)", fontSize: 11.55 }}
                axisLine={false}
                tickLine={false}
                width={46}
                tickFormatter={(v) => Number(v).toFixed(2)}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "var(--surface-hover)", opacity: 0.65 }} />
              <Bar
                yAxisId="left"
                dataKey="checks"
                name="Checks"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
                className="cursor-pointer"
              >
                {windows.map((w) => {
                  const isSelected = selectedWindowIndex === w.windowIndex;
                  const dim = selectedWindowIndex !== null && !isSelected;
                  return (
                    <Cell
                      key={w.windowIndex}
                      fill="var(--chart-1)"
                      fillOpacity={isSelected ? 1 : dim ? 0.28 : 0.78}
                    />
                  );
                })}
              </Bar>
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="avgWeight"
                name="Avg Actual (kg)"
                stroke="var(--chart-2)"
                strokeWidth={2}
                dot={{ r: 3, strokeWidth: 1.5, fill: "var(--surface)" }}
                activeDot={{ r: 5 }}
                connectNulls
              />
              {showTarget ? (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgStdWeight"
                  name="Avg Target Ref (kg)"
                  stroke="var(--chart-3)"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  connectNulls
                />
              ) : null}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
