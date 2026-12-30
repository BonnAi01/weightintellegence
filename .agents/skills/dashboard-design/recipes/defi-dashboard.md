# Recipe: DeFi dashboard

**Pattern**: `portfolio-overview` · **Archetype**: analytics · **Density**: compact · **Intensity**: 2/8 · **Context**: default-saas · **Domain**: web3

DeFi positions at a glance: TVL and protocol context, pools, positions, yields and risk. Numbers must reconcile; yields must be plausible.

## Goals

- Review DeFi positions and value
- Compare pool APYs and risk
- Track rewards and PnL
- Find the next action (add/withdraw/claim)

## Primary questions

1. What is my DeFi exposure?
2. Which pools are worth it after risk?
3. How are yields trending?
4. What needs rebalancing?

## Anatomy

1. Header — total DeFi value with change and protocol count.
2. TVL context — protocol/chain TVL trend for context.
3. Pools — table: pair, TVL, APY, volume, risk flags; sortable.
4. Positions — user positions with value, APY, PnL and actions.
5. Yields — compact gauge or trend for utilization/risk.
6. Activity — deposits, withdrawals, claims with status.

## Build plan

```json
{
  "recipe": "defi-dashboard",
  "pattern": "portfolio-overview",
  "domain": "web3",
  "archetype": "analytics",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {
      "name": "Pool",
      "fields": [
        "pair",
        "tvl",
        "apy",
        "volume_24h",
        "risk"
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
    },
    {
      "name": "Reward",
      "fields": [
        "asset",
        "amount",
        "value",
        "claimable"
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
      "required": true
    },
    {
      "slot": "tvl",
      "capabilities": [
        "line-chart",
        "chart",
        "portfolio"
      ],
      "required": true
    },
    {
      "slot": "pools",
      "capabilities": [
        "pool-position",
        "data-table",
        "sortable"
      ],
      "required": true
    },
    {
      "slot": "positions",
      "capabilities": [
        "portfolio",
        "pool-position"
      ],
      "required": true
    },
    {
      "slot": "yields",
      "capabilities": [
        "gauge",
        "trend"
      ],
      "required": false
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
    "partial",
    "refreshing"
  ],
  "responsive": {
    "1280": "TVL 2/3 + yields 1/3; pools and positions full",
    "1024": "yields below TVL",
    "768": "pools priority columns (pair, TVL, APY)",
    "390": "positions first; pools condensed; chart short"
  },
  "qa": [
    "Position values reconcile with pool shares and token prices",
    "APY displayed with source and compounding assumption; implausible APYs flagged",
    "Risk indicators are text + icon, never color-only",
    "Claim/reward values never overstate unclaimed amounts"
  ],
  "goals": [
    "Review DeFi positions and value",
    "Compare pool APYs and risk",
    "Track rewards and PnL",
    "Find the next action (add/withdraw/claim)"
  ],
  "primary_questions": [
    "What is my DeFi exposure?",
    "Which pools are worth it after risk?",
    "How are yields trending?",
    "What needs rebalancing?"
  ],
  "story": [
    "total position value",
    "TVL context",
    "pools",
    "positions and yields",
    "activity"
  ],
  "information_hierarchy": [
    "Position value + TVL band",
    "Pools table secondary",
    "Yields tertiary",
    "Activity contextual"
  ],
  "visual_direction": "FINANCIAL_ANALYTICS",
  "component_opportunities": [
    "Oxygen UI: pool-table / pool-card for DeFi pools",
    "Oxygen UI: gauge for utilization, crypto-tvl-analytics-chart for TVL",
    "Oxygen UI: position-card for user positions",
    "Oxygen UI: trend-badge for APR changes"
  ],
  "fallbacks": [
    "shadcn table + chart",
    "compose positions from cards with a shared value column"
  ],
  "domain_safety": [
    "Domain gate: DeFi surfaces require protocol/pool semantics; generic finance dashboards use the financial recipe",
    "Never show an APY without a risk or source note",
    "TVL and volume magnitudes must be plausible for the pool size"
  ],
  "blueprint": {
    "regions": [
      {
        "region": "identity",
        "purpose": "protocol scope + chain + period",
        "visual_weight": "low",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "insight-band",
        "purpose": "total DeFi value + protocol count",
        "visual_weight": "high",
        "grid_span": "full",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "primary-surface",
        "purpose": "TVL trend + yields",
        "visual_weight": "high",
        "grid_span": "8/4",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "detail-surface",
        "purpose": "pools + positions tables",
        "visual_weight": "medium",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "context-rail",
        "purpose": "recent DeFi activity",
        "visual_weight": "low",
        "grid_span": "full",
        "density": "medium",
        "priority": "low"
      }
    ]
  }
}
```
