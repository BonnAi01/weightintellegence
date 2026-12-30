# Aceternity UI — Usage Rules

Role: **visual enhancement**. Aceternity is a spice rack, not a foundation. Components here carry visual intensity 2–4 and are almost always wrong for the dense core of a dashboard.

## The intensity checkpoint (run before using anything here)

1. What is the surface? If it is a **data surface** (table, list, detail, settings, monitoring) → default answer is **no**. Use shadcn/beUI.
2. If it is an **identity or persuasion surface** (login, onboarding, empty-state hero, upgrade page, marketing) → allowed, capped by the recipe's intensity budget.
3. Budget the page: at most **one** intensity-3+ element per viewport. Two competing effects look cheap.
4. Always verify reduced-motion behavior and contrast after adapting. If the effect cannot degrade gracefully, do not ship it.

## Good fits

- `sidebar` — an animated app sidebar; still adapt to shell conventions rather than keeping its demo chrome.
- `timeline` — marketing/detail timeline; for dense audit trails prefer a restrained shadcn composition.
- `animated-modal`, `stateful-button`, `file-upload` — small interaction polish when the product's brand allows motion at level 2.
- `bento-grid`, `spotlight`, `aurora-background`, `background-beams`, `grid-and-dot-backgrounds`, `dotted-glow-background` — onboarding/empty-state backgrounds only.
- `code-block`, `world-map`, `github-globe` — occasional in-product moments (settings integrations, coverage maps), verify bundle cost (some pull three.js).

## Bad fits

- Any table row, list page, filter bar, settings form, or monitoring surface.
- Combining two Aceternity effects on one page.
- Using Aceternity for interactive controls (buttons, menus, inputs) when shadcn/beUI primitives exist.

## Retrieval & adaptation

1. Search/view first: `npx shadcn@latest search @aceternity -q "<need>"` → `view @aceternity/<name>` to inspect files and dependencies.
2. Install with the shadcn CLI, then **adapt**: recolor to tokens (remove hardcoded color classes), respect the product's radius/shadow scale, add reduced-motion fallbacks, strip demo-only props/content.
3. If the item ships its own color variables, map them onto `--accent`/surface tokens; never let a component introduce a second palette.
4. Pro blocks are paid content: index them for discovery only. Do not reproduce paid source.
