# Recipe: API dashboard

**Pattern**: `analytics-overview` (+ entity-list) · **Archetype**: dashboard · **Density**: compact · **Intensity**: 16/8 · **Context**: dense-enterprise

For API products: usage, keys, endpoints and rate limits. The reader is deciding whether integration is healthy and what it costs.

## Anatomy

1. **Shell** — sidebar: Overview, API keys, Endpoints, Usage, Webhooks, Logs, Settings.
2. **Header** — environment toggle (live/test), time window, docs link, primary action (Create key).
3. **KPI row** — requests, error rate (4xx/5xx split), p95 latency, spend or quota usage.
4. **Usage chart** — requests over time, split by endpoint or status class; quota line when applicable.
5. **Endpoints table** — method badge, path (monospace), requests, error %, p95, avg payload. Sortable by error rate.
6. **API keys table** — name, prefix, scopes, created, last used, status. Reveal-once creation flow; rotate/destroy with confirmation.
7. **Rate-limit / quota panel** — current tier, burst limits, usage progress for the period.
8. **Recent errors** — sampled 4xx/5xx with request IDs and short payloads in a disclosure.

## Build plan

```json
{
  "recipe": "api-dashboard",
  "pattern": "analytics-overview",
  "archetype": "dashboard",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "ApiKey", "fields": ["id", "name", "prefix", "scopes", "environment", "created_at", "last_used_at", "status"]},
    {"name": "EndpointStat", "fields": ["method", "path", "requests", "error_pct", "latency_p95_ms", "avg_bytes"]},
    {"name": "UsagePoint", "fields": ["timestamp", "requests", "errors", "latency_p95_ms"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "header", "capabilities": ["segmented-control", "date-range", "action"], "required": false},
    {"slot": "kpis", "capabilities": ["kpi", "metric-delta"], "required": true},
    {"slot": "usage-chart", "capabilities": ["line-chart", "area-chart", "chart"], "required": true},
    {"slot": "endpoints-table", "capabilities": ["data-table", "sortable", "filterable"], "required": true},
    {"slot": "keys-table", "capabilities": ["data-table", "status", "approval"], "required": true},
    {"slot": "quota", "capabilities": ["progress", "kpi"], "required": true},
    {"slot": "errors", "capabilities": ["code-block", "scroll-area"], "required": false},
    {"slot": "feedback", "capabilities": ["toast", "empty-state", "skeleton", "alert"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "permission", "rate-limited"],
  "responsive": {
    "1280+": "KPI 4-up; chart + quota panel; tables full",
    "1024": "quota below chart",
    "768": "tables priority columns (method, path, errors, p95)",
    "390": "endpoint rows with method badge + error rate"
  },
  "qa": [
    "Paths in monospace, keys never rendered in full after creation",
    "Error rate carries 4xx/5xx distinction, not one number",
    "Destroy/rotate confirmed with key name",
    "Rate-limited state explains limits and next step"
  ]
}
```
