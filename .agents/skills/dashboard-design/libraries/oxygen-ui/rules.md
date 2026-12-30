# Oxygen UI — Usage Rules

Role: **web3 / Solana product layer**. Oxygen UI is a shadcn-compatible registry of Solana-oriented product components: wallet and account identity, token/NFT displays, swap and trading execution, portfolio analytics, transaction status and activity, and animated numeric primitives. It is a **domain layer**, not a foundation and not general-purpose decoration.

```
project components → foundation (shadcn/Radix) → domain layer (Oxygen UI) → specialized enhancement (Rare UI) → optional motion (beUI/Aceternity/React Bits)
```

## Domain gate (hard rule)

Select Oxygen UI domain components **only when the product is actually in the domain**:

**Eligible**: Solana · crypto · web3 · wallet · trading · token platform · NFT platform · blockchain explorer · portfolio tracker · DeFi · staking · swaps · crypto checkout/subscription.

**Not eligible** (unless a generic-tier item is a deliberate, adapted choice): CRM · healthcare · HR · generic admin · project management · ordinary analytics · support desk · e-commerce without token semantics.

The selector implements this mechanically: items tagged `tier:web3` / `tier:trading` are penalized outside a web3-family product; `tier:financial` items need a financial/markets/crypto context; `tier:generic` items pass the gate. Detection uses `engine/capability-map.json` → `domain_lexicon`, the project inventory (`@solana/web3.js`, wallet-adapter, wagmi/viem, etc.) and the request text.

## Tiers (from the catalog's tags — not all items are equal)

| Tier | Tag | Meaning | Examples |
|---|---|---|---|
| 1 | `tier:generic` | Reusable primitives; may travel to non-web3 products if the visual language is adapted | Stat Card, Trend Badge, Progress Ring, Digit Swap, Toggle Pill, Timeline, Activity Feed |
| 2 | `tier:financial` | Financial/data-specialized; use when domain semantics match (fintech, markets, portfolios) | Price Chart, Gauge, Pool/Position tables, Segmented Progress, financial metrics grid |
| 3 | `tier:web3` | Web3-specific; only in wallet/token/chain products | Wallet Card, Identity Card, Address Display, Token Card, NFT Card, Txn Table, Wallet Sheet |
| 4 | `tier:trading` | Trading-specific; requires explicit trading context | Order Book, Swap Box, Order Form, Leverage Slider, Trade Buttons, Route Summary |

## Project-first (hard)

If the project already has `WalletCard`, `TransactionTable`, `PriceChart`, `StatCard`, `ActivityFeed`, `AnimatedNumber`, a token picker or a swap form — **reuse it and extend its variants**. Priority order:

```
PROJECT → INSTALLED SYSTEM → FOUNDATION → DOMAIN LIBRARY (Oxygen) → SPECIALIZED ENHANCEMENT (Rare UI) → CUSTOM BUILD
```

A working project wallet card is not replaced because Oxygen's looks nicer. Oxygen's job is to fill domain gaps, not to overwrite product identity.

## When Oxygen UI wins

- Wallet/account identity surfaces in a real wallet or dApp (wallet card, identity card, address display, wallet switcher, connect/auth card).
- Token/asset presentation (token cards, icon groups, NFT cards, token command palette, token input).
- Swap and trading execution where the product's core job is exchanging assets (swap box, order book/form, leverage, trade buttons, route summary).
- Portfolio and DeFi analytics (price chart, candlestick, TVL chart, allocation, pool/position cards and tables, gauge).
- Transaction lifecycle UI (status, table, toast, pipeline/step tracker, signature status, activity feed, receipt-style confirmation).
- Crypto checkout/subscription flows.

## When Oxygen UI loses

- Any non-web3 product (see domain gate).
- When project components already cover the need (project-first).
- When the content is generic (a plain metrics row, a generic table, a generic settings form) — shadcn/project primitives win; Oxygen's generic-tier items are only worth it if their specific motion/visual behavior adds value.
- Decorative use of token/NFT/price imagery in unrelated products (domain theater).
- Order books, leverage or swap boxes in products whose users never trade.

