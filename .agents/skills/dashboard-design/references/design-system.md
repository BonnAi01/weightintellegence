# Design System Engine

Read this before Phase 3. Goal: every visual value in the product comes from a small, coherent token set — so components are consistent by construction and can be rethemed without touching component code.

**Invariants** (never bend these, in any product type):
- Text contrast ≥ 4.5:1 (≥ 3:1 for ≥ 18px semibold); control boundaries ≥ 3:1.
- One accent hue; semantic status colors are budgeted (≤ 5 visible hues).
- Every value on-scale (type, spacing, radius, shadow, z-index, duration).
- Borders for structure; shadows only for elevation (overlays).
- Dark mode is designed, not an inversion.
- Readability in grayscale: if color were removed, hierarchy still holds.

Everything else (accent choice, density, radius, type scale within reason, motion amount) is **adaptive** per product.

## Semantic token inventory

Define exactly these roles; components may only reference roles, never raw palette values.

```
Surfaces   --background --surface --surface-elevated --surface-hover --surface-active --surface-selected
Borders    --border --border-strong --border-subtle
Text       --text-primary --text-secondary --text-muted --text-disabled --text-on-accent
Accent     --accent --accent-hover --accent-active --accent-text --accent-subtle
Status     --success --success-subtle --success-text ; same trio for warning/danger/info
Charts     --chart-1 .. --chart-6
Focus      --focus-ring
Motion     --duration-fast --duration-base --duration-slow ; --ease-out --ease-in
Depth      --shadow-sm --shadow-md --shadow-lg ; --z-sticky --z-sidebar --z-dropdown --z-drawer --z-modal --z-toast
```

If a component needs a color decision that has no token, that is a signal to add a semantic role — not to hardcode a value.

**Fill accent vs text accent.** The fill accent is tuned for white-on-accent buttons; it usually *fails* 4.5:1 as small text/links. Keep a separate `--accent-text` (the fill accent lightened/darkened until it passes) for links, active text, and inline accent copy, and audit both.

## Dark theme (starting palette — adapt hue, keep structure)

| Token | Value | Use |
|---|---|---|
| `--background` | `#0B0B0C` | App canvas |
| `--surface` | `#111113` | Sidebar, cards, table background |
| `--surface-elevated` | `#17171A` | Dropdowns, popovers, dialogs, hovered cards |
| `--surface-hover` | `#1C1C1F` | Row/nav/button hover |
| `--surface-active` | `#222226` | Pressed, selected nav, active row |
| `--border` | `#26262B` | Structural borders |
| `--border-subtle` | `#1B1B1F` | Row dividers, hairline separators |
| `--text-primary` | `#ECECEF` | Titles, values, primary content |
| `--text-secondary` | `#A3A3AC` | Descriptions, secondary columns |
| `--text-muted` | `#82828C` | Metadata, labels, placeholders |
| `--text-disabled` | `#4A4A52` | Disabled text (exempt from 4.5:1 but keep ≥2.5:1) |
| `--accent` | `#5E6AD2` | Primary button fills, selection — pair with white text |
| `--accent-text` | `#7D87DF` | Accent as text/links (passes 4.5:1 on dark surfaces) |
| `--success` | `#4CC38A` | Positive metrics, "Won", "Active" |
| `--warning` | `#D4A72C` | At-risk, pending, near-limit |
| `--danger` | `#E5484D` | Errors, destructive, "Lost", "Failed" |
| `--info` | `#4C8DFF` | Neutral notices, informational chips |

Dark-mode rules:
- Never `#000` background or `#FFF` text. Soft black + off-white reduce halation and read as premium.
- Separate surfaces by **border + small lightness step** (≈ 4–6% luminance), not by shadows (shadows barely register on dark).
- White-on-accent must pass 4.5:1 (`#FFF` on `#5E6AD2` ≈ 4.7:1). If you change the accent, re-check both white-on-accent and `--accent-text`-on-surface — they fail in opposite directions as the hue lightens.
- Status colors are used at two intensities: solid (text/icons/dots) and subtle (`color-mix(in srgb, var(--success) 14%, transparent)` badge backgrounds).

## Light theme

| Token | Value |
|---|---|
| `--background` | `#FAFAFA` |
| `--surface` | `#FFFFFF` |
| `--surface-hover` | `#F4F4F5` |
| `--surface-active` | `#EEEEF0` |
| `--border` | `#E4E4E7` |
| `--border-subtle` | `#F0F0F2` |
| `--text-primary` | `#18181B` |
| `--text-secondary` | `#52525B` |
| `--text-muted` | `#71717A` |
| `--accent` | `#5458C7` (darken fills ~8% vs dark mode; still passes white-on-accent) |
| `--accent-text` | `#5458C7` (already ≥ 4.5:1 on white) |
| `--success` `--warning` `--danger` `--info` | `#17803D` `#B45309` `#DC2626` `#2563EB` |

