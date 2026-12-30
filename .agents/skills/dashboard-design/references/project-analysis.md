# Project Analysis

Read before Phase 2 whenever an existing codebase is involved (always, in practice). The goal: never guess what the project has. Framework, styling, tokens, libraries, registries and existing components are facts to be detected — the difference between generating UI "from memory" and building UI that belongs in the product.

## The inspection step (mandatory)

Run the analyzer before the Design Brief:

```bash
python3 scripts/project_analyzer.py . --out .ui-inventory.json
```

It detects, per `engine/schemas/inventory.schema.json`: framework + router, package manager, TypeScript, Tailwind (version/config/entry CSS), other styling systems, UI systems (shadcn/radix/base-ui/MUI/Chakra/Ant/Mantine/…), icons, charts, tables, animation, state, data fetching, theme modes + token files, fonts, `components.json` registries, MCP configs, **existing components**, component dirs and routes.

If the environment has no Python, reproduce the same inventory by reading, in this order: `package.json` → lockfile → `components.json` → styling entry CSS (tokens!) → `components/` tree → layout/route files. The output contract is the same.

## What each finding changes

| Finding | Design consequence |
|---|---|
| Tailwind v4 | Tokens live in CSS (`@theme`/`:root` vars). Map the design system onto existing custom properties; do not introduce a second token layer. |
| Tailwind v3 | Tokens likely in `tailwind.config.*` + CSS vars. Extend the theme; avoid arbitrary values that bypass it. |
| No Tailwind | Use the project's styling system (CSS modules, styled-components, plain CSS). Tokens still apply — as custom properties or theme object entries. |
| shadcn present | Foundation settled. Reuse `components/ui/*`; extend variants. Never create parallel Button/Dialog/Table. |
| Radix/Base UI present without shadcn | The project composes its own primitives — follow its conventions, reuse its wrappers. |
| MUI / Chakra / Ant / Mantine | Do **not** add shadcn primitives. Map the design system (spacing, radius, color roles) onto the existing theme; build domain components from it. |
| Recharts/Nivo/Chart.js installed | Use it for every chart; style to the token palette. Do not add a second chart lib. |
| TanStack Table installed | The table engine exists; build the DataTable pattern on it per `references/data-tables.md`. |
| Framer Motion / Motion installed | Motion catalog from `states-and-interactions.md` is implementable as-is. |
| next-themes + `.dark` / `data-theme` | Both modes are real requirements — verify both, use the existing mechanism. |
| Token files found (count, oklch, dark selector) | Read them and map the semantic roles onto `--surface`, `--text-*`, `--accent`, `--border` before choosing any new color. |
| `components.json.registries` | The project already speaks shadcn registries; use namespaced installs (`@beui/...`) instead of URLs. |
| MCP configured with shadcn | Prefer live MCP retrieval (`search_items_in_registries`) over docs URLs. |
| Existing component inventory | This is the reuse pool for the selector. Before creating anything, check it by capability (see `component-selector`). |

## Reading the existing component inventory

The inventory lists `{name, file, dir, exports, lines}`. Treat it as the project's catalog:

- `dir: "ui"` → primitives (reuse and extend).
- `dir: "domain"` → previous product components (study their conventions: prop shapes, styling approach, state patterns) and reuse them where they fit.
- Match by intent, not exact name: `MetricCard`/`StatCard`/`KpiTile` all serve the "KPI" capability.

The selector does this matching automatically for common capabilities (see `PROJECT_NAME_HINTS` in `scripts/component_selector.py`); extend that map when a project uses unusual names.

## Monorepos and partial projects

- If the root has no `package.json`, look one level down (`apps/*`, `packages/*`) and analyze the app that owns the UI being changed.
- If detection confidence is low, say so in the Design Brief and verify by reading two or three representative files before assuming.
- A `components.json` with no `components/ui` on disk means components were not installed yet — installing is legitimate, but check the repo history/conventions first.

## Failure modes this prevents

- Adding Tailwind to a styled-components app.
- Importing shadcn Dialog into a MUI app (duplicate systems, double focus-trap bugs).
- Choosing token values that ignore the project's existing `--muted`/`--card` variables.
- Installing a chart library the project already pays for (bundle bloat, two visual languages).
- Creating `Button2.tsx` because the agent didn't know `components/ui/button.tsx` existed.
- Using a library the project already uses at a different version/API shape than assumed.

## Output expectations

After analysis, the Design Brief gains a "Project" line, e.g.:

```
PROJECT: Next 15 (app router) · Tailwind v4 · shadcn + radix · lucide · recharts · tanstack table · motion · next-themes (light+dark)
REUSE: DataTable(ui), MetricCard(domain), FilterBar(domain) · REGISTRIES: @aceternity configured · MCP: shadcn present
```

That line drives Phase 3 (tokens), Phase 4 (components) and the selector's project-first rule.
