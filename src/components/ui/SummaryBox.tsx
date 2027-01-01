"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { cn, fmtInt } from "@/lib/format";
import type { ReportData, ReportSeverity, ReportTone } from "@/lib/report-builder";

const SEVERITY_STYLES: Record<
  ReportSeverity,
  { badge: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }
> = {
  healthy: {
    badge:
      "border-[var(--fy-700)]/30 bg-[var(--fy-soft)] text-[var(--fy-text)]",
    icon: CheckCircle2,
  },
  watch: {
    badge:
      "border-[var(--warning)]/35 bg-[var(--warning-subtle)] text-[var(--warning-text)]",
    icon: Info,
  },
  attention: {
    badge:
      "border-[var(--warning)]/45 bg-[var(--warning-subtle)] text-[var(--warning-text)]",
    icon: AlertTriangle,
  },
  critical: {
    badge:
      "border-[var(--danger)]/40 bg-[var(--danger-subtle)] text-[var(--danger-text)]",
    icon: ShieldAlert,
  },
};

const TONE_VALUE_CLASS: Record<ReportTone, string> = {
  neutral: "text-text-primary",
  accent: "text-[var(--fy-text)]",
  success: "text-[var(--success-text)]",
  warning: "text-[var(--warning-text)]",
  danger: "text-[var(--danger-text)]",
};

const TONE_DOT_CLASS: Record<ReportTone, string> = {
  neutral: "bg-text-muted",
  accent: "bg-[var(--fy-700)]",
  success: "bg-[var(--success)]",
  warning: "bg-[var(--warning)]",
  danger: "bg-[var(--danger)]",
};

const PRIORITY_STYLE: Record<"high" | "medium" | "low", string> = {
  high: "border-[var(--danger)]/35 bg-[var(--danger-subtle)] text-[var(--danger-text)]",
  medium: "border-[var(--warning)]/35 bg-[var(--warning-subtle)] text-[var(--warning-text)]",
  low: "border-border bg-surface-elevated text-text-secondary",
};

