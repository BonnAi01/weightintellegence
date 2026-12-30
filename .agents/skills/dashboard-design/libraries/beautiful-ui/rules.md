# Beautiful UI — Usage Rules

Role: **design/taste guidance + AI-native primitives**. Two facets, used differently:

1. **Guidance layer** (the agent-skill facet): concepts for visual direction, design-system reuse, state coverage, platform adaptation and verification. Use it to *reason better* before building — never copy it wholesale. Its quality bar aligns with this skill's workflow (direction → tokens → screens → states → verification).
2. **AI-native primitive registry**: prompt bars, chat surfaces, streaming/thinking/loading states, tool chips, task rows, approval and recommendation cards, records/filter/diff tables, sidebar nav, search, flowchart, insight cards. Strong fit for AI product dashboards; not an application foundation.

## When to use

- AI interfaces that need crafted primitives for conversation, reasoning and approvals.
- When the visual direction needs sharpening: use its "choose a direction before code" discipline *with* this skill's Design Brief.
- `foundation` (registry:style) may be inspected for theme structure — but this skill's `assets/design-tokens.css` remains the source of truth for tokens, not a third-party style item.

## When not to use

- As a replacement for shadcn foundation primitives.
- For decorative/marketing spectacle (that's Aceternity / React Bits).
- To introduce a second design system: adapt retrieved components to the project's tokens.

## Retrieval (URL registry, not in the directory)

This registry is installed by URL because it is not directory-listed. Always verify before install:

```bash
npx shadcn@latest view https://www.beautifului.dev/r/<name>.json
npx shadcn@latest add  https://www.beautifului.dev/r/<name>.json
```

Optionally add a namespace in `components.json`:

```json
{ "registries": { "@beautifului": "https://www.beautifului.dev/r/{name}.json" } }
```

Then it can be used like any namespace: `npx shadcn@latest add @beautifului/<name>`.

## Adaptation

- Recolor to tokens; keep semantic color usage.
- Match the product's radii/spacing/density (`assets/design-tokens.css`) — do not import a foreign look.
- For AI surfaces, pair with beUI agent components only when it reduces total component count (prefer one coherent family per surface, not both).
