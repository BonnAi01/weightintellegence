"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { ConnectionState, HealthResponse } from "@/lib/types";
import { usePortal } from "@/components/providers/PortalContext";
import { NAV_GROUPS, SidebarNavigation } from "@/components/shell/SidebarNavigation";
import { DashboardHeader } from "@/components/shell/DashboardHeader";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { setServerToday, settings } = usePortal();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [connState, setConnState] = useState<ConnectionState>("connecting");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "light" || current === "dark") setTheme(current);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem("bonn-theme-v2", next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const checkHealth = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) {
        setConnState("disconnected");
        return;
      }
      const data = (await res.json()) as HealthResponse;
      setHealth(data);
      if (data.serverTime) setServerToday(data.serverTime.slice(0, 10));
      if (!data.connected) {
        setConnState("disconnected");
      } else if (data.secondsSinceLastInsert !== null && data.secondsSinceLastInsert > 1800) {
        setConnState("delayed");
      } else {
        setConnState("live");
      }
    } catch {
      setConnState("disconnected");
    } finally {
      setRefreshing(false);
    }
  }, [setServerToday]);

  useEffect(() => {
    void checkHealth();
    const id = window.setInterval(() => void checkHealth(), 15000);
    return () => window.clearInterval(id);
  }, [checkHealth]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  let groupLabel = "BONN";
  let pageTitle = "Portal";
  for (const g of NAV_GROUPS) {
    const match = g.items.find((i) => (i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)));
    if (match) {
      groupLabel = g.label.charAt(0) + g.label.slice(1).toLowerCase();
      pageTitle = match.label;
      break;
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-text-primary">
      {/* Mobile slide-over navigation drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <button
            type="button"
            aria-label="Close sidebar overlay"
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px] cursor-default"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[256px] shadow-[var(--shadow-overlay)]">
            <SidebarNavigation
              collapsed={false}
              onToggleCollapse={() => undefined}
              onCloseMobile={() => setMobileOpen(false)}
              connState={connState}
              health={health}
              tolerancePercent={settings.tolerancePercent}
            />
          </aside>
        </div>
      ) : null}

      {/* Top Weight Intelligence Navbar with all menu links */}
      <DashboardHeader
        groupLabel={groupLabel}
        pageTitle={pageTitle}
        connState={connState}
        health={health}
        refreshing={refreshing}
        theme={theme}
        tolerancePercent={settings.tolerancePercent}
        onToggleTheme={toggleTheme}
        onOpenMobile={() => setMobileOpen(true)}
      />

      <main className="mx-auto w-full max-w-[1600px] flex-1 min-w-0 px-3 py-3 sm:px-5 sm:py-3.5">
        {children}
      </main>
    </div>
  );
}
