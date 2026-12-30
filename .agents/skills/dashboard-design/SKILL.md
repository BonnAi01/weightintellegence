---
name: dashboard-design
description: Anti-slop dashboard skill for SaaS app UI. Admin panels, analytics, CRM, data tables, app shells that read as real daily-use software. Project-first component retrieval, strict visual QA, zero placeholder data.
---

# dashboard-design: Anti-Slop Dashboard Skill

> SaaS dashboards, admin panels, analytics, CRM, data-dense app UI. Not landing pages, not marketing sections, not Dribbble concepts.
> Every rule below is **contextual**. None of it fires automatically. First read the product, then pull only what fits.

---

## 0. BRIEF INFERENCE (Read the Product Before Anything Else)

Before touching code or picking components, **infer what the product actually is**. Most LLM dashboard output is bad because the model jumps to a default layout (KPI row + chart + table) instead of reading the room.

### 0.A Read these signals first

1. **Product kind** - CRM / admin / analytics / monitoring / billing / settings / AI console / trading terminal / support desk / file manager / audit log.
2. **Primary user + job** - role doing what task, at what frequency. Daily operator vs. occasional admin picks the density.
3. **Core workflow** - the 3–5 step loop they repeat. The UI exists to serve this loop, nothing else.
4. **Entities** - 3–6 nouns + the 2–4 fields that matter for each. If you cannot name them, you cannot lay out the page.
5. **Primary actions** - verbs: create, approve, assign, export, retry, escalate. Exactly one primary action per view.
6. **Brand assets that already exist** - tokens, component library, icon set, chart stack. For existing codebases these are starting material, not optional input (see Section 11).
7. **Quiet constraints** - regulated industries, accessibility-first audiences, read-only / permission variants. These constraints OVERRIDE aesthetic preference.

### 0.B Output a Design Brief before generating

Before any code, state a short brief (max ~15 lines). Thinking artifact, not user-facing prose:

```
DESIGN BRIEF
- Product: <what it is, one sentence>
- Primary user + job: <role> doing <task> <frequency>
- Core workflow: <the 3-5 step loop they repeat>
- Entities: <3-6 nouns + the 2-4 fields that matter for each>
- Primary actions: <verbs: create, approve, assign, export...>
- Primary metric(s): <what success looks like on screen>
- Density: compact | default | comfortable
- Mode: dark | light | both
- Accent: <one hue + why it fits>
- Project: <stack · tokens · reuse pool · registries>   <- from analysis
- Assumptions: <anything inferred because the ask was vague>
```

If the user gives only "build me a CRM dashboard," **do not block and do not ask five questions**. Infer a defensible architecture, state assumptions, build. Ask at most one clarifying question only if a wrong assumption would waste significant work.

### 0.C Anti-Default Discipline

Do not default to: KPI row + chart + table on every page, card soup (dashboard built entirely from cards), rainbow status badges, 16px radius on everything, pure-black backgrounds, centered hero whitespace inside an app, lorem ipsum / "User 1" / "Acme" mock data. These are the LLM defaults. Reach past them deliberately based on the design brief.

---

## 1. THE THREE DIALS (Core Configuration)

After the design brief, set three dials. Every density, intensity, and motion decision below is gated by these.

* **`DENSITY: compact`** - `compact` = dense work tool · `default` = standard SaaS · `comfortable` = sparse / onboarding-adjacent
* **`INTENSITY: 2`** - 0 = invisible utility · 5 = spectacle. Visual-effect budget for the page.
* **`MOTION: 1`** - 0 = static · 3 = state transitions only · 5 = rich product motion. Motion budget for the page.

**Baseline:** `compact / 2 / 1`. Dense-enterprise products live at intensity 0–2. Use these unless the design brief overrides them. Do not ask the user to edit this file - overrides happen conversationally.

### 1.A Dial Inference (brief → dial values)

| Signal | DENSITY | INTENSITY | MOTION |
|---|---|---|---|
| "dense / enterprise / ops / trading / monitoring / admin" | compact | 0-2 | 0-1 |
| "standard SaaS / CRM / support / project tool" | compact-default | 1-3 | 1-2 |
| "AI product / agent console / eval workbench" | default | 2-3 | 2-3 (state-driven only) |
| "onboarding / empty states / marketing-adjacent surface" | comfortable | 3-5 | 2-3 |
| "trust-first / regulated / accessibility-critical" | compact | 0-1 | 0-1 |

### 1.B Product Presets

| Product | DENSITY | INTENSITY | MOTION |
|---|---|---|---|
| CRM / admin / support desk | compact (rows 40px, controls 32px) | ≤2 | 1 |
| Analytics / financial / portfolio | compact | ≤2 | 1 |
| Developer / monitoring / logs | compact | 0-1 | 0-1 |
| AI console / agent product | default | ≤3 | 2-3 (streaming, thinking, tool progress only) |
| Crypto / trading terminal | compact | ≤2 | 1 (quote/transaction state only) |
| Onboarding / marketing surface | comfortable | ≤5 | 2-3 |

### 1.C How the Dials Drive Output

Use these (or user-overridden values) as global variables. Cross-references throughout this document refer to these exact variable names - never invent aliases like `VISUAL_LEVEL` or `ANIM_AMOUNT`.

