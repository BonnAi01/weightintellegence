"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  GitCompareArrows,
  Grid3X3,
  Table2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/format";

export type SubNavIconKey = "table" | "matrix" | "compare" | "chart";

const ICON_MAP: Record<SubNavIconKey, LucideIcon> = {
  table: Table2,
  matrix: Grid3X3,
  compare: GitCompareArrows,
  chart: BarChart3,
};

export interface SubNavItem {
  label: string;
  href: string;
  description?: string;
  active?: boolean;
  icon?: SubNavIconKey;
}

/**
 * Premium button-form sub-breadcrumb bar rendered at the top of dedicated sub-pages.
 */
export function SubBreadcrumbBar({
  parent,
  items,
}: {
  parent: { label: string; href: string };
  items: SubNavItem[];
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-none border border-border bg-surface px-3.5 py-2.5 shadow-[var(--shadow-card)]">
      <nav aria-label="Section navigation" className="flex flex-wrap items-center gap-1.5">
        <Link
          href={parent.href}
          className="group inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-border-strong bg-surface-elevated px-3 text-[12.24px] font-medium text-text-primary shadow-[0_1px_2px_rgb(19_26_21/0.04)] transition-[background-color,border-color,box-shadow] duration-150 hover:border-[var(--fy-700)]/40 hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] whitespace-nowrap"
        >
          <ArrowLeft
            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:-translate-x-0.5"
            aria-hidden="true"
          />
          {parent.label}
        </Link>

        <ChevronRight className="h-3.5 w-3.5 text-text-disabled shrink-0" aria-hidden="true" />

        {items.map((item) => {
          const Icon = ICON_MAP[item.icon ?? "table"];
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-[2px] border px-3 text-[12.24px] transition-[background-color,border-color,box-shadow,color] duration-150 whitespace-nowrap",
                item.active
                  ? "fy-primary font-semibold border-[var(--fy-950)] text-[#f2f8f4] shadow-[0_2px_6px_-2px_rgb(19_58_35/0.45)]"
                  : "font-medium border-border bg-surface text-text-secondary hover:border-[var(--fy-700)]/35 hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]"
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/**
 * Premium architectural navigation button cards for jumping to dedicated chart and table sub-pages.
 */
export function SectionFooterLinks({
  label = "Detailed Views & Tables",
  items,
}: {
  label?: string;
  items: SubNavItem[];
}) {
  const colsCls =
    items.length >= 4
      ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
      : items.length === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : items.length === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <section aria-label={label} className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-[11.22px] font-semibold uppercase tracking-[0.06em] text-text-muted">
          {label}
        </h2>
        <span className="font-mono text-[10.71px] text-text-muted">
          {items.length} {items.length === 1 ? "view" : "views"}
        </span>
      </div>

      <div className={cn("grid gap-3", colsCls)}>
        {items.map((item) => {
          const Icon = ICON_MAP[item.icon ?? "table"];
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group relative flex items-center justify-between gap-3 overflow-hidden rounded-[6px] border border-border bg-surface px-4 py-3.5 shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform,background-color] duration-200 hover:-translate-y-[1px] hover:border-[var(--fy-700)]/55 hover:bg-gradient-to-br hover:from-surface hover:to-[var(--fy-soft)]/55 hover:shadow-[var(--shadow-card-hover)]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--fy-700)] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
              />

              <div className="flex items-center gap-3 min-w-0">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[2px] border border-[var(--fy-700)]/20 bg-[var(--fy-soft)] text-[var(--fy-text)] transition-[background-color,color,border-color] duration-200 group-hover:border-[var(--fy-950)] group-hover:bg-[var(--fy-700)] group-hover:text-[#f2f8f4]">
                  <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13.26px] font-semibold tracking-[-0.01em] text-text-primary group-hover:text-[var(--fy-text)]">
                    {item.label}
                  </div>
                  {item.description ? (
                    <div className="mt-0.5 truncate text-[11.73px] text-text-muted">
                      {item.description}
                    </div>
                  ) : null}
                </div>
              </div>

              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[2px] border border-border bg-surface-elevated text-text-secondary transition-[background-color,border-color,color,transform] duration-200 group-hover:translate-x-[1px] group-hover:-translate-y-[1px] group-hover:border-[var(--fy-700)]/40 group-hover:bg-surface group-hover:text-[var(--fy-text)]">
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
