"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type DatePreset = "today" | "yesterday" | "last7" | "custom";
export type CompareMode = "none" | "today_vs_yesterday" | "prev_week" | "custom";

export interface PortalSettings {
  tolerancePercent: number;
  morningStart: string; // HH:mm
  nightStart: string; // HH:mm
  refreshSeconds: number;
  excludeOutliers: boolean;
  sessionGapMinutes: number;
}

export interface GlobalFilterState {
  datePreset: DatePreset;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  compareMode: CompareMode;
  cmpStartDate: string;
  cmpEndDate: string;
  empCode: string;
  prdCode: string;
  shift: "ALL" | "morning" | "night";
  location: string;
  batch: string;
  weightStatus: "all" | "underweight" | "within_range" | "overweight" | "unmatched";
}

interface PortalContextValue {
  settings: PortalSettings;
  updateSettings: (patch: Partial<PortalSettings>) => void;
  filters: GlobalFilterState;
  updateFilters: (patch: Partial<GlobalFilterState>) => void;
  applyDatePreset: (preset: DatePreset) => void;
  applyCompareMode: (mode: CompareMode) => void;
  resetFilters: () => void;
  serverToday: string;
  setServerToday: (day: string) => void;
  buildQueryString: (extra?: Record<string, string>) => string;
}

const DEFAULT_SETTINGS: PortalSettings = {
  tolerancePercent: 2.0,
  morningStart: "06:00",
  nightStart: "18:00",
  refreshSeconds: 4,
  excludeOutliers: true,
  sessionGapMinutes: 15,
};

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  const res = d.toISOString().slice(0, 10);
  return res < "2026-01-01" ? "2026-01-01" : res;
}

