# Recipe: Solana wallet

**Pattern**: `wallet-dashboard` · **Archetype**: workspace · **Density**: compact · **Intensity**: 3/10 · **Context**: default-saas · **Domain**: web3

The wallet itself: identity, balances, tokens, receive/send, and recent activity. This surface is used dozens of times a day; clarity and trust cues (addresses, network, status) outrank visual flourish.

## Goals

- Check balances and tokens
- Receive or send funds safely
- Switch wallets or accounts
- Verify a transaction went through

## Primary questions

1. Which wallet and network am I on?
2. What do I hold and what is it worth?
3. Is this address correct before I send?
4. Did my last transaction confirm?

## Anatomy

1. Shell — wallet navigation with the active account visible at the top.
2. Wallet header — identity/address with network status; connect or switch wallet.
3. Balance band — total balance, change, and the primary actions (Send, Receive, Swap).
4. Token list — rows with icon, symbol, balance, fiat value and 24h change; search/command for long lists.
5. Receive — address display with copy and QR; the full address is always retrievable.
6. Activity — transaction history with confirmations and explorer links.
7. Feedback — disconnected wallet state, loading, empty token list, error and partial refresh.

## Build plan

```json
{
  "recipe": "solana-wallet",
  "pattern": "wallet-dashboard",
  "domain": "web3",
  "archetype": "workspace",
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
        "network",
        "status",
        "tokens"
      ]
    },
    {
      "name": "Token",
      "fields": [
        "symbol",
        "name",
        "mint",
        "decimals",
        "balance",
        "price",
        "value",
        "change_24h"
      ]
    },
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
        "confirmation_state"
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
      "slot": "wallet-header",
      "capabilities": [
        "wallet-card",
        "wallet-connect",
        "status"
      ],
      "required": true,
      "notes": "Identity + network; connect when disconnected"
    },
    {
      "slot": "balances",
      "capabilities": [
        "balance-display",
        "action"
      ],
      "required": true
    },
    {
      "slot": "tokens",
      "capabilities": [
        "token-card",
        "token-command",
        "data-table"
      ],
      "required": true
    },
    {
      "slot": "receive",
      "capabilities": [
        "address-display",
        "qr-code"
      ],
      "required": false
    },
    {
      "slot": "activity",
      "capabilities": [
        "transaction-history",
        "blockchain-activity"
      ],
      "required": true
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
    "wallet-disconnected",
    "refreshing",
    "partial"
  ],
  "responsive": {
    "1280": "identity + balances + token list + activity",
    "1024": "activity below token list",
    "768": "balances first; tokens priority columns",
    "390": "identity and balance first; actions sticky; activity condensed"
  },
  "qa": [
    "Addresses truncated consistently with copy + full value on hover",
    "Disconnected state explains how to connect and keeps the shell usable",
    "Token values = balance x price; mint decimals respected (SOL 9, USDC 6)",
    "Send/receive recheck the address format and network before confirm"
  ],
  "goals": [
    "Check balances and tokens",
    "Receive or send funds safely",
    "Switch wallets or accounts",
    "Verify a transaction went through"
  ],
  "primary_questions": [
    "Which wallet and network am I on?",
    "What do I hold and what is it worth?",
    "Is this address correct before I send?",
    "Did my last transaction confirm?"
  ],
  "story": [
    "wallet identity",
    "balance",
    "tokens",
    "actions",
    "activity"
  ],
  "information_hierarchy": [
    "Wallet identity + balance dominant",
    "Token list secondary",
    "Actions adjacent to balances",
    "Activity contextual"
  ],
  "visual_direction": "FINANCIAL_ANALYTICS",
  "component_opportunities": [
    "Oxygen UI: solana-wallet-card for the header identity",
    "Oxygen UI: wallet-sheet / crypto-wallet-drawer for account switching",
    "Oxygen UI: address-display + qr-code for receive",
    "Oxygen UI: token-input + swap only if the wallet trades in-app"
  ],
  "fallbacks": [
    "project card + avatar for identity",
    "shadcn table for tokens",
    "compose receive from a monospace address cell + copy button"
  ],
  "domain_safety": [
    "Domain gate: wallet UI only when the product manages wallets or keys",
    "Never show a QR or address for the wrong network",
    "No toy balances like 999,999 SOL; realistic amounts and a zero-balance empty state"
  ],
  "blueprint": {
    "regions": [
      {
        "region": "identity",
        "purpose": "wallet identity, network, switcher",
        "visual_weight": "high",
        "grid_span": "full",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "insight-band",
        "purpose": "total balance + change + actions",
        "visual_weight": "high",
        "grid_span": "full",
        "density": "medium",
        "priority": "high"
      },
      {
        "region": "primary-surface",
        "purpose": "token list",
        "visual_weight": "medium",
        "grid_span": "2/3",
        "density": "high",
        "priority": "high"
      },
      {
        "region": "context-rail",
        "purpose": "receive QR + account actions",
        "visual_weight": "low",
        "grid_span": "1/3",
        "density": "medium",
        "priority": "medium"
      },
      {
        "region": "detail-surface",
        "purpose": "transaction history",
        "visual_weight": "medium",
        "grid_span": "full",
        "density": "high",
        "priority": "medium"
      }
    ]
  }
}
```
