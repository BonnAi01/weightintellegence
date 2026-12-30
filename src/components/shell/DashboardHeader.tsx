"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Battery, Clock, Database, Hash, Menu, Moon, Sun } from "lucide-react";
import { cn, fmtDurationSec, fmtInt } from "@/lib/format";
import type { ConnectionState, HealthResponse } from "@/lib/types";
import { NAV_GROUPS } from "@/components/shell/SidebarNavigation";
import { LiveConnectionStatus } from "@/components/ui/LiveConnectionStatus";
import { DataFreshnessIndicator } from "@/components/ui/DataFreshnessIndicator";

export function DashboardHeader({
  connState,
  health,
  refreshing,
  theme,
  tolerancePercent,
  onToggleTheme,
  onOpenMobile,
}: {
  groupLabel: string;
  pageTitle: string;
  connState: ConnectionState;
  health: HealthResponse | null;
  refreshing: boolean;
  theme: "light" | "dark";
  tolerancePercent: number;
  onToggleTheme: () => void;
  onOpenMobile: () => void;
}) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-border bg-surface/95 shadow-[var(--shadow-card)] backdrop-blur-md">
      <div className="mx-auto max-w-[1600px] px-3 sm:px-5">
        {/* Tier 1: Brand ("Weight Intelligence") + Live SQL Telemetry + Theme Toggle */}
        <div className="flex h-[48px] items-center justify-between gap-3">
          {/* Left: Mobile Drawer + BONN Weight Intelligence Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onOpenMobile}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-border bg-surface-elevated text-text-secondary hover:bg-[var(--fy-soft)] hover:text-text-primary cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <Link href="/" className="flex items-center gap-3 min-w-0">
              <img
                src="/bonn-logo.png"
                alt="BONN"
                width={58}
                height={34}
                className="h-8 w-auto shrink-0 rounded-[4px] bg-white object-contain"
              />
              <span className="flex items-center gap-2 min-w-0">
                <span className="truncate text-[19px] sm:text-[20px] font-bold tracking-[-0.025em] text-text-primary leading-none">
                  Weight Intelligence
                </span>
                <span className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--fy-700)]/25 bg-[var(--fy-soft)] px-1.5 py-[2px] text-[9.69px] font-semibold tracking-[0.06em] text-[var(--fy-text)] whitespace-nowrap">
                  <span className="h-1.5 w-1.5 rounded-none bg-[var(--fy-600)]" aria-hidden="true" />
                  LIVE
                </span>
              </span>
            </Link>
          </div>

          {/* Right: Live Telemetry Tags + Theme Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LiveConnectionStatus state={connState} prefix="SQL" />

            {health ? (
              <div className="hidden xl:flex items-center gap-1.5 font-mono font-medium tabular text-[11.22px] text-text-muted">
                <span
                  className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-border bg-surface-elevated px-2 whitespace-nowrap"
                  title="Database read-only status"
                >
                  <Database className="h-3 w-3 text-text-disabled" aria-hidden="true" />
                  <span className="font-medium text-text-secondary">
                    {health.readOnlyVerified ? "READ-ONLY" : "SQL 2022"}
                  </span>
                </span>

                <span
                  className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-border bg-surface-elevated px-2 whitespace-nowrap"
                  title="Latest transaction PK (WgtAid) inserted into IonQtyApp"
                >
                  <Hash className="h-3 w-3 text-text-disabled" aria-hidden="true" />
                  <strong className="font-medium text-text-secondary">
                    {fmtInt(health.latestWgtAid)}
                  </strong>
                </span>

                <span
                  className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-border bg-surface-elevated px-2 whitespace-nowrap"
                  title="Elapsed time since the last SQL database insert"
                >
                  <Clock className="h-3 w-3 text-text-disabled" aria-hidden="true" />
                  <span>Lag</span>
                  <strong className="font-medium text-text-secondary">
                    {fmtDurationSec(health.secondsSinceLastInsert)}
                  </strong>
                </span>

                {health.latestBatteryPct !== null ? (
                  <span
                    className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-border bg-surface-elevated px-2 whitespace-nowrap"
                    title="Last reported machine battery percentage (BtryPer)"
                  >
                    <Battery className="h-3 w-3 text-text-disabled" aria-hidden="true" />
                    <strong
                      className={
                        health.latestBatteryPct <= 20
                          ? "font-semibold text-[var(--fy-rose)]"
                          : "font-medium text-text-secondary"
                      }
                    >
                      {health.latestBatteryPct}%
                    </strong>
                  </span>
                ) : null}
              </div>
            ) : null}

            <DataFreshnessIndicator
              timestamp={health?.serverTime}
              label="Synced"
              refreshing={refreshing}
              className="hidden sm:inline-flex h-6"
            />

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[2px] border border-border bg-surface-elevated text-text-primary transition-colors hover:border-border-strong hover:bg-[var(--fy-soft)] cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Tier 2: Horizontal Rectangular Top Navigation Bar containing ALL side menu items */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-0.5 border-t border-border-subtle overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {NAV_GROUPS.map((group, gi) => (
            <React.Fragment key={group.label}>
              {gi > 0 ? (
                <span
                  aria-hidden="true"
                  className="mx-1.5 h-4 w-px shrink-0 bg-border"
                />
              ) : null}
              <ul className="flex items-center gap-0.5 shrink-0">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative inline-flex h-9 items-center gap-1.5 px-2.5 text-[12.24px] whitespace-nowrap transition-colors duration-150",
                          active
                            ? "font-semibold text-[var(--fy-text)]"
                            : "font-medium text-text-secondary hover:text-text-primary"
                        )}
                      >
                        <Icon
                          className="relative h-3.5 w-3.5 shrink-0"
                          strokeWidth={active ? 2 : 1.85}
                          aria-hidden="true"
                        />
                        <span className="relative">{item.label}</span>
                        {active ? (
                          <motion.span
                            layoutId="bonn-top-nav-underline"
                            className="absolute inset-x-1.5 bottom-0 h-[2.5px] bg-[var(--fy-text)]"
                            transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                          />
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </React.Fragment>
          ))}
        </nav>
      </div>
    </header>
  );
}
