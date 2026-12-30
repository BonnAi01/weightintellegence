"use client";

import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search } from "lucide-react";
import { cn, fmtInt, fmtKgBare } from "@/lib/format";
import type { IntervalWindowRow } from "@/lib/types";
import { Button, Input } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/ui/LoadingSkeleton";
import { EmptyState } from "@/components/ui/EmptyState";

type SortKey =
  | "windowIndex"
  | "checks"
  | "uniqueEmployees"
  | "uniqueProducts"
  | "totalWeightKg"
  | "avgWeight"
  | "underweightCount"
  | "overweightCount"
  | "withinRangeCount";

function csvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  const isNum = /^-?\d+(\.\d+)?$/.test(s);
  const safe = !isNum && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function IntervalBreakdownTable({
  windows,
  loading,
  selectedWindowIndex,
  onSelectWindow,
  dateLabel,
}: {
  windows: IntervalWindowRow[];
  loading: boolean;
  selectedWindowIndex: number | null;
  onSelectWindow: (w: IntervalWindowRow) => void;
  dateLabel: string;
}) {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("windowIndex");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "windowIndex" ? "asc" : "desc");
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? windows.filter(
          (w) =>
            w.label.toLowerCase().includes(q) ||
            w.windowStart.toLowerCase().includes(q)
        )
      : windows;

    return [...filtered].sort((a, b) => {
      const av = (a[sortKey] ?? -Infinity) as number;
      const bv = (b[sortKey] ?? -Infinity) as number;
      return sortDir === "asc" ? av - bv : bv - av;
    });
  }, [windows, search, sortKey, sortDir]);

  const exportCsv = () => {
    const header = [
      "WindowStart",
      "WindowEnd",
      "Interval",
      "Checks",
      "Employees",
      "Products",
      "TotalKG",
      "AverageKG",
      "Underweight",
      "Overweight",
      "WithinRange",
      "DeficitKG",
      "ExcessKG",
      "AvgGapSec",
      "LongestGapSec",
    ].join(",");

    const lines = [
      header,
      ...filteredAndSorted.map((w) =>
        [
          w.windowStart,
          w.windowEnd,
          w.label,
          w.checks,
          w.uniqueEmployees,
          w.uniqueProducts,
          (w.totalWeightKg ?? 0).toFixed(3),
          w.avgWeight !== null ? w.avgWeight.toFixed(3) : "",
          w.underweightCount ?? 0,
          w.overweightCount ?? 0,
          w.withinRangeCount ?? 0,
          (w.underweightImpactKg ?? 0).toFixed(3),
          (w.overweightImpactKg ?? 0).toFixed(3),
          w.avgGapSec !== null ? Math.round(w.avgGapSec) : "",
          w.longestGapSec !== null ? Math.round(w.longestGapSec) : "",
        ]
          .map(csvCell)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bonn-intervals-${dateLabel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 text-text-disabled" aria-hidden="true" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-accent-text" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-accent-text" aria-hidden="true" />
    );
  };

  const headerBtn = (key: SortKey, label: string, align: "left" | "right" = "right") => (
    <th
      scope="col"
      aria-sort={sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
      className={cn("py-2 px-3 whitespace-nowrap", align === "left" ? "pl-4 text-left" : "text-right", key === "withinRangeCount" && "pr-4")}
    >
      <button
        type="button"
        onClick={() => toggleSort(key)}
        className={cn(
          "inline-flex items-center gap-1 text-[11.78px] font-medium text-text-secondary hover:text-text-primary cursor-pointer",
          align === "right" && "flex-row-reverse"
        )}
      >
        <span>{label}</span>
        {renderSortIcon(key)}
      </button>
    </th>
  );

  return (
    <section className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
        <div>
          <h2 className="text-[13.92px] font-semibold leading-5 text-text-primary">
            Interval Breakdown Table
          </h2>
          <p className="text-[12.32px] leading-4 text-text-muted">
            Click any interval row to inspect its underlying weighing records below
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter window…"
              aria-label="Filter interval windows"
              className="h-7 w-40 pl-8 text-[12.32px]"
            />
          </div>
          <Button variant="secondary" size="sm" onClick={exportCsv} disabled={filteredAndSorted.length === 0}>
            <Download className="h-3 w-3" aria-hidden="true" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[420px]">
        {loading && windows.length === 0 ? (
          <TableSkeleton rows={6} cols={9} />
        ) : filteredAndSorted.length === 0 ? (
          <EmptyState
            title="No intervals match your filter"
            description="Clear the search query or widen the selected time range."
          />
        ) : (
          <table className="w-full border-collapse text-left text-[12.85px]">
            <thead className="sticky top-0 z-10 border-b border-border bg-surface-elevated">
              <tr>
                {headerBtn("windowIndex", "Interval", "left")}
                {headerBtn("checks", "Checks")}
                {headerBtn("uniqueEmployees", "Employees")}
                {headerBtn("uniqueProducts", "Products")}
                {headerBtn("totalWeightKg", "Total KG")}
                {headerBtn("avgWeight", "Average KG")}
                {headerBtn("underweightCount", "Underweight")}
                {headerBtn("overweightCount", "Overweight")}
                {headerBtn("withinRangeCount", "Within Range")}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredAndSorted.map((w) => {
                const selected = selectedWindowIndex === w.windowIndex;
                return (
                  <tr
                    key={w.windowIndex}
                    tabIndex={0}
                    onClick={() => onSelectWindow(w)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectWindow(w);
                      }
                    }}
                    className={cn(
                      "h-[38px] cursor-pointer transition-colors",
                      selected
                        ? "bg-surface-selected"
                        : "hover:bg-surface-hover",
                      w.checks === 0 && !selected && "opacity-60"
                    )}
                  >
                    <td className="pl-4 pr-3 py-1.5 font-mono whitespace-nowrap">
                      <span className={cn("font-medium", selected ? "text-accent-text" : "text-text-primary")}>
                        {w.label}
                      </span>
                      <span className="ml-1.5 text-[11.25px] text-text-muted">{w.windowStart.slice(5, 10)}</span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular font-semibold text-text-primary">
                      {fmtInt(w.checks)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular text-text-secondary">
                      {fmtInt(w.uniqueEmployees)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular text-text-secondary">
                      {fmtInt(w.uniqueProducts)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular text-text-primary">
                      {fmtKgBare(w.totalWeightKg ?? 0)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular text-text-primary">
                      {w.avgWeight !== null ? fmtKgBare(w.avgWeight) : "—"}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular">
                      <span className={(w.underweightCount ?? 0) > 0 ? "text-danger-text font-medium" : "text-text-muted"}>
                        {fmtInt(w.underweightCount ?? 0)}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular">
                      <span className={(w.overweightCount ?? 0) > 0 ? "text-warning-text font-medium" : "text-text-muted"}>
                        {fmtInt(w.overweightCount ?? 0)}
                      </span>
                    </td>
                    <td className="pl-3 pr-4 py-1.5 text-right font-mono tabular">
                      <span className={(w.withinRangeCount ?? 0) > 0 ? "text-success-text font-medium" : "text-text-muted"}>
                        {fmtInt(w.withinRangeCount ?? 0)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
