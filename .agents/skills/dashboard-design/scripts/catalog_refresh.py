#!/usr/bin/env python3
"""Refresh library catalogs from their official registry indexes. Merge-only: never destroys manual metadata.

Usage:
  python3 catalog_refresh.py --dry-run                 # show what would change (default is dry-run)
  python3 catalog_refresh.py --write                   # persist changes
  python3 catalog_refresh.py --only beui --write
  python3 catalog_refresh.py --only shadcn --from-file index.json --write   # offline / testing
  python3 catalog_refresh.py --write --allow-offline   # tolerate network failures

Behavior:
  - Existing manual items (manual=true): only last_verified is stamped; nothing else is touched.
  - Auto items (manual=false): title/description kept in sync.
  - New registry items: added as minimal skeleton metadata (manual=false) for discovery.
  - Items that disappear from an index: flagged lifecycle=deprecated (never deleted).
  - Registry indexes can be narrowed per profile: `item_filter` (name regex) and
    `item_type_field`/`item_type_filter` (e.g. keep only `registry:ui` so shadcn `registry:lib`
    helpers such as Rare UI's `utils` are not indexed as components).
"""

import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalog_loader  # noqa: E402
import net_guard  # noqa: E402

SKILL_ROOT = catalog_loader.SKILL_ROOT
USER_AGENT = "dashboard-design-catalog-refresh/1.0 (+skill knowledge system)"


def fetch_json(url, timeout=20):
    """Guarded fetch: HTTPS only, allowlisted registry hosts (scripts/net_guard.py)."""
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    net_guard.assert_allowed(url)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8-sig", errors="replace"))


def _dig(data, path):
    if not path:
        return data
    current = data
    for part in str(path).split("."):
        if isinstance(current, dict) and part in current:
            current = current[part]
        else:
            return None
    return current


def extract_items(index, refresh_cfg):
    items = _dig(index, refresh_cfg.get("items_path")) if refresh_cfg.get("items_path") else None
    if items is None and isinstance(index, list):
        items = index
    if items is None:
        items = _dig(index, "items")
    if isinstance(items, dict):
        items = list(items.values())
    if not isinstance(items, list):
        return []
    name_field = refresh_cfg.get("item_name_field") or "name"
    title_field = refresh_cfg.get("item_title_field") or "title"
    desc_field = refresh_cfg.get("item_description_field") or "description"
    item_filter = refresh_cfg.get("item_filter")
    type_field = refresh_cfg.get("item_type_field")
    type_filter = refresh_cfg.get("item_type_filter")
    name_strip = refresh_cfg.get("name_strip") or ""
    extracted = []
    for entry in items:
        if not isinstance(entry, dict):
            continue
        if type_field and type_filter:
            entry_type = entry.get(type_field)
            if not isinstance(entry_type, str) or not re.search(type_filter, entry_type):
                continue
        name = entry.get(name_field)
        if not name:
            continue
        name = str(name)
        if item_filter and not re.search(item_filter, name):
            continue
        registry_item = name
        if name_strip and name.endswith(name_strip):
            name = name[: -len(name_strip)]
        extracted.append({
            "name": name,
            "registry_item": registry_item,
            "title": str(entry.get(title_field) or name),
            "description": str(entry.get(desc_field) or "").strip() or None,
            "type": entry.get("type"),
            "dependencies": [d for d in (entry.get("dependencies") or []) if isinstance(d, str)],
            "registry_dependencies": [d for d in (entry.get("registryDependencies") or []) if isinstance(d, str)],
        })
    return extracted


def _install_command(profile, name):
    namespace = profile.get("namespace")
    command = ((profile.get("installation") or {}).get("command")) or ""
    if "<item>" in command:
        return command.replace("<item>", name)
    if namespace and namespace != "@shadcn":
        return f"npx shadcn@latest add {namespace}/{name}"
    if namespace == "@shadcn":
        return f"npx shadcn@latest add {name}"
    template = (profile.get("registry") or {}).get("item_url_template")
    if template:
        return f"npx shadcn@latest add {template.replace('{name}', name)}"
    return None


def _skeleton_item(profile, fetched, today):
    slug = profile["slug"]
    name = fetched["name"]
    return {
        "id": f"{slug}/{name}",
        "name": name,
        "title": fetched["title"],
        "library": slug,
        "category": "unclassified",
        "purpose": fetched["description"] or f"{fetched['title']} — auto-indexed from the {profile.get('name')} registry; enrich metadata before first use.",
        "capabilities": [],
        "tags": ["auto-indexed"],
        "best_for": [],
        "avoid_for": [],
        "visual_intensity": 1,
        "motion_intensity": int(profile.get("motion_level") or 0),
        "density": ["default"],
        "responsive": True,
        "accessibility": None,
        "dependencies": fetched.get("dependencies", []),
        "registry_dependencies": fetched.get("registry_dependencies", []),
        "compatible_with": [],
        "incompatible_with": [],
        "install": _install_command(profile, fetched.get("registry_item") or name),
        "source": profile.get("homepage"),
        "registry": profile.get("namespace"),
        "lifecycle": "stable",
        "manual": False,
        "last_verified": today,
    }


