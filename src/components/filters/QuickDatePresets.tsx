"use client";

import React from "react";
import { cn } from "@/lib/format";

export interface PresetOption {
  id: string;
  label: string;
  active?: boolean;
}

export function QuickDatePresets({
  options,
  activeId,
  onSelect,
  ariaLabel = "Quick presets",
  className,
}: {
  options: PresetOption[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex flex-wrap items-center gap-0.5 rounded-[var(--radius-control)] border border-border bg-surface-hover p-0.5",
        className
      )}
    >
      {options.map((opt) => {
        const isActive = opt.active ?? opt.id === activeId;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            aria-pressed={isActive}
            className={cn(
              "h-6 rounded-[4px] px-2.5 text-[12.32px] font-medium whitespace-nowrap transition-colors cursor-pointer",
              isActive
                ? "bg-surface text-text-primary shadow-[var(--shadow-card)] border border-border"
                : "border border-transparent text-text-secondary hover:text-text-primary"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
