"use client";

import { useEffect, useState } from "react";

export interface OptionsData {
  serverTime: string;
  today: string;
  employees: Array<{ empCode: string; recentChecks: number }>;
  products: Array<{
    prdCode: string;
    prdName: string;
    thWeight: number;
    locInfo: string | null;
    duplicateCount: number;
  }>;
}

export function useOptions() {
  const [options, setOptions] = useState<OptionsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/options", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d || d.error) return;
        setOptions({
          serverTime: d.serverTime,
          today: String(d.serverTime).slice(0, 10),
          employees: d.employees ?? [],
          products: d.products ?? [],
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { options, loading };
}
