"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { cn, fmtTimeOnly } from "@/lib/format";

export function DataFreshnessIndicator({
  timestamp,
  label = "Updated",
  refreshing = false,
  className,
}: {
  timestamp: string | null | undefined;
  label?: string;
  refreshing?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface-elevated px-2 py-1 text-[11.78px] font-mono tabular text-text-muted whitespace-nowrap",
        className
      )}
      title={timestamp ? `Last SQL server timestamp: ${timestamp} IST` : "Awaiting update"}
    >
      <RefreshCw
        className={cn("h-3 w-3 shrink-0", refreshing && "animate-spin text-accent-text")}
        aria-hidden="true"
      />
      <span>{label}</span>
      <strong className="font-medium text-text-secondary">
        {timestamp ? fmtTimeOnly(timestamp) : "—"}
      </strong>
    </span>
  );
}
