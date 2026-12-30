"use client";

import React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp, ArrowUpRight, ChevronDown, ChevronUp, Sparkles, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";
import { getKpiDescription } from "@/lib/kpi-descriptions";

export type StatTone = "default" | "success" | "warning" | "danger" | "info";

const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function KPIStatCard({
  label,
  description,
  value,
  supporting,
  delta,
  deltaDirection,
  deltaTone = "default",
  icon: Icon,
  tooltip,
  valueTone = "default",
  accentTone,
  progressPct,
  insight,
  insightLoading = false,
  liveDelta = null,
  hero = false,
  href,
  loading = false,
  className,
}: {
  label: string;
  description?: string;
  value: string;
  supporting?: string;
  delta?: string | null;
  deltaDirection?: "up" | "down" | "flat";
  deltaTone?: StatTone;
  icon?: LucideIcon;
  tooltip?: string;
  valueTone?: StatTone;
  accentTone?: StatTone;
  progressPct?: number | null;
  insight?: string | null;
  insightLoading?: boolean;
  liveDelta?: { id: number; delta: number } | null;
  hero?: boolean;
  href?: string;
  loading?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const tone = accentTone ?? valueTone;
  const subline = description ?? getKpiDescription(label);

  const valueCls: Record<StatTone, string> = {
    default: "text-text-primary",
    success: "text-[var(--fy-text)]",
    warning: "text-[var(--fy-amber)]",
    danger: "text-[var(--fy-rose)]",
    info: "text-text-primary",
  };

  const noteCls: Record<StatTone, string> = {
    default: "text-text-secondary",
    success: "text-[var(--fy-text)]",
    warning: "text-[var(--fy-amber)]",
    danger: "text-[var(--fy-rose)]",
    info: "text-[var(--fy-text)]",
  };

  const progressFillCls: Record<StatTone, string> = {
    default: "bg-[var(--fy-600)]",
    success: "bg-[var(--fy-600)]",
    warning: "bg-[var(--fy-amber)]",
    danger: "bg-[var(--fy-rose)]",
    info: "bg-[var(--fy-600)]",
  };

  const clampedPct =
    typeof progressPct === "number" && Number.isFinite(progressPct)
      ? Math.max(0, Math.min(100, progressPct))
      : null;

  const badgeToneCls = hero
    ? "text-[#b9e6cb]"
    : deltaTone === "success"
    ? "text-[var(--fy-text)]"
    : deltaTone === "warning"
    ? "text-[var(--fy-amber)]"
    : deltaTone === "danger"
    ? "text-[var(--fy-rose)]"
    : deltaTone === "info"
    ? "text-[var(--fy-text)]"
    : "text-text-secondary";

  const circleCls = hero
    ? "bg-[#f1f8f3] text-[var(--fy-950)] hover:bg-[var(--fy-400)]"
    : "text-text-primary shadow-[inset_0_0_0_1px_currentColor] hover:bg-text-primary hover:text-surface";

  return (
    <motion.article
      title={tooltip}
      whileHover={reduce ? undefined : { y: -2, transition: { duration: 0.25, ease: E_OUT } }}
      className={cn(
        "group relative flex min-h-[138px] min-w-0 flex-col overflow-hidden rounded-[8px] border p-4 shadow-[var(--shadow-card)] transition-[shadow,border-color] duration-200 hover:shadow-[var(--shadow-card-hover)]",
        hero ? "fy-hero border-[var(--fy-800)]" : "border-border bg-surface hover:border-border-strong",
        liveDelta &&
          (hero
            ? "ring-2 ring-[#a7f3c8]/60 shadow-[0_0_24px_-4px_rgb(167_243_200/0.45)]"
            : "ring-2 ring-[var(--fy-600)]/45 border-[var(--fy-700)]/50"),
        className
      )}
    >
      {/* Top row: crisp heading + easy plain-English subline + square architectural badge/action */}
      <div className="relative z-[1] flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <h3
            className={cn(
              "text-[12.75px] font-semibold uppercase tracking-[0.04em] leading-snug",
              hero ? "text-[#d5ede0]" : "text-text-secondary"
            )}
          >
            {label}
          </h3>
          {subline ? (
            <p
              title={subline}
              className={cn(
                "mt-0.5 truncate text-[11px] font-normal leading-4",
                hero ? "text-[#b9e6cb]/90" : "text-text-muted"
              )}
            >
              {subline}
            </p>
          ) : null}
        </div>

        {href ? (
          <Link
            href={href}
            aria-label={`Open ${label}`}
            className={cn(
              "grid h-7 w-7 flex-none place-items-center rounded-[2px] transition-[transform,background-color,color] duration-200 hover:translate-x-[1px] hover:-translate-y-[1px]",
              circleCls
            )}
          >
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </Link>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              "grid h-7 w-7 flex-none place-items-center rounded-[2px]",
              hero
                ? "bg-[#f1f8f3] text-[var(--fy-950)]"
                : tone === "success"
                ? "border border-[var(--fy-700)]/25 bg-[var(--fy-soft)] text-[var(--fy-text)]"
                : tone === "warning"
                ? "border border-[var(--fy-amber)]/30 bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                : tone === "danger"
                ? "border border-[var(--fy-rose)]/30 bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                : "border border-border bg-surface-elevated text-text-secondary"
            )}
          >
            {Icon ? (
              <Icon className="h-3.5 w-3.5" strokeWidth={1.85} />
            ) : (
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.85} />
            )}
          </span>
        )}
      </div>

      {/* Main precision display numeral + optional live increment burst */}
      <div className="relative z-[1] mb-1.5 mt-auto flex items-center gap-2 pt-3">
        {loading ? (
          <div
            className={cn(
              "h-8 w-24 animate-pulse rounded-[2px]",
              hero ? "bg-white/20" : "bg-surface-active"
            )}
          />
        ) : (
          <>
            <motion.p
              key={liveDelta ? `burst-${liveDelta.id}` : "static"}
              initial={liveDelta && !reduce ? { scale: 1.07 } : false}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 20 }}
              className={cn(
                "font-mono tabular truncate text-[25.5px] font-bold leading-none tracking-[-0.03em] xl:text-[27.54px]",
                hero ? "text-[#f1f8f3]" : valueCls[valueTone]
              )}
            >
              {value}
            </motion.p>

            <AnimatePresence>
              {liveDelta && liveDelta.delta > 0 ? (
                <motion.span
                  key={liveDelta.id}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.78 }}
                  animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.9 }}
                  transition={{ type: "spring", stiffness: 360, damping: 22 }}
                  role="status"
                  aria-live="polite"
                  aria-label={`Added ${liveDelta.delta.toLocaleString()} new`}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-0.5 rounded-[2px] border px-1.5 py-0.5 font-mono tabular text-[11.5px] font-bold leading-4 whitespace-nowrap",
                    hero
                      ? "border-[#a7f3c8]/55 bg-[#a7f3c8]/20 text-[#d8ffea] shadow-[0_2px_10px_-2px_rgb(167_243_200/0.4)]"
                      : "border-[var(--fy-700)]/40 bg-[var(--fy-soft)] text-[var(--fy-text)]"
                  )}
                >
                  <motion.span
                    aria-hidden="true"
                    className="inline-flex"
                    animate={reduce ? undefined : { y: [2, -2, 0] }}
                    transition={{ duration: 0.65, repeat: 2, ease: "easeInOut" }}
                  >
                    <ArrowUp className="h-3 w-3" strokeWidth={2.8} />
                  </motion.span>
                  +{liveDelta.delta.toLocaleString("en-IN")}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </>
        )}
      </div>

      {/* Optional crisp rectangular progress bar */}
      {clampedPct !== null ? (
        <div className="relative z-[1] mb-2 mt-1 flex items-center gap-2">
          <div
            aria-hidden="true"
            className={cn(
              "h-1.5 flex-1 overflow-hidden rounded-none",
              hero ? "bg-white/20" : "bg-surface-active"
            )}
          >
            <motion.div
              className={cn(
                "h-full origin-left rounded-none",
                hero ? "bg-[#f1f8f3]" : progressFillCls[tone]
              )}
              initial={false}
              animate={{ scaleX: loading ? 0 : clampedPct / 100 }}
              transition={{ duration: 0.55, ease: E_OUT }}
            />
          </div>
          <span
            className={cn(
              "shrink-0 font-mono tabular text-[11.22px] font-medium",
              hero ? "text-[#b9e6cb]" : noteCls[tone]
            )}
          >
            {loading ? "—" : `${clampedPct.toFixed(1)}%`}
          </span>
        </div>
      ) : null}

      {/* Bottom rectangular framed trend chip + note */}
      <p
        className={cn(
          "relative z-[1] flex min-h-[18px] items-center gap-2 truncate text-[11.73px]",
          hero
            ? "text-[#b9e6cb]"
            : delta
            ? "text-text-secondary"
            : noteCls[valueTone === "default" ? "default" : valueTone]
        )}
      >
        {delta && !loading ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-px rounded-[2px] px-1 font-mono text-[10.71px] font-medium leading-4 shadow-[inset_0_0_0_1px_currentColor]",
              badgeToneCls
            )}
          >
            {delta}
            {deltaDirection === "up" ? (
              <ChevronUp className="h-2.5 w-2.5" strokeWidth={2.6} aria-hidden="true" />
            ) : deltaDirection === "down" ? (
              <ChevronDown className="h-2.5 w-2.5" strokeWidth={2.6} aria-hidden="true" />
            ) : null}
          </span>
        ) : null}
        <span className="truncate">{supporting ?? "\u00A0"}</span>
      </p>

      {/* Compact 1-line AI Insight */}
      {insight || insightLoading ? (
        <div
          title={insight ?? undefined}
          className={cn(
            "relative z-[1] mt-2 flex min-h-[18px] items-center gap-1.5 border-t pt-1.5 text-[11.02px] leading-4",
            hero
              ? "border-white/15 text-[#d5ede0]"
              : "border-border-subtle text-text-secondary"
          )}
        >
          <Sparkles
            className={cn(
              "h-2.5 w-2.5 shrink-0",
              hero ? "text-[#a7f3c8]" : "text-[var(--fy-text)]"
            )}
            strokeWidth={2}
            aria-hidden="true"
          />
          {insightLoading && !insight ? (
            <span
              className={cn(
                "h-2.5 w-4/5 animate-pulse rounded-[2px]",
                hero ? "bg-white/20" : "bg-surface-active"
              )}
            />
          ) : (
            <span className="truncate">{insight}</span>
          )}
        </div>
      ) : null}
    </motion.article>
  );
}
