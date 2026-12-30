# Recipe: Financial dashboard

**Archetype**: dashboard · **Density**: compact · **Intensity budget**: 1 · **Context**: dense-enterprise

Financial UI earns trust through precision: exact numbers, explicit periods, no decorative flourishes. Color is strictly semantic (positive/negative/at-risk). Every figure must be attributable to a period and a source.

## Anatomy

1. **Page header** — fiscal context (period selector with accounting periods, not just 30 days), currency, export (CSV/PDF), and "last updated" timestamp.
2. **Balance / position strip** — 3–4 headline figures (cash, MRR/ARR, burn, runway) with exact values, period deltas, and target context.
3. **KPI row** — margin, growth, churn/retention, utilization. Exact decimals; no rounding that changes meaning.
4. **Revenue chart** — actual vs plan/forecast: solid actuals, dashed muted forecast, area only for cumulative. Tooltip shows exact value + period.
5. **Expense / breakdown charts** — composition by category (stacked bars over time, ≤5 series) + top-vendor table.
6. **Cashflow** — running balance line + in/out bar pairs; anomaly callouts as annotations, not tooltips-only.
7. **Transactions table** — the audit surface: date, counterparty, category, amount (right, signed, tabular), status (cleared/pending), reference. Filters: account, category, date range; export selection.
8. **Reconciliation / flags** — banner for unreconciled items with a count and a deep link.

## Build plan

```json
{
  "recipe": "financial",
  "pattern": "analytics-overview",
  "archetype": "dashboard",
  "density": "compact",
  "intensity_budget": 1,
  "data_models": [
    {"name": "Account", "fields": ["id", "name", "type", "currency", "balance", "last_reconciled_at"]},
    {"name": "Transaction", "fields": ["id", "account", "date", "counterparty", "category", "amount", "currency", "status", "reference"]},
    {"name": "PeriodMetric", "fields": ["metric", "period", "actual", "plan", "variance_pct"]},
    {"name": "CashflowPoint", "fields": ["date", "inflow", "outflow", "balance"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "period-control", "capabilities": ["date-range", "select"], "required": true},
    {"slot": "headline-metrics", "capabilities": ["kpi", "metric-card", "metric-delta"], "required": true},
    {"slot": "revenue-chart", "capabilities": ["line-chart", "area-chart", "chart"], "required": true},
    {"slot": "breakdown", "capabilities": ["bar-chart", "chart", "legend"], "required": true},
    {"slot": "cashflow", "capabilities": ["line-chart", "chart"], "required": false},
    {"slot": "transactions", "capabilities": ["data-table", "sortable", "filterable", "selectable", "pagination"], "required": true},
    {"slot": "reconciliation", "capabilities": ["banner", "alert", "action"], "required": false},
    {"slot": "feedback", "capabilities": ["skeleton", "empty-state", "toast"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "stale", "unreconciled", "period-closed"],
  "responsive": {
    "1280+": "headline 4-up; charts 2-up; transactions full table with 8 columns",
    "1024": "headline 3-up; charts stacked; drop reference column",
    "768": "headline 2-up; transactions priority columns (date, counterparty, amount, status)",
    "390": "headline list; transactions as rows with amount emphasized; period picker in sheet"
  },
  "qa": [
    "Every number has a period and currency; no ambiguous totals",
    "Amounts right-aligned, signed, tabular; negatives in danger color, not red-everywhere",
    "Forecast vs actual is visually distinguishable without color alone (dashed/different shape)",
    "Export matches the filtered selection exactly; count is stated",
    "Precision: decimals consistent per column; no currency symbol drift"
  ]
}
```
