"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";

const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function IntelligenceInsightCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = "default",
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
  tone?: "default" | "accent" | "success" | "warning" | "danger";
  onClick?: () => void;
}) {
  const reduce = useReducedMotion();

  const iconWrap: Record<typeof tone, string> = {
    default: "border-border bg-surface-elevated text-text-primary",
    accent: "border-[var(--fy-700)]/20 bg-[var(--fy-soft)] text-[var(--fy-text)]",
    success: "border-[var(--fy-700)]/20 bg-[var(--fy-soft)] text-[var(--fy-text)]",
    warning: "border-[var(--fy-amber)]/30 bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
    danger: "border-[var(--fy-rose)]/30 bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
  };

  const inner = (
    <>
      <span className={cn("mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border", iconWrap[tone])}>
        <Icon className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 text-left">
        <div className="text-[11.22px] font-semibold uppercase tracking-[0.05em] text-text-muted truncate">
          {label}
        </div>
        <div className="mt-0.5 truncate font-mono tabular text-[15.3px] font-semibold tracking-[-0.02em] text-text-primary">
          {value}
        </div>
        <div className="mt-0.5 text-[12.24px] leading-4 text-text-secondary line-clamp-2">{detail}</div>
      </div>
    </>
  );

  if (onClick) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        whileHover={reduce ? undefined : { y: -2, transition: { duration: 0.25, ease: E_OUT } }}
        className="flex w-full items-start gap-3 rounded-none border border-border bg-surface p-3.5 shadow-[var(--shadow-card)] transition-[shadow,border-color] duration-200 hover:border-border-strong hover:shadow-[var(--shadow-card-hover)] cursor-pointer"
      >
        {inner}
      </motion.button>
    );
  }

  return (
    <div className="flex items-start gap-3 rounded-none border border-border bg-surface p-3.5 shadow-[var(--shadow-card)]">
      {inner}
    </div>
  );
}