export function SummaryBox({
  title = "AI Summary",
  badge,
  source,
  model,
  lines,
  report,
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
  report?: ReportData | null;
  loading?: boolean;
  emptyMessage?: string;
  action?: { label: string; href: string };
  className?: string;
}) {
  const [expanded, setExpanded] = useState(true);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.plainText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard API unavailable in restricted contexts
    }
  };

  // Rich structured report mode (Overview & Product Intelligence)
  if (report && !emptyMessage) {
    const sev = SEVERITY_STYLES[report.status.level];
    const SevIcon = sev.icon;
    const aiTakeaway = lines.filter(Boolean).slice(0, 3);
    const hasAiNarrative = source === "anthropic" && aiTakeaway.length > 0;

    return (
      <section
        aria-label={title}
        className={cn(
          "rounded-none border border-border border-l-[3px] border-l-[var(--fy-700)] bg-surface shadow-[var(--shadow-card)]",
          className
        )}
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border-subtle px-5 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-[2px] border border-[var(--fy-700)]/25 bg-[var(--fy-soft)] text-[var(--fy-text)]">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </span>
            <h2 className="text-[12.75px] font-semibold uppercase tracking-[0.05em] text-text-primary">
              {title}
            </h2>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10.71px] font-semibold tracking-[0.01em] whitespace-nowrap",
                sev.badge
              )}
            >
              <SevIcon className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
              {report.status.label}
            </span>
            <span className="rounded-[2px] border border-border bg-surface-elevated px-2 py-0.5 font-mono text-[10.71px] font-medium text-text-secondary whitespace-nowrap">
              {report.mode === "single_product" ? "Single Product" : "Overall Products"}
            </span>
            {badge ? (
              <span className="rounded-[2px] border border-border bg-surface-elevated px-2 py-0.5 font-mono text-[10.71px] font-medium text-text-secondary whitespace-nowrap">
                {badge}
              </span>
            ) : null}
            {source === "anthropic" ? (
              <span
                title={model ? `AI-generated insights (${model})` : "AI-generated insights"}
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

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-border bg-surface-elevated px-2.5 text-[11.5px] font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary cursor-pointer whitespace-nowrap"
              aria-label="Copy plain-text summary report"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-[var(--success-text)]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy report
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="inline-flex h-7 items-center gap-1 rounded-[2px] border border-border bg-surface-elevated px-2.5 text-[11.5px] font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary cursor-pointer whitespace-nowrap"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Compact
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Full report
                </>
              )}
            </button>
            {action ? (
              <Link
                href={action.href}
                className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-border-strong bg-surface-elevated px-3 text-[11.73px] font-medium text-text-primary transition-colors hover:bg-[var(--fy-soft)] whitespace-nowrap"
              >
                {action.label} <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>

        {/* Executive Verdict & Scope Line */}
        <div className="space-y-2 border-b border-border-subtle px-5 py-3">
          <p className="text-[11.22px] font-medium text-text-muted">{report.scopeLabel}</p>
          <p className="text-[14px] font-medium leading-snug text-text-primary">
            {report.status.summary}
          </p>
          {hasAiNarrative ? (
            <div className="border-l-2 border-[var(--fy-700)]/40 bg-surface-elevated/70 px-3 py-2 text-[12.25px] leading-5 text-text-secondary">
              <div className="mb-1 font-mono text-[10.2px] font-semibold uppercase tracking-[0.05em] text-[var(--fy-text)]">
                AI Analyst Takeaway
              </div>
              <ul className="space-y-0.5">
                {aiTakeaway.map((line, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[var(--fy-700)]" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : loading ? (
            <div className="flex items-center gap-2 text-[11.5px] text-text-muted" aria-busy="true">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--fy-700)]" aria-hidden="true" />
              Refining AI takeaway...
            </div>
          ) : null}
        </div>

        {/* Flat Hairline-Divided Key Metrics Strip */}
        <div className="grid grid-cols-2 gap-px border-b border-border-subtle bg-border-subtle sm:grid-cols-3 lg:grid-cols-5">
          {report.metrics.map((m, idx) => (
            <div
              key={m.label}
              className={cn(
                "bg-surface px-4 py-2.5",
                idx === report.metrics.length - 1 && "col-span-2 sm:col-span-2 lg:col-span-1"
              )}
            >
              <div className="text-[10.71px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                {m.label}
              </div>
              <div
                className={cn(
                  "mt-0.5 font-mono text-[17px] font-semibold leading-tight tabular",
                  TONE_VALUE_CLASS[m.tone ?? "neutral"]
                )}
              >
                {m.value}
              </div>
              {m.sub ? (
                <div className="mt-0.5 truncate text-[11.2px] text-text-secondary" title={m.sub}>
                  {m.sub}
                </div>
              ) : null}
            </div>
          ))}
        </div>

        {/* Weight Tolerance Composition Bar */}
        {report.distribution ? (
          <div className="space-y-2 border-b border-border-subtle px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.22px]">
              <span className="font-semibold uppercase tracking-[0.05em] text-text-muted">
                {report.distribution.title}
              </span>
              <span className="font-mono text-text-secondary tabular">
                {report.distribution.totalLabel}
                {report.distribution.note ? ` · ${report.distribution.note}` : ""}
              </span>
            </div>
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-[2px] bg-surface-active"
              role="img"
              aria-label={report.distribution.segments
                .map((s) => `${s.label} ${s.pct.toFixed(1)}%`)
                .join(", ")}
            >
              {report.distribution.segments.map((seg) =>
                seg.pct > 0 ? (
                  <div
                    key={seg.label}
                    style={{ width: `${Math.max(seg.pct, 0.5)}%` }}
                    title={`${seg.label}: ${fmtInt(seg.count)} (${seg.pct.toFixed(1)}%)`}
                    className={cn(
                      "h-full transition-[width] duration-300",
                      seg.tone === "success"
                        ? "bg-[var(--success)]"
                        : seg.tone === "danger"
                          ? "bg-[var(--danger)]"
                          : "bg-[var(--warning)]"
                    )}
                  />
                ) : null
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px]">
              {report.distribution.segments.map((seg) => (
                <div key={seg.label} className="inline-flex items-center gap-1.5">
                  <span
                    className={cn("h-2 w-2 shrink-0 rounded-[1px]", TONE_DOT_CLASS[seg.tone])}
                    aria-hidden="true"
                  />
                  <span className="text-text-secondary">{seg.label}</span>
                  <span className="font-mono font-semibold text-text-primary tabular">
                    {seg.pct.toFixed(1)}%
                  </span>
                  <span className="font-mono text-[11px] text-text-muted tabular">
                    ({fmtInt(seg.count)})
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Detailed 2-Column Findings & Recommended Actions */}
        {expanded ? (
          <>
            <div className="grid grid-cols-1 divide-y divide-border-subtle lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Left: Key Findings */}
              <div className="px-5 py-3.5 lg:col-span-7">
                <h3 className="mb-2 text-[11.22px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                  Analysis Findings
                </h3>
                <ul className="divide-y divide-border-subtle">
                  {report.findings.map((f, idx) => (
                    <li key={`${f.category}-${idx}`} className="py-2.5 first:pt-1 last:pb-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "h-2 w-2 shrink-0 rounded-full",
                              TONE_DOT_CLASS[f.tone ?? "neutral"]
                            )}
                            aria-hidden="true"
                          />
                          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                            {f.category}
                          </span>
                        </div>
                        {f.href ? (
                          <Link
                            href={f.href}
                            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--fy-text)] hover:underline whitespace-nowrap"
                          >
                            Inspect <ArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
                          </Link>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[13px] font-semibold leading-snug text-text-primary">
                        {f.headline}
                      </p>
                      <p className="mt-0.5 text-[12.25px] leading-5 text-text-secondary">
                        {f.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Right: Prioritized Recommended Actions */}
              <div className="bg-surface-elevated/40 px-5 py-3.5 lg:col-span-5">
                <h3 className="mb-2 text-[11.22px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                  Recommended Actions
                </h3>
                <ol className="space-y-2.5">
                  {report.actions.map((a, idx) => (
                    <li
                      key={idx}
                      className="border-b border-border-subtle pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-semibold text-text-muted tabular">
                            0{idx + 1}
                          </span>
                          <span
                            className={cn(
                              "rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.04em]",
                              PRIORITY_STYLE[a.priority]
                            )}
                          >
                            {a.priority}
                          </span>
                        </div>
                        {a.metric ? (
                          <span className="font-mono text-[11px] font-medium text-text-secondary tabular">
                            {a.metric}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[12.75px] leading-5 text-text-primary">{a.text}</p>
                      {a.href ? (
                        <Link
                          href={a.href}
                          className="mt-1 inline-flex items-center gap-1 text-[11.2px] font-medium text-[var(--fy-text)] hover:underline"
                        >
                          Open view <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Honest Data Notes Footer */}
            {report.dataNotes.length > 0 ? (
              <div className="flex flex-wrap items-start gap-2 border-t border-border-subtle bg-surface-elevated/55 px-5 py-2 text-[11.22px] text-text-muted">
                <Info className="mt-[2px] h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-medium text-text-secondary">Scope notes:</strong>{" "}
                  {report.dataNotes.join(" · ")}
                </span>
              </div>
            ) : null}
          </>
        ) : null}
      </section>
    );
  }

  // Legacy compact 3-line summary mode (used by other portal pages)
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
              title={model ? `AI-generated insights (${model})` : "AI-generated insights"}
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
          <ul className="space-y-1.5 text-[13.26px] leading-5 text-text-secondary">
            {lines.slice(0, 3).map((line, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span
                  className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fy-700)]/70"
                  aria-hidden="true"
                />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
