# Composition Engine

Read when assembling a page from parts. Production UI is composition: a small set of primitives arranged into archetypes, wired to real data, covered with states. The recipes in `recipes/*.md` are the starting point — adapt them, never copy them blindly.

## How to use a recipe

1. Pick the closest recipe by archetype and intent (`crm`, `analytics`, `ai-agent`, `financial`, `operations`, `admin`, `settings`, `pipeline`).
2. Resolve it against the project:

```bash
python3 scripts/composition_engine.py crm --project . --json
```

The engine parses the recipe's machine-readable build plan, resolves each **slot** to the best candidate (project-first), and reports unresolved slots, missing baseline states and the responsive/QA notes.

3. Adapt the anatomy to the product: drop optional slots the domain doesn't need, rename sections, adjust the density. Adding slots is fine; skipping states is not.
4. Build in this order: shell → page header → toolbar → primary surface (table/board/chart area) → states → secondary surfaces (rails, drawers) → interactions.

## Slots and capabilities

A recipe slot declares *what it must do* (`capabilities`), not *which component to use*. Resolution order is the project-first pipeline from `library-selection.md`. Examples:

| Slot | Capabilities | Typical resolutions |
|---|---|---|
| table | data-table, selectable, bulk-actions | project DataTable → shadcn data-table pattern → beUI virtualized table |
| detail | drawer, activity-feed, status | project Sheet → shadcn drawer → beui drawer |
| command | command-menu, keyboard-first | project command → shadcn command → beui command-palette |
| trend-chart | line-chart, chart | project chart → shadcn chart → beui price-target-fan (finance) |
| run-timeline | agent-activity, tool-call | beui agent-activity → compose from timeline + code-block |
| metric-accent | animated-number, metric | project counter → rare-ui animated-counter (KPI only) |
| task-checklist | task-list, checklist | rare-ui task-list → compose from checkbox + progress |
| contribution-activity | contribution-history, activity | rare-ui github-activity → compose from heatmap cell grid |
| feedback | toast, empty-state, skeleton | project sonner/empty/skeleton → shadcn |

Unresolved slot = compose from project primitives following `references/components.md`. It never means "invent a new library".

## Combining libraries (the layering rule)

One surface uses **one foundation + at most one effect layer + Rare UI as a specialized layer above them**:

- Foundation: the project's primitive system (shadcn or existing MUI/Chakra/Ant) — controls, forms, tables, overlays.
- Effect/motion layer: beUI *or* Aceternity *or* React Bits, chosen by role (see the table in `library-selection.md`). Never all three.
- Specialized interaction/motion: Rare UI for specific interactions/states (counter, bell, task list, step player, generation reveal, inline delete). Utility items are dashboard-safe; decorative items are capped at one per viewport and flagged by the mixing audit when stacked with another effect layer.
- Charts: one charting stack only (the project's, or shadcn's Recharts wrapper).
- Icons: one family.

Optional Rare UI opportunities are declared as `"required": false` recipe slots — include them only when the surface has the interaction and the budget; never treat them as mandatory.

If two candidates from different libraries would both ship a Button/Dialog/Toast, one of them is wrong. Duplicated primitives are a correctness bug, not a style choice.

## Data contracts

Components declare what data they expect (`data_shape` in catalogs); recipes declare the domain models. Keep them consistent — the metric card wants `{label, value, delta, period}`, the table wants typed rows with a stable `id`, the timeline wants `{actor, verb, object, timestamp}`.

Domain models (full versions in each recipe's `data_models`):

- **CRM**: Company, Deal, Contact, Activity — stage ↔ probability ↔ activity ↔ value must correlate.
- **Analytics**: MetricSeries, BreakdownRow, KpiCard — periods align, comparisons stated.
- **AI**: Agent, Run, Step, Approval — statuses drive the timeline; cost/tokens/latency are first-class.
- **Financial**: Account, Transaction, PeriodMetric, CashflowPoint — exact decimals, currency explicit.
- **Ops**: Service, Incident, Event — severity + state + age are the scan triad.
- **Admin**: Member, Role, AuditEvent, Invoice — actor/action/target everywhere.

Mock data rules live in `examples.md`: realistic, correlated, seeded, and never placeholder text.

## State coverage by archetype (minimum)

| Archetype | Required states |
|---|---|
| list / table | loading, empty, no-results, error, permission, refreshing, bulk-in-progress |
| detail | loading, error, not-found, permission, read-only, saved/unsaved |
| dashboard / analytics | loading, empty-period, error, partial/stale data |
| settings | clean, dirty, saving, saved, validation-error, read-only, permission |
| pipeline | loading, empty, error, dragging, over-limit, optimistic-pending |
| ai-agent | loading, empty, running, streaming, waiting-approval, error, cancelled, rate-limited |
| operations | loading, empty(all-clear), degraded, incident-active, auto-refreshing |
| onboarding | first-run, partial progress, completed, dismissed |

A recipe's `states` list is the contract; the engine flags anything below the baseline (loading/empty/error).

## Composition quality gates

Before moving from composition to implementation:

1. Every required slot has a resolved component (or a deliberate compose plan).
2. No duplicated primitives; one foundation, ≤1 effect layer.
3. Intensity budget respected (one top-budget element max per viewport).
4. State coverage complete per archetype.
5. Data models defined for every surface that renders data.
6. Responsive strategy written per breakpoint (not "it will shrink").
7. The page answers the hierarchy algorithm: location → purpose → what matters → actions → depth.

If any gate fails, fix the plan before writing JSX — retrofitting states and hierarchy into finished markup is where quality dies.