Light-mode rules:
- Don't outline everything in gray; use surface shifts (`#FAFAFA` canvas vs `#FFF` cards) + borders only where structure needs them.
- Shadows are soft and short; a card with `0 1px 2px rgba(0,0,0,.05)` + 1px border beats a floating card with a huge blur.
- Muted text must still hit 4.5:1 when it carries information (owner names, timestamps in tables). If it fails, use `--text-secondary` or darken muted — light muted grays are the most common contrast bug.

## Accent selection (adapt per product)

Pick exactly one hue; derive states from it:

| Product type | Suggested accent | Why |
|---|---|---|
| Productivity / CRM / general SaaS | Indigo `#5E6AD2` | Neutral, calm, Linear-like |
| Developer tools / infra | Blue `#4C8DFF` | Technical, familiar |
| Finance / analytics | Teal `#2A9D8F` or blue | Serious, trustworthy |
| Health / wellness | Green `#3FA46A` | Calm, positive |
| AI / creative tools | Violet `#8B5CF6` or warm amber | Expressive but controlled |
| Enterprise / legacy-adjacent | Blue `#2563EB` | Safe, conventional |

Accent states: `--accent-hover` (lighten 6–8% dark / darken 6–8% light), `--accent-active` (a further step), `--accent-text` (verified ≥ 4.5:1 against surface/background), `--accent-subtle` = 12–16% alpha of accent for selected rows/banners, `--text-on-accent` = white (verify 4.5:1 on the accent).

## Status badge recipes

```
background: color-mix(in srgb, var(--success) 14%, transparent);
color: var(--success);          /* or a light-mode darkened variant */
border: 1px solid color-mix(in srgb, var(--success) 28%, transparent);  /* optional */
```

Status → token mapping (be consistent product-wide): Active/Won/Complete/Paid = success · Pending/At risk/Due soon = warning · Failed/Overdue/Lost/Churn = danger · New/Info/In review = info · Draft/Archived/Paused = neutral (`surface-active` bg, `text-secondary` text). Neutral is the default for everything that isn't truly a status.

## Chart palette

6 hues, spaced in hue, equal-ish lightness, legible on both surfaces:

```
--chart-1: var(--accent)
--chart-2: #4CC38A   (green)
--chart-3: #D4A72C   (amber)
--chart-4: #E5484D   (red)
--chart-5: #7C6FE0   (violet)
--chart-6: #4C8DFF   (blue)
```

Order matters: series 1 = accent; sequential data uses one hue at varying opacity, categorical uses the list in order. Never generate random colors; for >6 categories, group the tail into "Other".

## Typography

Font stacks (use what the project has; else):
```
--font-sans: Inter, "Geist", "IBM Plex Sans", -apple-system, "Segoe UI", system-ui, sans-serif;
--font-mono: "Geist Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
```
Load Inter/Geist only at needed weights (400/500/600); system fallback is fine for internal tools.

Scale and roles (dense default; a "comfortable" product can shift base to 14/21 and title to 22):

| Role | Size/LH | Weight | Tracking | Notes |
|---|---|---|---|---|
| Page title | 20/28 | 600 | -0.01em | one per page |
| Section title | 15/22 | 600 | — | settings groups, card sections |
| Card title | 13/18 | 500 | — | or 13/18/600 for KPI labels |
| KPI value | 26/32 | 600 | -0.01em | tabular numerals |
| Body / table cell | 13/20 | 400 | — | primary content |
| Secondary | 12.5/18 | 400 | — | descriptions, secondary cells |
| Metadata | 11.5/16 | 500 | — | timestamps, owner captions |
| Overline | 11/16 | 500 | +0.04em, uppercase | ≤1 per page; nav group labels |

Rules: ≤6 distinct size/weight combos per page; numerals get `font-variant-numeric: tabular-nums`; tracking stays 0 except titles (-0.01em) and overlines (+0.04em); line-height shrinks as size grows (16/20/28 for 11/13/20); truncate long values with ellipsis + `title` tooltip — never wrap table cells to 3 lines; use `text-wrap: balance` on titles and `pretty` on descriptions where supported.

## Spacing

Scale: `2 4 6 8 10 12 16 20 24 32 40 48 64`

Application map (memorize; this is what keeps alignment invisible-consistent):

