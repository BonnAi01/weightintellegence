# Recipe: Token dashboard

**Pattern**: `token-overview` · **Archetype**: detail · **Density**: compact · **Intensity**: 3/8 · **Context**: default-saas · **Domain**: web3

A single-asset view: price, market stats, holders and transactions. Precision and honest market data matter; decorative price sparkles do not.

## Goals

- Understand an asset's price and market stats
- Review holders and supply
- Check recent transactions
- Buy/sell or track the token

## Primary questions

1. What is the price and how did it move?
2. Is liquidity/supply healthy?
3. Who holds it, and how concentrated is it?
4. What are recent transfers?

## Anatomy

1. Token header — icon, name, symbol, price with change, primary action.
2. Price panel — chart with interval control and volume context.
3. Stats band — market cap, volume, supply, holders; one row, compact.
4. Holders — table with address, balance, share.
5. Transactions — recent transfers with status.
6. Feedback — no-market-data state explained; stale price labeled with time.

## Build plan

```json
{
  "recipe": "token-dashboard",
  "pattern": "token-overview",
  "domain": "web3",
  "archetype": "detail",
  "density": "compact",
  "intensity_budget": 3,
  "data_models": [
    {
      "name": "Token",
      "fields": [
        "symbol",
        "name",
        "mint",
        "decimals",
        "price",
        "price_change_24h",
        "market_cap",
        "volume_24h",
        "supply"
      ]
    },
    {
      "name": "Holder",
      "fields": [
        "address",
        "balance",
        "share_pct"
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
        "navigation",
        "topbar"
      ],
      "required": true
    },
    {
      "slot": "token-header",
      "capabilities": [
        "token-card",
        "crypto-price",
        "action"
      ],
      "required": true
    },
    {
      "slot": "price-panel",
      "capabilities": [
        "price-chart",
        "chart"
      ],
      "required": true
    },
    {
      "slot": "stats",
      "capabilities": [
        "kpi",
        "trend",
        "metric-card"
      ],
      "required": true
    },
    {
      "slot": "holders",
      "capabilities": [
        "data-table",
        "sortable",
        "address-display"
      ],
      "required": false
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
    "1280": "chart + stats + holders + transactions",
    "1024": "stats wrap; holders below chart",
    "768": "chart full width; holders priority columns",
    "390": "price header sticky; stats compact; transactions condensed"
  },
  "qa": [
    "Market cap = price x circulating supply; supply units labeled",
    "Stablecoins show 2-4 dp; volatile assets use significant digits, not false precision",
    "No market data renders an explanation, not an empty chart frame",
    "Holder share is a percentage of supply with a visible denominator"
  ],
  "goals": [
    "Understand an asset's price and market stats",
    "Review holders and supply",
    "Check recent transactions",
    "Buy/sell or track the token"
  ],
  "primary_questions": [
    "What is the price and how did it move?",
    "Is liquidity/supply healthy?",
    "Who holds it, and how concentrated is it?",
    "What are recent transfers?"
  ],
  "story": [
    "price and change",
    "market stats",
    "chart",
    "holders",
    "transactions"
  ],
  "information_hierarchy": [
    "Price + change dominant",
    "Chart secondary",
    "Stats band tertiary",
    "Holders/transactions contextual"
  ],
  "visual_direction": "FINANCIAL_ANALYTICS",
  "component_opportunities": [
    "Oxygen UI: token-card for the header",
    "Oxygen UI: price-chart or crypto-sales-candlestick-chart",
    "Oxygen UI: trend-badge for deltas; token-icon-group for related assets"
  ],
  "fallbacks": [
    "project price header + shadcn chart",
    "compose stats from KPI cards"
  ],
  "domain_safety": [
    "Domain gate: token pages require token/asset semantics",
    "Never present simulated prices as live market data - label demo data"
  ],
  "blueprint": {
    "regions": [
      {
        "region": "identity",
        "purpose": "token identity + price + actions",
        "visual_weight": "high",
        "grid_span": "full",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "primary-surface",
        "purpose": "price chart",
        "visual_weight": "high",
        "grid_span": "2/3",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "insight-band",
        "purpose": "market stats",
        "visual_weight": "medium",
        "grid_span": "1/3",
        "density": "high",
        "priority": "medium"
      },
      {
        "region": "detail-surface",
        "purpose": "holders + transactions",
        "visual_weight": "medium",
        "grid_span": "full",
        "density": "high",
        "priority": "medium"
      }
    ]
  }
}
```
