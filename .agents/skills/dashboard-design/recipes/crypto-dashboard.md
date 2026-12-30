# Recipe: Crypto dashboard

**Pattern**: `portfolio-overview` · **Archetype**: analytics · **Density**: compact · **Intensity**: 3/10 · **Context**: default-saas · **Domain**: web3

The everyday landing surface for a self-custody user: total value, what changed, where it is allocated, and which positions or transactions need attention. Money precision and state honesty matter more than decoration here.

## Goals

- See the portfolio value and its change at a glance
- Understand allocation and concentration risk
- Find positions that moved or need action
- Act on the next step (swap, send, stake)

## Primary questions

1. What is my portfolio worth right now?
2. What changed, and is the change normal?
3. Where is my exposure concentrated?
4. What needs my attention today?

## Anatomy

1. Shell — product nav: Portfolio, Wallet, Activity, Swap, Settings.
2. Header — total value with period change and a compact balance display; actions: Send, Receive, Swap.
3. Value chart — portfolio value over selectable intervals with a comparison line and honest gaps for missing data.
4. Allocation — composition by asset (segments with legend and percentages that sum to ~100%).
5. Positions — sortable table: asset, quantity, price, value, allocation %, change; right-aligned numerics.
6. Activity — recent transactions with status and signatures, linking into the explorer.
7. Feedback — loading skeletons shaped like the real blocks; empty, stale and partial states explained.

## Build plan

```json
{
  "recipe": "crypto-dashboard",
  "pattern": "portfolio-overview",
  "domain": "web3",
  "archetype": "analytics",
  "density": "compact",
  "intensity_budget": 3,
  "data_models": [
    {
      "name": "Wallet",
      "fields": [
        "address",
        "display_name",
        "balance_sol",
        "balance_usd",
        "tokens",
        "network",
        "status"
      ]
    },
    {
      "name": "Token",
      "fields": [
        "symbol",
        "name",
        "price",
        "price_change_24h",
        "balance",
        "value",
        "mint",
        "decimals"
      ]
    },
    {
      "name": "Position",
      "fields": [
        "protocol",
        "asset",
        "quantity",
        "value",
        "apy",
        "pnl",
        "risk"
      ]
    }
  ],
  "requires": [
    {
      "slot": "shell",
      "capabilities": [
        "sidebar",
        "navigation"
      ],
      "required": true
    },
    {
      "slot": "header",
      "capabilities": [
        "balance-display",
        "action",
        "status"
      ],
      "required": true,
      "notes": "Total value + change; one primary action (Swap)"
    },
    {
      "slot": "value-chart",
      "capabilities": [
        "price-chart",
        "line-chart"
      ],
      "required": true,
      "notes": "Portfolio value over time with interval control"
    },
    {
      "slot": "allocation",
      "capabilities": [
        "allocation",
        "progress"
      ],
      "required": true,
      "notes": "Composition by asset; percentages must sum"
    },
    {
      "slot": "positions",
      "capabilities": [
        "portfolio",
        "data-table",
        "sortable"
      ],
      "required": true
    },
    {
      "slot": "activity",
      "capabilities": [
        "blockchain-activity",
        "activity-feed"
      ],
      "required": false
    },
    {
      "slot": "feedback",
      "capabilities": [
        "loading",
        "empty-state",
        "toast"
      ],
      "required": true
    }
  ],
  "states": [
    "loading",
    "empty",
    "error",
    "stale",
    "refreshing",
    "partial"
  ],
  "responsive": {
    "1280": "chart 2/3 + allocation 1/3; positions full width; activity rail",
    "1024": "allocation below chart; activity below positions",
    "768": "chart full width; positions priority columns (asset, value, change)",
    "390": "balance first; allocation condensed; positions as rows with value first"
  },
  "qa": [
    "Portfolio value equals the sum of position values",
    "Allocation shares sum to ~100%",
    "Prices and values use the asset's precision; stablecoins show 2-4 dp",
    "Stale data is labeled with the last refresh time, not silently displayed",
    "No animated counters on every value - at most the headline number"
  ],
  "goals": [
    "See the portfolio value and its change at a glance",
    "Understand allocation and concentration risk",
    "Find positions that moved or need action",
    "Act on the next step (swap, send, stake)"
  ],
  "primary_questions": [
    "What is my portfolio worth right now?",
    "What changed, and is the change normal?",
    "Where is my exposure concentrated?",
    "What needs my attention today?"
  ],
  "story": [
    "current value",
    "change vs period",
    "allocation",
    "positions",
    "activity"
  ],
  "information_hierarchy": [
    "Balance + change dominant",
    "Value chart and allocation secondary",
    "Positions table tertiary",
    "Activity contextual"
  ],
  "visual_direction": "FINANCIAL_ANALYTICS",
  "component_opportunities": [
    "Oxygen UI: crypto-wallet-dashboard / crypto-wallet-main composition blocks",
    "Oxygen UI: position-table, pool-card, segmented-progress-card (allocation)",
    "Oxygen UI: price-chart or crypto-tvl-analytics-chart for the value chart",
    "Rare UI Animated Counter for the single headline value only"
  ],
  "fallbacks": [
    "project table/cards + shadcn chart (Recharts) with the same slots",
    "compose allocation from a segmented progress + legend",
    "compose activity from timeline + status badges"
  ],
  "domain_safety": [
    "Domain gate: only for web3/crypto products; a CRM or analytics dashboard must not use these components",
    "Never fabricate chain data: addresses stay base58-plausible and consistent",
    "No decorative token imagery in this surface - every token shown is a held asset"
  ],
  "blueprint": {
    "regions": [
      {
        "region": "identity",
        "purpose": "page framing: portfolio name + wallet identity + period",
        "visual_weight": "low",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "insight-band",
        "purpose": "total value, change, quick actions",
        "visual_weight": "high",
        "grid_span": "full",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "primary-surface",
        "purpose": "value chart + allocation",
        "visual_weight": "high",
        "grid_span": "8/4",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "detail-surface",
        "purpose": "positions table",
        "visual_weight": "medium",
        "grid_span": "full",
        "density": "high",
        "priority": "medium"
      },
      {
        "region": "context-rail",
        "purpose": "recent activity",
        "visual_weight": "low",
        "grid_span": "8/4 rail",
        "density": "high",
        "priority": "medium"
      }
    ]
  }
}
```
