"use client";

import React from "react";
import { cn } from "@/lib/format";
import type { ConnectionState } from "@/lib/types";

const STATE_META: Record<
  ConnectionState,
  { label: string; dot: string; wrap: string; title: string }
> = {
  live: {
    label: "Live",
    dot: "bg-success",
    wrap: "border-success/25 bg-success-subtle text-success-text",
    title: "SQL Server connected with recent database inserts (does not guarantee active Bluetooth link).",
  },
  connecting: {
    label: "Connecting",
    dot: "bg-accent",
    wrap: "border-accent/25 bg-accent-subtle text-accent-text",
    title: "Checking read-only SQL Server connection.",
  },
  delayed: {
    label: "Delayed",
    dot: "bg-warning",
    wrap: "border-warning/30 bg-warning-subtle text-warning-text",
    title: "SQL Server is reachable, but the latest database insert is delayed.",
  },
  disconnected: {
    label: "Disconnected",
    dot: "bg-danger",
    wrap: "border-danger/30 bg-danger-subtle text-danger-text",
    title: "Unable to reach SQL Server or read health status.",
  },
};

export function LiveConnectionStatus({
  state,
  prefix,
  className,
}: {
  state: ConnectionState;
  prefix?: string;
  className?: string;
}) {
  const m = STATE_META[state];
  return (
    <span
      title={m.title}
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-[var(--radius-badge)] border px-2 text-[11.78px] font-medium whitespace-nowrap",
        m.wrap,
        className
      )}
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
        <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", m.dot)} />
      </span>
      {prefix ? <span className="opacity-80">{prefix}</span> : null}
      <span>{m.label}</span>
    </span>
  );
}