* **DENSITY** picks row heights, control heights, card padding, page padding (see Section 7).
* **INTENSITY** caps decoration: at most one element at the top of the budget per viewport. Patterns carry whole-page budgets (entity-list 20 visual / 10 motion; onboarding/marketing up to 50/40); `composition_engine.py` reports `budget_usage` and names the contributors.
* **MOTION** gates animation: spend motion on state transitions (hover, focus, open/close, loading, optimistic feedback). Every motion must communicate something or it is deleted.

---

## 2. BRIEF → SYSTEM MAP

Once you have the design brief (Section 0) and dials (Section 1), pick the right foundation. Do not invent components for things that have an official package. Do not restyle a system into something unrecognisable.

### 2.A When to reach for a real system (use official packages)

| Brief reads as… | Reach for | Why |
|---|---|---|
| shadcn-based React app | shadcn/ui (`npx shadcn@latest add ...`) | You own the code, easy to customise; never ship default state |
| Accessible React primitives | `@radix-ui/themes` / Radix primitives | Primitives + polished theme, a11y done |
| Enterprise tables / grids | TanStack Table, AG Grid (if already installed) | Never install a second table engine |
| Existing chart stack | Recharts / visx / Chart.js (whatever is installed) | Style its defaults to tokens; never add a second chart lib |
| Existing icon set | Lucide / Heroicons (whatever is installed) | One icon family per product, one size per context |
| Microsoft / enterprise SaaS | `@fluentui/react-components` | Official Fluent UI, Microsoft tokens |
| Google-ish / Material product | `@material/web` + Material 3 tokens | Official, theme-able |
| IBM-style B2B analytics | `@carbon/react` | Official Carbon, mature data-density patterns |

**Honesty rule:** if the brief reads as one of the systems above, install and use the **official** package. Do not recreate its components by hand.

**One system per product.** Do not mix shadcn primitives with MUI in the same tree. Do not add a second icon / chart / table library. Two systems of anything is a correctness bug.

### 2.B When the brief is a product pattern, not a system

Product patterns live in `engine/patterns.json`. Pick the pattern first, components second: `entity-list`, `entity-detail`, `filterable-table`, `kpi-grid`, `analytics-overview`, `activity-feed`, `timeline`, `kanban`, `pipeline`, `command-interface`, `monitoring`, `agent-console`, `billing`, `settings`, `search`, `notification-center`, `file-manager`, `audit-log`, `user-management`, `logs`, `project-board`. Each defines layers, required capabilities, a composition tree, states, and budgets.

### 2.C Dependency Verification (mandatory)

Before importing ANY 3rd-party component, check `package.json` + lockfile. If the package is missing, output the install command first with a one-line why. **Never** assume a library exists. **Never** invent props, exports, or APIs - verify via registry `search` → `view` / `dry-run` (or MCP tools) first.

---

## 3. DEFAULT ARCHITECTURE & CONVENTIONS

Unless the design brief picks a real system (Section 2.A), these are the defaults:

### 3.A Detect first, extend, don't replace

Detect: framework, styling approach, component library, icons, charts, tables, state/data layer, router. Extend what exists. Never rewrite an app to a preferred stack, never introduce a second primitive system "for one component."

### 3.B Token plumbing

Define semantic CSS custom properties at `:root` + `[data-theme="light"]`; map them into the Tailwind theme / styled-system / CSS modules as the stack dictates. Components reference semantic tokens only (`surface`, `border`, `text-secondary`) - never palette values (`gray-700`) inside components. **No raw hex/rgb in component code.** Raw values are a bug (see `references/visual-qa.md` for the grep).

### 3.C File structure & APIs

