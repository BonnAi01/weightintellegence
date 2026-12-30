# Recipe: Trading dashboard

**Pattern**: `trading-terminal` · **Archetype**: dashboard · **Density**: compact · **Intensity**: 3/12 · **Context**: default-saas · **Domain**: trading

A terminal-grade trading surface: chart, order book, ticket and positions at once. Density is the feature; every pixel carries market information and nothing decorative survives.

## Goals

- Read market structure quickly
- Place and manage orders
- Monitor positions and PnL
- Adjust leverage and margin

## Primary questions

1. What is the market doing?
2. Where is liquidity (book)?
3. What is my exposure and liquidation risk?
4. What is my next order?

## Anatomy

1. Market header — pair, price, change, interval and indicator controls.
2. Chart — candlesticks with crosshair tooltip and interval switching.
3. Order book — bids/asks with spread and depth; updates in place.
4. Order ticket — side toggle, order form, leverage slider, size/price/total.
5. Positions — table with size, entry, PnL and close action.
6. Feedback — partial/stale market data labeled; order confirmations explicit.

## Build plan

```json
{
  "recipe": "trading-dashboard",
  "pattern": "trading-terminal",
  "domain": "trading",
  "archetype": "dashboard",
  "density": "compact",
  "intensity_budget": 3,
  "data_models": [
    {
      "name": "Market",
      "fields": [
        "pair",
        "price",
        "change_24h",
        "volume_24h",
        "interval"
      ]
    },
    {
      "name": "Order",
      "fields": [
        "side",
        "type",
        "price",
        "size",
        "leverage",
        "status"
      ]
    },
    {
      "name": "Position",
      "fields": [
        "pair",
        "side",
        "size",
        "entry_price",
        "liq_price",
        "pnl"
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
      "slot": "market-header",
      "capabilities": [
        "crypto-price",
        "select",
        "status"
      ],
      "required": true
    },
    {
      "slot": "chart",
      "capabilities": [
        "price-chart",
        "chart"
      ],
      "required": true
    },
    {
      "slot": "order-book",
      "capabilities": [
        "order-book",
        "crypto-price"
      ],
      "required": true
    },
    {
      "slot": "ticket",
      "capabilities": [
        "order-form",
        "trade-action"
      ],
      "required": true,
      "notes": "One primary buy/sell action per side context"
    },
    {
      "slot": "positions",
      "capabilities": [
        "portfolio",
        "data-table",
        "sortable"
      ],
      "required": false
    },
    {
      "slot": "feedback",
      "capabilities": [
        "skeleton",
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
    "partial",
    "stale",
    "confirming"
  ],
  "responsive": {
    "1280": "chart + book + ticket; positions below chart",
    "1024": "book under chart; ticket right",
    "768": "chart + ticket; book and positions behind tabs",
    "390": "ticket-first; chart condensed; book hidden"
  },
  "qa": [
    "All prices/sizes/totals right-aligned tabular; decimal precision per pair",
    "Leverage recomputes margin and liquidation estimates immediately",
    "Book updates without layout shift; no animation on row updates",
    "Confirmation is explicit; cancelling an order never looks like a fill"
  ],
  "goals": [
    "Read market structure quickly",
    "Place and manage orders",
    "Monitor positions and PnL",
    "Adjust leverage and margin"
  ],
  "primary_questions": [
    "What is the market doing?",
    "Where is liquidity (book)?",
    "What is my exposure and liquidation risk?",
    "What is my next order?"
  ],
  "story": [
    "asset and price",
    "chart structure",
    "order book",
    "ticket",
    "positions"
  ],
  "information_hierarchy": [
    "Chart dominant",
    "Order book and ticket peer surfaces",
    "Positions secondary",
    "Toolbars quiet"
  ],
  "visual_direction": "CRYPTO_TERMINAL",
  "component_opportunities": [
    "Oxygen UI: order-book for depth",
    "Oxygen UI: order-form + trade-buttons for the ticket",
    "Oxygen UI: leverage-slider",
    "Oxygen UI: crypto-sales-candlestick-chart or price-chart",
    "Oxygen UI: position-table for exposure"
  ],
  "fallbacks": [
    "compose book from two right-aligned tables",
    "compose ticket from numeric fields + side toggle"
  ],
  "domain_safety": [
    "Domain gate: trading surfaces require explicit trading context and a dense, calm treatment",
    "No decorative motion anywhere on the terminal - latency perception is real",
    "Risk numbers (leverage, liquidation) must never be hidden or truncated"
  ],
  "blueprint": {
    "regions": [
      {
        "region": "identity",
        "purpose": "pair, price, interval, indicators",
        "visual_weight": "medium",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "primary-surface",
        "purpose": "chart",
        "visual_weight": "high",
        "grid_span": "8/4",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "context-rail",
        "purpose": "order book",
        "visual_weight": "high",
        "grid_span": "8/4 rail",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "interaction",
        "purpose": "order ticket",
        "visual_weight": "high",
        "grid_span": "4/12 rail",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "detail-surface",
        "purpose": "positions",
        "visual_weight": "medium",
        "grid_span": "full",
        "density": "high",
        "priority": "medium"
      }
    ]
  }
}
```
