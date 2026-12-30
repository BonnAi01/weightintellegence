# Recipe: Portfolio dashboard

**Pattern**: `portfolio-overview` · **Archetype**: analytics · **Density**: compact · **Intensity**: 2/8 · **Context**: default-saas · **Domain**: web3

A read-focused portfolio surface for tracking performance over time: value, performance, allocation, positions and transactions - without trading controls.

## Goals

- Track portfolio performance across periods
- Compare against a benchmark
- Understand allocation drift
- Review transaction history

## Primary questions

1. How is the portfolio performing?
2. Which positions drive the change?
3. Has allocation drifted from target?
4. What did I transact recently?

## Anatomy

1. Header — portfolio value, change, and the selected benchmark.
2. Performance chart — value over time with benchmark comparison and interval control.
3. Allocation — current vs target composition; drift called out in text.
4. Positions — sortable table with PnL and weight.
5. Transactions — recent history with status.
6. Feedback — stale prices labeled; empty portfolio explains how to fund it.

## Build plan

```json
{
  "recipe": "portfolio-dashboard",
  "pattern": "portfolio-overview",
  "domain": "web3",
  "archetype": "analytics",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {
      "name": "Portfolio",
      "fields": [
        "total_value",
        "change_pct",
        "benchmark",
        "period",
        "positions[]"
      ]
    },
    {
      "name": "Position",
      "fields": [
        "asset",
        "quantity",
        "value",
        "weight_pct",
        "pnl",
        "pnl_pct"
      ]
    },
    {
      "name": "Transaction",
      "fields": [
        "signature",
        "type",
        "amount",
        "status",
        "timestamp"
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
        "metric-delta",
        "action"
      ],
      "required": true
    },
    {
      "slot": "performance",
      "capabilities": [
        "line-chart",
        "price-chart",
        "chart"
      ],
      "required": true
    },
    {
      "slot": "allocation",
      "capabilities": [
        "allocation",
        "progress"
      ],
      "required": true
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
      "slot": "transactions",
      "capabilities": [
        "transaction-history"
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
    "partial",
    "refreshing"
  ],
  "responsive": {
    "1280": "performance 2/3 + allocation 1/3; positions full",
    "1024": "allocation below performance",
    "768": "chart full width; positions priority columns",
    "390": "value band first; chart condensed; positions as rows"
  },
  "qa": [
    "Benchmark comparison uses the same period and starting value",
    "Allocation drift is stated in text, not only a color",
    "PnL signs and colors are consistent and never color-only",
    "Empty portfolio is an onboarding moment, not a blank chart"
  ],
  "goals": [
    "Track portfolio performance across periods",
    "Compare against a benchmark",
    "Understand allocation drift",
    "Review transaction history"
  ],
  "primary_questions": [
    "How is the portfolio performing?",
    "Which positions drive the change?",
    "Has allocation drifted from target?",
    "What did I transact recently?"
  ],
  "story": [
    "current value",
    "performance vs benchmark",
    "allocation",
    "positions",
    "transactions"
  ],
  "information_hierarchy": [
    "Performance chart dominant",
    "Value + change band",
    "Allocation and positions secondary",
    "Transactions contextual"
  ],
  "visual_direction": "FINANCIAL_ANALYTICS",
  "component_opportunities": [
    "Oxygen UI: crypto-tvl-analytics-chart for performance",
    "Oxygen UI: segmented-progress-card for allocation",
    "Oxygen UI: position-table / pool-table for positions",
    "Oxygen UI: trend-badge for deltas"
  ],
  "fallbacks": [
    "shadcn chart + table with the same slots",
    "compose allocation from progress segments + legend"
  ],
  "domain_safety": [
    "Domain gate: portfolio semantics require financial or web3 context",
    "Do not mix in swap/trading controls - this surface is read-focused"
  ],
  "blueprint": {
    "regions": [
      {
        "region": "identity",
        "purpose": "portfolio name + period + benchmark",
        "visual_weight": "low",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "insight-band",
        "purpose": "value, change, benchmark delta",
        "visual_weight": "high",
        "grid_span": "full",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "primary-surface",
        "purpose": "performance chart",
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
        "purpose": "allocation + recent transactions",
        "visual_weight": "medium",
        "grid_span": "8/4 rail",
        "density": "medium",
        "priority": "medium"
      }
    ]
  }
}
```
