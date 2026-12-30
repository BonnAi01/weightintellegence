# Recipe: Subscription analytics

**Pattern**: `analytics-overview` · **Archetype**: analytics · **Density**: compact · **Intensity**: 18/8 · **Context**: dense-enterprise

Revenue quality over time: MRR movements, retention, cohorts, expansion vs churn. Built for finance and growth readers who check it weekly and act on it quarterly.

## Anatomy

1. **Shell** — sidebar: Revenue, Retention, Cohorts, Plans, Forecast, Reports.
2. **Header** — period selector (month/quarter), currency, segment filter (plan/region), export, board-ready snapshot copy.
3. **KPI row** — MRR/ARR, net revenue retention, gross churn %, expansion MRR. Periods stated; movements add up.
4. **MRR movement waterfall** — new, expansion, reactivation, contraction, churn, net change — the six-part bridge that reconciles to end-of-period MRR exactly.
5. **Trend chart** — MRR over time stacked by movement type, or gross vs net retention lines.
6. **Cohort retention table** — signup-month cohorts × month index with retention % cells (sequential intensity scale), row/column averages, click a cohort to filter.
7. **Plan breakdown table** — plan, customers, MRR, ARPA, churn %, expansion %. Sortable.
8. **Forecast** — three-scenario projection (conservative/base/aggressive) with assumption inputs visible.

## Build plan

```json
{
  "recipe": "subscription-analytics",
  "pattern": "analytics-overview",
  "archetype": "analytics",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "MrrMovement", "fields": ["period", "new", "expansion", "reactivation", "contraction", "churn", "net_change", "ending_mrr"]},
    {"name": "Cohort", "fields": ["cohort_month", "signups", "retention_by_month", "revenue_retention_by_month"]},
    {"name": "PlanStat", "fields": ["plan", "customers", "mrr", "arpa", "gross_churn_pct", "expansion_pct"]},
    {"name": "Forecast", "fields": ["scenario", "assumptions", "projected_mrr_by_month"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "header", "capabilities": ["date-range", "select", "action"], "required": true},
    {"slot": "kpis", "capabilities": ["kpi", "metric-card", "metric-delta"], "required": true},
    {"slot": "waterfall", "capabilities": ["bar-chart", "chart", "legend"], "required": true},
    {"slot": "trend", "capabilities": ["line-chart", "area-chart", "chart"], "required": true},
    {"slot": "cohorts", "capabilities": ["data-table", "heatmap", "sortable"], "required": true},
    {"slot": "plans", "capabilities": ["data-table", "sortable", "filterable"], "required": true},
    {"slot": "forecast", "capabilities": ["line-chart", "chart"], "required": false},
    {"slot": "feedback", "capabilities": ["skeleton", "empty-state", "toast"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "partial", "stale"],
  "responsive": {
    "1280+": "KPI 4-up; waterfall + trend; cohort matrix full",
    "1024": "trend below waterfall; cohorts horizontally scrollable",
    "768": "KPI 2-up; charts stacked; cohorts scroll with sticky first column",
    "390": "KPI list; waterfall simplified to net + components list; cohorts as month cards"
  },
  "qa": [
    "Waterfall components sum exactly to net change and ending MRR",
    "Cohort heatmap not color-only: values printed in cells",
    "Forecast assumptions visible and editable, never a magic line",
    "Churn definitions (logo vs revenue) labeled wherever used"
  ]
}
```