| Context | Value |
|---|---|
| Icon-to-label gap | 6–8 |
| Inside badges/chips | 8–10 horizontal, 4–6 vertical |
| Button horizontal padding | 10 (sm) / 12 (md) / 14 (lg) |
| Input padding | 10 horizontal |
| Card padding | 16 (compact 12, comfortable 20–24) |
| Gap between cards | 12–16 |
| Field-to-field (forms) | 16 |
| Settings group gap | 24–32 |
| Page header → toolbar | 16–24 |
| Toolbar → content | 12–16 |
| Section gap (page) | 24–32 |
| Page padding | 24 (lg), 32 (xl), 16 (mobile) |

Density is a deliberate tier — set it once per product:

| Tier | Row height | Control height | Card pad | Use |
|---|---|---|---|---|
| Compact | 40 | 28–30 | 12–16 | Finance, ops, power tools |
| Default | 44 | 32 | 16 | Most SaaS |
| Comfortable | 52 | 36 | 20–24 | Settings, onboarding, consumer |

## Radius

`--radius-control: 6px` (buttons, inputs, selects) · `--radius-card: 10px` (cards, table containers) · `--radius-overlay: 14px` (dialogs, drawers, popovers) · `--radius-badge: 6px` (pill `999px` only for status dots/tiny counters) · avatars `999px`.

Rule: one value per class, applied everywhere. When in doubt, go smaller — enterprise UI reads professional at restrained radii. Never >16px on containers.

## Borders & shadows

- Border width is always `1px`; rely on luminance delta, not weight.
- `--shadow-sm: 0 1px 2px rgba(0,0,0,.05)` (light) — select menus, subtle elevation.
- `--shadow-md: 0 4px 12px rgba(0,0,0,.08)` (light) — dropdowns, popovers.
- `--shadow-lg: 0 12px 32px rgba(0,0,0,.12)` (light) — dialogs, drawers.
- Dark: `--shadow-md: 0 4px 16px rgba(0,0,0,.4)`, `--shadow-lg: 0 12px 32px rgba(0,0,0,.55)` + always pair with `--border`.
- Static surfaces never get shadows. Hovering a card may shift border color (`--border-strong`) or background (2–3%), not add glow.

## Motion

```
--duration-fast: 120ms;   /* hover, press, tooltip */
--duration-base: 160ms;   /* dropdown, tabs, popover */
--duration-slow: 220ms;   /* modal, drawer, page transitions */
--ease-out: cubic-bezier(0.16, 1, 0.3, 1);   /* entrances */
--ease-in: cubic-bezier(0.4, 0, 1, 1);       /* exits (shorter duration) */
```
Animate `transform` + `opacity` only. No bounce/spring on enterprise UI. Under `prefers-reduced-motion: reduce`, keep opacity transitions ≤ 80ms and remove transforms.

## Z-index scale

`--z-sticky: 10` · `--z-sidebar: 20` · `--z-dropdown: 30` · `--z-drawer: 40` · `--z-modal: 50` · `--z-toast: 60`. No ad-hoc values.

## Adaptation matrix (preserve invariants, vary delivery)

| Product type | Density | Radius | Type base | Motion | Accent energy |
|---|---|---|---|---|---|
| Financial / ops | Compact | 6 | 13 | Minimal | Low (blue/teal) |
| Dev tool / infra | Compact | 6–8 | 13 | Crisp | Medium |
| CRM / sales | Default | 8–10 | 13.5 | Subtle | Medium |
| Healthcare | Default–comfortable | 8 | 14 | Minimal | Low, high contrast |
| AI / creative app | Default | 10–12 | 14 | More expressive | Higher, still one hue |
| Internal admin | Compact–default | 6–8 | 13 | Minimal | Low |

## Tailwind / CSS integration

- Plain CSS: paste `assets/design-tokens.css` into your global stylesheet, keep components referencing `var(--token)`.
- Tailwind v4: map tokens in `@theme` (`--color-surface: var(--surface);` etc.) so utilities like `bg-surface`/`text-muted` exist; forbid raw palette classes (`bg-zinc-800`) in app components.
- Tailwind v3: extend `theme.colors` from CSS vars. shadcn/ui: define tokens in `:root`/`.dark` HSL triplets and keep shadcn role names (`--card`, `--popover`, `--primary`) mapped to this system rather than fighting it.
- MUI/Chakra/Ant: override theme tokens from the same source of truth; don't mix two systems' spacing/radii.

## Iconography

One family (prefer what's installed: Lucide, Heroicons, Tabler, Phosphor). Sizes: 14px inline with 12–13px text, 16px default in buttons/nav, 18–20px in page-level affordances, 24px only for empty-state illustrations. Stroke width consistent (1.5–2). Icons support labels; they never replace a label for destructive or uncommon actions. No decorative icon fills — outline style wins in data UIs.