function daysBetweenInclusive(startIso: string, endIso: string): number {
  const s = Date.parse(`${startIso}T00:00:00Z`);
  const e = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 1;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [serverToday, setServerToday] = useState("2026-12-29");
  const [settings, setSettings] = useState<PortalSettings>(DEFAULT_SETTINGS);
  const [filters, setFilters] = useState<GlobalFilterState>({
    datePreset: "today",
    startDate: "2026-12-29",
    endDate: "2026-12-29",
    compareMode: "today_vs_yesterday",
    cmpStartDate: "2026-12-28",
    cmpEndDate: "2026-12-28",
    empCode: "ALL",
    prdCode: "ALL",
    shift: "ALL",
    location: "ALL",
    batch: "",
    weightStatus: "all",
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem("bonn-portal-settings");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PortalSettings>;
        setSettings((prev) => ({
          ...prev,
          ...(typeof parsed.tolerancePercent === "number" && parsed.tolerancePercent > 0
            ? { tolerancePercent: parsed.tolerancePercent }
            : {}),
          ...(parsed.morningStart && /^\d{2}:\d{2}$/.test(parsed.morningStart)
            ? { morningStart: parsed.morningStart }
            : {}),
          ...(parsed.nightStart && /^\d{2}:\d{2}$/.test(parsed.nightStart)
            ? { nightStart: parsed.nightStart }
            : {}),
          ...(typeof parsed.refreshSeconds === "number" && parsed.refreshSeconds >= 3
            ? { refreshSeconds: parsed.refreshSeconds }
            : {}),
          ...(typeof parsed.excludeOutliers === "boolean"
            ? { excludeOutliers: parsed.excludeOutliers }
            : {}),
          ...(typeof parsed.sessionGapMinutes === "number" && parsed.sessionGapMinutes >= 1
            ? { sessionGapMinutes: parsed.sessionGapMinutes }
            : {}),
        }));
      }
    } catch {
      // ignore localStorage read errors
    }
  }, []);

  const updateSettings = useCallback((patch: Partial<PortalSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem("bonn-portal-settings", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const updateFilters = useCallback((patch: Partial<GlobalFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const applyDatePreset = useCallback(
    (preset: DatePreset) => {
      const t = serverToday;
      if (preset === "today") {
        setFilters((prev) => ({
          ...prev,
          datePreset: preset,
          startDate: t,
          endDate: t,
          cmpStartDate: addDays(t, -1),
          cmpEndDate: addDays(t, -1),
          compareMode: prev.compareMode === "none" ? "none" : "today_vs_yesterday",
        }));
      } else if (preset === "yesterday") {
        const y = addDays(t, -1);
        setFilters((prev) => ({
          ...prev,
          datePreset: preset,
          startDate: y,
          endDate: y,
          cmpStartDate: addDays(y, -1),
          cmpEndDate: addDays(y, -1),
          compareMode: prev.compareMode === "none" ? "none" : "today_vs_yesterday",
        }));
      } else if (preset === "last7") {
        setFilters((prev) => ({
          ...prev,
          datePreset: preset,
          startDate: addDays(t, -6),
          endDate: t,
          cmpStartDate: addDays(t, -13),
          cmpEndDate: addDays(t, -7),
          compareMode: prev.compareMode === "none" ? "none" : "prev_week",
        }));
      } else {
        setFilters((prev) => ({ ...prev, datePreset: "custom" }));
      }
    },
    [serverToday]
  );

  const applyCompareMode = useCallback((mode: CompareMode) => {
    setFilters((prev) => {
      if (mode === "none") {
        return { ...prev, compareMode: "none" };
      }
      if (mode === "today_vs_yesterday") {
        const span = daysBetweenInclusive(prev.startDate, prev.endDate);
        return {
          ...prev,
          compareMode: mode,
          cmpStartDate: addDays(prev.startDate, -span),
          cmpEndDate: addDays(prev.endDate, -span),
        };
      }
      if (mode === "prev_week") {
        return {
          ...prev,
          compareMode: mode,
          cmpStartDate: addDays(prev.startDate, -7),
          cmpEndDate: addDays(prev.endDate, -7),
        };
      }
      return { ...prev, compareMode: "custom" };
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({
      datePreset: "today",
      startDate: serverToday,
      endDate: serverToday,
      compareMode: "today_vs_yesterday",
      cmpStartDate: addDays(serverToday, -1),
      cmpEndDate: addDays(serverToday, -1),
      empCode: "ALL",
      prdCode: "ALL",
      shift: "ALL",
      location: "ALL",
      batch: "",
      weightStatus: "all",
    });
  }, [serverToday]);

  const buildQueryString = useCallback(
    (extra?: Record<string, string>) => {
      const qs = new URLSearchParams();
      qs.set("startDate", `${filters.startDate} 00:00:00`);
      qs.set("endDate", `${filters.endDate} 23:59:59`);
      qs.set("tolerancePercent", String(settings.tolerancePercent));
      qs.set("morningStart", settings.morningStart);
      qs.set("nightStart", settings.nightStart);
      qs.set("excludeOutliers", String(settings.excludeOutliers));
      if (filters.empCode !== "ALL") qs.set("empCode", filters.empCode);
      if (filters.prdCode !== "ALL") qs.set("prdCode", filters.prdCode);
      if (filters.shift !== "ALL") qs.set("shift", filters.shift);
      if (filters.location !== "ALL") qs.set("location", filters.location);
      if (filters.batch.trim()) qs.set("batch", filters.batch.trim());
      if (filters.weightStatus !== "all") qs.set("weightStatus", filters.weightStatus);
      if (filters.compareMode !== "none" && filters.cmpStartDate && filters.cmpEndDate) {
        qs.set("cmpStart", `${filters.cmpStartDate} 00:00:00`);
        qs.set("cmpEnd", `${filters.cmpEndDate} 23:59:59`);
      }
      if (extra) {
        for (const [k, v] of Object.entries(extra)) {
          if (v !== undefined && v !== "") qs.set(k, v);
        }
      }
      return qs.toString();
    },
    [filters, settings]
  );

  const value = useMemo<PortalContextValue>(
    () => ({
      settings,
      updateSettings,
      filters,
      updateFilters,
      applyDatePreset,
      applyCompareMode,
      resetFilters,
      serverToday,
      setServerToday,
      buildQueryString,
    }),
    [settings, updateSettings, filters, updateFilters, applyDatePreset, applyCompareMode, resetFilters, serverToday, buildQueryString]
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal must be used inside PortalProvider");
  return ctx;
}
