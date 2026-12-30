# Design Intelligence — Minimum Instruction, Maximum Quality

Read when the request is small ("build an analytics dashboard", "build a crypto portfolio") or when a build feels generic. This file is the operating manual for autonomous design decisions; the machine-readable halves live in `engine/` and are executed by `scripts/prompt_expander.py` and `scripts/blueprint_engine.py`.

**The principle**: the user gives intent; the skill supplies the design expertise. The user should never need to specify grid, cards, spacing, chart type, component library, hierarchy, states, table structure, typography, motion or responsive behavior.

## 1. Autonomy with confidence

For every inferred requirement assign a confidence and act accordingly (see `engine/prompt-expansion.json` → `autonomy_policy`):

| Confidence | Action |
|---|---|
| high | proceed automatically |
| medium | choose the safe professional default; note it in the decision record |
| low, non-critical | make a reversible assumption and state it |
| low, critical | ask the user — only for security/compliance, payment or chain/provider choice, data-deletion policy, brand identity with an explicit reference |

**Never ask about**: spacing, colors, sidebar width, card count, chart type, density tier, icon set, radius, animation timing. Those are the skill's job.

## 2. Prompt expansion (tiny prompt → full spec)

Run `scripts/prompt_expander.py "<request>"` before designing. It expands a minimal request into: product type, likely user, primary questions, page goals, likely components, density, visual character, state requirements, responsive strategy, budgets, story and a decision record — with per-field confidence and stated assumptions. Act on the expansion; do not interrogate the user.

Structure selection is part of this step: `scripts/blueprint_engine.py --intent "<request>"` materializes the screen blueprint and flags structural anti-patterns before a single component is chosen.

## 3. Product questions before layout

Answer internally before laying out: who uses this, what are they accomplishing, what question must the screen answer first, what requires attention, what is the primary action, what needs comparison, what needs precision, what stays contextual. These answers outrank library availability.

## 4. Information story

Every dashboard tells a story. Stories are defined per pattern/domain in `engine/stories.json`. Examples:

- analytics: what happened → how much → trend → why → detail
- monitoring: healthy? → what is broken → severity → history → action
- CRM: accounts that matter → pipeline → attention → detail → activity
- AI ops: health → volume → errors/cost/latency → selected run → trace
- crypto: balance → change → allocation → positions → activity

Rules: the first two steps are visible without scrolling on desktop; later steps may collapse into rails/tabs/drawers but never disappear; never put a detail table before the metric it explains.

## 5. Screen blueprint

Choose a structure from `engine/blueprint.json` — never default to "4 KPI cards + chart + table".

Available structures: table-dominant · metric-supporting-rail · chart-context-breakdown · split-pane · monitoring-grid · portfolio-allocation · command-center · pipeline · activity-centric · detail-work-surface.

Each region carries: `purpose`, `visual_weight`, `grid_span`, `density`, `priority`, `responsive`. Rules:

- The primary work surface owns the largest area and the highest contrast.
- At most one dominant element per screen region.
- **Asymmetric spans** (8/4, 7/5, 9/3) when they improve hierarchy; never force asymmetry.
- If two regions could merge without losing a question, merge them.
- A KPI band is justified only when 3–5 comparable metrics drive one decision and share a unit/comparison period — and one metric is visually primary.

## 6. Card necessity test

Before creating a card, ask: does this information need its own boundary (scroll, selection, action, state)? If no, do not create a card. Allowed instead: inline metrics, divided regions, section groups, tables directly on the surface, border-separated panels, stat strips, context rails. No card-in-card. Two adjacent cards with identical anatomy merge into one system.

## 7. Visual weight planning

For each major region define: importance, area, contrast, typography prominence, color prominence, density. The primary insight should dominate; secondary context supports; metadata recedes. If everything is emphasized, nothing is.

## 8. Typography precision

Handle each role explicitly: page title (20/28 600) · section heading (15/22 600) · card title (13/18 500-600) · metric (26/32 600 tabular) · secondary metric (18-20/600) · table value (13/20 tabular, right-aligned) · metadata (11.5/16 500 muted) · axis (11 muted) · caption (12 muted) · badge (11.5 500).

Rules: size + weight + line-height + color move together; never solve hierarchy with size alone; tabular numerals on all dense numerics; avoid excessive semibold/bold; muted text must still pass 4.5:1; max ~6 size/weight combos per page.

## 9. Relational spacing & optical alignment

Spacing communicates grouping (ranges, not universal constants):

| Relationship | Gap |
|---|---|
| title → subtitle | 4–8 |
| section label → value | 4–8 |
| related controls | 6–10 |
| card internal groups | 12–20 |
| card → card | 12–20 |
| section → section | 24–40 |

Optical alignment: icons with labels (optical center, not bounding box), badges baseline with text, numbers with deltas as one unit, chart titles aligned with axis rows, table header alignment matching its column, avatars baseline-aligned in rows, icon buttons optically centered. Mathematical alignment is sometimes visually wrong — allow 1–2px optical fixes.

## 10. Data density per region

Density is assigned per region, not per app: navigation high · toolbar high · metrics medium · main chart medium · table high · onboarding/empty states low. A single global density makes either navigation clumsy or tables airy.

## 11. Chart intelligence 2.0

