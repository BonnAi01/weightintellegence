#!/usr/bin/env python3
"""Scope-aware provider router: decide WHICH sources to query before searching anything.

Usage:
  python3 provider_router.py --requirement "analytics composition" --json
  python3 provider_router.py --capability agent-activity --json
  python3 provider_router.py --scope screen --domain finance --json

Importable: infer_scope, route, query_plan

The router is data-driven (engine/provider-routing.json) and enforces provider minimization:
one live provider per capability, domain catalogs before live providers, primitives never searched.
"""

import argparse
import json
import sys
from pathlib import Path

SKILL_ROOT = Path(__file__).resolve().parent.parent
ROUTING_PATH = SKILL_ROOT / "engine" / "provider-routing.json"
SCOPES = ["primitive", "component", "section", "screen", "application", "reference"]
PROVIDER_IDS = ["watermelon", "21st-dev", "oxygen-ui"]


def load_routing():
    try:
        return json.loads(ROUTING_PATH.read_text(encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError):
        return {"routes": [], "capability_overrides": [], "minimization": {}, "scope_inference": {}}


def infer_scope(capability=None, requirement=None, pattern=None, capabilities=()):
    routing = load_routing()
    inference = routing.get("scope_inference") or {}
    caps = [cap for cap in ([capability] if capability else []) + list(capabilities or []) if cap]
    primitive_caps = set(inference.get("primitive_capabilities") or [])
    if caps and all(cap in primitive_caps for cap in caps):
        return "primitive"
    text = (requirement or "").lower()
    if pattern:
        return "screen"
    if any(signal in text for signal in inference.get("application_signals") or []):
        return "application"
    if any(signal in text for signal in inference.get("section_signals") or []):
        return "section"
    if any(signal in text for signal in inference.get("screen_signals") or []):
        return "screen"
    if caps:
        return "component"
    return "component"


def route(requirement=None, capability=None, capabilities=(), scope=None, domain=None, inventory=None):
    routing = load_routing()
    caps = [cap for cap in ([capability] if capability else []) + list(capabilities or []) if cap]
    resolved_scope = scope or infer_scope(capability=capability, requirement=requirement, pattern=None,
                                          capabilities=capabilities)
    if resolved_scope not in SCOPES:
        resolved_scope = "component"

    preferred, live_providers, rationale = None, [], []
    for override in routing.get("capability_overrides", []):
        if caps and set(caps) & set(override.get("capabilities") or []):
            preferred = override.get("preferred") or []
            live_providers = override.get("live_providers") or []
            rationale.append(f"capability override matched: {sorted(set(caps) & set(override['capabilities']))}")
            break
    if preferred is None:
        for entry in routing.get("routes", []):
            if entry.get("scope") == resolved_scope:
                preferred = entry.get("preferred") or []
                live_providers = entry.get("live_providers") or []
                rationale.append(f"scope route: {resolved_scope}")
                break
    preferred = preferred or ["project", "static-catalogs"]

    domain_provider = None
    if domain:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        try:
            import catalog_loader
            for library in catalog_loader.load_libraries():
                library_domain = (library["profile"].get("domain") or "").lower()
                if library_domain and domain.lower() in library_domain:
                    domain_provider = library["slug"]
                    break
        except Exception:  # noqa: BLE001 - routing must never crash on library discovery
            domain_provider = None
        if domain_provider is None:
            try:
                import provider_loader
                for provider in provider_loader.load_providers():
                    provider_domain = (provider["profile"].get("domain") or "").lower()
                    if provider_domain and domain.lower() in provider_domain:
                        domain_provider = provider["slug"]
                        break
            except Exception:  # noqa: BLE001
                domain_provider = None
    if domain_provider:
        preferred = [domain_provider] + [source for source in preferred if source != domain_provider]
        rationale.append(f"domain catalog '{domain_provider}' outranks live providers for domain capabilities")

    minimization = routing.get("minimization") or {}
    primary_live = None
    for provider in live_providers:
        if provider in PROVIDER_IDS:
            primary_live = provider
            break
    if domain_provider:
        live_providers = [provider for provider in live_providers if provider != domain_provider]

    return {
        "scope": resolved_scope,
        "capabilities": caps,
        "domain": domain,
        "need": requirement or (", ".join(caps) if caps else resolved_scope),
        "preferred": preferred,
        "live_providers": live_providers,
        "primary_live_provider": primary_live if not domain_provider else None,
        "rationale": rationale + ((minimization.get("rules") or [])[:1] if live_providers else []),
        "minimization": {"max_live_providers_per_capability": minimization.get("max_live_providers_per_capability", 1)},
    }


def query_plan(routes):
    """Collapse a list of routes into the minimal set of provider queries."""
    plan, seen = [], set()
    for entry in routes:
        provider = entry.get("primary_live_provider")
        if not provider:
            continue
        for kind_scope in [entry.get("scope")]:
            marker = (provider, kind_scope)
            if marker in seen:
                continue
            seen.add(marker)
            plan.append({"provider": provider, "scope": kind_scope, "need": entry.get("need")})
    return plan


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Route UI needs to the right sources by scope.")
    parser.add_argument("--requirement")
    parser.add_argument("--capability")
    parser.add_argument("--capabilities", help="Comma-separated capability tags")
    parser.add_argument("--scope", choices=SCOPES)
    parser.add_argument("--domain")
    parser.add_argument("--project")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    if not any([args.requirement, args.capability, args.capabilities, args.scope]):
        parser.error("provide a requirement, capability or scope")

    capabilities = [cap.strip() for cap in (args.capabilities or "").split(",") if cap.strip()]
    inventory = None
    if args.project:
        import project_analyzer
        inventory = project_analyzer.analyze(Path(args.project))

    result = route(requirement=args.requirement, capability=args.capability, capabilities=capabilities,
                   scope=args.scope, domain=args.domain, inventory=inventory)
    if args.as_json:
        print(json.dumps(result, indent=2))
    else:
        print(f"scope: {result['scope']} | need: {result['need']}")
        print("preferred: " + " -> ".join(result["preferred"]))
        print("live providers: " + (", ".join(result["live_providers"]) or "none"))
        for reason in result["rationale"]:
            print(f"  rationale: {reason}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