def merge_catalog(catalog, profile, fetched_items, today=None):
    """Merge fetched registry items into a catalog dict. Returns (catalog, report)."""
    today = today or date.today().isoformat()
    report = {"added": [], "refreshed": [], "deprecated": [], "manual_untouched": [], "unchanged": []}
    by_name = {item.get("name"): item for item in catalog.get("items", [])}
    seen = set()

    for fetched in fetched_items:
        seen.add(fetched["name"])
        existing = by_name.get(fetched["name"])
        if existing is None:
            item = _skeleton_item(profile, fetched, today)
            catalog.setdefault("items", []).append(item)
            by_name[fetched["name"]] = item
            report["added"].append(fetched["name"])
            continue
        if existing.get("manual", True):
            existing["last_verified"] = today
            report["manual_untouched"].append(fetched["name"])
            continue
        changed = False
        if fetched.get("title") and existing.get("title") != fetched["title"]:
            existing["title"] = fetched["title"]
            changed = True
        if fetched.get("description") and existing.get("purpose") != fetched["description"]:
            existing["purpose"] = fetched["description"]
            changed = True
        if fetched.get("dependencies") is not None and existing.get("dependencies") != fetched["dependencies"]:
            existing["dependencies"] = fetched["dependencies"]
            changed = True
        if existing.get("lifecycle") == "deprecated":
            existing["lifecycle"] = "stable"
            changed = True
        existing["last_verified"] = today
        report["refreshed" if changed else "unchanged"].append(fetched["name"])

    for name, item in by_name.items():
        if name in seen or item.get("manual", True):
            continue
        if item.get("lifecycle") != "deprecated":
            item["lifecycle"] = "deprecated"
            report["deprecated"].append(name)

    catalog["library"] = profile["slug"]
    catalog["updated"] = today
    catalog["last_refresh"] = {
        "date": today,
        "source": ((profile.get("refresh") or {}).get("index_url")) or "from-file",
        "added": len(report["added"]),
        "refreshed": len(report["refreshed"]),
        "deprecated": len(report["deprecated"]),
        "manual_untouched": len(report["manual_untouched"]),
    }
    return catalog, report


def refresh_library(lib, from_file=None, timeout=20):
    profile, catalog = lib["profile"], lib["catalog"]
    refresh_cfg = profile.get("refresh") or {}
    if refresh_cfg.get("source") != "registry-index" or not (refresh_cfg.get("index_url") or from_file):
        return {"slug": lib["slug"], "status": "skipped", "reason": "no registry index configured"}

    if from_file:
        index = json.loads(Path(from_file).read_text(encoding="utf-8-sig"))
        source = f"file:{from_file}"
    else:
        index = fetch_json(refresh_cfg["index_url"], timeout=timeout)
        source = refresh_cfg["index_url"]

    fetched = extract_items(index, refresh_cfg)
    if not fetched:
        return {"slug": lib["slug"], "status": "error", "reason": "index contained no items with a name field"}

    catalog, report = merge_catalog(catalog, profile, fetched)
    catalog["last_refresh"]["source"] = source
    return {"slug": lib["slug"], "status": "ok", "source": source, "fetched": len(fetched), "report": report, "catalog": catalog}


def main():
    parser = argparse.ArgumentParser(description="Merge official registry indexes into library catalogs (safe, repeatable).")
    parser.add_argument("--root", default=str(SKILL_ROOT))
    parser.add_argument("--only", help="Refresh one library slug")
    parser.add_argument("--from-file", help="Read the index from a local JSON file (offline / testing); requires --only")
    parser.add_argument("--write", action="store_true", help="Persist changes (default is dry-run)")
    parser.add_argument("--dry-run", action="store_true", help="Explicit dry-run mode (default; writes nothing)")
    parser.add_argument("--timeout", type=int, default=20)
    parser.add_argument("--allow-offline", action="store_true", help="Do not fail when the network is unavailable")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    if args.from_file and not args.only:
        parser.error("--from-file requires --only")
    if args.write and args.dry_run:
        parser.error("--write and --dry-run are mutually exclusive")
    write = args.write and not args.dry_run

    root = Path(args.root)
    libraries = catalog_loader.load_libraries(root / "libraries")
    if args.only:
        libraries = [l for l in libraries if l["slug"] == args.only]
        if not libraries:
            print(f"error: unknown library '{args.only}'", file=sys.stderr)
            return 2

    results, failures = [], []
    for lib in libraries:
        try:
            result = refresh_library(lib, from_file=args.from_file, timeout=args.timeout)
        except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
            result = {"slug": lib["slug"], "status": "error", "reason": f"{type(exc).__name__}: {exc}"}
        results.append({k: v for k, v in result.items() if k != "catalog"})
        if result["status"] == "error":
            failures.append(lib["slug"])
            continue
        if result["status"] == "ok" and write:
            (root / "libraries" / lib["slug"] / "catalog.json").write_text(
                json.dumps(result["catalog"], indent=2) + "\n", encoding="utf-8")
            results[-1]["written"] = True

    if args.as_json:
        print(json.dumps({"results": results, "dry_run": not write, "failures": failures}, indent=2))
    else:
        print(f"{'DRY RUN — no files written' if not write else 'WRITE MODE'}")
        for r in results:
            if r["status"] == "ok":
                rep = r["report"]
                print(f"  {r['slug']:<14} ok   fetched:{r['fetched']:>4}  added:{len(rep['added']):>3} refreshed:{len(rep['refreshed']):>3} "
                      f"deprecated:{len(rep['deprecated']):>2} manual-untouched:{len(rep['manual_untouched']):>3}"
                      + ("  [written]" if r.get("written") else ""))
                if rep["added"]:
                    preview = ", ".join(rep["added"][:6]) + (" ..." if len(rep["added"]) > 6 else "")
                    print(f"                 new: {preview}")
            else:
                print(f"  {r['slug']:<14} {r['status']}: {r.get('reason')}")
    if failures and not args.allow_offline:
        print(f"\n{len(failures)} refresh failure(s). Use --allow-offline to tolerate network issues.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
