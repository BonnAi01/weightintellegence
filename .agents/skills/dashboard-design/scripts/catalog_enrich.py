#!/usr/bin/env python3
"""Apply curated enrichment patches to catalog items. Merge-only, repeatable, reviewable.

Patches live in libraries/<slug>/enrichment.json:

{
  "patches": [
    {
      "id": "shadcn/form",
      "set":   { "capabilities": ["form"], "visual_intensity": 0 },
      "merge": { "best_for": ["settings pages"], "compatible_with": ["shadcn/field"] }
    }
  ]
}

Usage:
  python3 catalog_enrich.py --check      # validate patches (ids, capabilities, ranges)
  python3 catalog_enrich.py --apply      # write merges into catalog.json
  python3 catalog_enrich.py --dry-run    # show what would change (default)
"""

import argparse
import json
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalog_loader  # noqa: E402

SKILL_ROOT = catalog_loader.SKILL_ROOT
ALLOWED_FIELDS = {"capabilities", "tags", "best_for", "avoid_for", "visual_intensity", "motion_intensity",
                  "density", "responsive", "accessibility", "dependencies", "registry_dependencies",
                  "compatible_with", "incompatible_with", "data_shape", "composition_patterns", "purpose", "category",
                  "source", "documentation", "props", "examples"}


def load_patches(root):
    patches = {}
    for folder in sorted((Path(root) / "libraries").iterdir()):
        file = folder / "enrichment.json"
        if folder.is_dir() and file.is_file():
            data = json.loads(file.read_text(encoding="utf-8-sig"))
            patches[folder.name] = data.get("patches", [])
    return patches


def check(patches, root):
    errors, warnings = [], []
    capmap = catalog_loader.load_capability_map()
    canonical = set(capmap.get("canonical_capabilities", []))
    known_ids = {item["id"] for item in catalog_loader.all_items((Path(root) / "libraries"))}
    for slug, entries in patches.items():
        seen = set()
        for entry in entries:
            pid = entry.get("id")
            if not pid:
                errors.append(f"{slug}: patch without id")
                continue
            if pid in seen:
                errors.append(f"{slug}: duplicate patch for {pid}")
            seen.add(pid)
            if pid not in known_ids:
                errors.append(f"{slug}: patch targets unknown item {pid}")
            for section in ("set", "merge"):
                fields = entry.get(section, {})
                unknown = set(fields) - ALLOWED_FIELDS
                if unknown:
                    errors.append(f"{pid}: {section} uses non-enrichable fields {sorted(unknown)}")
                for cap in fields.get("capabilities", []):
                    if cap not in canonical:
                        errors.append(f"{pid}: capability '{cap}' not in capability-map.json")
                for rank_key in ("visual_intensity", "motion_intensity"):
                    value = fields.get(rank_key)
                    if value is not None and (not isinstance(value, int) or not 0 <= value <= 5):
                        errors.append(f"{pid}: {rank_key} must be int 0-5, got {value!r}")
                for density in fields.get("density", []):
                    if density not in {"compact", "default", "comfortable"}:
                        errors.append(f"{pid}: invalid density '{density}'")
    return errors, warnings


def apply_patches(patches, root, write=False, today=None):
    today = today or date.today().isoformat()
    applied, missing = 0, []
    for slug, entries in patches.items():
        catalog_path = Path(root) / "libraries" / slug / "catalog.json"
        catalog = json.loads(catalog_path.read_text(encoding="utf-8-sig"))
        by_id = {item["id"]: item for item in catalog.get("items", [])}
        changed = 0
        for entry in entries:
            item = by_id.get(entry.get("id"))
            if item is None:
                missing.append(entry.get("id"))
                continue
            for field, value in entry.get("set", {}).items():
                item[field] = value
            for field, value in entry.get("merge", {}).items():
                if isinstance(value, list):
                    existing = item.get(field) or []
                    item[field] = list(dict.fromkeys(existing + [v for v in value if v not in existing]))
                else:
                    item[field] = value
            item["manual"] = True
            item["last_verified"] = today
            item["enriched"] = True
            changed += 1
        if changed and write:
            catalog["updated"] = today
            catalog_path.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
        applied += changed
    return applied, missing


def main():
    parser = argparse.ArgumentParser(description="Apply curated enrichment patches to library catalogs.")
    parser.add_argument("--root", default=str(SKILL_ROOT))
    parser.add_argument("--only", help="Enrich one library slug")
    parser.add_argument("--apply", action="store_true", help="Persist changes (default is dry-run)")
    parser.add_argument("--dry-run", action="store_true", help="Explicit dry-run")
    parser.add_argument("--check", action="store_true", help="Validate patches only")
    args = parser.parse_args()

    root = Path(args.root)
    patches = load_patches(root)
    if args.only:
        if args.only not in patches:
            parser.error(f"unknown library '{args.only}' (has no enrichment.json)")
        patches = {args.only: patches[args.only]}
    errors, _ = check(patches, root)

    total_patches = sum(len(v) for v in patches.values())
    print(f"enrichment files: {len(patches)} | patches: {total_patches}")
    for slug, entries in patches.items():
        print(f"  {slug:<14} {len(entries):>3} patches")

    if errors:
        for error in errors:
            print(f"ERROR {error}")
        return 1
    if args.check:
        print("PATCHES VALID")
        return 0
    if args.apply and args.dry_run:
        parser.error("--apply and --dry-run are mutually exclusive")

    applied, missing = apply_patches(patches, root, write=args.apply)
    if missing:
        print("missing targets: " + ", ".join(str(m) for m in missing))
    print(("APPLIED" if args.apply else "DRY RUN — would apply") + f": {applied} patched items")
    return 0


if __name__ == "__main__":
    sys.exit(main())
