"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { cn } from "@/lib/format";

export function SummaryBox({
  title = "AI Summary",
  badge,
  source,
  model,
  lines,
  loading = false,
  emptyMessage,
  action,
  className,
}: {
  title?: string;
  badge?: string;
  source?: "anthropic" | "fallback" | null;
  model?: string | null;
  lines: React.ReactNode[];
  loading?: boolean;
  emptyMessage?: string;
  action?: { label: string; href: string };
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "rounded-none border border-border border-l-[3px] border-l-[var(--fy-700)] bg-surface px-5 py-4 shadow-[var(--shadow-card)]",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-[2px] border border-[var(--fy-700)]/25 bg-[var(--fy-soft)] text-[var(--fy-text)]">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </span>
          <h2 className="text-[12.75px] font-semibold uppercase tracking-[0.05em] text-text-primary">
            {title}
          </h2>
          {badge ? (
            <span className="rounded-[2px] border border-border bg-surface-elevated px-2 py-0.5 font-mono text-[10.71px] font-medium text-text-secondary whitespace-nowrap">
              {badge}
            </span>
          ) : null}
          {source === "anthropic" ? (
            <span
              title="AI-generated insights"
              className="rounded-[2px] border border-[var(--fy-700)]/30 bg-[var(--fy-soft)] px-1.5 py-0.5 font-mono text-[10.2px] font-semibold tracking-[0.02em] text-[var(--fy-text)] whitespace-nowrap"
            >
              AI Insights
            </span>
          ) : source === "fallback" ? (
            <span className="rounded-[2px] border border-border bg-surface-elevated px-1.5 py-0.5 font-mono text-[10.2px] font-medium uppercase tracking-[0.04em] text-text-muted whitespace-nowrap">
              Smart Summary
            </span>
          ) : null}
        </div>
        {action ? (
          <Link
            href={action.href}
            className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-border-strong bg-surface-elevated px-3 text-[11.73px] font-medium text-text-primary transition-colors hover:bg-[var(--fy-soft)] whitespace-nowrap"
          >
            {action.label} <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      <div className="pt-2.5">
        {loading ? (
          <div className="space-y-2" aria-busy="true">
            <div className="h-3.5 w-11/12 animate-pulse rounded-[2px] bg-surface-active" />
            <div className="h-3.5 w-5/6 animate-pulse rounded-[2px] bg-surface-active" />
            <div className="h-3.5 w-3/4 animate-pulse rounded-[2px] bg-surface-active" />
          </div>
        ) : emptyMessage ? (
          <p className="text-[13.26px] leading-5 text-text-secondary">{emptyMessage}</p>
        ) : (
          <div className="space-y-1.5 text-[13.26px] leading-5 text-text-secondary">
            {lines.slice(0, 3).map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