* `components/ui/` primitives · `components/<domain>/` composed · route/page files thin (compose, don't implement) · `lib/format.ts` number/date/currency helpers · `mocks/` seeded data with types.
* Typed props; variants via a map (`variant="outline" size="sm"`), not boolean soup; forward refs where the stack expects it; controlled + uncontrolled support for form controls; keyboard/aria built into primitives, not per-page.
* Server cache state ≠ UI state ≠ form state. Filters/sort/pagination live in the URL - every view is shareable and back-button correct. No prop drilling > 2 levels; optimistic updates at the mutation layer.

### 3.D Formatting & copy

* `Intl.NumberFormat` for currency/compact/percent, `Intl.DateTimeFormat` or an existing date lib. Never hand-rolled formatting.
* Sentence case everywhere. Buttons are verbs ("Create deal", not "Submit"). Empty/error copy explains the situation and next step. No exclamation marks, no cute microcopy in enterprise contexts.

### 3.E Operating rules (hard)

1. **Never write JSX/HTML/CSS before the Design Brief + Plan exist.** Produce them in chat first. This is the single biggest quality lever: design decisions made under code-writing pressure become generic.
2. **Inspect before you build.** Run the project analyzer (or read `package.json`, `components.json`, token CSS and the component tree manually). Never guess the stack, tokens, or what components exist.
3. **Project-first.** If the project already has a suitable component - same capability - use it and extend its variants. Never create a second Button/Dialog/Table/Toast, and never add a library that duplicates an existing primitive system.
4. **Never invent APIs.** Verify the real item before importing any external component. Catalogs in `libraries/` are for discovery; source is retrieved fresh from the authoritative registry/docs.
5. **Respect the existing stack.** Use what exists. Never rewrite, never introduce a second icon/chart/UI library.
6. **No new dependencies without checking.** Search package.json and lockfile first; extend installed libraries.
7. **Semantic tokens only.** No raw hex/rgb in component code.
8. **Every view ships with: default, hover, focus, disabled, loading, empty, error states.** A page without an empty state is unfinished.
9. **No placeholder data.** No lorem ipsum, "User 1", "Company A", "Acme", "Test", "123". Realistic, domain-specific, internally-consistent data (see Section 10).
10. **One accent hue per product; one foundation + at most one effect layer per surface.** Status colors are semantic and budgeted (max ~5 hues visible). The UI must stay readable in grayscale.
11. **Density is a decision, not a default.** Pick compact / default / comfortable per product type before building, and hold it.
12. **Control visual intensity and motion.** Follow the budgets in Section 1 and `references/library-selection.md`. Decoration never competes with data.
13. **Accessibility is not optional.** Focus visible everywhere, keyboard operability, 4.5:1 text contrast, labeled inputs, dialog focus management.

---

## 4. DESIGN ENGINEERING DIRECTIVES (Bias Correction)

LLMs default to clichés. Override these defaults proactively.

### 4.1 Visual hierarchy algorithm

Every page must answer five questions, in order, and the UI must encode the answer:

| Level | Question | How the UI answers it |
|---|---|---|
| 1 | Where am I? | Sidebar active state (`aria-current`), breadcrumb on detail pages, page title |
| 2 | What is this page? | Title (20/28 semibold) + one-line description; tab row for sub-views |
| 3 | What matters most? | 3–5 KPIs or the primary table; highest contrast + weight on the page |
| 4 | What can I do? | Exactly one primary button per view; secondary actions quiet (outline/ghost) |
| 5 | What else? | Tabs, drawers, metadata rails, activity - visually quieter, never competing |

If everything is emphasized, nothing is. One dominant element per screen region.

### 4.2 Type scale (dense default; adjust per product, keep ratio)

| Role | Size/LH | Weight | Color |
|---|---|---|---|
| Page title | 20/28 | 600 | text-primary (tracking -0.01em) |
| Section title | 15/22 | 600 | text-primary |
| Card title | 13/18 | 500–600 | text-primary |
| Metric (KPI value) | 26/32 | 600, tabular-nums | text-primary |
| Body / table cell | 13/20 | 400 | text-primary or -secondary |
| Secondary text | 12.5/18 | 400 | text-secondary |
| Metadata / labels | 11.5/16 | 500 | text-muted |
| Overline (rare, ≤1/page) | 11/16 | 500, uppercase, +0.04em | text-muted |

Rules: max ~6 distinct size/weight combos visible per page. Hierarchy comes from weight + color + spacing together, never font size alone. `font-feature-settings: "tnum"` on all numeric UI. Never body text below 12px. Full detail: `references/design-system.md`. Copy-ready values: `assets/design-tokens.css`.

### 4.3 Spacing, radius, borders, shadows

* **Spacing scale**: `2 4 6 8 10 12 16 20 24 32 40 48 64`. Control padding 10–12px h. Card padding 16 (compact 12 / comfortable 20–24). Page padding 24–32 desktop, 16 mobile. Section gaps 24–32. Grid gaps 12–16. Off-scale values (5px, 7px, 13px, 15px, 18px) are bugs unless tied to a specific glyph/radius need.
* **Radius**: controls 6; menus/popovers 8–10; cards 10 (dense) –12; dialogs/drawers 12–14; badges 5–6 (or full pill for status dots); avatars full. Never >16 in enterprise UI. **SHAPE CONSISTENCY LOCK (mandatory):** pick one value per class and reuse it everywhere.
* **Borders**: 1px only, low-contrast. Dark: `#26262B` (subtle `#1B1B1F`). Light: `#E4E4E7` (subtle `#F0F0F2`). Tables use horizontal row dividers only - no vertical grid lines, no zebra striping.
* **Shadows**: overlays only (dropdown, popover, dialog, drawer, toast). Static cards get borders, not shadows.

### 4.4 Color calibration

* Max 1 accent hue per product. Saturation restrained. **COLOR CONSISTENCY LOCK (mandatory):** once an accent is chosen, it is used on the whole product. A rose-accented app does not get a teal badge on page 7.
* Dark mode is not inverted light. Surfaces ascending: background `#0B0B0C` → `#111113` → elevated `#17171A` → hover `#1C1C1F` → active `#222226`. Text: primary `#ECECEF`, secondary `#A3A3AC`, muted `#82828C`. Never pure black or pure white. Keep a separate `--accent-text` (fill accents usually fail 4.5:1 as small text).
* Light mode: background `#FAFAFA`, surface `#FFF`, hover `#F4F4F5`. Borders + subtle surface shifts, not giant shadows.
* **Semantic status colors** (badge = ~14% alpha bg + solid text via `color-mix`): success `#4CC38A`, warning `#D4A72C`, danger `#E5484D`, info `#4C8DFF` (dark values; light mode darken text). Max ~5 status hues on screen; never color as the only signal - pair with text or icon.

### 4.5 App shell & page architecture

Full spec: `references/layout-and-shell.md`.

```
┌────────────────────────────────────────────┐
│ Header: breadcrumb/context · search · user  │  48–56px
├──────────┬─────────────────────────────────┤
│ Sidebar  │ Page header: title+desc+actions │
│ 240–260  │ Toolbar: search·filter·sort·view│
│ (rail 64)│ Content: table / cards / charts │
│          │ (states: loading/empty/error)   │
└──────────┴─────────────────────────────────┘
```

* **Sidebar**: product identity + workspace switcher (top), 6–9 top-level nav items max in labeled groups, user menu bottom. Active: `surface-active` + `text-primary` + accent icon. Item height 28–32px, radius 6. Badges right-aligned, 10–11px. Never nest deeper than 2 levels.
* **Nav decision rule**: daily workflow → sidebar; object-specific actions → page toolbars/row menus; global actions (search, create) → header/command palette; preferences/account → user menu.
* **Toolbar order**: search (200–280px) → filter → group/sort → view switcher → density/export → primary action. Secondary controls 32px tall, icon+label only when ambiguous.
* **Content width**: tables/charts full-bleed within padding; forms/settings constrained (640–720px); detail pages 2-column main + 280–320px metadata rail, collapsing to one column ≤1024px.
* **Page archetypes**: List/Table, Detail, Settings, Analytics, Onboarding (plus recipes for AI, financial, operations, admin, pipeline). Each has a required anatomy - follow it.

### 4.6 Data tables (highest-leverage component)

Full engine: `references/data-tables.md`.

1. 5–8 visible columns max: checkbox (40px) · primary entity (min 220px, never truncate without tooltip) · 2–5 data columns · actions (last). The rest belongs in detail view or column settings.
2. Row height by density: compact 40 / default 44 / comfortable 52. Bottom border `border-subtle` only; hover `surface-hover`; selected = subtle accent tint.
3. Numbers right-aligned, tabular numerals, consistent decimals; currency via `Intl.NumberFormat`; deltas signed + colored; dates relative when <7 days old, else `Mar 12` - consistent per column.
4. Status = restrained badge (dot + text). Probability/stage = mini bar or percentage, not rainbow pills.
5. Sticky header inside the scroll container. Meaningful default sort, `aria-sort`, chevron on hover/active.
6. Bulk: tri-state header checkbox; on selection the toolbar becomes a summary bar: `3 selected · $412k total · [Assign] [Export] · Clear`.
7. Row hover reveals contextual actions; clicking the row opens detail (drawer) unless in selection mode.
8. Loading = 6–8 skeleton rows at exact row height (no layout shift). Empty = in-table empty state with CTA. Error = in-table retry. Distinguish "no data yet" from "no results for these filters" (offer Clear filters).
9. Pagination: `1–25 of 342`, page size 25/50/100, prev/next. Feeds use "Load more".
10. Keyboard: ↑/↓ move focus, Enter opens, Space toggles selection. Rows focusable; focus ring visible.
11. Column headers 11.5px/500 `text-secondary`, sentence case, sortable headers are real buttons. Explicit column min-widths - auto-layout jitter reads as amateur.

### 4.7 Charts

Full guidance: `references/data-viz.md`.

| Question | Use | Avoid |
|---|---|---|
| Trend over time | Line / area | Donuts |
| Compare categories | Horizontal bar | Pie |
| Composition over time | Stacked bar / area | 3D anything |
| Simple share (≤4 parts) | Donut with center total | Donut with 8 slices |
| Intensity by time slot | Heatmap | — |
| Conversion through stages | Funnel | — |
| Exact values | Table | Chart |

Max 4–5 series; 1.5–2px lines; area fills 8–15% alpha (no rainbow gradients); horizontal gridlines only, `border-subtle`; axis labels 11px `text-muted`; tooltip shows value + label + delta; compact number formatting; empty and loading states inside the chart card. A number is often better than a chart - if one value answers the question, render the value.

### 4.8 Interaction states

Matrix and full catalog: `references/states-and-interactions.md`.

* **Required per control**: default · hover · active/pressed · focus-visible (2px accent ring, 2px offset) · disabled · loading (button keeps width, shows spinner, prevents double submit).
* **Pages**: first-load skeleton → refreshing keeps data with a subtle progress hint (never blank a populated table) → empty (explain + primary action) → error (what happened, why, what to do + Retry) → no-results (different from empty; offer Clear filters) → permission/read-only variants where relevant.
* **Feedback**: click gives immediate press feedback (<100ms); async success = toast (4s, auto-dismiss); errors = inline next to the cause; delete always confirms with the entity named; reversible-action toasts offer Undo instead of a dialog.
* **Optimistic UI** for toggles/renames/inline edits, with rollback + error toast on failure.
* **Dialogs**: focused single actions; **drawers**: edit/detail while preserving page context; **pages**: multi-step or complex workflows. Esc closes, focus trapped and restored, background scroll locked.

### 4.9 Responsive

Breakpoints: 640 / 768 / 1024 / 1280 / 1536. Design the transitions, not just three snapshots.

| Range | Shell | Tables | Grids |
|---|---|---|---|
| ≥1280 | Sidebar expanded | Full columns | 3–4 col |
| 1024–1279 | Sidebar expanded or rail | Hide tertiary columns | 3 col |
| 768–1023 | Sidebar → rail/drawer | Priority cols + horizontal scroll or detail row | 2 col |
| <768 | Off-canvas drawer, 16px page padding | Priority columns or stacked row cards | 1 col |

Never shrink type to fit - restructure. Column priority before building: identity + status + primary metric + updated survive; the rest collapse into detail view or an expandable row. Forms: single column ≤640; dialogs become sheets on mobile; touch targets ≥40px.

---

## 5. CONTEXT-AWARE PROACTIVITY

These are tools, not defaults. Use them when the design brief calls for them. **None of these fire automatically.**

### 5.A Taste archetypes (visual character targets, not clones)

From `engine/taste.json`. Recreate the principles (density, hierarchy, restraint) - never the branding or exact styling of any reference product. Novelty budget: enterprise surfaces stay 85–95% familiar / 5–15% distinctive; the distinctive slice is typographic hierarchy, composition, or one signature interaction - never decoration on a generic layout.

| Archetype | Character | Good for |
|---|---|---|
| `PRECISION_ENTERPRISE` (default) | Dense, restrained, precise; quiet surfaces, confident type | CRM, admin, project tools, support, billing, settings |
| `FINANCIAL_ANALYTICS` | Numeric hierarchy first: one number owns the page | Analytics, financial, portfolio, reporting |
| `DEVELOPER_INFRA` | Technical, status-oriented, log-aware; mono for ids/code | Monitoring, logs, CI/CD, API dashboards |
| `MODERN_AI` | Calm dark surfaces; execution/streaming states first-class | Agent consoles, assistant products, eval workbenches |
| `CRYPTO_TERMINAL` | Terminal density; transaction-state honesty | Wallets, trading, portfolio trackers, explorers (domain-gated) |

### 5.B Pattern layer

Product patterns live in `engine/patterns.json` - each defines layers (shell/header/toolbar/content/secondary/interaction/feedback), required capabilities per layer, a composition tree, states, responsive strategy, and a whole-page budget. Intent extraction (`scripts/intent_extractor.py`) turns a request into domain/entity/actions/pattern + a decision record **before any component is chosen**.

### 5.C Retrieval pipeline (project-first, always in this order)

For **every component the project doesn't already have** (`references/library-selection.md`):

1. Translate the need into capabilities (`engine/capability-map.json`).
2. Search the project (existing components from the inventory) - **reuse wins**.
3. Search catalogs of installed libraries (`scripts/catalog_loader.py`).
4. Search configured registries / directory libraries (shadcn CLI, MCP; `scripts/component_selector.py`).
5. Compare: functional fit → compatibility → accessibility → dependency cost → intensity budget.
6. Verify the item source before writing code (no API hallucination).
7. Retrieve & install; then **adapt to the design system** (recolor to tokens, reshape radii, redensify, add missing states, prune demo content).
8. Build primitives first; compose domain components from them.

**Layering rule**: one foundation (the project's primitive system) + at most one domain layer (Oxygen UI for web3/Solana semantics, gated by product domain) + at most one effect/motion layer (beUI or Aceternity or React Bits, chosen by role) + Rare UI as a specialized interaction layer (utility items dashboard-safe, decorative items budget-gated) + one chart stack + one icon family.

**Adaptation is mandatory**: a retrieved component is raw material. A component that still looks like its demo has not been adapted.

### 5.D Special gates (read before reaching)

* **Domain gate**: domain-specific libraries only lead when the product is in that domain. Oxygen UI (`libraries/oxygen-ui/`) is boosted for Solana/crypto/wallet/trading/DeFi and penalized elsewhere; detection is automatic from the request, the inventory, and `engine/capability-map.json` → `domain_lexicon`.
* **Rare UI gate** (`libraries/rare-ui/`): never a default. Only for a real interaction need - animated KPI counters, unread notification state, task checklists, workflow playback, AI generation loading/states, inline delete confirmation. Check the project first (an existing counter/bell/stepper wins). Decorative items (orbs, gravity letters, gooey nav) need a deliberate reason.
* **Live providers**: route by SCOPE before searching anything (`engine/provider-routing.json`, `scripts/provider_router.py`). Primitives stay with the project/foundation; component needs go to static catalogs then the 21st marketplace; **section- and screen-level needs consult the curated composition provider (Watermelon)** for structure and hierarchy, not wholesale installation. Order stays PROJECT → TEAM REGISTRY → INSTALLED/CURATED → STATIC CATALOG → live providers (scope-routed) → CUSTOM. Providers are optional: with no network the skill falls back to project, static catalogs, and local build. Details: `providers/README.md`, `providers/21st-dev/rules.md`, `providers/watermelon/rules.md`.

### 5.E Tiny prompt → full product

A minimal request is expanded by `scripts/prompt_expander.py` and shaped by `scripts/blueprint_engine.py` before components are chosen. Structures come from `engine/blueprint.json` (table-dominant, chart-context-breakdown, split-pane, monitoring-grid, portfolio-allocation, command-center, pipeline, activity-centric, detail-work-surface, metric-supporting-rail) - **never a default KPI row**. `references/design-intelligence.md` carries the full protocol (autonomy by confidence, stories, card necessity, typography/spacing precision, chart intelligence, novelty budget, removal pass).

---

## 6. PERFORMANCE & ACCESSIBILITY GUARDRAILS

### 6.A Performance

* Virtualize >200 rows if a virtualizer is available; lazy-load chart libs/drawers; memoize chart configs; avoid layout thrash; skeletons sized to final layout to prevent CLS.
* Animate ONLY `transform` and `opacity`. Never animate `top`, `left`, `width`, `height`.
* Be aware of bundle size. Chart libs are large. Lazy-load anything that's not above-the-fold.

### 6.B Accessibility (hard requirements)

1. Semantic elements: `nav`, `main`, `table/thead/th[scope]`, `button` (not clickable divs), `dialog`, real labels.
2. Every input has a visible label (placeholder is not a label) or `aria-label` when the design truly can't show one; errors linked via `aria-describedby` + `aria-invalid`.
3. Visible `:focus-visible` ring on every interactive element; never remove outlines without replacement.
4. Text contrast ≥4.5:1 (≥3:1 for ≥18px semibold); UI boundaries of controls ≥3:1; badges/status must pass too.
5. Full keyboard operability; Esc closes overlays; dialogs trap focus and restore it to the trigger; menus/comboboxes use arrow keys.
6. `aria-current="page"` on active nav; `aria-sort` on sorted headers; `aria-expanded` on disclosures; `aria-live="polite"` for toasts and async result counts; `aria-busy` on loading regions.
7. Never color-only meaning (add icon/text); respect `prefers-reduced-motion`; hit targets ≥40px effective; layout survives 200% zoom (use relative units).
8. Run `scripts/contrast_audit.py` on your token file; fix failures rather than arguing.

### 6.C Reduced motion (mandatory)

Any motion above `MOTION > 1` MUST honor `prefers-reduced-motion`. Infinite loops, parallax, and ambient animation inside a dense product MUST collapse to static. Motion budget rule: spend motion on state transitions. Never on: parallax, infinite ambient animation, particles, large animated backgrounds inside the product.

---

## 7. DIAL DEFINITIONS (Technical Reference)

### DENSITY (compact / default / comfortable)

* **compact (dense work tool):** rows 40px, controls 32px, card padding 12, page padding 24. Tables breathe in plain layout. Numbers `tnum`, right-aligned.
* **default (standard SaaS):** rows 44px, controls 36px, card padding 16, page padding 24–32.
* **comfortable (sparse):** rows 52px, controls 40px+, card padding 20–24, section gaps 32+. Only for onboarding-adjacent or low-frequency admin surfaces.
* **MOBILE OVERRIDE:** dense multi-column layouts above `md:` MUST collapse to single-column with 16px page padding on viewports `< 768px`. Priority columns or stacked row cards for tables.

### INTENSITY (Level 0–5)

* **0–2 (dense enterprise):** invisible utility. Borders for separation, one accent, no decoration competing with data. This is where most dashboards live.
* **3 (AI product):** state-driven motion accents allowed (streaming, thinking, tool progress). Still no ambient decoration.
* **3–5 (onboarding/marketing surfaces only):** persuasive treatments permitted. At most one element at the top of the budget per viewport.

### MOTION (Level 0–5)

* **0–1 (static):** hover/press/focus states only. `prefers-reduced-motion` is the default posture anyway.
* **2–3 (state transitions):** 100–120ms hover/press; 150–180ms dropdown/tooltip/tab; 200–240ms modal/drawer; cap at 300ms. Enter `cubic-bezier(0.16,1,0.3,1)`; exit faster, ease-in.
* **4–5 (rich product motion):** only when every animation communicates hierarchy, feedback, or state transition. Each one needs a reason stated in one sentence. No reason, no animation.

---

## 8. DARK MODE PROTOCOL

Dual-mode awareness by default. Never assume light-only unless the brief says so.

### 8.A Token strategy (pick one, stick to it)

* **CSS variables** (default for design-system-driven apps): semantic tokens (`--surface`, `--text-primary`, `--accent`) swapped under `[data-theme="dark"]` or `@media (prefers-color-scheme: dark)`.
* **Tailwind `dark:` variant** (utility-first projects): every color utility paired with its dark variant.

### 8.B Rules

* **Contrast** - WCAG AA minimum for body text; UI boundaries of controls ≥3:1.
* **Hierarchy parity** - hierarchy that works in light must work in dark.
* **Brand fidelity** - the accent stays recognisable. Don't desaturate the brand into dark mode.
* **No pure `#000000`, no pure `#ffffff`** - use off-black surfaces and off-white text. Pure values kill depth.
* Overlays in dark mode pair a border + slightly lighter surface with the shadow (shadows alone are barely visible on dark).

### 8.C Test in both modes before finishing

Render the app in both modes during development. Do not ship a theme you've only seen in one mode.

---

## 9. AI TELLS (Forbidden Patterns)

Avoid these signatures. Each ships "AI built this" on sight.

* **NO KPI-row-by-reflex.** 4-card KPI row + chart + table is the LLM default page. Choose a structure from `engine/blueprint.json`; the KPI band appears only when 3–5 comparable metrics drive one decision (`KPI_ROW_DEFAULT`).
* **NO card soup.** Dashboard built entirely from cards. Run the card-necessity test: dividers, inline metrics, and tables on the surface first (`CARD_SOUP`).
* **NO rainbow badges.** ≤5 semantic hues; neutral default. Never color as the only signal.
* **NO 16–24px radius on everything.** Controls 6 / cards 10–12 / overlays 12–14. One radius system per class.
* **NO pure black bg + pure white text.** `#0B0B0C` surfaces; `#ECECEF` text.
* **NO shadow on every card.** Borders for static surfaces; shadows for overlays only.
* **NO two primary buttons on one view.** One primary; rest outline/ghost.
* **NO giant hero whitespace in an app.** Data first; dense by default.
* **NO card-in-card-in-card.** Flatten; use dividers and section titles.
* **NO 15-item sidebar nav.** ≤9 items in groups; the rest move to pages/menus.
* **NO centered numbers with proportional digits.** Right-align + `tnum`.
* **NO full-page spinner to refresh a table.** Skeletons / inline progress, keep layout.
* **NO lorem ipsum / User 1 / Acme.** Domain-realistic seeded data (see Section 10).
* **NO icon-only labels for uncommon actions.** Icon + label, or tooltip + `aria-label`.
* **NO confirmation-free destructive actions.** Confirm with the entity named; Undo for reversible.
* **NO mixed icon sets.** One icon family, one size per context.
* **NO new component for every variant.** Extend the primitive's variant map.
* **NO off-scale spacing/type values.** Snap to the scale; document rare exceptions.
* **NO second primitive system "for one component".** Project-first; extend what exists.
* **NO effect-heavy landing treatment inside the app.** Intensity budget; effects belong on persuasion surfaces.
* **NO external component pasted with demo styling.** Adapt to tokens, density, and states before shipping.
* **NO importing a component without viewing its real API.** Verify via registry view/dry-run or MCP first.
* **NO Rare UI orbs/gravity letters sprinkled across a dashboard.** One decorative accent max; utility items only in dense surfaces (`RARE_UI_DECORATION_SPAM`).
* **NO swapping a project sidebar/counter/stepper to get animation.** Project-first; animation is not a reason to replace a component (`RARE_UI_COMPONENT_DUPLICATION`).
* **NO Rare UI decorative motion stacked on an existing effect library.** One effect layer (`RARE_UI_LIBRARY_MIXING`).
* **NO domain components in the wrong product.** Wallet UI in a CRM. Domain gate; use project/foundation components (`domain-gate`).
* **NO marketplace collage.** Many marketplace components with visible foreign styles. Reduce externals, normalize, keep only distinctive additions (`TWENTYFIRST_COMPONENT_COLLAGE`).
* **NO marketplace primitive replacing the project's primitive.** External primitives only for real functional gaps (`TWENTYFIRST_PRIMITIVE_REPLACEMENT`).
* **NO copying a reference composition literally.** Extract grammar (regions, hierarchy, rhythm); rebuild with project components (`WATERMELON_REFERENCE_CLONE`).
* **NO installing a template over a mature app.** Templates stay architecture references; references are never component candidates (`WATERMELON_TEMPLATE_OVERWRITE`, `WATERMELON_REFERENCE_AS_COMPONENT`).
* **NO fake-precise numbers.** `92%`, `4.1×`, `$48k` either come from real data, are labeled mock, or are banned. Don't fake precision the product doesn't claim.
* **NO mixed copy registers.** Technical mono, editorial prose, and marketing punch don't mix unless the brand voice explicitly calls for it.

Full table with fixes: `references/visual-qa.md`.

---

## 10. REALISTIC DATA RULES

Details, datasets, formatting helpers: `references/examples.md`. Domain models per app type: `references/composition.md` + each recipe's `data_models`. Generate with `python3 scripts/seed_data.py <crm|analytics|ai|financial|operations> --out mocks/data.json`.

* Names: plausible people (diverse), real-sounding companies that fit the domain. Never Acme/Foo/Test/User 1.
* Correlate fields so the data tells a story: stage ↔ probability ↔ activity ↔ amount ↔ owner all consistent (e.g. Negotiation ≈ 80%, recent activity, large ACV).
* Dates: recent past, believable distribution (some today, some this week, a tail of older); relative-time formatting must reflect it.
* Status mix: not all green - include pending/at-risk/lost/churned where the domain has them.
* Numeric realism: ARR ≈ seats × plausible price; usage metrics with plausible trends and noise. No perfect exponential curves in charts.
* Volume: 8–12 rows minimum in tables so density patterns (alignment, truncation, badges) are actually visible.

---

## 11. EXISTING-PROJECT / REDESIGN PROTOCOL

Mode detection first: **Greenfield / Preserve / Overhaul**. Full method: `references/project-analysis.md`.

1. **Audit before touching.** Run `python3 scripts/project_analyzer.py . --out .ui-inventory.json` (inventory: stack, tokens, components, registries). Read `package.json`, `components.json`, token CSS, and the component tree manually if the script can't run.
2. **Reuse wins.** Search project components first (name hints + capabilities inferred from imports - a component importing `@tanstack/react-table` is a data-table candidate regardless of its name). Extend variants; never create parallels.
3. **Modernisation levers, in priority order:** tokens → density/consistency → hierarchy → states (loading/empty/error) → responsive → motion restraint. What never changes silently: URL structure, nav labels, form field names, brand wordmark, legal copy.
4. **Reviewing a build for genericness:** `scripts/blueprint_engine.py --cards cards.json` + `engine/anti-generic.json` + genericness-recovery in `references/screenshot-critic.md`.

---

## 12. THE COMPOSITION CONTRACT

Order is **intent → pattern → page archetype → composition → components**. Resolve the pattern's layers first (`python3 scripts/composition_engine.py --intent "<request>" --project .` prints resolved components per layer, the composition tree, budget usage, and mixing audit).

* When assembling a page, resolve its recipe (`references/composition.md` + `recipes/*.md`, 22 domain recipes) and respect the layering rule (one foundation, ≤1 effect layer).
* For **every page/route** note its purpose and archetype (list / detail / settings / analytics / onboarding - see `references/layout-and-shell.md`), its hierarchy (dominant → secondary → tertiary → contextual), and its responsive plan (which columns survive, what collapses, what becomes a drawer/sheet).
* Starting tokens from scratch: copy `assets/design-tokens.css`, adapt per `references/design-system.md`.

---

## 13. OUT OF SCOPE

This skill is NOT for:

* Landing pages, marketing sites, portfolios, blogs - use a frontend-taste skill for those.
* One-off marketing sections or hero treatments inside an app (intensity budget forbids it).
* Native mobile apps, realtime-collab canvases, code editors - patterns here don't cover them.
* Backend-only work, scripts, docs - take nothing. Running the whole machine on a button is scope creep.

For a small standalone component, take only what applies (tokens, type scale, interaction states). For a script, take nothing.

---

## 14. FINAL PRE-FLIGHT CHECK

Hard checklist. Every box must honestly pass before shipping.

* [ ] Design Brief existed before code; assumptions stated; the project was actually inspected.
* [ ] Existing components were searched and reused; no duplicated primitives; one foundation + ≤1 effect layer.
* [ ] Every external component's real API was verified (view/dry-run/MCP) - zero invented props or imports.
* [ ] All colors/spacing/radii/shadows from tokens. `scripts/contrast_audit.py` passes.
* [ ] Every list/table has: loading skeleton, empty state, error state, no-results state; every control has hover/focus/disabled.
* [ ] Retrieved components are visibly adapted (tokens, density, states, reduced motion) - nothing looks like its demo.
* [ ] Intensity budget respected; motion communicates; reduced-motion verified.
* [ ] Tab through every interactive element: focus visible, overlays trap and restore focus, Esc closes.
* [ ] Rendered at 390/768/1280/1600: no horizontal page scroll (tables scroll internally), no overlap, no clipped text.
* [ ] Data realism read-aloud test passes (no placeholders, correlated values).
* [ ] Hierarchy test: at each page, find (a) where you are, (b) what matters, (c) the primary action - each within 2 seconds.
* [ ] Squint test: nothing competes with the primary content; one accent in use.
* [ ] Nothing dead: every button/link has a visible result or a clear disabled reason.
* [ ] Intent and pattern came before components; the decision record exists and tiny-prompt expansion + blueprint were used when the request was small.
* [ ] Retrieved components passed the adaptation audit (`references/visual-qa.md` §3b); screenshots captured per `references/screenshot-qa.md` or static QA explicitly stated.
* [ ] The self-review question is answered yes: *"Would this be credible as a product used every day by professionals?"*

---

## APPENDIX A — FILE ROUTING (load only what the task needs)

| When | Read / run |
|---|---|
| Always, before writing UI code | This file (Sections 0–4), then `references/design-system.md` |
| Working in an existing codebase | `references/project-analysis.md` + `python3 scripts/project_analyzer.py . --out .ui-inventory.json` |
| Starting a new page or surface | `python3 scripts/intent_extractor.py "<request>"` → expanded spec (`python3 scripts/prompt_expander.py "<request>"`) → blueprint (`python3 scripts/blueprint_engine.py --intent "<request>"`) → pattern (`engine/patterns.json`) → `python3 scripts/composition_engine.py --intent "<request>" --project .` |
| Tiny prompt, full product ("build a CRM", "build crypto portfolio") | `references/design-intelligence.md` + `scripts/prompt_expander.py` + `scripts/blueprint_engine.py` (structure from `engine/blueprint.json`; never a default KPI row) |
| Reviewing a build for genericness / cards | `scripts/blueprint_engine.py --cards cards.json` + `engine/anti-generic.json` + §"Genericness recovery" in `references/screenshot-critic.md` |
| Visual critique with screenshots | `references/screenshot-critic.md` (three-pass refinement + finding format) |
| Need realistic mock data | `python3 scripts/seed_data.py <crm\|analytics\|ai\|financial\|operations> --out mocks/data.json` |
| Choosing or retrieving third-party components | `references/library-selection.md` + `libraries/README.md` |
| Missing specialized UI capability; checking live discovery | `providers/21st-dev/rules.md` + `python3 scripts/provider_search.py --requirement "<need>" --project .` |
| Section- or screen-level design need (composition, blocks, dashboards) | `providers/watermelon/rules.md` + `python3 scripts/provider_router.py --requirement "<need>" --json` |
| Choosing which provider to query at all | `engine/provider-routing.json` + `python3 scripts/provider_router.py` (scope first: primitive/component/section/screen/application/reference) |
| Retrieving/auditing a shortlisted marketplace candidate | `python3 scripts/provider_get.py audit --candidate c.json [--source file] --project .` |
| Resolving components for a requirement | `python3 scripts/component_selector.py "<need>" --project .` |
| Assembling a page; picking a recipe | `references/composition.md` + `recipes/*.md` + `python3 scripts/composition_engine.py <recipe> --project .` |
| Building the shell, nav, page structure | `references/layout-and-shell.md` |
| Building any component | `references/components.md` |
| Building any table / data list | `references/data-tables.md` |
| Building KPI cards, charts, analytics | `references/data-viz.md` |
| Loading/empty/error states, motion, feedback | `references/states-and-interactions.md` |
| Before declaring done; reviewing existing UI | `references/visual-qa.md` (capture loop: `references/screenshot-qa.md`; findings: `engine/qa-issues.json`) |
| Measuring whether the skill helped | `eval/protocol.md` + `python3 eval/run_eval.py --baseline <dir> --enhanced <dir>` |
| Need realistic data, formatting, code patterns | `references/examples.md` |
| Starting tokens from scratch | Copy `assets/design-tokens.css`, adapt per `design-system.md` |
| Auditing contrast / stray colors | Run `python3 scripts/contrast_audit.py <path>` (`py` on Windows) |
| Adding or refreshing a library | `libraries/<slug>/rules.md`; validate with `python3 scripts/catalog_validate.py`; refresh with `python3 scripts/catalog_refresh.py --dry-run` |
