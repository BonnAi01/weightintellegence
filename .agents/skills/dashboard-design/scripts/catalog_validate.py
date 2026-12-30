#!/usr/bin/env python3
"""Validate the knowledge system: library profiles, catalogs, capability map and recipes.

Usage:
  python3 catalog_validate.py            # validate the skill in place
  python3 catalog_validate.py --json

Exit codes: 0 = pass (warnings allowed), 1 = errors found, 2 = missing structure.
"""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalog_loader  # noqa: E402

SKILL_ROOT = catalog_loader.SKILL_ROOT
REQUIRED_LIBRARY = ["slug", "name", "role", "homepage", "framework", "styling", "license", "density",
                    "motion_level", "best_for", "avoid_for", "installation", "retrieval", "verified"]
REQUIRED_ITEM = ["id", "name", "title", "library", "category", "purpose", "capabilities",
                 "visual_intensity", "motion_intensity", "density", "best_for", "source", "last_verified"]
REQUIRED_RECIPE = ["recipe", "archetype", "density", "intensity_budget", "requires", "states", "responsive", "qa"]
REQUIRED_PROVIDER = ["slug", "name", "type", "homepage", "retrieval_methods", "authentication", "search",
                     "code_retrieval", "installation", "cache_policy", "license_strategy", "quality_strategy", "verified_at"]
PROVIDER_TYPES = {"dynamic-marketplace", "curated-composition-provider", "registry-aggregator", "theme-provider",
                  "template-provider", "generation-provider", "team-registry"}
PROVIDER_CORE_FILES = ["rules.md", "query-strategy.json", "quality-rules.json", "cache-policy.json", "curated.json"]
PROVIDER_MAPPING_FILES = ["category-map.json", "kind-map.json"]
ALLOWED_ROLES = {"application-foundation", "visual-enhancement", "motion-expression", "motion-primitives",
                 "design-taste-guidance", "specialized-interaction-and-motion", "web3-solana-product-layer"}
ALLOWED_DENSITY = {"compact", "default", "comfortable"}
ALLOWED_ARCHETYPES = {"list", "detail", "dashboard", "analytics", "settings", "pipeline", "kanban", "monitoring",
                      "timeline", "billing", "onboarding", "workspace", "search", "activity", "reporting", "operations"}