## Relationship to other libraries

| Source | Role |
|---|---|
| shadcn / project primitives | foundation: navigation, tables, forms, overlays |
| **Oxygen UI** | domain layer: wallet, token, swap, portfolio, transaction semantics |
| Rare UI | specialized interaction/motion accents (counters, bells, step playback) |
| beUI | motion primitives (chat/agent/tables) |
| Aceternity / React Bits | visual enhancement / expressive animation — not for data surfaces |
| Beautiful UI | design/taste guidance |

A crypto portfolio page needs **one** domain layer (Oxygen) plus the foundation. Do not stack Oxygen + Rare UI orbs + Aceternity backgrounds + React Bits text effects on the same surface. Rare UI Animated Counter is acceptable *in addition* to Oxygen only where an animated metric materially helps, inside the motion budget.

## Example composition (good)

```
project AppShell
+ shadcn navigation / table / sheet primitives
+ Oxygen UI Wallet Card
+ Oxygen UI Balance/Token displays
+ Oxygen UI Stat Card (with a hierarchy — not four identical cards)
+ Oxygen UI Price Chart + Portfolio Allocation
+ Oxygen UI Activity Feed / Txn Table
+ Rare UI Animated Counter only if the metric animates meaningfully
```

## Retrieval (never guess)

1. Index: `https://www.oxygenui.xyz/r/registry.json` (72 `registry:ui` items + one `utils` helper). The `/components` page currently lists 58 items and **diverges** from the registry — 26 page-listed names are not yet distributable (404 at `/r/<name>.json`); trust the registry.
2. Inspect: `npx shadcn@latest view https://www.oxygenui.xyz/r/<name>.json`.
3. Install (verified by live CLI validation 2026-09-19): `npx shadcn@latest add https://www.oxygenui.xyz/r/<name>.json` — or the alternate `Subhan-code/oxygen-ui-solana/<name>`. The README path `Subhan-code/oxygen_ui/...` and the docs shorthand `oxygen/<name>` did **not** resolve in validation; treat them as unverified.
4. Per-item dependencies are declared in the registry item (motion, @number-flow/react, @visx/*, lightweight-charts, recharts, qrcode, thesvg, @squircle-js/react, radix packages, cmdk, vaul, sonner). Read them before installing; never install a second chart stack for one component.

## Adaptation (mandatory)

- Recolor glass/surface treatments to the product's tokens; glassmorphism must pass contrast audits and never replace semantic surfaces blindly.
- Match radius, border, shadow, density; trading surfaces usually need compact controls.
- Add missing states; 31 of 72 released items have no a11y signals in source and only 1 exposes keyboard handlers — add labels, focus ring, keyboard path, and reduced-motion fallback (23 items already handle reduced motion; keep it).
- Replace mock token/NFT/address data with the product's real data models; never ship placeholder symbols or addresses.
- Domain components must not reveal that they came from a registry: if library names were hidden, the page must read as one product.

## Data realism for this domain

- Addresses: base58-looking, truncated in UI with copy affordance; never reuse one address for two entities.
- Token amounts: mint decimals vary (9 for SOL, 6 for USDC/USDT); balance × price = value; allocation shares sum to ~100%.
- Transactions: signature ↔ status ↔ confirmation state ↔ fee are consistent; failed transactions carry a plausible reason (slippage exceeded, blockhash expired, insufficient funds).
- Portfolio: position values sum to portfolio value; PnL consistent with entry vs current price; APY plausible per protocol.
- Prices: no perfect curves; include noise, spread and volume; stablecoins ≈ 1.00 with tiny deviation.

## License

**NOASSERTION.** No LICENSE file, no license field in the upstream `package.json`, and an empty GitHub license response were found at verification time (2026-09-19). Verify with the maintainer before commercial redistribution; treat component source as all-rights-reserved until clarified.