For each chart answer: what question does it answer; why a chart instead of a number; why this chart type; what comparison matters; what context is required; should zero be shown; can values be negative; how much precision is useful; what does hover reveal; do gridlines help; does a legend exist; do annotations add value. If any answer is "none", replace the chart with the number or the table.

**Chart + metric compositions**: analytics are semantic stories, not card sequences. Think "profit story": primary number (+$56,394) + comparison (+12.4% vs previous period) + visualization (profit over time) + breakdown (money in/out). Do not think MetricCard + ChartCard + LegendCard.

## 12. Correlated demo data

Never generate independent random values. Relationships must hold: revenue → profit/transactions/customers; traffic → later signups; refunds → lower profit; failed transactions → network/error state; agent errors → lower success rate; token price → portfolio value. Include plausible noise, seasonality and spikes; no perfect curves. `scripts/seed_data.py` encodes the invariants (CRM stage↔probability, AI cost↔tokens, financial balance identity, crypto allocation→100 and network↔dropped transactions).

## 13. Behavioral polish & persistent context

Consider, with purpose: row hover, selected state, keyboard focus, optimistic feedback, sticky headers, persistent context, drawer behavior, table selection, filter chips, command palette, tooltips, copy interactions, saved views. Prefer **persistent context** patterns (table + inspector, list + detail, runs + trace, transactions + receipt) over modal-only flows.

## 14. State storytelling

Loading = skeleton shaped like the final structure · empty = meaning + first action · no-results = preserve filters, offer recovery · error = what/why/what-to-do + retry · partial = show available data without destroying the page · permission = explain the unavailable action · offline/degraded = only where the domain has it.

## 15. Reference image intelligence 2.0

When a screenshot/reference is provided, extract structure first using the contract in `engine/reference-analysis.json`: silhouette, major regions, grid/ratios, hierarchy, surface hierarchy, spacing rhythm, typography behavior, density, focal point, chart architecture, table density, contextual panels, interaction affordances, restraint, accent usage, premium signals (structural). Then state what must not be copied literally (branding, content, exact styling). A palette-only analysis is a failure. Recreate principles, not pixels.

## 16. Taste archetypes & novelty control

`engine/taste.json` defines PRECISION_ENTERPRISE, FINANCIAL_ANALYTICS, DEVELOPER_INFRA, MODERN_AI, CRYPTO_TERMINAL. Pick by domain/pattern; use the archetype's surface strategy, typography behavior, density, accent usage, motion and chart/table treatment. Never clone the reference products.

**Novelty budget**: enterprise screens 85–95% familiar / 5–15% distinctive; creative or AI surfaces 70–90% / 10–30%. Distinctiveness is composition, hierarchy or one signature interaction — never decoration layered on a generic layout.

## 17. Component purpose check & minimization

For every external component ask: does it solve function, interaction, information or visual emphasis? If none: remove it. Prefer fewer libraries: foundation + one domain/specialized layer + at most one enhancement layer where justified. If project components + foundation cover 95%, do not add three motion libraries for the rest. Library knowledge stays lazy: requirement → capability → candidate libraries → candidate components → verify source → retrieve only what is needed.

## 18. Adaptation 2.0 & coherence

Every third-party component inherits: radius, border, surface, font, spacing, animation duration, icon treatment, focus ring, dark/light behavior. A retrieved component must never reveal which library it came from. **Coherence test**: if library names were hidden, would this feel like one product? If no, normalize before shipping.

## 19. Responsive intelligence 2.0

Do not simply stack. Assign each region desktop/tablet/mobile priority: primary metric high/high/high · secondary chart medium/medium/condensed · context rail high/drawer/drawer · table metadata medium/reduced/reduced · sidebar persistent/collapsed/drawer. The primary workflow must be completable at 390.

## 20. Design decision memory

Within a task, once decisions are made for radii, spacing, density, surface strategy, accent, chart styling and motion, every later component follows them. No drift halfway through implementation.

## 21. Self-critique & remove-one-thing

Before completion ask: would this be credible in a paid product? Is there an obvious focal point? Is the main task obvious? Does anything feel generated? Are too many things cards? Equally prominent? Do charts answer questions? Does data tell a plausible story? Were external components used intentionally? Does everything look like one design system? Does mobile preserve the important workflow? What could be removed?

**Remove-one-thing pass**: find one UI element that can be removed without losing functionality and remove it. High-end UI improves by subtraction: cards, borders, labels, icons, decorations, duplicated information, secondary actions.

## 22. Fast path & deep path

**Fast path** (ordinary requests): tiny prompt → expand → blueprint → retrieve → implement → visual QA → finish. Avoid deliberation loops.

**Deep path** (complex or reference-heavy): analyze reference → extract design grammar → product information model → visual direction → blueprint → composition graph → retrieval → implement → multi-viewport screenshots → iterative critique → polish.

Both paths end at the same gate: `references/visual-qa.md` + `references/screenshot-critic.md`.

## 23. Failure ownership

Attribute every failure to the layer that caused it and fix there: intent · project-analyzer · visual-direction · information-hierarchy · screen-blueprint · pattern · recipe · catalog · component-selector · composition · data-viz · data-realism · library-mixing · responsive · accessibility · screenshot-critic · QA. Do not patch everything in SKILL.md.

## 24. Skill size / token efficiency

SKILL.md is a control plane. Detailed knowledge lives in `engine/`, `references/`, `libraries/`, `recipes/`, schemas. Load only what the task needs: catalogs lazily via the selector, references by phase.
