# 21st.dev — Live Provider Rules

Role: **live discovery marketplace** (components, themes, templates). 21st answers *"what already exists?"*; this skill answers *"what should we use?"*. The marketplace never becomes the art director.

## When to search

Search only when **all** of these hold:

1. The capability is genuinely **missing** from the project inventory, installed libraries and static catalogs.
2. The need is **specialized**, not a primitive: dashboard sections, distinctive data presentation, AI interfaces, timelines, inspectors, advanced lists/tables, navigation, distinctive empty states, specialist visualizations.
3. The surface is visually significant enough that a polished existing implementation beats a local build.
4. The provider is available (CLI/REST/MCP with access, or public markdown browse).

## When NOT to search

- A project component already covers the requirement (project-first is absolute).
- The need is a primitive: button, input, select, checkbox, dialog, tabs, badge, tooltip, table, pagination — those come from the project or the foundation (shadcn).
- The request is tiny or the page is dense/operational and an external dependency would not earn its cost.
- The provider is unavailable or retrieval quota is exhausted — fall back immediately.
- You are searching "for inspiration" without a missing capability. `"cool dashboard"`, `"beautiful components"` and `"modern UI"` are banned queries.

## Retrieval ladder (verified 2026-09-19)

| Method | Auth | Use for |
|---|---|---|
| MCP (`https://21st.dev/api/mcp`) | API key | Preferred when the host agent has it: `search`, `get_component`, `get_inspiration`, `search_logo`, `generate` |
| CLI (`21st` / `npx @21st-dev/cli@latest`) | login session or `TWENTYFIRST_TOKEN` | `search --json`, `get`, `theme`, `add`, `whoami`, `usage --json`, teams, bookmarks |
| REST (`https://21st.dev/api/v1`) | `Authorization: Bearer 21st_sk_…` | Search metadata, `/me` quota, `/components/install/{user}/{slug}` payloads |
| Public markdown twins | none | Bounded discovery: `/community/components/s/<tag>.md` listings and `/@author/components/<slug>.md` metadata |

Live checks: the CLI is reachable via npx (1.17.1) but `search`/`whoami`/`usage` return *"Not signed in…"* without credentials; the REST API returns 401 without a bearer key; public markdown twins return 200. Treat authenticated search as the primary path and public browse as the verified fallback.

## Query planning

Plan 2–6 intentional queries per screen (`query-strategy.json`). Search capability and use case at **section level first**: `"agent execution trace"`, `"cashflow breakdown"`, `"incident timeline"` — never `"cool dashboard"`. One query per missing capability; synonyms only when the first query is weak. Never search for suppressed primitives.

## Shortlist before retrieval

```
search (free metadata) → filter by category/type/tags → score candidates →
shortlist 2–3 → retrieve code/demo for top 1–2 → audit → select
```

Retrieval is metered (2/day free, unlimited on Builder) and must never be spent on unshortlisted candidates. Never retry a quota-exhausted retrieval.

## Quality gate (no beauty score)

Every candidate passes `quality-rules.json`: functional fit, visual fit (against the screen's **design grammar**, not in isolation), composition fit, density, code quality, accessibility, responsiveness, token compatibility, dependency cost, motion, collision risk. Statuses: `VERIFIED_HIGH_CONFIDENCE`, `GOOD_ADAPTATION_REQUIRED`, `REFERENCE_ONLY`, `REJECTED`.

The critical question is **"does it look good in this product?"** — not "does it look good by itself?". A stunning glassmorphic neon widget is rejected for a dense financial table surface.

## Project-first and precedence

```
PROJECT → TEAM REGISTRY → INSTALLED/CURATED → STATIC CATALOG → 21ST PUBLIC → CUSTOM BUILD
```

Team libraries (pre-approved by the organization) outrank public results. Bookmarks are a high-confidence signal when present. Popularity (likes/views) is at most a tie-breaker.

## Installation protocol

1. Inspect the project: package manager, `components.json`, existing `components/ui/*`, tokens.
2. **Collision audit**: never silently overwrite `button.tsx`, `card.tsx`, `dialog.tsx`, `table.tsx` or any existing primitive. Reuse, rename or adapt instead.
3. Dependency audit: reject dependency spikes (multiple major runtimes for a trivial effect); prefer CSS over an animation runtime for a 150ms fade.
4. Install (`21st add <user>/<slug>` or shadcn with the `/r/` URL) or copy the retrieved source deliberately.
5. **Adapt — ownership transfers to the project.** Normalize colors/CSS variables, typography, radius, borders, shadows, spacing, icons, motion, focus states and dark/light behavior. A component that still looks like its marketplace demo has not been adapted.
6. Verify: typecheck/build, states, responsive behavior, contrast; screenshot and ask *"does this external component look native to this product?"* — if no, adapt or remove it.

## Templates and themes

- **Templates**: analyze structure (layout, hierarchy, workflow) and reuse sections or principles; never blind-install a full template into a mature project.
- **Themes**: extract palette/surface/radius direction only when the project has no established design system or the user asks for exploration. Never overwrite project tokens automatically.

## Access, licensing and privacy

- Per-item rights. The marketplace is community-published; record the license the item exposes (frequently `unknown`) or `NOASSERTION`. Never invent licensing.
- Never bypass paid/private/team access. If an item is unavailable, select another or use it only as high-level inspiration where legally appropriate.
- Never print, commit or store API keys; report presence only. Never surface private component source or team metadata outside authorized workflows.

## Anti-patterns

| Id | Pattern | Recovery |
|---|---|---|
| `TWENTYFIRST_COMPONENT_COLLAGE` | many unrelated marketplace components with visible foreign styles | reduce external components, normalize styling, keep only distinctive additions |
| `TWENTYFIRST_PRIMITIVE_REPLACEMENT` | plugin primitives replacing stable project primitives for no functional gain | revert to project/foundation primitives |
| `TWENTYFIRST_DEPENDENCY_SPIKE` | one page pulls several major runtime packages | consolidate, prefer lighter candidates, drop low-value externals |
| `TWENTYFIRST_STYLE_DRIFT` | external component keeps foreign radius/gradient/font/shadow/motion | normalize to tokens or remove |
| `TWENTYFIRST_SEARCH_SPAM` | repetitive redundant searches / repeated retrieval of similar code | plan queries once; stop when the shortlist is sufficient |

## Telemetry

Record per task: queries issued, results returned, items shortlisted, items retrieved, items installed/rejected, rejection reasons, quota state, dependencies added, files added/replaced, compile result. This is how we evaluate whether 21st actually improves output.
