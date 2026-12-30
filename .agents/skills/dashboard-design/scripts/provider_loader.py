#!/usr/bin/env python3
"""Load and validate live provider profiles under providers/.

Usage:
  python3 provider_loader.py list
  python3 provider_loader.py show 21st-dev --json
  python3 provider_loader.py state 21st-dev --project . --json
  python3 provider_loader.py validate

Importable: load_providers(root), load_provider(slug, root), validate_provider(profile)
"""

import argparse
import json
import sys
from pathlib import Path

SKILL_ROOT = Path(__file__).resolve().parent.parent
PROVIDERS_DIR = SKILL_ROOT / "providers"

PROVIDER_TYPES = {"dynamic-marketplace", "curated-composition-provider", "registry-aggregator", "theme-provider",
                  "template-provider", "generation-provider", "team-registry"}
REQUIRED_FIELDS = ["slug", "name", "type", "homepage", "retrieval_methods", "authentication", "search",
                   "code_retrieval", "installation", "cache_policy", "license_strategy", "quality_strategy", "verified_at"]
REQUIRED_CORE_FILES = ["provider.json", "rules.md", "query-strategy.json", "quality-rules.json", "cache-policy.json",
                       "curated.json"]
MAPPING_FILES = ["category-map.json", "kind-map.json"]
OPTIONAL_FILES = ["learned-patterns.json", "composition-learning.json"]
REQUIRED_FILES = REQUIRED_CORE_FILES + MAPPING_FILES


def _load_json(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError):
        return None


def load_provider(slug, root=PROVIDERS_DIR):
    folder = Path(root) / slug
    profile = _load_json(folder / "provider.json")
    if profile is None:
        return None
    files = {}
    for name in REQUIRED_FILES + OPTIONAL_FILES:
        path = folder / name
        if not path.is_file():
            files[name] = None
            continue
        files[name] = _load_json(path) if path.suffix == ".json" else path.read_text(encoding="utf-8")
    return {"slug": slug, "profile": profile, "files": files, "root": folder}


def load_providers(root=PROVIDERS_DIR):
    root = Path(root)
    providers = []
    if not root.is_dir():
        return providers
    for folder in sorted(p for p in root.iterdir() if p.is_dir()):
        provider = load_provider(folder.name, root)
        if provider:
            providers.append(provider)
    return providers


def validate_provider(profile):
    errors, warnings = [], []
    for field in REQUIRED_FIELDS:
        if field not in profile:
            errors.append(f"missing required field '{field}'")
    if profile.get("type") not in PROVIDER_TYPES:
        errors.append(f"invalid type '{profile.get('type')}'")
    methods = profile.get("retrieval_methods") or []
    if not isinstance(methods, list) or not methods:
        errors.append("retrieval_methods must be a non-empty list")
    else:
        for method in methods:
            if not isinstance(method, dict) or "method" not in method:
                errors.append("each retrieval method needs a 'method' key")
                continue
            if "requires_auth" not in method or "verified" not in method:
                errors.append(f"retrieval method '{method.get('method')}' must declare requires_auth and verified")
    auth = profile.get("authentication") or {}
    if auth.get("never_log") is not True:
        errors.append("authentication.never_log must be true (credentials must never be printed)")
    auth_less = auth.get("required") is False or str(auth.get("mode", "")).lower() == "none"
    if not auth.get("env_vars") and not auth.get("login_session") and not auth_less:
        errors.append("authentication must document env vars, a login session, or an explicit no-auth mode")
    return {"errors": errors, "warnings": warnings}


def provider_state(slug, project=None, root=PROVIDERS_DIR):
    provider = load_provider(slug, root)
    if provider is None:
        return None
    if slug == "21st-dev":
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import provider_21st
        return provider_21st.provider_state(project=project)
    return {"provider": slug, "available": True, "authenticated": None, "retrieval": None, "methods": {}}


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Load and validate live provider profiles.")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list")
    p_show = sub.add_parser("show")
    p_show.add_argument("slug")
    p_show.add_argument("--json", action="store_true", dest="as_json")
    p_state = sub.add_parser("state")
    p_state.add_argument("slug")
    p_state.add_argument("--project")
    p_state.add_argument("--json", action="store_true", dest="as_json")
    p_validate = sub.add_parser("validate")
    p_validate.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    if args.cmd == "list":
        for provider in load_providers():
            profile = provider["profile"]
            print(f"{provider['slug']:<14} {profile.get('type'):<22} {profile.get('name')}")
        return 0 if load_providers() else 1

    if args.cmd == "show":
        provider = load_provider(args.slug)
        if provider is None:
            print(f"error: provider not found: {args.slug}", file=sys.stderr)
            return 1
        if args.as_json:
            print(json.dumps(provider["profile"], indent=2))
        else:
            profile = provider["profile"]
            print(f"{profile['name']} ({profile['slug']}) — {profile['type']}")
            print(f"homepage: {profile['homepage']} | verified: {profile['verified_at']}")
            for method in profile.get("retrieval_methods", []):
                print(f"  - {method['method']:<16} auth={method.get('requires_auth')} verified={method.get('verified')}")
        return 0

    if args.cmd == "state":
        state = provider_state(args.slug, project=args.project)
        if state is None:
            print(f"error: provider not found: {args.slug}", file=sys.stderr)
            return 1
        print(json.dumps(state, indent=2) if args.as_json else json.dumps(state))
        return 0 if state.get("available") else 1

    results = []
    failures = 0
    for provider in load_providers():
        outcome = validate_provider(provider["profile"])
        missing = [name for name in REQUIRED_CORE_FILES if provider["files"].get(name) is None]
        if not any(provider["files"].get(name) is not None for name in MAPPING_FILES):
            missing.append("category-map.json or kind-map.json")
        outcome["errors"].extend(f"missing file: {name}" for name in missing)
        if outcome["errors"]:
            failures += 1
        results.append({"slug": provider["slug"], **outcome})
    if args.as_json:
        print(json.dumps({"providers": results}, indent=2))
    else:
        for item in results:
            print(f"{item['slug']:<14} {'OK' if not item['errors'] else 'ERRORS'}")
            for error in item["errors"]:
                print(f"  ERROR {error}")
            for warning in item["warnings"]:
                print(f"  WARN  {warning}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
