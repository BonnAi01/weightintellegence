# Recipe: Swap interface

**Pattern**: `swap-interface` · **Archetype**: workspace · **Density**: default · **Intensity**: 2/10 · **Context**: default-saas · **Domain**: trading

A focused exchange flow: input token, output token, route, fees and confirmation. This is a transactional surface - every element either informs the trade or executes it.

## Goals

- Swap one token for another
- Understand price impact and fees before signing
- Set slippage and priority fee
- Confirm the transaction

## Primary questions

1. What will I receive, exactly?
2. What are the fees and price impact?
3. Which route executes?
4. What is the state of my transaction?

## Anatomy

1. Shell — minimal nav; the swap panel owns the viewport.
2. Swap panel — two token inputs with balance, flip control, max button; price and impact line; one primary action.
3. Route summary — path, DEX, estimated fees; expandable detail.
4. Settings — slippage and priority fee with sensible defaults and warnings for dangerous values.
5. Market context — price chart for the pair (secondary).
6. Transaction history — recent swaps with status.
7. Feedback — signature-required, confirming, dropped and finalized states with exact copy.

## Build plan

```json
{
  "recipe": "swap-interface",
  "pattern": "swap-interface",
  "domain": "trading",
  "archetype": "workspace",
  "density": "default",
  "intensity_budget": 2,
  "data_models": [
    {
      "name": "Swap",
      "fields": [
        "input_token",
        "output_token",
        "input_amount",
        "output_amount",
        "price_impact",
        "slippage",
        "route",
        "priority_fee"
      ]
    },
    {
      "name": "Quote",
      "fields": [
        "rate",
        "min_received",
        "network_fee",
        "route_path"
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
      "slot": "swap-panel",
      "capabilities": [
        "swap",
        "token-input"
      ],
      "required": true,
      "notes": "The core surface; one primary action"
    },
    {
      "slot": "route",
      "capabilities": [
        "route-summary"
      ],
      "required": true
    },
    {
      "slot": "settings",
      "capabilities": [
        "slippage",
        "priority-fee"
      ],
      "required": false,
      "notes": "If the swap box already embeds these controls, use them instead of a second component"
    },
    {
      "slot": "context",
      "capabilities": [
        "price-chart"
      ],
      "required": false
    },
    {
      "slot": "history",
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
    "signature-required",
    "confirming",
    "error",
    "empty",
    "rate-limited"
  ],
  "responsive": {
    "1280": "swap panel + settings rail + market context",
    "1024": "market context below the swap panel",
    "768": "swap panel first; settings collapsible",
    "390": "swap panel only; settings and history behind tabs"
  },
  "qa": [
    "Output amount, price impact and minimum received are exact and labeled",
    "Dangerous slippage values warn before confirm",
    "Signature-required explains what will be signed; confirming shows elapsed time",
    "Failed swaps preserve entered amounts and explain the failure reason"
  ],
  "goals": [
    "Swap one token for another",
    "Understand price impact and fees before signing",
    "Set slippage and priority fee",
    "Confirm the transaction"
  ],
  "primary_questions": [
    "What will I receive, exactly?",
    "What are the fees and price impact?",
    "Which route executes?",
    "What is the state of my transaction?"
  ],
  "story": [
    "input amount",
    "output quote",
    "route and fees",
    "signature",
    "confirmation"
  ],
  "information_hierarchy": [
    "Swap panel dominant",
    "Route/fees secondary",
    "Market context tertiary",
    "History contextual"
  ],
  "visual_direction": "CRYPTO_TERMINAL",
  "component_opportunities": [
    "Oxygen UI: crypto-swap-box / trade-box for the swap panel",
    "Oxygen UI: token-input for both sides; slippage + priority-fee selectors",
    "Oxygen UI: txn-toast for submission/confirmation",
    "Oxygen UI: price-chart for market context"
  ],
  "fallbacks": [
    "compose swap inputs from token cards + numeric fields",
    "compose route summary from a labeled list"
  ],
  "domain_safety": [
    "Domain gate: swap UIs only in trading/crypto contexts",
    "Never hide fees; never show a quote without a timestamp",
    "Do not decorate the swap panel with motion that delays execution"
  ],
  "blueprint": {
    "regions": [
      {
        "region": "identity",
        "purpose": "pair + network + settings entry",
        "visual_weight": "low",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "primary-surface",
        "purpose": "swap panel",
        "visual_weight": "high",
        "grid_span": "2/3",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "context-rail",
        "purpose": "route, slippage, priority fee",
        "visual_weight": "medium",
        "grid_span": "1/3",
        "density": "high",
        "priority": "medium"
      },
      {
        "region": "secondary-surface",
        "purpose": "market context + history",
        "visual_weight": "low",
        "grid_span": "full",
        "density": "medium",
        "priority": "low"
      },
      {
        "region": "states",
        "purpose": "signature/confirming/dropped feedback",
        "visual_weight": "medium",
        "grid_span": "inline",
        "density": "medium",
        "priority": "high"
      }
    ]
  }
}
```
