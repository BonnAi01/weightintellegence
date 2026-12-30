# React Bits — Usage Rules

Role: **motion expression**. React Bits is for moments, not for products. In dashboards it earns its place in decorative layers and rare accent moments; it should never sit between a user and their data.

## Decision checkpoint

1. Is the element decorative or celebratory (hero, empty state, onboarding, upgrade)? If no → do not use React Bits.
2. Does the page's intensity budget allow level 2–4? (See `references/library-selection.md`.) If the recipe budget is ≤2, only the calmest items (e.g. FadeContent, AnimatedContent) are eligible.
3. Can it degrade gracefully under `prefers-reduced-motion`? Verify in the retrieved source; add a fallback if missing.
4. Does it add a heavy dependency (three, ogl, gsap)? If the route doesn't already have it, weigh bundle cost; lazy-load it.

## Variant grammar (do not invent install slugs)

Each component has 4 items: `{Item}-JS-CSS`, `{Item}-JS-TW`, `{Item}-TS-CSS`, `{Item}-TS-TW`.
- TypeScript + Tailwind project → `-TS-TW`.
- Confirm the exact item name with `npx shadcn@latest search @react-bits -q "<name>"` before installing; never guess.

## Good fits in app products

- `AnimatedContent` / `FadeContent` — restrained entrance motion for onboarding and empty states (intensity 1–2).
- `LogoLoop` — logo clouds and integration walls.
- `StarBorder` — one premium CTA, at most.
- `GlareHover` — subtle card gloss where the brand allows it.

## Bad fits

- Anything inside tables, lists, toolbars, forms, or monitoring views.
- More than one animated focal element per screen.
- Cursor effects (`SplashCursor`, `BlobCursor`, `GhostCursor`, etc.) in productivity tools — they obscure pointer location.
- Canvas/WebGL backgrounds behind text without a contrast audit.

## Adaptation

- Strip example-only props and content; the installed source is yours to trim.
- Recolor to tokens; never leave hardcoded product colors from the demo.
- Wrap in your own component boundary so the effect is lazy-loadable and swappable.
