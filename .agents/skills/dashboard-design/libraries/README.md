# Library Knowledge System

> Static, curated component libraries live here. Continuously-changing marketplaces are handled separately under `providers/` (see `providers/README.md`); they are never mirrored into `libraries/`.

Every supported library lives in its own directory:

```
libraries/<slug>/
├── library.json      # profile: role, registry, retrieval, license, intensity, verified sources
├── catalog.json      # component knowledge items (capability metadata, not source code)
├── enrichment.json   # curated patches for auto-indexed items (scripts/catalog_enrich.py)
└── rules.md          # when to use it, when not to, adaptation rules
```

## How it works

- **Discovery**: `scripts/catalog_loader.py` loads all directories that contain the three files. Adding a new library is dropping in a new folder — no code changes required.
- **Retrieval**: `scripts/component_selector.py` maps a natural-language requirement through `engine/capability-map.json` into capability tags, scores catalog items, and applies the **project-first rule** using an inventory from `scripts/project_analyzer.py`.
- **Refresh**: `scripts/catalog_refresh.py` downloads each library's registry index (per its `refresh` block), merges new metadata, preserves manual fields, and stamps `last_verified`. Safe to run repeatedly; `--dry-run` first.
- **Validation**: `scripts/catalog_validate.py` enforces the schemas in `engine/schemas/`.
- **Quality**: `scripts/catalog_quality.py` reports enrichment %, composition metadata coverage and priority-capability gaps; `scripts/catalog_enrich.py --apply` merges curated patches (refresh-preserving).

## Shipped libraries

| Slug | Role | Registry | Notes |
|---|---|---|---|
| `shadcn` | application foundation | built-in `@shadcn` | install by bare name; MCP built into CLI |
| `beui` | motion primitives | `@beui` | strongest third-party set for AI/agent surfaces; hosted MCP |
| `aceternity` | visual enhancement | `@aceternity` | marketing/onboarding accents only; Pro blocks are paid metadata |
| `react-bits` | motion expression | `@react-bits` | 4 variants per component; heavy deps (gsap/three/ogl) |
| `beautiful-ui` | design-taste guidance + AI primitives | URL registry | not directory-listed; install by URL |
| `rare-ui` | specialized interaction & motion | `swamimalode07/rare-ui` (GitHub) | utility items dashboard-safe; decorative items budget-gated; catalog refreshable from the official registry index |
| `oxygen-ui` | web3/Solana product layer | URL registry (`oxygenui.xyz/r/{name}.json`) | hard domain gate (tier:generic/financial/web3/trading); license NOASSERTION — verify before commercial use; 72 live registry items |

All seven were verified against official sources on 2026-09-19 (see each `library.json` → `verified.sources`).

## Adding a library (no skill rewrite required)

1. `libraries/<slug>/library.json` — copy the shape of an existing profile; required fields are enforced by `engine/schemas/library.schema.json`. Set `"refresh": null` if there is no programmatic index.
2. `libraries/<slug>/catalog.json` — add items; each must satisfy `engine/schemas/component.schema.json`. Keep metadata only: no embedded source code.
3. `libraries/<slug>/rules.md` — usage decision rules (when it wins, when it loses, adaptation).
4. `python3 scripts/catalog_validate.py` — must pass.
5. Optional: add requirements to `engine/capability-map.json` if the library introduces new capability language.

## Catalog philosophy

- Metadata is cheap and searchable; source is retrieved fresh at build time from the authoritative registry/CLI/MCP.
- Never embed third-party source in catalogs. Never mirror paid/proprietary source (Aceternity Pro). Respect licenses recorded in each profile.
- `last_verified` is the freshness contract. Unverified values are `null`, not guesses.
