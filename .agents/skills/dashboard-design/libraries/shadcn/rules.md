# shadcn/ui — Usage Rules

Role: **application foundation**. This is the default layer for every structural control in a dashboard. If the project already has shadcn components installed, they are always the first candidate — see the project-first rule in `references/library-selection.md`.

## When to use

- Any primitive the design system needs: button, input, select, dialog, sheet, drawer, tabs, table, dropdown, tooltip, popover, sidebar, command, sonner, badge, avatar, skeleton, empty.
- Composed patterns from the docs: **data-table** (table + TanStack Table), **date-picker** (popover + calendar), **chart** (chart wrapper around Recharts).
- Blocks/pages when the registry item type is `registry:block` or `registry:page` (e.g. sidebar-derived layouts).

## When not to use

- Decorative/marketing effects — use `aceternity` / `react-bits` / `beui` (and only within their intensity budgets).
- A second primitive system. If the project uses MUI/Chakra/Ant for primitives, do not add shadcn primitives alongside; adapt the design system onto the existing system instead.

## Retrieval flow (never guess APIs)

1. `components.json` present? Read aliases (`components`, `ui`, `lib`, `hooks`) and configured `registries`.
2. Search: `npx shadcn@latest search @shadcn -q "<need>"` (or MCP `search_items_in_registries`).
3. Inspect before install: `npx shadcn@latest view @shadcn/<item>` — confirm the item is `registry:ui` vs `registry:block` and check its `dependencies` / `registryDependencies`.
4. Install: `npx shadcn@latest add <item>` (use project's PM). Never overwrite existing files without `--overwrite` consideration — check the diff first.

## Adaptation rules

- Components arrive as source in the project: they are yours to adjust. Adjust via the project's tokens (CSS variables/Tailwind theme), never with hardcoded hex or one-off Tailwind palette classes.
- Keep the class-variance-authority variant pattern. Extend `variants` maps; do not fork primitives per page.
- Preserve Radix behavior: do not remove focus rings, do not replace `asChild` composition with clickable divs.
- Density: shadcn defaults suit `default` density (~36px controls); compact products override heights globally, not per instance.

## Composition notes

- `data-table` is a pattern, not an installed registry item: compose `table` + `@tanstack/react-table` yourself (only if the project doesn't already have a table abstraction — check `references/data-tables.md`).
- Prefer `sheet`/`drawer` for contextual editing, `dialog` for focused confirmations, `command` for ⌘K, `sonner` for toasts (do not add a second toast system).
- If a block (e.g. sidebar-07) is used as a starting point, extract and restyle into the project's shell conventions rather than keeping the block's layout wholesale.
