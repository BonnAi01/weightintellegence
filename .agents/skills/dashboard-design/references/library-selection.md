# Library Selection & Component Retrieval

Read before building any component the project doesn't already have. The system's purpose: turn a **requirement** into **capabilities**, then into **candidates**, then into a **verified component** — with the project always winning ties.

## The retrieval pipeline (never skip steps)

```
1. REQUIREMENT        "compact CRM data table"
2. CAPABILITIES       data-table, sortable, selectable, filterable   ← engine/capability-map.json
3. PROJECT SEARCH     existing components in .ui-inventory.json      ← project_analyzer.py
4. INSTALLED SEARCH   catalogs of libraries already present          ← catalog_loader.py
5. REGISTRY SEARCH    configured registries → directory libraries    ← shadcn CLI / MCP / catalog
6. COMPARE & SELECT   functional fit, compatibility, cost, budget    ← component_selector.py
7. VERIFY SOURCE      view/dry-run the actual item before writing code
8. ADAPT              recolor to tokens, density, motion budget
```

Run it:

```bash
python3 scripts/component_selector.py "compact CRM data table" --project . --context dense-enterprise --json
python3 scripts/composition_engine.py crm --project . --json
```

## Live providers and scope routing

Beyond curated libraries, `providers/` holds live sources: **dynamic marketplaces** (21st.dev) for broad component discovery and a **curated composition provider** (Watermelon UI) for blocks, dashboards, showcases and templates. Route by scope before searching anything (`engine/provider-routing.json`, `scripts/provider_router.py`):

| Scope | Sources |
|---|---|
| primitive | project → shadcn (live providers are never queried) |
| component | project → static catalogs → 21st.dev |
| section | project → Watermelon blocks/showcases → 21st.dev |
| screen | project → Watermelon dashboards/showcases → 21st.dev |
| application | Watermelon templates (new projects only) |
| reference | Watermelon dashboards/showcases/blocks |

Screen and section problems consult composition references first; implementation components are discovered only for capabilities that remain missing. Composition references are extracted as **abstract grammar** (regions, order, ratios, focal point, weight distribution, density, responsive transformation) and are never scored as components or installed as units.

They extend the pipeline after static catalogs and are optional:

```
requirement → capabilities → project components (reuse wins)
→ installed libraries → static catalogs (libraries/)
→ decide whether live discovery adds value  (scripts/provider_search.py)
→ provider search (metadata) → shortlist → quality gate
→ code retrieval (shortlist only, metered)   (scripts/provider_get.py)
→ dependency + collision + style audits → select → install/adapt
→ normalize to project tokens → QA
```

- Search only for **specialized, missing** capabilities (sections, AI interfaces, timelines, inspectors, distinctive data presentation). Primitives are suppressed: button/input/dialog/table always come from the project or foundation.
- Plan 2–6 capability-level queries (`providers/21st-dev/query-strategy.json`); never "cool dashboard".
- Quality gate: functional fit, visual-grammar fit, composition fit, density, dependencies, accessibility, responsiveness, token compatibility, collision risk (`providers/21st-dev/quality-rules.json`). No beauty scores.
- Precedence: **PROJECT → TEAM REGISTRY → INSTALLED/CURATED → STATIC CATALOG → 21ST PUBLIC → CUSTOM**.
- Retrieved components are raw material: normalize until library origins are invisible; audit collisions before installing; never bypass paid/private access.
- Providers degrade gracefully: MCP → CLI → REST → public metadata → unavailable. The skill stays fully functional offline.

Full contract and safety rules: `providers/README.md` and `providers/21st-dev/rules.md`.

## Project-first rule (hard)

If the project has a suitable component, use it. Score weights enforce it: a project match starts ~10 points, catalog items start from keyword/capability scores and pay penalties for install cost and intensity over-budget. **A prettier component in another library never justifies a second Button/Dialog/Table/Toast.** Extend the existing component's variants instead.

## No-hallucination rule (hard)

Before writing any import for a component that isn't already in the repo:

1. **Search** the registry: `npx shadcn@latest search @beui -q "command"` (or MCP `search_items_in_registries` / beUI MCP `search_components`).
2. **View** the item: `npx shadcn@latest view @beui/command-palette` — confirm item name, type, files, `dependencies`, `registryDependencies`.
3. **Install/dry-run** or fetch raw source (`https://beui.dev/r/<slug>/raw` for beUI; item JSON for React Bits/Aceternity/Beautiful UI).
4. Only then write JSX against the real API. Never invent prop names, variant names, imports or install slugs.

Documentation URLs are for orientation; the registry item is the source of truth.

## Candidate comparison criteria

| Criterion | Weight | Notes |
|---|---|---|
| Functional fit (capabilities) | Critical | Missing a required capability disqualifies regardless of looks |
| Existing project compatibility | Critical | Same stack, same styling system, same token language |
| Design-system consistency | Critical | Must accept the product's tokens without forks |
| Accessibility | Critical | Keyboard paths, focus management, ARIA present or addable cheaply |
| Dependency cost | High | Each new dep is bundle + maintenance; prefer items with 0–2 deps |
| Visual intensity vs budget | High | See system below |
| Component maturity | Medium | `lifecycle` field; prefer `stable` |
| License | Medium | Recorded per library; Aceternity Pro = metadata only |
| Responsive behavior | Medium | Falls back gracefully on small screens |

