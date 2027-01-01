"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type DatePreset = "today" | "yesterday" | "last7" | "custom";
export type CompareMode = "none" | "today_vs_yesterday" | "prev_week" | "prev_month" | "custom";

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

const DATA_FLOOR_DATE = "2026-01-01";
const PLANT_TIME_ZONE = "Asia/Kolkata";

function isValidIsoDate(s: string | null | undefined): s is string {
  return Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));
}

function clampToFloor(isoDate: string): string {
  return isoDate < DATA_FLOOR_DATE ? DATA_FLOOR_DATE : isoDate;
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in the plant's timezone (Asia/Kolkata),
 * avoiding hardcoded stale dates and UTC-midnight off-by-one shifts.
 * Authoritative SQL Server GETDATE() still overrides this as soon as /api/health or /api/v2/overview responds.
 */
function getPlantTodayIso(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: PLANT_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) {
      return clampToFloor(`${y}-${m}-${d}`);
    }
  } catch {
    // fallback below
  }
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return clampToFloor(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return clampToFloor(d.toISOString().slice(0, 10));
}

function daysBetweenInclusive(startIso: string, endIso: string): number {
  const s = Date.parse(`${startIso}T00:00:00Z`);
  const e = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 1;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

function subtractOneMonth(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return clampToFloor(isoDate);
  const year = Number(m[1]);
  const month = Number(m[2]); // 1..12
  const day = Number(m[3]);
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  // Clamp day to the last valid day of the previous month (e.g., Mar 31 -> Feb 28, Dec 31 -> Nov 30)
  const maxDayInPrevMonth = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDayInPrevMonth);
  const pad = (n: number) => String(n).padStart(2, "0");
  return clampToFloor(`${prevYear}-${pad(prevMonth)}-${pad(clampedDay)}`);
}