URL_RE = re.compile(r"^https?://")
RECIPE_BLOCK_RE = re.compile(r"```json\s*(\{.*?\})\s*```", re.S)
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def validate(root=SKILL_ROOT):
    errors, warnings, stats = [], [], {}
    root = Path(root)

    capmap = catalog_loader.load_capability_map()
    canonical = set(capmap.get("canonical_capabilities", []))
    if not canonical:
        errors.append("engine/capability-map.json missing canonical_capabilities")

    libraries = catalog_loader.load_libraries(root / "libraries")
    stats["libraries"] = len(libraries)
    stats["items"] = sum(len(l["catalog"].get("items", [])) for l in libraries)
    seen_ids = {}

    for lib in libraries:
        slug, profile, catalog = lib["slug"], lib["profile"], lib["catalog"]
        for field in REQUIRED_LIBRARY:
            if field not in profile:
                errors.append(f"{slug}/library.json: missing required field '{field}'")
        if profile.get("slug") != slug:
            errors.append(f"{slug}/library.json: slug '{profile.get('slug')}' does not match directory name")
        if profile.get("role") not in ALLOWED_ROLES:
            errors.append(f"{slug}/library.json: invalid role '{profile.get('role')}'")
        if not (root / "libraries" / slug / "rules.md").is_file():
            errors.append(f"{slug}: rules.md is missing")
        verified = profile.get("verified") or {}
        if not DATE_RE.match(str(verified.get("date", ""))):
            warnings.append(f"{slug}/library.json: verified.date is not YYYY-MM-DD")
        if not verified.get("sources"):
            errors.append(f"{slug}/library.json: verified.sources is empty (record where metadata came from)")
        license_text = str(profile.get("license", "")).lower()
        if "noassertion" in license_text and "verify" not in license_text and "check" not in license_text:
            warnings.append(f"{slug}/library.json: license is unclear — say how to verify it")

        if catalog.get("library") != slug:
            errors.append(f"{slug}/catalog.json: 'library' field must equal '{slug}'")
        for item in catalog.get("items", []):
            iid = item.get("id", f"<unnamed in {slug}>")
            for field in REQUIRED_ITEM:
                if field not in item:
                    errors.append(f"{iid}: missing required field '{field}'")
            if item.get("library") != slug:
                errors.append(f"{iid}: item.library must equal '{slug}'")
            if not str(iid).startswith(slug + "/"):
                errors.append(f"{iid}: id must start with '{slug}/'")
            if iid in seen_ids:
                errors.append(f"{iid}: duplicate id (also in {seen_ids[iid]})")
            seen_ids[iid] = slug
            for field in ("visual_intensity", "motion_intensity"):
                value = item.get(field)
                if not isinstance(value, int) or not 0 <= value <= 5:
                    errors.append(f"{iid}: {field} must be an integer 0-5, got {value!r}")
            densities = item.get("density") or []
            bad = [d for d in densities if d not in ALLOWED_DENSITY]
            if bad:
                errors.append(f"{iid}: invalid density values {bad}")
            unknown = sorted(set(item.get("capabilities", [])) - canonical)
            if unknown:
                errors.append(f"{iid}: capabilities not in engine/capability-map.json: {unknown}")
            if "content" in item or "source_code" in item:
                errors.append(f"{iid}: catalogs must not embed source code (found 'content')")
            for field in ("source", "documentation"):
                value = item.get(field)
                if value and not URL_RE.match(str(value)):
                    errors.append(f"{iid}: {field} is not a URL: {value}")
            if not DATE_RE.match(str(item.get("last_verified", ""))):
                warnings.append(f"{iid}: last_verified is not YYYY-MM-DD")

    # capability map sanity
    caps_in_catalogs = set()
    for item in catalog_loader.all_items(root / "libraries"):
        caps_in_catalogs.update(item.get("capabilities", []))
    for req in capmap.get("requirements", []):
        unknown = sorted(set(req.get("capabilities", [])) - canonical)
        if unknown:
            errors.append(f"capability-map.json: requirement '{req.get('phrases', ['?'])[0]}' uses unknown capabilities {unknown}")
    unused = sorted(canonical - caps_in_catalogs)
    if unused:
        warnings.append(f"capability-map.json: canonical capabilities unused by any catalog item: {unused}")

    # recipes
    recipes_dir = root / "recipes"
    recipe_files = sorted(recipes_dir.glob("*.md")) if recipes_dir.is_dir() else []
    stats["recipes"] = len(recipe_files)
    if not recipe_files:
        warnings.append("recipes/ has no recipe files")
    for path in recipe_files:
        text = path.read_text(encoding="utf-8")
        match = RECIPE_BLOCK_RE.search(text)
        if not match:
            errors.append(f"{path.name}: no ```json build-plan block found")
            continue
        try:
            plan = json.loads(match.group(1))
        except json.JSONDecodeError as exc:
            errors.append(f"{path.name}: build-plan JSON invalid: {exc}")
            continue
        for field in REQUIRED_RECIPE:
            if field not in plan:
                errors.append(f"{path.name}: build plan missing '{field}'")
        if plan.get("archetype") not in ALLOWED_ARCHETYPES:
            errors.append(f"{path.name}: invalid archetype '{plan.get('archetype')}'")
        if plan.get("density") not in ALLOWED_DENSITY:
            errors.append(f"{path.name}: invalid density '{plan.get('density')}'")
        for slot in plan.get("requires", []):
            unknown = sorted(set(slot.get("capabilities", [])) - canonical)
            if unknown:
                errors.append(f"{path.name}: slot '{slot.get('slot')}' uses unknown capabilities {unknown}")
            if not slot.get("capabilities"):
                errors.append(f"{path.name}: slot '{slot.get('slot')}' has no capabilities")
        if len(plan.get("states", [])) < 4:
            errors.append(f"{path.name}: at least 4 states are required")

    # live providers
    providers_dir = root / "providers"
    stats["providers"] = 0
    if providers_dir.is_dir():
        for folder in sorted(p for p in providers_dir.iterdir() if p.is_dir()):
            profile_path = folder / "provider.json"
            if not profile_path.is_file():
                continue
            stats["providers"] += 1
            slug = folder.name
            try:
                profile = json.loads(profile_path.read_text(encoding="utf-8-sig"))
            except json.JSONDecodeError as exc:
                errors.append(f"providers/{slug}/provider.json: invalid JSON: {exc}")
                continue
            if profile.get("slug") != slug:
                errors.append(f"providers/{slug}: slug '{profile.get('slug')}' does not match directory name")
            for field in REQUIRED_PROVIDER:
                if field not in profile:
                    errors.append(f"providers/{slug}: missing required field '{field}'")
            if profile.get("type") not in PROVIDER_TYPES:
                errors.append(f"providers/{slug}: invalid type '{profile.get('type')}'")
            if not DATE_RE.match(str(profile.get("verified_at", ""))):
                warnings.append(f"providers/{slug}: verified_at is not YYYY-MM-DD")
            for method in profile.get("retrieval_methods") or []:
                if not isinstance(method, dict) or "requires_auth" not in method or "verified" not in method:
                    errors.append(f"providers/{slug}: each retrieval method must declare requires_auth and verified")
            auth = profile.get("authentication") or {}
            if auth.get("never_log") is not True:
                errors.append(f"providers/{slug}: authentication.never_log must be true")
            auth_less = auth.get("required") is False or str(auth.get("mode", "")).lower() == "none"
            if not auth.get("env_vars") and not auth.get("login_session") and not auth_less:
                errors.append(f"providers/{slug}: authentication must document env vars, a login session, "
                              f"or an explicit no-auth mode")
            for name in PROVIDER_CORE_FILES:
                if not (folder / name).is_file():
                    errors.append(f"providers/{slug}: missing file '{name}'")
            if not any((folder / name).is_file() for name in PROVIDER_MAPPING_FILES):
                errors.append(f"providers/{slug}: missing a mapping file "
                              f"({' or '.join(PROVIDER_MAPPING_FILES)})")
            for key in ("cache_policy", "quality_strategy"):
                rel = profile.get(key)
                if rel and not (root / rel).is_file():
                    errors.append(f"providers/{slug}: {key} points to missing file '{rel}'")

    # schemas present
    for schema in ("inventory", "library", "component", "catalog", "recipe", "provider"):
        if not (root / "engine" / "schemas" / f"{schema}.schema.json").is_file():
            errors.append(f"engine/schemas/{schema}.schema.json is missing")

    return {"errors": errors, "warnings": warnings, "stats": stats}


def main():
    parser = argparse.ArgumentParser(description="Validate catalogs, capability map, recipes and schemas.")
    parser.add_argument("--root", default=str(SKILL_ROOT))
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    result = validate(Path(args.root))
    if args.as_json:
        print(json.dumps(result, indent=2))
    else:
        stats = result["stats"]
        print(f"libraries: {stats.get('libraries', 0)} | catalog items: {stats.get('items', 0)} | "
              f"recipes: {stats.get('recipes', 0)} | providers: {stats.get('providers', 0)}")
        for warning in result["warnings"]:
            print(f"WARN  {warning}")
        for error in result["errors"]:
            print(f"ERROR {error}")
        print("VALIDATION PASSED" if not result["errors"] else f"VALIDATION FAILED ({len(result['errors'])} errors)")
    return 1 if result["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
