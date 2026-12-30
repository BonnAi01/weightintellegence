# Recipe: Transaction monitor

**Pattern**: `transaction-monitor` · **Archetype**: monitoring · **Density**: compact · **Intensity**: 1/8 · **Context**: dense-enterprise · **Domain**: web3

The operations view for chain activity: pending, confirming, finalized and dropped transactions with a receipt inspector. Status honesty is the entire product.

## Goals

- Watch transactions through confirmation
- Find failed or dropped transactions
- Inspect a receipt in place
- Filter by status, type or period

## Primary questions

1. What is pending right now?
2. What failed and why?
3. What did this transaction actually do?
4. Is the network healthy?

## Anatomy

1. Header — network status, pending count, auto-refresh toggle.
2. Toolbar — search by signature/address, status filter, period.
3. Table — signature, type, amount, fee, status, time; confirmation progress inline.
4. Receipt inspector — selected transaction: status lifecycle, confirmations, fee breakdown, raw signature.
5. Timeline — recent state transitions for the selected transaction.
6. Feedback — dropped/failed explanation and re-submission path.

## Build plan

```json
{
  "recipe": "transaction-monitor",
  "pattern": "transaction-monitor",
  "domain": "web3",
  "archetype": "monitoring",
  "density": "compact",
  "intensity_budget": 1,
  "data_models": [
    {
      "name": "Transaction",
      "fields": [
        "signature",
        "status",
        "timestamp",
        "amount",
        "fee",
        "sender",
        "receiver",
        "type",
        "confirmation_state",
        "slot"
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
        "status",
        "action"
      ],
      "required": true
    },
    {
      "slot": "toolbar",
      "capabilities": [
        "search",
        "filterable"
      ],
      "required": true
    },
    {
      "slot": "table",
      "capabilities": [
        "transaction-history",
        "transaction-status",
        "data-table",
        "signature-status"
      ],
      "required": true
    },
    {
      "slot": "receipt",
      "capabilities": [
        "drawer",
        "transaction-status"
      ],
      "required": false,
      "notes": "Inspector beside the table, drawer below 1024"
    },
    {
      "slot": "timeline",
      "capabilities": [
        "timeline",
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
    "no-results",
    "error",
    "confirming",
    "dropped",
    "finalized"
  ],
  "responsive": {
    "1280": "table + receipt inspector",
    "1024": "receipt as a drawer",
    "768": "priority columns (status, type, amount, time)",
    "390": "rows condensed with status first; receipt full screen"
  },
  "qa": [
    "Pending, confirming, dropped and finalized states are text + icon distinct",
    "Signatures are monospace, truncated, copyable with full value available",
    "Fees and amounts match asset precision; failures state the reason",
    "Auto-refresh preserves scroll, filters and selection"
  ],
  "goals": [
    "Watch transactions through confirmation",
    "Find failed or dropped transactions",
    "Inspect a receipt in place",
    "Filter by status, type or period"
  ],
  "primary_questions": [
    "What is pending right now?",
    "What failed and why?",
    "What did this transaction actually do?",
    "Is the network healthy?"
  ],
  "story": [
    "pending count and network status",
    "transaction list",
    "status transitions",
    "receipt detail",
    "activity timeline"
  ],
  "information_hierarchy": [
    "Transaction table dominant",
    "Network/pending summary band",
    "Receipt inspector contextual",
    "Timeline secondary"
  ],
  "visual_direction": "FINANCIAL_ANALYTICS",
  "component_opportunities": [
    "Oxygen UI: txn-table for the list, solana-transaction-status for lifecycle",
    "Oxygen UI: signature/address display for signatures",
    "Oxygen UI: timeline for transitions; network status in the header",
    "Rare UI Step Player only if a pipeline view is genuinely useful"
  ],
  "fallbacks": [
    "project table + status badges; compose receipt from description list"
  ],
  "domain_safety": [
    "Domain gate: this is a chain-activity surface; generic audit logs use the audit-log recipe",
    "Never fake finality: pending must never render as confirmed"
  ],
  "blueprint": {
    "regions": [
      {
        "region": "identity",
        "purpose": "network status + pending summary",
        "visual_weight": "medium",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "toolbar",
        "purpose": "search + status filters",
        "visual_weight": "low",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "primary-surface",
        "purpose": "transaction table",
        "visual_weight": "high",
        "grid_span": "8/4",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "context-rail",
        "purpose": "receipt inspector",
        "visual_weight": "medium",
        "grid_span": "8/4 rail",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "detail-surface",
        "purpose": "status timeline",
        "visual_weight": "low",
        "grid_span": "full",
        "density": "medium",
        "priority": "low"
      }
    ]
  }
}
```
