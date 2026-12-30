#!/usr/bin/env python3
"""Load and search the library knowledge system.

Usage:
  python3 catalog_loader.py libs
  python3 catalog_loader.py search "compact CRM data table" --top 8
  python3 catalog_loader.py show beui/table
  python3 catalog_loader.py search "animated tabs" --library beui --json

Importable: load_libraries(), all_items(), expand_requirement(), score_item(), search()
"""

import argparse
import json
import sys
from pathlib import Path

SKILL_ROOT = Path(__file__).resolve().parent.parent
CAPABILITY_MAP_PATH = SKILL_ROOT / "engine" / "capability-map.json"
LIBRARIES_DIR = SKILL_ROOT / "libraries"
SKIP_DIRS = {"node_modules", ".git", "dist", "build"}


def load_capability_map():
    try:
        return json.loads(CAPABILITY_MAP_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"canonical_capabilities": [], "requirements": [], "intensity_contexts": {}}


def load_libraries(root=LIBRARIES_DIR):
    """Return [{'profile': {...}, 'catalog': {...}, 'slug': str}] for every valid library folder."""
    root = Path(root)
    libraries = []
    if not root.is_dir():
        return libraries
    for folder in sorted(p for p in root.iterdir() if p.is_dir()):
        lib_file, cat_file = folder / "library.json", folder / "catalog.json"
        if not lib_file.is_file() or not cat_file.is_file():
            continue
        try:
            profile = json.loads(lib_file.read_text(encoding="utf-8"))
            catalog = json.loads(cat_file.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        libraries.append({"slug": folder.name, "profile": profile, "catalog": catalog})
    return libraries


def all_items(root=LIBRARIES_DIR):
    """Flatten catalogs into component items with a `_library` block attached."""
    items = []
    for lib in load_libraries(root):
        profile = lib["profile"]
        meta = {
            "slug": lib["slug"],
            "name": profile.get("name", lib["slug"]),
            "role": profile.get("role"),
            "domain": profile.get("domain"),
            "namespace": profile.get("namespace"),
            "registry_url_template": ((profile.get("registry") or {}).get("item_url_template")),
            "motion_level": profile.get("motion_level", 0),
            "license": profile.get("license"),
            "best_for": profile.get("best_for", []),
            "avoid_for": profile.get("avoid_for", []),
        }
        for item in lib["catalog"].get("items", []):
            enriched = dict(item)
            enriched["_library"] = meta
            items.append(enriched)
    return items


def expand_requirement(text, capmap=None):
    """Map a free-text requirement to capability tags using engine/capability-map.json.
    Capability order is significant: the first entry is the primary capability of the
    requirement (declaration order, direct tokens last)."""
    capmap = capmap or load_capability_map()
    query = text.lower()
    caps, matched_phrases = [], []
    for req in capmap.get("requirements", []):
        for phrase in req.get("phrases", []):
            if phrase in query:
                caps.extend(req.get("capabilities", []))
                matched_phrases.append(phrase)
                break
    for token in query.replace(",", " ").split():
        if token in capmap.get("canonical_capabilities", []):
            caps.append(token)
    return list(dict.fromkeys(caps)), matched_phrases


def score_item(item, query, caps):
    """Keyword + capability score. Returns (score, why[])."""
    why, score = [], 0.0
    q = query.lower()
    name = item.get("name", "").lower()
    title = item.get("title", "").lower()
    if q in name or q in title:
        score += 3
        why.append("name match")
    item_caps = [c.lower() for c in item.get("capabilities", [])]
    for cap in caps:
        if cap in item_caps:
            score += 4
            why.append(f"capability:{cap}")
    haystack = " ".join(item.get("tags", []) + item.get("best_for", []) + [item.get("purpose", "")]).lower()
    for tok in {t for t in q.replace(",", " ").split() if len(t) > 3}:
        if tok in " ".join(item_caps):
            score += 2
            why.append(f"cap:{tok}")
        if tok in name or tok in title:
            score += 1.5
        if tok in haystack:
            score += 0.8
    return score, why


def search(query, library=None, top=10, root=LIBRARIES_DIR):
    capmap = load_capability_map()
    caps, phrases = expand_requirement(query, capmap)
    results = []
    for item in all_items(root):
        if library and item["_library"]["slug"] != library:
            continue
        score, why = score_item(item, query, caps)
        if score <= 0:
            continue
        results.append({
            "id": item.get("id"),
            "name": item.get("name"),
            "title": item.get("title"),
            "library": item["_library"]["slug"],
            "library_name": item["_library"]["name"],
            "role": item["_library"]["role"],
            "category": item.get("category"),
            "purpose": item.get("purpose"),
            "capabilities": item.get("capabilities", []),
            "visual_intensity": item.get("visual_intensity"),
            "motion_intensity": item.get("motion_intensity"),
            "install": item.get("install"),
            "source": item.get("source"),
            "score": round(score, 2),
            "why": sorted(set(why)),
        })
    results.sort(key=lambda r: (-r["score"], r["visual_intensity"] or 0, r["id"] or ""))
    return {"query": query, "expanded_capabilities": caps, "matched_phrases": sorted(set(phrases)), "candidates": results[:top], "candidate_count": len(results)}


def _print_human(payload):
    print(f"query: {payload['query']}")
    print(f"capabilities: {', '.join(payload['expanded_capabilities']) or '(none — keyword match only)'}")
    print(f"candidates: {payload['candidate_count']} (top {len(payload['candidates'])})\n")
    for r in payload["candidates"]:
        reuse = "install:" + (r["install"] or "compose-from-docs")
        print(f"  {r['score']:>5}  {r['id']:<34} v{r['visual_intensity']}/m{r['motion_intensity']}  {reuse}")
        if r["why"]:
            print(f"         why: {', '.join(r['why'][:6])}")


def main():
    parser = argparse.ArgumentParser(description="Load and search the library knowledge catalogs.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("libs", help="List libraries and item counts")
    p_search = sub.add_parser("search", help="Capability search across catalogs")
    p_search.add_argument("query")
    p_search.add_argument("--library")
    p_search.add_argument("--top", type=int, default=10)
    p_search.add_argument("--json", action="store_true", dest="as_json")
    p_show = sub.add_parser("show", help="Show one catalog item by id")
    p_show.add_argument("id")
    p_show.add_argument("--json", action="store_true", dest="as_json")

    args = parser.parse_args()

    if args.cmd == "libs":
        for lib in load_libraries():
            p, c = lib["profile"], lib["catalog"]
            print(f"{lib['slug']:<14} {p.get('role'):<24} {len(c.get('items', [])):>3} items  ({p.get('name')})")
        return 0

    if args.cmd == "search":
        payload = search(args.query, library=args.library, top=args.top)
        if args.as_json:
            print(json.dumps(payload, indent=2))
        else:
            _print_human(payload)
        return 0 if payload["candidates"] else 1

    if args.cmd == "show":
        for item in all_items():
            if item.get("id") == args.id or item.get("name") == args.id:
                print(json.dumps(item, indent=2))
                return 0
        print(f"error: item not found: {args.id}", file=sys.stderr)
        return 1
    return 2


if __name__ == "__main__":
    sys.exit(main())
