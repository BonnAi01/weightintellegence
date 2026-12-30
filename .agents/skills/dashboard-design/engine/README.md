# Engine

The dashboard-design skill is a knowledge system, not a component dump. This directory holds the machine-readable contracts; the executable implementations live in `scripts/` (single language, stdlib-only, runnable anywhere the skill is installed).

## Map

| Engine concern | Contract | Implementation |
|---|---|---|
| Project analysis | `schemas/inventory.schema.json` | `scripts/project_analyzer.py` (+ `scripts/ui_inventory.py` for component/token scanning) |
| Library knowledge | `schemas/library.schema.json` | `libraries/*/library.json` |
| Live provider knowledge | `schemas/provider.schema.json` | `providers/*/provider.json` + `scripts/provider_loader.py` |
| Provider search intelligence | `providers/21st-dev/query-strategy.json` + `quality-rules.json` + `category-map.json` | `scripts/provider_search.py` (query planning, shortlist, quality gate, marketplace audits) |
| Provider retrieval & audits | `providers/21st-dev/cache-policy.json` + `curated.json` | `scripts/provider_get.py` (shortlist-gated retrieval, dependency/collision/style audits, provenance), `scripts/provider_21st.py` (availability, auth/quota, search, cache) |
| Provider routing | `provider-routing.json` | `scripts/provider_router.py` (scope inference: primitive/component/section/screen/application/reference; provider minimization) |
| Composition provider | `providers/watermelon/kind-map.json` + `composition-learning.json` | `scripts/provider_watermelon.py` (canonical v1 API, hosted MCP, registry checks, grammar extraction, pattern harvest) |
| Component knowledge | `schemas/component.schema.json` | `libraries/*/catalog.json` items |
| Capability retrieval | `schemas/catalog.schema.json` + `capability-map.json` | `scripts/component_selector.py`, `scripts/catalog_loader.py` |
| Catalog validity | `schemas/catalog.schema.json` | `scripts/catalog_validate.py` |
| Knowledge refresh | `schemas/catalog.schema.json` | `scripts/catalog_refresh.py` |
| Composition | `schemas/recipe.schema.json` | `recipes/*.md` + `scripts/composition_engine.py` (recipe / pattern / intent modes) |
| Pattern layer | `patterns.json` + `mixing-rules.json` | `scripts/composition_engine.py` (`--pattern`, `--intent`) |
| Tiny-prompt expansion | `prompt-expansion.json` + `capability-map.json` (`domain_lexicon`) | `scripts/prompt_expander.py` |
| Information stories | `stories.json` | `scripts/prompt_expander.py`, `scripts/blueprint_engine.py` |
| Screen blueprint | `blueprint.json` | `scripts/blueprint_engine.py` (structures, regions, card necessity, responsive priority) |
| Taste archetypes / novelty | `taste.json` | `scripts/prompt_expander.py` (visual character) |
| Anti-generic detection | `anti-generic.json` | `scripts/blueprint_engine.py` (`audit_structure`, `audit_cards`) |
| Reference analysis | `reference-analysis.json` | agent workflow when a screenshot/reference is provided (`references/screenshot-critic.md`) |
| Intent extraction | `schemas/intent.schema.json` | `scripts/intent_extractor.py` |
| Realistic data | recipe `data_models` | `scripts/seed_data.py` |
| Catalog quality / enrichment | component schema | `scripts/catalog_quality.py`, `scripts/catalog_enrich.py` + `libraries/*/enrichment.json` |
| Visual QA taxonomy | `qa-issues.json` | `references/screenshot-qa.md` |
| Evaluation | `eval/protocol.md` | `eval/run_eval.py` |

## Typical agent flow

```bash
# 1. Understand the project
python3 scripts/project_analyzer.py . --out .ui-inventory.json

# 2. Find components for a requirement (project-first)
python3 scripts/component_selector.py "compact CRM data table" --project . --json

# 3. Resolve a full page recipe into a build plan
python3 scripts/composition_engine.py recipes/crm.md --project . --json

# 4. Refresh library metadata from official registries (safe, merge-only)
python3 scripts/catalog_refresh.py --dry-run

# 5. Validate the whole knowledge system
python3 scripts/catalog_validate.py
```

## Rules

- Catalogs store metadata for discovery. They never store third-party source code; retrieve the authoritative source at implementation time via the registry CLI/MCP or documentation (see `references/library-selection.md`).
- Refresh never destroys manual fields; it merges and stamps `last_verified`.
- The selector always prefers existing project components over retrieving or installing anything. See the project-first rule in `references/library-selection.md`.