function computeComparisonRange(
  startIso: string,
  endIso: string,
  mode: CompareMode
): { cmpStartDate: string; cmpEndDate: string } | null {
  if (mode === "none" || mode === "custom") return null;
  if (mode === "prev_month") {
    return {
      cmpStartDate: subtractOneMonth(startIso),
      cmpEndDate: subtractOneMonth(endIso),
    };
  }
  if (mode === "prev_week") {
    return {
      cmpStartDate: addDays(startIso, -7),
      cmpEndDate: addDays(endIso, -7),
    };
  }
  // Previous period: shift back by the exact span (1 day before for single-day ranges)
  const span = daysBetweenInclusive(startIso, endIso);
  return {
    cmpStartDate: addDays(startIso, -span),
    cmpEndDate: addDays(endIso, -span),
  };
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [serverToday, setServerTodayState] = useState<string>(() => getPlantTodayIso());
  const prevServerTodayRef = useRef<string>(serverToday);
  const [settings, setSettings] = useState<PortalSettings>(DEFAULT_SETTINGS);
  const [filters, setFilters] = useState<GlobalFilterState>(() => {
    const today = getPlantTodayIso();
    const yesterday = addDays(today, -1);
    return {
      datePreset: "today",
      startDate: today,
      endDate: today,
      compareMode: "today_vs_yesterday",
      cmpStartDate: yesterday,
      cmpEndDate: yesterday,
      empCode: "ALL",
      prdCode: "ALL",
      shift: "ALL",
      location: "ALL",
      batch: "",
      weightStatus: "all",
    };
  });

  // Sync authoritative SQL Server date into both serverToday and active non-custom date presets
  // so initial load and midnight rollovers never stay stuck on a stale day.
  const setServerToday = useCallback((rawDay: string) => {
    const candidate = rawDay?.slice(0, 10);
    if (!isValidIsoDate(candidate)) return;
    const day = clampToFloor(candidate);
    if (day === prevServerTodayRef.current) return;
    prevServerTodayRef.current = day;
    setServerTodayState(day);
    setFilters((prev) => {
      if (prev.datePreset === "custom") return prev;
      let nextStart = prev.startDate;
      let nextEnd = prev.endDate;
      if (prev.datePreset === "today") {
        nextStart = day;
        nextEnd = day;
      } else if (prev.datePreset === "yesterday") {
        const y = addDays(day, -1);
        nextStart = y;
        nextEnd = y;
      } else if (prev.datePreset === "last7") {
        nextStart = addDays(day, -6);
        nextEnd = day;
      }
      const cmp = computeComparisonRange(nextStart, nextEnd, prev.compareMode);
      return {
        ...prev,
        startDate: nextStart,
        endDate: nextEnd,
        ...(cmp ?? {}),
      };
    });
  }, []);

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
    setFilters((prev) => {
      const next: GlobalFilterState = { ...prev, ...patch };
      const touchedMainDate =
        isValidIsoDate(patch.startDate) || isValidIsoDate(patch.endDate);
      const touchedCmpDate =
        isValidIsoDate(patch.cmpStartDate) || isValidIsoDate(patch.cmpEndDate);

      const enteringCustomRange =
        patch.datePreset === "custom" && prev.datePreset !== "custom";
      if (enteringCustomRange && !patch.compareMode && prev.compareMode !== "none") {
        next.compareMode = "prev_month";
      }

      if (touchedMainDate || enteringCustomRange) {
        let nextStart = isValidIsoDate(patch.startDate)
          ? clampToFloor(patch.startDate)
          : prev.startDate;
        let nextEnd = isValidIsoDate(patch.endDate)
          ? clampToFloor(patch.endDate)
          : prev.endDate;
        if (nextStart > nextEnd) {
          if (isValidIsoDate(patch.startDate) && !isValidIsoDate(patch.endDate)) {
            nextEnd = nextStart;
          } else {
            nextStart = nextEnd;
          }
        }
        next.startDate = nextStart;
        next.endDate = nextEnd;

        if (!touchedCmpDate) {
          const cmp = computeComparisonRange(nextStart, nextEnd, next.compareMode);
          if (cmp) {
            next.cmpStartDate = cmp.cmpStartDate;
            next.cmpEndDate = cmp.cmpEndDate;
          }
        }
      }

      if (touchedCmpDate) {
        let nextCmpStart = isValidIsoDate(patch.cmpStartDate)
          ? clampToFloor(patch.cmpStartDate)
          : prev.cmpStartDate;
        let nextCmpEnd = isValidIsoDate(patch.cmpEndDate)
          ? clampToFloor(patch.cmpEndDate)
          : prev.cmpEndDate;
        if (nextCmpStart > nextCmpEnd) {
          if (isValidIsoDate(patch.cmpStartDate) && !isValidIsoDate(patch.cmpEndDate)) {
            nextCmpEnd = nextCmpStart;
          } else {
            nextCmpStart = nextCmpEnd;
          }
        }
        next.cmpStartDate = nextCmpStart;
        next.cmpEndDate = nextCmpEnd;
      }

      return next;
    });
  }, []);

  const applyDatePreset = useCallback(
    (preset: DatePreset) => {
      const t = serverToday;
      if (preset === "today") {
        setFilters((prev) => {
          const nextMode: CompareMode = prev.compareMode === "none" ? "none" : "today_vs_yesterday";
          const cmp = computeComparisonRange(t, t, nextMode);
          return {
            ...prev,
            datePreset: preset,
            startDate: t,
            endDate: t,
            compareMode: nextMode,
            cmpStartDate: cmp?.cmpStartDate ?? addDays(t, -1),
            cmpEndDate: cmp?.cmpEndDate ?? addDays(t, -1),
          };
        });
      } else if (preset === "yesterday") {
        const y = addDays(t, -1);
        setFilters((prev) => {
          const nextMode: CompareMode = prev.compareMode === "none" ? "none" : "today_vs_yesterday";
          const cmp = computeComparisonRange(y, y, nextMode);
          return {
            ...prev,
            datePreset: preset,
            startDate: y,
            endDate: y,
            compareMode: nextMode,
            cmpStartDate: cmp?.cmpStartDate ?? addDays(y, -1),
            cmpEndDate: cmp?.cmpEndDate ?? addDays(y, -1),
          };
        });
      } else if (preset === "last7") {
        const start = addDays(t, -6);
        setFilters((prev) => {
          const nextMode: CompareMode = prev.compareMode === "none" ? "none" : "prev_week";
          const cmp = computeComparisonRange(start, t, nextMode);
          return {
            ...prev,
            datePreset: preset,
            startDate: start,
            endDate: t,
            compareMode: nextMode,
            cmpStartDate: cmp?.cmpStartDate ?? addDays(start, -7),
            cmpEndDate: cmp?.cmpEndDate ?? addDays(t, -7),
          };
        });
      } else {
        setFilters((prev) => {
          const nextMode: CompareMode = prev.compareMode === "none" ? "none" : "prev_month";
          const cmp = computeComparisonRange(prev.startDate, prev.endDate, nextMode);
          return {
            ...prev,
            datePreset: "custom",
            compareMode: nextMode,
            ...(cmp ?? {}),
          };
        });
      }
    },
    [serverToday]
  );

  const applyCompareMode = useCallback((mode: CompareMode) => {
    setFilters((prev) => {
      if (mode === "none") {
        return { ...prev, compareMode: "none" };
      }
      if (mode === "custom") {
        return { ...prev, compareMode: "custom" };
      }
      const cmp = computeComparisonRange(prev.startDate, prev.endDate, mode);
      return {
        ...prev,
        compareMode: mode,
        ...(cmp ?? {}),
      };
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
    [settings, updateSettings, filters, updateFilters, applyDatePreset, applyCompareMode, resetFilters, serverToday, setServerToday, buildQueryString]
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal must be used inside PortalProvider");
  return ctx;
}
