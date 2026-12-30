# Live Providers

Static libraries under `libraries/` are **curated knowledge**: verified catalogs of identifiable component systems. Providers under `providers/` are **live retrieval surfaces**: marketplaces and aggregators whose contents change continuously and must never be mirrored.

```
libraries/   →  curated, verified, versioned knowledge     (catalog_loader.py, component_selector.py)
providers/   →  live discovery, quality-gated, cached      (provider_loader.py → provider_*.py)
```

The dashboard-design skill keeps full authority: providers answer *what exists*; the skill decides *what to use* using project intelligence, design grammar, budgets, mixing rules and QA.

## Source types

| Type | Example | Access |
|---|---|---|
| `PROJECT` | existing repo components | inventory |
| `STATIC_LIBRARY` | shadcn, beUI, Rare UI, Oxygen UI… | `libraries/` |
| `DYNAMIC_MARKETPLACE` | 21st.dev | `providers/21st-dev/` live |
| `CURATED_COMPOSITION` | Watermelon UI (blocks, dashboards, showcases, templates) | `providers/watermelon/` live API + MCP |
| `TEAM_REGISTRY` | 21st team libraries | provider, authenticated |
| `THEME_PROVIDER` | 21st themes | provider, reference only |
| `TEMPLATE_PROVIDER` | 21st templates, Watermelon templates | provider, reference only |
| `GENERATION_PROVIDER` | 21st AI (optional) | provider, only when enabled |

## Registered providers

| Provider | Type | Role | Surfaces |
|---|---|---|---|
| `21st-dev` | dynamic-marketplace | broad component discovery, code retrieval, install | MCP, CLI, REST v1, public markdown |
| `watermelon` | curated-composition-provider | screen/section composition references, blocks, dashboards, showcases, templates; registry installs when reachable | REST v1 (canonical), hosted MCP, repositories |

## Scope routing (`engine/provider-routing.json`, `scripts/provider_router.py`)

Scope decides sources **before** any search: `primitive` → project/foundation; `component` → project/static/21st; `section` → Watermelon blocks/showcases then 21st; `screen` → Watermelon dashboards/showcases then 21st; `application` → Watermelon templates; `reference` → Watermelon only. One live provider per capability, domain catalogs first, primitives never searched.

## Provider directory contract

```
providers/<slug>/
├── provider.json            # normalized contract (engine/schemas/provider.schema.json)
├── rules.md                 # when to use/skip, quality gate, safety, adaptation
├── query-strategy.json      # query planner: capability→queries, suppression, limits
├── quality-rules.json       # admission gate, statuses, scoring dimensions
├── category-map.json        # provider categories → canonical capabilities   (marketplaces)
│   or kind-map.json         # provider content kinds → scope/intended use     (composition providers)
├── cache-policy.json        # TTLs and persistence classes
├── curated.json             # deliberately reviewed favorites only (small, persistent)
├── learned-patterns.json    # abstract design observations, never copied markup
└── composition-learning.json # optional: grammar extraction contract + critique checks (composition providers)
```

## Retrieval ladder (provider-agnostic)

```
requirement → capability → project search (reuse wins)
            → installed libraries → static catalogs
            → decide whether live discovery adds value
            → provider search (free metadata) → shortlist → quality gate
            → code retrieval (shortlist only, metered)
            → dependency + collision + style audits
            → select → install/adapt → normalize to design system → QA
```

Providers are **optional**: the skill remains fully functional offline. Each provider declares `retrieval_methods` with `requires_auth` and `verified` flags; detection degrades gracefully (MCP → CLI → REST → public metadata → unavailable).

## Adding a provider

1. Create `providers/<slug>/` with the files above.
2. Fill `provider.json` from authoritative sources only (docs, OpenAPI, live validation) and stamp `verified_at`.
3. Implement the adapter in `scripts/provider_<slug>.py` exposing:
   `provider_state()`, `search()`, `retrieve()`, `install_command()`, cache helpers.
4. Point `cache_policy`, `quality_strategy` and `category-map` at the provider's JSON files.
5. Add tests: availability detection, auth/quota parsing, search normalization, shortlist/quality gate, collision/dependency audits, fallback behavior.
6. `python3 scripts/catalog_validate.py` must pass (providers are validated alongside libraries).

## Non-negotiables

- No full-marketplace mirroring, no bulk source download, no scraping beyond the documented agent surfaces.
- No popularity-as-quality, no beauty scores, no installation without reading the retrieved code.
- No silent overwrites of project primitives, no bypassing paid/private access, no stored credentials.
- Retrieved components are raw material: they must be normalized until the product looks like one design system.
