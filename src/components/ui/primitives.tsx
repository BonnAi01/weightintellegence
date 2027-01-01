"use client";

import React, { useEffect, useRef } from "react";
import { AlertTriangle, CheckCircle2, Info, RefreshCw, Sparkles, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";
import { getKpiDescription } from "@/lib/kpi-descriptions";
import type { InsightItem } from "@/lib/types";

export function Panel({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-none border border-border bg-surface shadow-[var(--shadow-card)]",
        className
      )}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  description,
  icon: Icon,
  actions,
  className,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-surface-elevated/70 px-4 py-3",
        className
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {Icon ? (
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-[var(--fy-700)]/20 bg-[var(--fy-soft)] text-[var(--fy-text)]">
            <Icon className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="text-[14.28px] font-semibold leading-5 tracking-[-0.015em] text-text-primary">{title}</h2>
          {description ? (
            <p className="text-[12.24px] leading-4 text-text-muted">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
        <h1 className="font-sans text-[22px] sm:text-[23.5px] font-bold leading-tight tracking-[-0.025em] text-text-primary">
          {title}
        </h1>
        <p className="text-[12.75px] leading-4 text-text-muted truncate">{description}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function Button({
  variant = "secondary",
  size = "sm",
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
}) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-[2px] font-medium transition-[background-color,box-shadow,color,border-color] duration-150 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap cursor-pointer";
  const variants = {
    primary: "fy-primary border border-[var(--fy-950)]",
    secondary: "bg-surface text-text-primary border border-border-strong hover:bg-[var(--fy-soft)]",
    ghost: "bg-transparent text-text-secondary border border-transparent hover:bg-[var(--fy-soft)] hover:text-text-primary",
  };
  const sizes = {
    sm: "h-8 px-3 text-[12.24px]",
    md: "h-9 px-3.5 text-[12.75px]",
  };
  return (
    <button className={cn(base, variants[variant], sizes[size], className)} {...props}>
      {children}
    </button>
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-8 rounded-[2px] border border-border bg-surface-elevated px-2.5 text-[12.24px] font-medium text-text-primary hover:border-border-strong transition-colors",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-8 rounded-[2px] border border-border bg-surface-elevated px-2.5 text-[12.24px] text-text-primary placeholder:text-text-muted hover:border-border-strong transition-colors",
        className
      )}
      {...props}
    />
  );
}

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

export function StatusBadge({
  tone = "neutral",
  dot = true,
  children,
  className,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const styles: Record<BadgeTone, string> = {
    neutral: "bg-surface-elevated text-text-secondary shadow-[inset_0_0_0_1px_var(--border-strong)]",
    success: "bg-[var(--fy-soft)] text-[var(--fy-text)] shadow-[inset_0_0_0_1px_currentColor]",
    warning: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)] shadow-[inset_0_0_0_1px_currentColor]",
    danger: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)] shadow-[inset_0_0_0_1px_currentColor]",
    info: "bg-[var(--fy-soft)] text-[var(--fy-text)] shadow-[inset_0_0_0_1px_currentColor]",
  };
  const dotColor: Record<BadgeTone, string> = {
    neutral: "bg-text-muted",
    success: "bg-[var(--fy-600)]",
    warning: "bg-[var(--fy-amber)]",
    danger: "bg-[var(--fy-rose)]",
    info: "bg-[var(--fy-600)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[2px] px-1.5 py-0.5 text-[11.22px] font-medium leading-4 whitespace-nowrap",
        styles[tone],
        className
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 rounded-none shrink-0", dotColor[tone])} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function Sparkline({
  values,
  tone = "info",
}: {
  values: number[];
  tone?: "info" | "success" | "warning" | "danger";
}) {
  if (!values || values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const w = 64;
  const h = 20;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const strokeVar =
    tone === "success"
      ? "var(--success)"
      : tone === "warning"
      ? "var(--warning)"
      : tone === "danger"
      ? "var(--danger)"
      : "var(--accent)";
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0 overflow-visible">
      <polyline fill="none" stroke={strokeVar} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

export function KpiMetric({
  label,
  description,
  value,
  subtext,
  delta,
  deltaTone = "neutral",
  formula,
  sparkline,
  updatedAt,
  tone,
  insight,
  insightLoading = false,
}: {
  label: string;
  description?: string;
  value: string;
  subtext?: string;
  delta?: string | null;
  deltaTone?: BadgeTone;
  formula?: string;
  sparkline?: number[];
  updatedAt?: string;
  tone?: "default" | "warning" | "danger" | "success";
  insight?: string | null;
  insightLoading?: boolean;
}) {
  const subline = description ?? getKpiDescription(label);
  const valueTone =
    tone === "danger"
      ? "text-[var(--fy-rose)]"
      : tone === "warning"
      ? "text-[var(--fy-amber)]"
      : tone === "success"
      ? "text-[var(--fy-text)]"
      : "text-text-primary";
  const deltaCls =
    deltaTone === "success"
      ? "text-[var(--fy-text)]"
      : deltaTone === "warning"
      ? "text-[var(--fy-amber)]"
      : deltaTone === "danger"
      ? "text-[var(--fy-rose)]"
      : deltaTone === "info"
      ? "text-[var(--fy-text)]"
      : "text-text-secondary";
  return (
    <div
      className="relative flex min-h-[112px] flex-col justify-between gap-2 bg-surface px-4 py-3.5 transition-colors hover:bg-surface-elevated/65"
      title={formula ? `${label}: ${formula}${updatedAt ? ` · Updated ${updatedAt}` : ""}` : undefined}
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <span className="block truncate text-[11.73px] font-semibold uppercase tracking-[0.04em] text-text-secondary">
            {label}
          </span>
          {subline ? (
            <span
              title={subline}
              className="mt-0.5 block truncate text-[10.8px] font-normal leading-3.5 text-text-muted"
            >
              {subline}
            </span>
          ) : null}
        </div>
        {formula ? (
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-disabled" aria-label={formula} />
        ) : null}
      </div>
      <div className="flex items-baseline justify-between gap-2 pt-1">
        <span className={cn("font-mono tabular truncate text-[22.44px] font-bold leading-none tracking-[-0.03em]", valueTone)}>
          {value}
        </span>
        {sparkline && sparkline.length >= 2 ? (
          <Sparkline values={sparkline} tone={tone === "danger" ? "danger" : tone === "warning" ? "warning" : tone === "success" ? "success" : "info"} />
        ) : null}
      </div>
      <div className="flex min-h-[18px] items-center justify-between gap-2 text-[11.73px] leading-4 text-text-muted">
        <span className="truncate">{subtext ?? "\u00A0"}</span>
        {delta ? (
          <span
            className={cn(
              "font-mono tabular shrink-0 rounded-[2px] px-1 text-[10.71px] font-medium leading-4 shadow-[inset_0_0_0_1px_currentColor]",
              deltaCls
            )}
          >
            {delta}
          </span>
        ) : null}
      </div>
      {insight || insightLoading ? (
        <div
          title={insight ?? undefined}
          className="flex min-h-[16px] items-center gap-1 border-t border-border-subtle pt-1.5 text-[10.71px] leading-4 text-text-secondary"
        >
          <Sparkles className="h-2.5 w-2.5 shrink-0 text-[var(--fy-text)]" strokeWidth={2} aria-hidden="true" />
          {insightLoading && !insight ? (
            <span className="h-2.5 w-4/5 animate-pulse rounded-[2px] bg-surface-active" />
          ) : (
            <span className="truncate">{insight}</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-[var(--radius-control)] bg-surface-active", className)} />;
}

export function TableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-border-subtle" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3 px-4 py-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className="h-4 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 px-6 py-10 text-center">
      <p className="text-[13.92px] font-medium text-text-primary">{title}</p>
      <p className="max-w-md text-[12.85px] text-text-muted">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-danger/30 bg-danger-subtle px-4 py-3 text-[13.39px] text-danger-text"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="break-words">{message}</span>
      </div>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export function InsightsPanel({ items }: { items: InsightItem[] }) {
  if (!items.length) return null;
  return (
    <div className="grid grid-cols-1 divide-y divide-border-subtle md:grid-cols-2 xl:grid-cols-3 md:divide-y-0 md:divide-x">
      {items.slice(0, 6).map((item) => {
        const Icon =
          item.kind === "warning" ? AlertTriangle : item.kind === "fact" ? CheckCircle2 : Info;
        const iconCls =
          item.kind === "warning"
            ? "text-warning-text"
            : item.kind === "fact"
            ? "text-success-text"
            : "text-info-text";
        return (
          <div key={item.id} className="flex gap-2.5 px-4 py-2.5 border-b border-border-subtle">
            <Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", iconCls)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.85px] font-medium text-text-primary leading-4">{item.title}</p>
                <span className="text-[10.71px] uppercase tracking-[0.04em] text-text-muted shrink-0">
                  {item.kind}
                </span>
              </div>
              <p className="mt-0.5 text-[12.32px] leading-4 text-text-secondary">{item.detail}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClassName = "max-w-[540px]",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClassName?: string;
  children: React.ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevActive = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prevActive?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        aria-label="Close drawer overlay"
        className="fixed inset-0 bg-black/50 cursor-default"
        onClick={onClose}
      />
      <div className={cn("relative z-10 flex h-full w-full flex-col border-l border-border bg-surface shadow-[var(--shadow-overlay)]", maxWidthClassName)}>
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[14.99px] font-semibold text-text-primary">{title}</h2>
            {subtitle ? <p className="truncate text-[12.32px] text-text-muted">{subtitle}</p> : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3">{children}</div>
      </div>
    </div>
  );
}
