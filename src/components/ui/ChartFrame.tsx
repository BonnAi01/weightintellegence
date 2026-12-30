"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { EmptyState, Panel, PanelHeader, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/format";

export function ChartContainer({
  loading,
  empty,
  emptyTitle = "No chart data for this window",
  emptyDescription = "Adjust the date range or filters to inspect production activity.",
  height = 240,
  children,
}: {
  loading?: boolean;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  height?: number;
  children: React.ReactNode;
}) {
  if (loading) {
    return (
      <div className="p-4" style={{ height }}>
        <Skeleton className="h-full w-full" />
      </div>
    );
  }
  if (empty) {
    return (
      <div className="flex items-center justify-center" style={{ height }}>
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }
  return (
    <div className="w-full px-2 pt-3 pb-2" style={{ height }}>
      {children}
    </div>
  );
}

export function ChartInsightBar({
  insight,
  loading = false,
}: {
  insight?: string | null;
  loading?: boolean;
}) {
  if (!insight && !loading) return null;
  return (
    <div
      title={insight ?? undefined}
      className="flex min-h-[32px] items-center gap-2 border-t border-border-subtle bg-surface-elevated/60 px-4 py-1.5 text-[11.73px] leading-4 text-text-secondary"
    >
      <Sparkles
        className="h-3 w-3 shrink-0 text-[var(--fy-text)]"
        strokeWidth={2}
        aria-hidden="true"
      />
      {loading && !insight ? (
        <span className="h-3 w-2/3 animate-pulse rounded-[2px] bg-surface-active" />
      ) : (
        <span className="truncate">{insight}</span>
      )}
    </div>
  );
}

/**
 * Separate hide/show titled button that expands a chart inline and provides a Zoom modal view.
 */
export function CollapsibleChartCard({
  icon: Icon,
  iconClassName,
  title,
  description,
  open,
  onToggle,
  defaultOpen = false,
  loading,
  empty,
  emptyTitle,
  emptyDescription,
  height = 280,
  insight,
  insightLoading = false,
  href,
  hrefLabel,
  className,
  children,
}: {
  icon: LucideIcon;
  iconClassName?: string;
  title: string;
  description: string;
  open?: boolean;
  onToggle?: () => void;
  defaultOpen?: boolean;
  loading?: boolean;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  height?: number;
  insight?: string | null;
  insightLoading?: boolean;
  href?: string;
  hrefLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const [zoomed, setZoomed] = useState(false);

  const isOpen = open !== undefined ? open : innerOpen;
  const handleToggle = () => {
    if (onToggle) onToggle();
    else setInnerOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!zoomed) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomed(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [zoomed]);

  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        className={cn(
          "group relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-[8px] border bg-surface px-3.5 py-2.5 text-left shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform,background-color] duration-200 cursor-pointer",
          isOpen
            ? "border-[var(--fy-700)]/45 bg-[var(--fy-soft)]/35"
            : "border-border hover:-translate-y-[1px] hover:border-[var(--fy-700)]/55 hover:bg-gradient-to-br hover:from-surface hover:to-[var(--fy-soft)]/45 hover:shadow-[var(--shadow-card-hover)]"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--fy-700)] transition-opacity duration-200",
            isOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          )}
        />
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-[2px] border",
              iconClassName ??
                "border-[var(--fy-700)]/20 bg-[var(--fy-soft)] text-[var(--fy-text)]"
            )}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-[12.24px] font-semibold uppercase tracking-[0.04em] text-text-primary">
              {title}
            </div>
            <div className="truncate text-[10.8px] text-text-muted">{description}</div>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-border bg-surface-elevated px-2 py-0.5 text-[11px] font-medium text-text-secondary transition-colors group-hover:border-[var(--fy-700)]/40 group-hover:text-[var(--fy-text)]">
          {isOpen ? (
            <>
              <EyeOff className="h-3 w-3" aria-hidden="true" />
              Hide
            </>
          ) : (
            <>
              <Eye className="h-3 w-3" aria-hidden="true" />
              Show
            </>
          )}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen ? (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <Panel className="overflow-hidden">
              <PanelHeader
                icon={Icon}
                title={title}
                description={description}
                actions={
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setZoomed(true)}
                      aria-label={`Zoom in ${title}`}
                      className="inline-flex h-7 items-center gap-1 rounded-[2px] border border-border bg-surface px-2.5 text-[11.22px] font-medium text-text-secondary transition-colors hover:border-[var(--fy-700)]/40 hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] cursor-pointer"
                    >
                      <Maximize2 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      Zoom
                    </button>
                    {href ? (
                      <Link
                        href={href}
                        aria-label={hrefLabel ?? `Open full page for ${title}`}
                        title={hrefLabel ?? `Open full view`}
                        className="grid h-7 w-7 place-items-center rounded-[2px] border border-border bg-surface text-text-secondary transition-colors hover:border-[var(--fy-700)]/40 hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      </Link>
                    ) : null}
                  </div>
                }
              />
              <ChartContainer
                loading={loading}
                empty={empty}
                emptyTitle={emptyTitle}
                emptyDescription={emptyDescription}
                height={height}
              >
                {children}
              </ChartContainer>
              <ChartInsightBar insight={insight} loading={insightLoading} />
            </Panel>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Fullscreen Zoom Modal */}
      <AnimatePresence>
        {zoomed ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-label={`${title} expanded chart`}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          >
            <button
              type="button"
              aria-label="Close zoomed chart"
              className="fixed inset-0 bg-black/55 backdrop-blur-[2px] cursor-default"
              onClick={() => setZoomed(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-[1160px] overflow-hidden rounded-[6px] border border-border bg-surface shadow-[var(--shadow-overlay)]"
            >
              <PanelHeader
                icon={Icon}
                title={title}
                description={description}
                actions={
                  <div className="flex items-center gap-1.5">
                    {href ? (
                      <Link
                        href={href}
                        onClick={() => setZoomed(false)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-border bg-surface px-3 text-[12px] font-medium text-text-secondary transition-colors hover:border-[var(--fy-700)]/40 hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]"
                      >
                        Open Page
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setZoomed(false)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-border-strong bg-surface-elevated px-3 text-[12px] font-medium text-text-primary transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] cursor-pointer"
                    >
                      <Minimize2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      Zoom Out
                    </button>
                  </div>
                }
              />
              <ChartContainer
                loading={loading}
                empty={empty}
                emptyTitle={emptyTitle}
                emptyDescription={emptyDescription}
                height={480}
              >
                {children}
              </ChartContainer>
              <ChartInsightBar insight={insight} loading={insightLoading} />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export const chartTooltipStyle: React.CSSProperties = {
  backgroundColor: "var(--surface-elevated)",
  border: "1px solid var(--border-strong)",
  borderRadius: "2px",
  fontSize: "12.24px",
  fontWeight: 500,
  color: "var(--text-primary)",
  fontFamily: "var(--font-mono)",
  padding: "8px 10px",
  boxShadow: "var(--shadow-overlay)",
};
