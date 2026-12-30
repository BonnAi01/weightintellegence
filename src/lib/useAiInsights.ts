"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export interface AiCardInput {
  id: string;
  label: string;
  value: string;
  note?: string;
}

export interface AiChartInput {
  id: string;
  label: string;
  data: string;
}

export interface AiInsightsPayload {
  page: string;
  period: string;
  tolerancePercent: number;
  cards: AiCardInput[];
  charts?: AiChartInput[];
  context?: string;
}

export interface AiInsightsResult {
  source: "anthropic" | "fallback" | null;
  model: string | null;
  summary: string[] | null;
  cards: Record<string, string>;
  charts: Record<string, string>;
  loading: boolean;
}

const clientCache = new Map<string, Omit<AiInsightsResult, "loading">>();

/**
 * Fetches concise Claude AI insights for the page's KPI cards, chart cards, and 3-line summary.
 * Debounces filter updates and caches identical metric payloads client-side and server-side.
 */
export function useAiInsights(payload: AiInsightsPayload | null): AiInsightsResult {
  const key = useMemo(() => (payload ? JSON.stringify(payload) : ""), [payload]);
  const [state, setState] = useState<AiInsightsResult>(() => {
    if (key && clientCache.has(key)) {
      return { ...clientCache.get(key)!, loading: false };
    }
    return {
      source: null,
      model: null,
      summary: null,
      cards: {},
      charts: {},
      loading: Boolean(key),
    };
  });

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!key) {
      setState({
        source: null,
        model: null,
        summary: null,
        cards: {},
        charts: {},
        loading: false,
      });
      return;
    }

    const cached = clientCache.get(key);
    if (cached) {
      setState({ ...cached, loading: false });
      return;
    }

    setState((prev) => ({ ...prev, loading: true }));

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await fetch("/api/ai-insights", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: key,
          signal: ctrl.signal,
        });
        if (!res.ok) {
          setState((prev) => ({ ...prev, loading: false }));
          return;
        }
        const json = (await res.json()) as {
          source: "anthropic" | "fallback";
          model: string;
          summary: string[];
          cards: Record<string, string>;
          charts: Record<string, string>;
        };
        const next = {
          source: json.source,
          model: json.model,
          summary: json.summary,
          cards: json.cards ?? {},
          charts: json.charts ?? {},
        };
        if (clientCache.size > 60) {
          const oldest = clientCache.keys().next().value;
          if (oldest) clientCache.delete(oldest);
        }
        clientCache.set(key, next);
        setState({ ...next, loading: false });
      } catch (e) {
        if ((e as { name?: string })?.name === "AbortError") return;
        setState((prev) => ({ ...prev, loading: false }));
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [key]);

  return state;
}