## Visual intensity system (0–5)

| Level | Meaning | Examples |
|---|---|---|
| 0 | Invisible utility | DataTable, skeleton, separator |
| 1 | Utility with a whisper of style | Button, badge, input, tooltip |
| 2 | Noticeable polish | Animated tabs, hover card, toast stack |
| 3 | Visual accent | Spotlight, glowing card, morphing search, glare |
| 4 | Strong visual | 3D globe, shader background, cursor trails |
| 5 | Spectacle | Full-bleed WebGL scenes, particle universes |

Budgets per context (from `engine/capability-map.json`): dense-enterprise ≤2 · default-saas ≤3 · ai-product ≤3 · onboarding-marketing ≤5. At most **one** element at the top of the budget per viewport; when in doubt, one level lower. A dashboard with a level-4 background and a level-3 chart is a theme park, not a product.

## Motion budget

Motion is a resource paid for in attention and frame time. Dense products spend it on **state transitions** (hover, focus, open/close, loading, optimistic feedback) and almost nothing else. Forbidden in the core loop: parallax, infinite ambient animation, particles, large animated backgrounds. Every motion must say something ("this opened", "this is working", "this changed") or it's decoration. Always respect `prefers-reduced-motion`.

## Library roles (summary)

| Library | Role | Use when | Never use for |
|---|---|---|---|
| shadcn/ui | application foundation | primitives, app structure, forms, overlays, tables | decorative effects |
| beUI | motion primitives | agent/AI surfaces, motion-enhanced controls, virtualized tables, finance charts | marketing spectacle |
| Aceternity | visual enhancement | marketing/onboarding/auth accents, one per viewport | data surfaces |
| React Bits | motion expression | animated text/backgrounds, celebratory moments | anything functional |
| Beautiful UI | taste guidance + AI primitives | AI-native surfaces; design reasoning discipline | replacing the foundation |
| Rare UI | specialized interaction & motion | animated KPI counters, unread notification state, checklists/workflow playback, dev contribution activity, AI generation loading, inline delete confirmation | foundation duty, dense data tables, decoration |

Stack one foundation + at most one effect layer per surface + Rare UI only as a specialized layer above the foundation. Two motion libraries animating one page produce visual incoherence and bundle debt.

### Rare UI gate (specialized layer)

Rare UI is a shadcn-compatible, source-owned animated registry (`libraries/rare-ui/`). It is never a default and never replaces the foundation. Before selecting:

1. **Classify the item**: utility (Animated Counter, Notification Bell, Task List, Step Player, Delete Button, OTP Input) → dashboard-safe within budget; specialized (Grid Reveal, GitHub Activity, Folder, Code Block, Scroll Progress, Duration Picker, Family Drawer) → only where the object/state exists; decorative (Fluid Orb, Matrix Orb, Gravity Letters, Gooey Nav, bounce/proximity sidebars) → one per viewport at most, never in dense analytics/CRM/monitoring.
2. **Project-first**: an existing counter, bell, stepper or delete confirm wins — reuse it. Never replace an existing sidebar for animation.
3. **Budget**: count its `visual_intensity`/`motion_intensity` against the context budget exactly like any other source; when a page is over budget the selector penalizes Rare UI candidates.
4. **Mix**: project → foundation → Rare UI → optional other motion. Decorative Rare UI combined with another effect layer is a mixing violation, and more than one decorative item is decoration spam.

Count targets (guidance): dense enterprise 0–3 · polished SaaS 1–5 · AI experience 2–6 · marketing/experimental higher is acceptable. Details: `libraries/rare-ui/rules.md`; anti-patterns: `engine/qa-issues.json` → `rare_ui_anti_patterns`.

## Retrieval by environment

| Environment | Preferred path |
|---|---|
| MCP available (shadcn MCP configured, beUI MCP) | live search/view tools — freshest truth |
| shadcn CLI available | `search` → `view` → `add` |
| Offline / no CLI | catalogs here for discovery + official docs URLs; fetch item JSON via HTTP; raw endpoints for beUI; jsrepo/curl for React Bits |
| Fully offline | compose from project primitives; do not invent external APIs |

## After selection: the design adapter (mandatory)

Retrieved components are raw material, not finished product:

1. **Recolor**: replace hardcoded colors/classes with semantic tokens; strip foreign CSS variables.
2. **Reshape**: align radius, border, shadow, control heights to the project's scale.
3. **Redensify**: match the product's density tier (compact padding/row heights).
4. **Re-state**: ensure hover/focus/disabled/loading/error/empty exist per `states-and-interactions.md`; add reduced-motion fallbacks where the source lacks them.
5. **Responsive check**: verify the component's small-screen behavior matches the product's strategy.
6. **Prune**: remove demo props, sample content, unused variants; keep the dependency footprint minimal.

A component that still looks like its demo has not been adapted.
