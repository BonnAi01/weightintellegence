"use client";

import React from "react";
import { Calendar, RotateCcw, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { Button, Input, Select } from "@/components/ui/primitives";
import { usePortal, type CompareMode, type DatePreset } from "@/components/providers/PortalContext";
import { useOptions } from "@/lib/useOptions";
import { empLabel, fmtDateOnly } from "@/lib/format";

function compactRangeLabel(startIso: string, endIso: string): string {
  if (startIso === endIso) return fmtDateOnly(startIso);
  const s = fmtDateOnly(startIso);
  const e = fmtDateOnly(endIso);
  // Omit repeated year when both dates are in the same year
  if (startIso.slice(0, 4) === endIso.slice(0, 4)) {
    return `${s.replace(/\s+\d{4}$/, "")} – ${e}`;
  }
  return `${s} – ${e}`;
}

export function GlobalFilterBar({
  showCompare = false,
  compact = false,
}: {
  showCompare?: boolean;
  compact?: boolean;
}) {
  const { filters, settings, updateFilters, applyDatePreset, applyCompareMode, resetFilters } =
    usePortal();
  const { options } = useOptions();

  const locations = Array.from(
    new Set((options?.products ?? []).map((p) => p.locInfo).filter((x): x is string => Boolean(x)))
  ).sort();

  const hasActiveEntityFilter =
    filters.empCode !== "ALL" ||
    filters.prdCode !== "ALL" ||
    filters.shift !== "ALL" ||
    filters.location !== "ALL" ||
    filters.weightStatus !== "all" ||
    Boolean(filters.batch.trim());

  return (
    <section
      aria-label="Dashboard filters"
      className="rounded-none border border-border bg-surface px-3.5 py-2.5 shadow-[var(--shadow-card)] space-y-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        {/* Clean Date Range Dropdown: Today, Yesterday, 7 Days, Custom Range */}
        <div className="relative flex items-center">
          <Calendar
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-text-muted"
            aria-hidden="true"
          />
          <Select
            aria-label="Date range"
            value={filters.datePreset}
            onChange={(e) => applyDatePreset(e.target.value as DatePreset)}
            className="h-8 w-[132px] pl-8 pr-2 text-[12.24px] font-medium"
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="last7">Last 7 Days</option>
            <option value="custom">Custom Range</option>
          </Select>
        </div>

        {filters.datePreset === "custom" ? (
          <div className="flex items-center gap-1.5">
            <Input
              type="date"
              min="2026-01-01"
              value={filters.startDate}
              onChange={(e) => updateFilters({ datePreset: "custom", startDate: e.target.value })}
              aria-label="Start date"
              className="h-8 text-[12.24px] font-mono"
            />
            <span className="text-[11.73px] text-text-muted">→</span>
            <Input
              type="date"
              min="2026-01-01"
              value={filters.endDate}
              onChange={(e) => updateFilters({ datePreset: "custom", endDate: e.target.value })}
              aria-label="End date"
              className="h-8 text-[12.24px] font-mono"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => applyDatePreset("custom")}
            title="Click to customize date range"
            className="inline-flex h-8 items-center rounded-[2px] border border-border bg-surface-elevated px-2.5 font-mono text-[11.73px] text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary whitespace-nowrap cursor-pointer"
          >
            {compactRangeLabel(filters.startDate, filters.endDate)}
          </button>
        )}

        <span className="hidden xl:block h-4 w-px bg-border" aria-hidden="true" />

        <Select
          aria-label="Employee filter"
          value={filters.empCode}
          onChange={(e) => updateFilters({ empCode: e.target.value })}
          className="h-8 text-[12.24px]"
        >
          <option value="ALL">All Employees</option>
          {(options?.employees ?? []).map((e) => (
            <option key={e.empCode || "__BLANK__"} value={e.empCode || "__BLANK__"}>
              {empLabel(e.empCode)}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Product filter"
          value={filters.prdCode}
          onChange={(e) => updateFilters({ prdCode: e.target.value })}
          className="h-8 max-w-[185px] text-[12.24px]"
        >
          <option value="ALL">All Products</option>
          {(options?.products ?? []).map((p) => (
            <option key={p.prdCode} value={p.prdCode}>
              {p.prdCode} — {p.prdName}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Shift filter"
          value={filters.shift}
          onChange={(e) => updateFilters({ shift: e.target.value as "ALL" | "morning" | "night" })}
          className="h-8 text-[12.24px]"
          title={`Morning: ${settings.morningStart}–${settings.nightStart} · Night: ${settings.nightStart}–${settings.morningStart}`}
        >
          <option value="ALL">All Shifts</option>
          <option value="morning">Morning ({settings.morningStart.slice(0, 2)}–{settings.nightStart.slice(0, 2)})</option>
          <option value="night">Night ({settings.nightStart.slice(0, 2)}–{settings.morningStart.slice(0, 2)})</option>
        </Select>

        {!compact ? (
          <>
            <Select
              aria-label="Location filter"
              value={filters.location}
              onChange={(e) => updateFilters({ location: e.target.value })}
              className="h-8 text-[12.24px]"
            >
              <option value="ALL">All Locations</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Weight status filter"
              value={filters.weightStatus}
              onChange={(e) =>
                updateFilters({
                  weightStatus: e.target.value as typeof filters.weightStatus,
                })
              }
              className="h-8 text-[12.24px]"
              title={`Tolerance ±${settings.tolerancePercent}%`}
            >
              <option value="all">All Statuses</option>
              <option value="underweight">Underweight</option>
              <option value="within_range">Within Range</option>
              <option value="overweight">Overweight</option>
              <option value="unmatched">Unmatched</option>
            </Select>

            <Input
              placeholder="Batch…"
              value={filters.batch}
              onChange={(e) => updateFilters({ batch: e.target.value })}
              aria-label="Batch filter"
              className="h-8 w-24 text-[12.24px] font-mono"
            />
          </>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5">
          <Link
            href="/settings"
            className="inline-flex h-8 items-center gap-1 rounded-[2px] border border-border bg-surface-elevated px-2.5 text-[11.73px] font-mono text-text-secondary transition-colors hover:border-border-strong hover:bg-[var(--fy-soft)] hover:text-text-primary whitespace-nowrap"
            title="Configure tolerance %, shifts, and refresh interval"
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            ±{settings.tolerancePercent}%
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={resetFilters}
            title="Reset global filters"
            className="h-8 px-2.5"
            disabled={!hasActiveEntityFilter && filters.datePreset === "today"}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </Button>
        </div>
      </div>

      {showCompare ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-2 text-[11.73px] text-text-muted">
          <span className="font-medium text-text-secondary">Compare vs:</span>
          <Select
            aria-label="Comparison mode"
            value={filters.compareMode}
            onChange={(e) => applyCompareMode(e.target.value as CompareMode)}
            className="h-7 text-[11.73px]"
          >
            <option value="none">No comparison</option>
            <option value="today_vs_yesterday">Previous Period</option>
            <option value="prev_week">Previous Week</option>
            <option value="custom">Custom Range</option>
          </Select>

          {filters.compareMode === "custom" ? (
            <>
              <Input
                type="date"
                min="2026-01-01"
                value={filters.cmpStartDate}
                onChange={(e) =>
                  updateFilters({ compareMode: "custom", cmpStartDate: e.target.value })
                }
                aria-label="Comparison start date"
                className="h-7 text-[11.73px] font-mono"
              />
              <span>→</span>
              <Input
                type="date"
                min="2026-01-01"
                value={filters.cmpEndDate}
                onChange={(e) =>
                  updateFilters({ compareMode: "custom", cmpEndDate: e.target.value })
                }
                aria-label="Comparison end date"
                className="h-7 text-[11.73px] font-mono"
              />
            </>
          ) : filters.compareMode !== "none" ? (
            <button
              type="button"
              onClick={() => applyCompareMode("custom")}
              title="Click to customize comparison range"
              className="inline-flex h-7 items-center rounded-[2px] border border-border bg-surface-elevated px-2.5 font-mono text-[11.22px] text-text-secondary hover:border-border-strong hover:text-text-primary cursor-pointer"
            >
              {compactRangeLabel(filters.cmpStartDate, filters.cmpEndDate)}
            </button>
          ) : null}

          <span className="ml-auto font-mono text-[11.25px]">
            {settings.excludeOutliers
              ? "Extreme ≥5kg excluded from avg/impact"
              : "Including raw outliers"}
          </span>
        </div>
      ) : null}
    </section>
  );
}
