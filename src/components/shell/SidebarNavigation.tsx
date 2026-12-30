"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Clock,
  Cpu,
  Database,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  Settings,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/format";
import type { ConnectionState, HealthResponse } from "@/lib/types";
import { LiveConnectionStatus } from "@/components/ui/LiveConnectionStatus";

export const NAV_GROUPS = [
  {
    label: "INTELLIGENCE",
    items: [
      { href: "/", label: "Overview", icon: BarChart3 },
      { href: "/products", label: "Product Intelligence", icon: Package },
      { href: "/employees", label: "Employee Performance", icon: Users },
      { href: "/shifts", label: "Shift Analytics", icon: Clock },
      { href: "/variance", label: "Weight Variance", icon: Scale },
    ],
  },
  {
    label: "OPERATIONS",
    items: [
      { href: "/live", label: "Live Activity", icon: Activity },
      { href: "/data-quality", label: "Data Quality", icon: ShieldAlert },
    ],
  },
  {
    label: "ANALYTICS",
    items: [
      { href: "/intervals", label: "Time Interval Analysis", icon: Clock },
      { href: "/machine-status", label: "Device Health", icon: Cpu },
    ],
  },
  {
    label: "SYSTEM",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

export function SidebarNavigation({
  collapsed,
  onToggleCollapse,
  onCloseMobile,
  connState,
  health,
  tolerancePercent,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onCloseMobile?: () => void;
  connState: ConnectionState;
  health: HealthResponse | null;
  tolerancePercent: number;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col border-r border-border bg-surface">
      {/* Brand Header */}
      <div
        className={cn(
          "flex h-[52px] shrink-0 items-center border-b border-border-subtle",
          collapsed ? "justify-center px-2" : "justify-between px-3.5"
        )}
      >
        <Link href="/" className={cn("flex items-center gap-2.5 min-w-0", collapsed && "justify-center")}>
          <img
            src="/bonn-logo.png"
            alt="BONN"
            width={48}
            height={28}
            className="h-7 w-auto shrink-0 rounded-[4px] bg-white object-contain"
          />
          {!collapsed ? (
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="truncate text-[16px] font-bold tracking-[-0.025em] text-text-primary">
                Weight Intelligence
              </span>
              <span className="inline-flex items-center gap-1 rounded bg-success-subtle px-1.5 py-[1px] text-[9.64px] font-semibold tracking-[0.04em] text-success-text whitespace-nowrap">
                <span className="h-1 w-1 rounded-full bg-success" aria-hidden="true" />
                LIVE
              </span>
            </div>
          ) : null}
        </Link>

        {onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] text-text-secondary hover:bg-surface-hover cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Navigation Groups */}
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed ? (
              <div className="px-2.5 pb-1 text-[10.71px] font-semibold tracking-[0.06em] text-text-muted">
                {group.label}
              </div>
            ) : (
              <div className="mx-auto mb-1.5 h-px w-6 bg-border-subtle" aria-hidden="true" />
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "group relative flex h-8 items-center rounded-[var(--radius-control)] text-[13.39px] transition-colors",
                        collapsed ? "justify-center px-0" : "gap-2.5 px-2.5",
                        active
                          ? "bg-accent-subtle font-semibold text-accent-text"
                          : "font-medium text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                      )}
                    >
                      {active ? (
                        <span
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-accent"
                          aria-hidden="true"
                        />
                      ) : null}
                      <Icon
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          active ? "text-accent-text" : "text-text-muted group-hover:text-text-secondary"
                        )}
                        aria-hidden="true"
                      />
                      {!collapsed ? <span className="truncate">{item.label}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Fixed Bottom DB Status + Collapse Control */}
      <div className="shrink-0 border-t border-border-subtle px-2.5 py-2.5 space-y-2">
        {!collapsed ? (
          <div className="rounded-[var(--radius-control)] border border-border bg-surface-elevated px-2.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11.78px] font-medium text-text-primary truncate">
                <Database className="h-3 w-3 text-text-muted shrink-0" aria-hidden="true" />
                {health ? health.databaseName : "IonQtyApp"}
              </span>
              <LiveConnectionStatus state={connState} className="h-5 px-1.5 text-[10.71px]" />
            </div>
            <div className="flex items-center justify-between text-[11.25px] font-mono text-text-muted">
              <span>{health?.readOnlyVerified ? "READ-ONLY" : "SQL 2022"}</span>
              <span>Tol ±{tolerancePercent.toFixed(1)}%</span>
            </div>
          </div>
        ) : (
          <div className="flex justify-center" title={`SQL Server: ${connState}`}>
            <span
              className={cn(
                "h-2.5 w-2.5 rounded-full",
                connState === "live"
                  ? "bg-success"
                  : connState === "delayed"
                  ? "bg-warning"
                  : connState === "disconnected"
                  ? "bg-danger"
                  : "bg-accent"
              )}
            />
          </div>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "hidden lg:flex h-7 w-full items-center rounded-[var(--radius-control)] text-[12.32px] text-text-muted hover:bg-surface-hover hover:text-text-primary transition-colors cursor-pointer",
            collapsed ? "justify-center" : "gap-2 px-2"
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <>
              <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
