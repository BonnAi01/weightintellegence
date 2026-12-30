# Recipe: Billing

**Pattern**: `billing` · **Archetype**: billing · **Density**: default · **Intensity**: 10/6 · **Context**: default-saas

Money-adjacent UI earns trust with precision: exact amounts, explicit periods, no ambiguity about what happens on click. Every destructive or irreversible action previews its consequence.

## Anatomy

1. **Shell** — sidebar: Overview, Plans, Invoices, Payment methods, Usage, Tax, Settings.
2. **Plan card** — current plan name, price/period, renewal date, seats used vs included, change-plan action. Upgrades show proration preview before commit.
3. **Usage meter** — period usage against included quota per metered dimension (seats, API calls, storage) with overage rate stated.
4. **Payment methods** — card brand + last4 + expiry, default badge, add/remove with confirmation. Never show full PAN.
5. **Invoice table** — date, number, amount, status (paid/open/void), PDF download, receipt resend. Filters: year, status.
6. **Payment history / upcoming** — next charge amount and date; failed payment banner with retry/dunning status.
7. **Danger zone** — cancel subscription: consequence list, downgrade timing, confirmation.

## Build plan

```json
{
  "recipe": "billing",
  "pattern": "billing",
  "archetype": "billing",
  "density": "default",
  "intensity_budget": 1,
  "data_models": [
    {"name": "Plan", "fields": ["id", "name", "interval", "unit_amount", "features", "seats_included"]},
    {"name": "Subscription", "fields": ["id", "plan", "status", "seats", "current_period_start", "current_period_end", "cancel_at"]},
    {"name": "Invoice", "fields": ["id", "number", "date", "amount", "currency", "status", "url"]},
    {"name": "Meter", "fields": ["dimension", "used", "included", "overage_rate", "period"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "plan", "capabilities": ["container", "badge", "action"], "required": true},
    {"slot": "usage", "capabilities": ["progress", "kpi"], "required": true},
    {"slot": "payment", "capabilities": ["container", "status", "approval"], "required": true},
    {"slot": "invoices", "capabilities": ["data-table", "sortable", "filterable", "pagination", "status"], "required": true},
    {"slot": "feedback", "capabilities": ["toast", "empty-state", "skeleton", "alert"], "required": true}
  ],
  "states": ["loading", "empty", "error", "permission", "past-due", "trialing"],
  "responsive": {
    "1280+": "plan + usage side by side; invoices full table",
    "1024": "cards stack; invoice table keeps 5 columns",
    "768": "single column; invoice rows with amount emphasized",
    "390": "stacked cards; invoice list with download per row"
  },
  "qa": [
    "Amounts exact, tabular, currency explicit; no rounded cents",
    "Proration shown before any plan/seat change",
    "Past-due banner explains consequence + retry path",
    "Cancel flow lists what is lost and when"
  ]
}
```
