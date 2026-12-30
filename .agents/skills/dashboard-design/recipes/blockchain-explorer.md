# Recipe: Blockchain explorer

**Pattern**: `blockchain-explorer` · **Archetype**: search · **Density**: compact · **Intensity**: 1/8 · **Context**: dense-enterprise · **Domain**: web3

Search-first explorer: paste an address, signature or token and land on a structured result. Retrieval speed and identifier clarity define the experience.

## Goals

- Look up an address, transaction or token
- Browse results by tab
- Copy identifiers safely
- Move between related entities

## Primary questions

1. What did I paste, and is it valid?
2. What is this account's state?
3. What transactions belong to it?
4. Which tokens does it hold?

## Anatomy

1. Search header — omnibox with format hints, recent lookups, network selector.
2. Result summary — what was found (address/tx/token) with the key facts first.
3. Tabs — overview, transactions, tokens, NFTs.
4. Tables — activity with direction, amount, status; addresses truncated with copy.
5. Related — token/NFT cards for navigable entities.
6. Feedback — invalid input and no-results states distinct; loading skeletons per tab.

## Build plan

```json
{
  "recipe": "blockchain-explorer",
  "pattern": "blockchain-explorer",
  "domain": "web3",
  "archetype": "search",
  "density": "compact",
  "intensity_budget": 1,
  "data_models": [
    {
      "name": "LookupResult",
      "fields": [
        "kind",
        "value",
        "valid",
        "network"
      ]
    },
    {
      "name": "Account",
      "fields": [
        "address",
        "balance_sol",
        "token_count",
        "tx_count",
        "first_seen"
      ]
    },
    {
      "name": "Transaction",
      "fields": [
        "signature",
        "direction",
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
      "slot": "search",
      "capabilities": [
        "global-search",
        "token-command"
      ],
      "required": true,
      "notes": "Keyboard-first omnibox"
    },
    {
      "slot": "summary",
      "capabilities": [
        "address-display",
        "balance-display",
        "status"
      ],
      "required": true
    },
    {
      "slot": "results",
      "capabilities": [
        "transaction-history",
        "data-table"
      ],
      "required": true
    },
    {
      "slot": "related",
      "capabilities": [
        "token-card",
        "nft-card"
      ],
      "required": false
    },
    {
      "slot": "receipt",
      "capabilities": [
        "drawer",
        "signature-status"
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
    "no-results",
    "error",
    "partial",
    "stale"
  ],
  "responsive": {
    "1280": "omnibox + summary + tabbed tables + related rail",
    "1024": "related below tabs",
    "768": "tabs scroll horizontally; priority columns",
    "390": "omnibox first; results stacked; copy actions prominent"
  },
  "qa": [
    "Invalid identifiers get a no-results explanation with format hints, not an error",
    "Address/signature cells monospace + copy; full value on hover",
    "Tab state is URL-addressable so results are shareable",
    "Search is keyboard-first with a visible focus path"
  ],
  "goals": [
    "Look up an address, transaction or token",
    "Browse results by tab",
    "Copy identifiers safely",
    "Move between related entities"
  ],
  "primary_questions": [
    "What did I paste, and is it valid?",
    "What is this account's state?",
    "What transactions belong to it?",
    "Which tokens does it hold?"
  ],
  "story": [
    "search",
    "result summary",
    "tabs of activity",
    "entity detail",
    "related entities"
  ],
  "information_hierarchy": [
    "Search omnibox dominant",
    "Result summary high",
    "Tabbed tables secondary",
    "Related entities contextual"
  ],
  "visual_direction": "FINANCIAL_ANALYTICS",
  "component_opportunities": [
    "Oxygen UI: address-display, qr-code, token-card, nft-card",
    "Oxygen UI: txn-table for the transactions tab",
    "Oxygen UI: token-command for token lookup",
    "shadcn command for the omnibox"
  ],
  "fallbacks": [
    "shadcn command + project tables",
    "compose address cell from monospace text + copy button"
  ],
  "domain_safety": [
    "Domain gate: explorers assume chain data; do not reuse this recipe for generic search pages",
    "Never invent block/slot numbers; keep them monotonic and plausible"
  ],
  "blueprint": {
    "regions": [
      {
        "region": "identity",
        "purpose": "network + recent lookups",
        "visual_weight": "low",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "search",
        "purpose": "omnibox",
        "visual_weight": "high",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "insight-band",
        "purpose": "result summary",
        "visual_weight": "high",
        "grid_span": "full",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "primary-surface",
        "purpose": "tabbed result tables",
        "visual_weight": "medium",
        "grid_span": "2/3",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "context-rail",
        "purpose": "related tokens/NFTs",
        "visual_weight": "low",
        "grid_span": "1/3",
        "density": "medium",
        "priority": "low"
      }
    ]
  }
}
```
