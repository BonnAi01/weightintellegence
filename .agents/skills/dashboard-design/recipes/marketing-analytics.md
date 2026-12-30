# Recipe: Marketing analytics

**Pattern**: `analytics-overview` (+ entity-list) · **Archetype**: analytics · **Density**: default · **Intensity**: 18/8 · **Context**: default-saas

Channel and campaign performance: spend in, conversions out, attribution honest about its model. The reader is reallocating budget.

## Anatomy

1. **Shell** — sidebar: Overview, Campaigns, Channels, Audiences, Attribution, Reports, Settings.
2. **Header** — date range with comparison (vs previous period), attribution model selector (last-touch / first-touch / linear — always labeled), export.
3. **KPI row** — spend, conversions (or signups), CAC, ROAS/ROI. Every delta states the comparison period.
4. **Channel performance chart** — spend vs conversions over time (dual series with clear axis labeling), or grouped bars by channel.
5. **Channel table** — channel, spend, sessions, conversions, CVR, CAC, ROAS, share-of-spend bar. Sortable; clicking a channel filters the page.
6. **Campaign table** — campaign, channel, status, spend, results, CPA, dates. Status badges; underperforming flagged as "above target CPA" text, not just red.
7. **Funnel** — visit → signup → activation → paid with conversion % between stages.
8. **Attribution note** — model explained inline; "numbers differ by model" tooltip.

## Build plan

```json
{
  "recipe": "marketing-analytics",
  "pattern": "analytics-overview",
  "archetype": "analytics",
  "density": "default",
  "intensity_budget": 2,
  "data_models": [
    {"name": "ChannelStat", "fields": ["channel", "spend", "sessions", "conversions", "cvr", "cac", "roas", "share_pct"]},
    {"name": "Campaign", "fields": ["id", "name", "channel", "status", "spend", "results", "cpa", "target_cpa", "start_date", "end_date"]},
    {"name": "FunnelStep", "fields": ["step", "count", "conversion_from_previous_pct"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "header", "capabilities": ["date-range", "select", "action"], "required": true},
    {"slot": "kpis", "capabilities": ["kpi", "metric-card", "metric-delta"], "required": true},
    {"slot": "trend", "capabilities": ["line-chart", "bar-chart", "chart", "legend"], "required": true},
    {"slot": "channels", "capabilities": ["data-table", "sortable", "filterable"], "required": true},
    {"slot": "campaigns", "capabilities": ["data-table", "sortable", "status", "pagination"], "required": true},
    {"slot": "funnel", "capabilities": ["funnel", "chart", "progress"], "required": false},
    {"slot": "feedback", "capabilities": ["skeleton", "empty-state", "toast"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "partial", "stale"],
  "responsive": {
    "1280+": "KPI 4-up; chart 2/3 + funnel 1/3; tables full",
    "1024": "funnel below chart",
    "768": "KPI 2-up; tables priority columns",
    "390": "KPI list; channel cards with CAC/ROAS emphasis"
  },
  "qa": [
    "Attribution model always visible, never implied",
    "Spend and revenue currencies consistent; ROAS decimal stable",
    "Over/under target is text ('CPA $84 vs target $70')",
    "Comparisons use equal-length periods; partial periods annotated"
  ]
}
```
