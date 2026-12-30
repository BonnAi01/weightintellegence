# Watermelon UI — Usage Rules

Role: **curated composition provider** (source-backed references + installable registry items). Watermelon is not a broad marketplace and not an application foundation. Its unique value is teaching **how UI is composed**: how sections form screens, how dashboards allocate weight, how blocks adapt responsively.

```
21st.dev          → broad live marketplace discovery
Watermelon        → curated composition + source-backed inspiration
static libraries  → known implementation sources
project           → source of truth
```

Watermelon's contribution should show up as **better design thinking** (structure, hierarchy, rhythm), not more components.

## Content kinds are architecturally different

| Kind | Scope | Default use | Never |
|---|---|---|---|
| `components` (516) | component | implementation candidate if capability missing + registry reachable | treating as foundation primitives |
| `animated-components` (131) | component | implementation candidate inside motion/visual budgets | bypassing motion budgets because they animate |
| `blocks` (189) | section | section composition reference (grammar: purpose, actions, hierarchy, responsive behavior) | auto-installing a whole block when a grammar read suffices |
| `dashboards` (11) | screen | composition reference for layout grammar, metric hierarchy, chart/table relationships | sending through component scoring, installing wholesale |
| `templates` (1) | application | architecture reference; usable as a start only in new projects with intent | overwriting a mature application |
| `showcases` (2) | screen | page-rhythm and cross-section composition reference | copying compositions literally |

Full mapping: `providers/watermelon/kind-map.json`.

## Retrieval surfaces (verified 2026-09-19)

- **REST v1 (canonical, no auth)**: `GET /api/v1/catalog/summary`, `GET /api/v1/catalog/entries?kind=&category=&query=&limit=`, `GET /api/v1/catalog/entries/{kind}/{slug}`. Unversioned `/api/*` are compatibility aliases (Deprecation + Sunset headers) — never used by new code.
- **MCP (hosted Streamable HTTP, no auth)**: `https://mcp.watermelon.sh/mcp`, server `watermelon-mcp 2.0.0`. Live `tools/list` is authoritative: `catalog_summary`, `search`, `get_component`, `get_inspiration`, `compose_page`, `list_categories`, plus compat aliases `list_catalog_entries`, `get_catalog_entry`. Tool text responses are markdown lists — normalize them, never blind-trust `compose_page` matches.
- **Registry (degraded)**: entries advertise `https://registry.watermelon.sh/r/<slug>.json`, but that host returned **HTTP 404** on every probe (Watermelon's own `get_component` notes it). Installation must be gated behind a live registry check; while unavailable, every kind is reference-only and installation is not attempted.
- **Repositories are the source of truth**: `github.com/WatermelonCorp/watermelon-platform` and `github.com/WatermelonCorp/watermellon-registry` (mind the upstream spelling).
- **No CLI exists**: `@watermelon-ui/cli` is not published on npm (verified 404). Never invent a Watermelon CLI.
- **No auth**: public API and MCP are read-only without keys; never invent or request credentials. If upstream adds auth, discovery detects 401/403 and reports it.

## Rate limits

`RateLimit-Limit: 120`, `RateLimit-Policy: 120;w=60`, plus `RateLimit-Remaining` and `RateLimit-Reset`. Read headers on every response; serve cache when remaining hits 0; back off until reset; never retry in a loop. Metadata caching is aggressive (small catalog), registry checks are short-lived.

## The pipeline (scope first)

```
user prompt → project analysis → product model → information story → visual direction
→ screen blueprint → identify missing knowledge/scope
→ Watermelon query by scope → shortlist → inspect → extract grammar → adapt
```

- **Screen problems search `dashboards`/`showcases` first** — never start with component cards.
- **Section problems search `blocks`**; **component needs search `components`/`animated-components`**; **application starts search `templates`**.
- Query planner: `providers/watermelon/query-strategy.json` (max 4 queries, ≤3 references retrieved, ≤2 implementation payloads, limit ≤50).

## Composition references ≠ implementation candidates

References are structured differently and are never scored as components:

```json
{"provider": "watermelon", "kind": "dashboards", "role": "COMPOSITION_REFERENCE",
 "screen_capabilities": [], "layout_features": [], "visual_features": [], "source": {}, "retrieved_at": "..."}
```

Grammar extraction (`providers/watermelon/composition-learning.json`) yields abstract structure only: regions, order, ratios, focal point, weight distribution, density, responsive transformation — each stamped `derived_from` and `confidence` (low/medium). Never claim measured pixel values from a description.

## Composition intelligence

- Use references to strengthen the blueprint: validate region order, focal point, supporting breakdown, context rail, detail recession. Composition confidence rises when multiple references agree; it never becomes a literal copy.
- Machine-readable critique checks: `PRIMARY_SURFACE_EXISTS`, `FOCAL_POINT_CLEAR`, `SUPPORTING_REGION_PRESENT`, `VISUAL_WEIGHTS_DIFFER`, `METRICS_SEMANTICALLY_CONNECTED`, `CARD_RATIO_VARIETY_JUSTIFIED`, `SECTION_ORDER_LOGICAL`, `DETAILS_RECEDING`, `RESPONSIVE_TRANSFORMATION_DEFINED`.
- Harvested patterns must be abstract, corroborated by ≥2 references and stored without markup (`learned-patterns.json`).

## Project-first remains absolute

Watermelon improves **composition before primitives**. It never replaces the project's Button/Dialog/Table/Sidebar/MetricCard because an example looks prettier.

## Quality gates

Two gates (`quality-rules.json`): implementation candidates (functional fit, registry reachability, composition fit, visual direction, density, responsive, a11y, dependencies, tokens, motion, collisions) and references (structural value, scope match, transferability, a11y value). Hard rejections include unreachable registry, registry-less installation attempts, visual-language conflicts and dependency spikes. Adaptation is mandatory: colors, tokens, typography, spacing, radii, shadows, borders, motion, icons, focus states, dark/light — the result must look project-native.

## Anti-patterns

| Id | Pattern | Recovery |
|---|---|---|
| `WATERMELON_REFERENCE_CLONE` | composition copied literally | extract grammar; rebuild with project components |
| `WATERMELON_BLOCK_COLLAGE` | unrelated blocks assembled without hierarchy | normalize, reorder by story, drop weak sections |
| `WATERMELON_TEMPLATE_OVERWRITE` | template imposed on a mature app | keep as reference; reuse at most a section |
| `WATERMELON_ANIMATION_SPAM` | multiple animated components over budget | cut to the motion budget; prefer the calm option |
| `WATERMELON_REFERENCE_AS_COMPONENT` | screen/block reference scored as a component | route by kind/scope; reclassify |
| `WATERMELON_PROVIDER_SPAM` | redundant API/MCP queries or repeated retrieval | plan once; use cache; stop when the shortlist is sufficient |

## Fallback

Watermelon is optional. If unavailable: continue with project intelligence, static catalogs, the 21st provider and custom implementation. Never block a task on it.
