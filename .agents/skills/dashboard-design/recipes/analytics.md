# Recipe: Analytics

**Archetype**: analytics · **Density**: compact/default · **Intensity budget**: 2 · **Context**: dense-enterprise

The analytics page answers a question about performance. Every element scopes or explains the same dataset; the date range is the most important control on the page. Chart selection follows `references/data-viz.md` — no chart without a question.

## Anatomy

1. **Page header** — title + date range control (presets + custom, prominent) + comparison indicator ("vs previous 30 days") + export/overflow.
2. **KPI row** — 3–5 metric cards: label, value (tabular), delta with comparison period, optional sparkline. Order by decision value. One comparison convention everywhere.
3. **Primary chart** — the trend that explains the KPIs (full width or 2/3): line for rate metrics, area for volume. Goal/target rendered as a dashed muted line only if the target is real.
4. **Secondary charts** — 2–4 breakdowns (channel, plan, segment, geography) in a grid: horizontal bars sorted desc, stacked bars for composition. Max 5 series; donut only ≤4 slices.
5. **Breakdown table** — top N rows with share-of-total bar in-cell and a link to the corresponding filtered list page.
6. **Scope discipline** — every filter on the page scopes everything below it; the active scope is visible next to the date range and URL-synced.
7. **Optional Rare UI accent** — Animated Counter on at most 1–2 headline KPIs; every other metric stays static. Optional, counted in the motion budget.

## Build plan

```json
{
  "recipe": "analytics",
  "pattern": "analytics-overview",
  "archetype": "analytics",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "MetricSeries", "fields": ["metric", "period", "value", "change_pct", "comparison_period", "series[]"]},
    {"name": "BreakdownRow", "fields": ["segment", "value", "share_pct", "change_pct"]},
    {"name": "KpiCard", "fields": ["label", "value", "delta", "period", "sparkline[]"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "date-range", "capabilities": ["date-range", "filterable"], "required": true},
    {"slot": "kpi-row", "capabilities": ["kpi", "metric-card", "metric-delta"], "required": true},
    {"slot": "trend-chart", "capabilities": ["line-chart", "area-chart", "chart"], "required": true},
    {"slot": "breakdown-charts", "capabilities": ["bar-chart", "chart", "legend"], "required": true},
    {"slot": "breakdown-table", "capabilities": ["data-table", "sortable", "filterable"], "required": true},
    {"slot": "metric-accent", "capabilities": ["animated-number", "metric"], "required": false, "notes": "Optional Rare UI Animated Counter on 1-2 headline KPIs only; the rest stay static."},
    {"slot": "export", "capabilities": ["action"], "required": false},
    {"slot": "feedback", "capabilities": ["skeleton", "empty-state", "toast"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "partial-data", "stale"],
  "responsive": {
    "1280+": "KPI 4-up; primary 2/3 + secondary 1/3; breakdown table full width",
    "1024": "KPI 3-up; charts stack 2x1",
    "768": "KPI 2-up; charts stacked; table priority columns",
    "390": "KPI 1-up (scroll) or 2-up compact; charts full width with reduced height; date range becomes a sheet"
  },
  "qa": [
    "Every KPI states its comparison period; flat deltas are muted gray, not green",
    "Charts use token palette; gridlines horizontal only; tooltips show value + label",
    "Date range change updates every card and is reflected in the URL",
    "Empty period renders an axis frame + explanation, not a blank box",
    "Numbers compact-formatted consistently ($1.2M / 12.4k / 18.4%)"
  ]
}
```
