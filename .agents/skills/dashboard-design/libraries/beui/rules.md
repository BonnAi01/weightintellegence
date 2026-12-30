# beUI — Usage Rules

Role: **motion primitives** (and the strongest third-party option for AI/agent surfaces). beUI components are app controls with motion — not effects. They are the right choice when a shadcn primitive exists but the product wants spring-based interaction polish, or when the surface is an agent/chat experience.

## When beUI wins

- **AI dashboards and agent UIs**: `message-scroller`, `message`, `prompt-input`, `agent-activity`, `tool-result`, `tool-approval` / `approval-card`, `streaming-response`, `file-diff`, `code-block`, `todo-list`, `chat-app`. These cover chat/agent UX that shadcn only partially addresses.
- **Motion-enhanced primitives** where brand allows motion level 2–3: `tabs`, `switch`, `input`, `select`, `combobox`, `checkbox`, `radio`, `bouncy-accordion`, `adaptive-stepper`, `animated-toast-stack`, `animated-badge`, `number`, `theme-toggle`.
- **Virtualized data**: `table` (10k+ rows, sortable, selectable, column resize/reorder, sticky header). Use only if the project lacks a table abstraction and genuinely needs virtualization; otherwise follow `references/data-tables.md` with the project's existing table.
- **Finance/analytics accents**: `heat-calendar`, `returns-calendar`, `price-target-fan`.
- **Navigation**: `animated-sidebar` (rail morph), `command-palette`, `morphing-search`, `expandable-tabs`, `file-tree`.

## Project-first still applies

If the project already has an equivalent (shadcn dialog, existing toast, existing table), use that. beUI is a candidate, not a default. Motion is a feature request, not a free upgrade — check the product's motion budget (`references/library-selection.md`) before swapping a calm primitive for an animated one.

## Retrieval (never guess APIs)

1. List: fetch `https://beui.dev/r` (JSON index) or MCP `list_components`.
2. Search: MCP `search_components` or `npx shadcn@latest search @beui -q "<need>"`.
3. Inspect: MCP `get_component` / `https://beui.dev/r/{slug}` → check `dependencies`, `files`, usage.
4. Install: `npx shadcn@latest add @beui/<slug>` (or copy raw source from `/r/{slug}/raw`).
5. Reduced motion: several items document freezes/fallbacks — keep them.

## Adaptation

- Components use shadcn semantic color classes; they inherit the theme. Do not replace those classes with palette colors — retheme via tokens.
- Keep `motion` as the animation dependency; do not introduce a second animation library to modify one component.
- Density: beUI defaults suit `default` density. For compact products, adjust heights/spacing via the project's density tokens rather than rewriting components.
