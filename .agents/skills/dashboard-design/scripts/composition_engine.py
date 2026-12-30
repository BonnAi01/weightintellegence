#!/usr/bin/env python3
"""Resolve a recipe, a pattern, or a raw intent into a concrete build plan for a project.

Usage:
  python3 composition_engine.py recipes/crm.md --project . 
  python3 composition_engine.py crm --project . --json
  python3 composition_engine.py --pattern entity-list --project . --json
  python3 composition_engine.py --intent "Build a CRM where salespeople manage companies" --project . --json

Recipe mode: resolves domain slots (single primary candidate each) and attaches the pattern.
Pattern mode: resolves every layer capability into multi-component sections + composition tree.
Intent mode: extracts structured requirements, then resolves the inferred pattern.
"""

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import component_selector  # noqa: E402
import intent_extractor  # noqa: E402

SKILL_ROOT = component_selector.catalog_loader.SKILL_ROOT
RECIPES_DIR = SKILL_ROOT / "recipes"
PATTERNS_PATH = SKILL_ROOT / "engine" / "patterns.json"
MIXING_PATH = SKILL_ROOT / "engine" / "mixing-rules.json"
RECIPE_BLOCK_RE = re.compile(r"```json\s*(\{.*?\})\s*```", re.S)
BASELINE_STATES = ["loading", "empty", "error"]


def _load_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def load_patterns():
    return _load_json(PATTERNS_PATH)


def load_pattern(pattern_id):
    for pattern in load_patterns().get("patterns", []):
        if pattern["id"] == pattern_id:
            return pattern
    return None


def load_mixing_rules():
    return _load_json(MIXING_PATH)


def load_recipe(ref):
    path = Path(ref)
    if not path.is_file():
        candidate = RECIPES_DIR / (str(ref) + ("" if str(ref).endswith(".md") else ".md"))
        if candidate.is_file():
            path = candidate
        else:
            raise FileNotFoundError(f"recipe not found: {ref}")
    text = path.read_text(encoding="utf-8")
    match = RECIPE_BLOCK_RE.search(text)
    if not match:
        raise ValueError(f"{path} has no ```json build-plan block")
    plan = json.loads(match.group(1))
    plan["_path"] = str(path)
    return plan


def _norm(value):
    return re.sub(r"[^a-z0-9]", "", str(value or "").lower())


def resolve_tree(node, inventory, context, depth=0):
    """Resolve a composition tree: nodes are component names, {name, children}, or {root, children}."""
    if depth > 6:
        return node
    if isinstance(node, str):
        node = {"name": node}
    if "root" in node:
        node = {"name": node.get("root"), "children": node.get("children", [])}
    name = node.get("name")
    resolved = None
    for comp in inventory.get("existing_components", []):
        if _norm(comp["name"]) == _norm(name) or _norm(name) in _norm(comp["name"]):
            resolved = {"source": "project", "id": f"project/{comp['name']}", "name": comp["name"], "path": comp["file"]}
            break
    if resolved is None:
        for item in component_selector.catalog_loader.all_items():
            if _norm(item.get("title")) == _norm(name) or _norm(item.get("name")) == _norm(name):
                resolved = {"source": "catalog", "id": item["id"], "name": item.get("title"), "install": item.get("install")}
                break
    result = {"name": name, "resolved": resolved}
    children = node.get("children")
    if children:
        result["children"] = [resolve_tree(child, inventory, context, depth + 1) for child in children]
    return result


def _sum_intensity(components):
    visual = sum((c.get("visual_intensity") or 0) for c in components if c)
    motion = sum((c.get("motion_intensity") or 0) for c in components if c)
    return visual, motion


def audit_mixing(sections, mixing=None):
    mixing = mixing or load_mixing_rules()
    layer_defs = mixing.get("layers", {})
    foundation = set(layer_defs.get("foundation", {}).get("libraries", []))
    effect = set(layer_defs.get("effect", {}).get("libraries", [])) | set(layer_defs.get("guidance", {}).get("libraries", []))
    accent = set(layer_defs.get("interaction-motion", {}).get("libraries", []))
    domain_layer = set(layer_defs.get("domain", {}).get("libraries", []))
    used_foundation, used_effect, used_accent, used_domain = set(), set(), set(), set()
    rare_decorative, rare_high_motion = [], []
    capability_counts = {}
    components = [c for s in sections for c in s.get("components", [])]
    for comp in components:
        lib = comp.get("library")
        if lib in foundation:
            used_foundation.add(lib)
        if lib in effect:
            used_effect.add(lib)
        if lib in domain_layer:
            used_domain.add(lib)
        if lib in accent:
            used_accent.add(lib)
            if "decorative" in (comp.get("tags") or []) or (comp.get("visual_intensity") or 0) >= 4:
                rare_decorative.append(comp.get("id"))
            if (comp.get("motion_intensity") or 0) >= 4:
                rare_high_motion.append(comp.get("id"))
        for cap in comp.get("capabilities", []):
            capability_counts[cap] = capability_counts.get(cap, 0) + 1
    dedupe_caps = {"toast", "notification", "data-table", "dialog", "drawer", "command-menu", "tabs", "select"}
    duplicates = [cap for cap, n in capability_counts.items() if n > 1 and cap in dedupe_caps]
    violations = []
    if len(used_foundation) > 1:
        violations.append({"rule": "single-foundation", "detail": sorted(used_foundation), "severity": "error"})
    if len(used_effect) > 1:
        violations.append({"rule": "single-effect-layer", "detail": sorted(used_effect), "severity": "error"})
    if len(used_domain) > 1:
        violations.append({"rule": "single-domain-layer", "detail": sorted(used_domain), "severity": "error"})
    if len(rare_decorative) > 1:
        violations.append({"rule": "rare-ui-decoration-spam", "detail": rare_decorative, "severity": "error"})
    if len(rare_high_motion) > 1:
        violations.append({"rule": "rare-ui-motion-overload", "detail": rare_high_motion, "severity": "warning"})
    if rare_decorative and used_effect:
        violations.append({"rule": "rare-ui-library-mixing", "detail": {"rare-ui": rare_decorative, "effect": sorted(used_effect)}, "severity": "warning"})
    if duplicates:
        violations.append({"rule": "no-duplicate-categories", "detail": duplicates, "severity": "error"})
    provider_components = [c for c in components
                           if c.get("provider") == "21st-dev" or c.get("library") == "21st-dev"]
    marketplace = {
        "components": len(provider_components),
        "authors": sorted({c.get("author") for c in provider_components if c.get("author")}),
    }
    if len(provider_components) > 3 or len(marketplace["authors"]) > 2:
        violations.append({"rule": "marketplace-collage", "detail": marketplace, "severity": "warning"})
    return {
        "foundation": sorted(used_foundation),
        "effect_layers": sorted(used_effect),
        "interaction_motion": sorted(used_accent),
        "domain_layers": sorted(used_domain),
        "marketplace": marketplace,
        "rare_ui_decorative": rare_decorative,
        "duplicate_capabilities": duplicates,
        "violations": violations,
    }


def build_state_plan(states, state_library):
    return [
        {"id": state, "label": state_library.get(state, {}).get("label", state.title()),
         "treatment": state_library.get(state, {}).get("treatment", "Define per states-and-interactions.md.")}
        for state in states
    ]


def compute_budget_usage(sections, pattern):
    components = [c for s in sections for c in s.get("components", []) if c]
    visual, motion = _sum_intensity(components)
    budget = (pattern or {}).get("budget", {})
    contributors = sorted(
        [{"id": c.get("id"), "visual": c.get("visual_intensity") or 0, "motion": c.get("motion_intensity") or 0} for c in components],
        key=lambda c: (-(c["visual"] + c["motion"]), c["id"] or ""),
    )[:5]
    return {
        "visual": visual,
        "motion": motion,
        "visual_budget": budget.get("visual"),
        "motion_budget": budget.get("motion"),
        "over_visual": bool(budget.get("visual") is not None and visual > budget["visual"]),
        "over_motion": bool(budget.get("motion") is not None and motion > budget["motion"]),
        "top_contributors": contributors,
    }


def resolve_pattern(pattern_id, inventory=None, project=None, context=None, top=3, domain=None, provider_candidates=None):
    pattern = load_pattern(pattern_id)
    if pattern is None:
        raise ValueError(f"unknown pattern: {pattern_id}")
    if inventory is None and project:
        import project_analyzer
        inventory = project_analyzer.analyze(Path(project))
    inventory = inventory or {}
    context = context or pattern.get("context", "default-saas")
    product_domain = domain or pattern.get("domain")

    capmap = component_selector.catalog_loader.load_capability_map()
    compose_only = set(capmap.get("compose_only", []))
    sections, unresolved = [], []
    for layer in load_patterns().get("layer_order", []):
        spec = (pattern.get("layers") or {}).get(layer)
        if not spec:
            continue
        components, by_id = [], {}
        for capability in spec.get("capabilities", []):
            if capability in compose_only:
                components.append({"id": None, "capability": capability, "composed": True,
                                   "note": f"{capability} is a composed pattern — build it from the layer's primitives following references/composition.md"})
                continue
            result = component_selector.select(capabilities=[capability], inventory=inventory, top=1, context=context,
                                               domain=product_domain, provider_candidates=provider_candidates)
            top_candidate = result["recommendation"]["top"]
            if top_candidate is None:
                unresolved.append(f"{layer}:{capability}")
                components.append({"id": None, "capability": capability, "unresolved": True})
                continue
            existing = by_id.get(top_candidate["id"])
            if existing is not None:
                existing["covered_capabilities"].append(capability)
                continue
            top_candidate = dict(top_candidate)
            top_candidate["capability"] = capability
            top_candidate["covered_capabilities"] = [capability]
            by_id[top_candidate["id"]] = top_candidate
            components.append(top_candidate)
        sections.append({"slot": layer, "required": spec.get("required", True), "components": components})

    state_library = load_patterns().get("state_library", {})
    tree = resolve_tree(pattern.get("composition"), inventory, context) if pattern.get("composition") else None
    mixing = audit_mixing(sections)
    budget_usage = compute_budget_usage(sections, pattern)
    warnings = [f"{r['rule']}: {r['detail']}" for r in mixing["violations"]]
    if budget_usage["over_visual"]:
        warnings.append(f"visual intensity {budget_usage['visual']} exceeds pattern budget {budget_usage['visual_budget']}")
    if budget_usage["over_motion"]:
        warnings.append(f"motion intensity {budget_usage['motion']} exceeds pattern budget {budget_usage['motion_budget']}")

    return {
        "mode": "pattern",
        "pattern": {
            "id": pattern["id"],
            "title": pattern["title"],
            "archetype": pattern["archetype"],
            "density": pattern["density"],
            "budget": pattern.get("budget"),
        },
        "resolved_at": datetime.now(timezone.utc).isoformat(),
        "context": context,
        "domain": product_domain,
        "sections": sections,
        "unresolved": unresolved,
        "composition_tree": tree,
        "states": pattern.get("states", []),
        "state_plan": build_state_plan(pattern.get("states", []), state_library),
        "responsive": pattern.get("responsive", {}),
        "qa": pattern.get("qa", []),
        "budget_usage": budget_usage,
        "mixing_audit": mixing,
        "warnings": warnings,
    }


def resolve(recipe_ref, inventory=None, project=None, context=None, top=4, domain=None, provider_candidates=None):
    plan = load_recipe(recipe_ref)
    context = context or _context_for(plan)
    if inventory is None and project:
        import project_analyzer
        inventory = project_analyzer.analyze(Path(project))
    inventory = inventory or {}
    product_domain = domain or plan.get("domain")

    compose_only = set(component_selector.catalog_loader.load_capability_map().get("compose_only", []))
    sections, unresolved = [], []
    for slot in plan.get("requires", []):
        selectable = [c for c in slot["capabilities"] if c not in compose_only]
        composed = [c for c in slot["capabilities"] if c in compose_only]
        top_candidate, alternatives = None, []
        if selectable:
            result = component_selector.select(capabilities=selectable, inventory=inventory,
                                               top=top, context=context, domain=product_domain,
                                               provider_candidates=provider_candidates)
            top_candidate = result["recommendation"]["top"]
            alternatives = result["candidates"][1:top]
            if top_candidate is None:
                unresolved.append(slot["slot"])
        sections.append({
            "slot": slot["slot"],
            "required": slot.get("required", True),
            "needed_capabilities": slot["capabilities"],
            "composed_capabilities": composed,
            "resolved": top_candidate,
            "alternatives": alternatives,
            "notes": slot.get("notes"),
        })

    present_states = plan.get("states", [])
    missing_states = [s for s in BASELINE_STATES if s not in present_states]

    pattern_info = None
    pattern_resolution = None
    pattern_id = plan.get("pattern")
    if pattern_id:
        try:
            pattern_resolution = resolve_pattern(pattern_id, inventory=inventory, context=context, top=2,
                                                 domain=product_domain, provider_candidates=provider_candidates)
            pattern_info = pattern_resolution["pattern"]
        except ValueError:
            pattern_info = {"id": pattern_id, "missing": True}

    recipe_components = [s["resolved"] for s in sections if s["resolved"]]
    mixing = audit_mixing([{"components": recipe_components}]) if recipe_components else None
    budget_usage = compute_budget_usage([{"components": recipe_components}], pattern_resolution["pattern"] if pattern_resolution else None) if pattern_id else None
    state_library = load_patterns().get("state_library", {})

    return {
        "mode": "recipe",
        "recipe": plan.get("recipe"),
        "source": plan.get("_path"),
        "domain": product_domain,
        "pattern": pattern_info,
        "archetype": plan.get("archetype"),
        "density": plan.get("density"),
        "intensity_budget": plan.get("intensity_budget"),
        "resolved_at": datetime.now(timezone.utc).isoformat(),
        "context": context,
        "sections": sections,
        "unresolved_slots": unresolved,
        "states": present_states,
        "missing_baseline_states": missing_states,
        "state_plan": build_state_plan(present_states, state_library),
        "data_models": plan.get("data_models", []),
        "responsive": plan.get("responsive", {}),
        "qa": plan.get("qa", []),
        "budget_usage": budget_usage,
        "mixing_audit": mixing,
        "composition_tree": pattern_resolution.get("composition_tree") if pattern_resolution else None,
        "warnings": [f"slot '{s}' has no candidate — compose from project primitives per references/components.md" for s in unresolved],
    }


def resolve_intent(request, inventory=None, project=None, context=None, top=3, domain=None, provider_candidates=None):
    intent = intent_extractor.extract(request)
    pattern_id = intent["primary_pattern"]
    detected = ",".join(sorted(component_selector.detect_product_domains(text=request, inventory=inventory, explicit=domain)))
    try:
        resolved = resolve_pattern(pattern_id, inventory=inventory, project=project, context=context, top=top,
                                   domain=detected or None, provider_candidates=provider_candidates)
    except ValueError as exc:
        return {"mode": "intent", "intent": intent, "error": str(exc), "sections": [], "warnings": [str(exc)]}
    resolved["mode"] = "intent"
    resolved["intent"] = intent
    return resolved


def _context_for(plan):
    budget = plan.get("intensity_budget", 3)
    if budget <= 2:
        return "dense-enterprise"
    if budget >= 4:
        return "onboarding-marketing"
    recipe = str(plan.get("recipe", "")).lower()
    if "ai" in recipe or "agent" in recipe:
        return "ai-product"
    return "default-saas"


def _print_pattern(result):
    print(f"pattern: {result['pattern']['id']} ({result['pattern']['title']}) · density {result['pattern']['density']} · context {result['context']}\n")
    for section in result["sections"]:
        labels = []
        for component in section["components"]:
            if component.get("id"):
                labels.append(component["id"])
            elif component.get("composed"):
                labels.append(f"compose:{component.get('capability')}")
            else:
                labels.append(f"unresolved:{component.get('capability')}")
        print(f"  [{section['slot']:<11}] " + ", ".join(labels))
    usage = result["budget_usage"]
    print(f"\nbudget: visual {usage['visual']}/{usage['visual_budget']} · motion {usage['motion']}/{usage['motion_budget']}"
          + ("  OVER" if usage["over_visual"] or usage["over_motion"] else "  OK"))
    mixing = result["mixing_audit"]
    print(f"libraries: foundation={mixing['foundation'] or 'project'} · effect={mixing['effect_layers'] or 'none'}")
    print(f"states: {', '.join(result['states'])}")
    for w in result["warnings"]:
        print(f"WARN  {w}")


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Resolve recipes, patterns or raw intents into build plans.")
    parser.add_argument("recipe", nargs="?", help="Recipe name or path (crm, recipes/analytics.md)")
    parser.add_argument("--pattern", help="Resolve a pattern id directly (engine/patterns.json)")
    parser.add_argument("--intent", help="Natural-language request; extracts intent and resolves its pattern")
    parser.add_argument("--project", help="Project root to analyze")
    parser.add_argument("--inventory", help="Precomputed inventory JSON")
    parser.add_argument("--context", choices=["dense-enterprise", "default-saas", "ai-product", "onboarding-marketing"])
    parser.add_argument("--domain", help="Product domain for the domain gate (e.g. web3, trading, crm)")
    parser.add_argument("--provider-candidates", help="JSON file with shortlisted live-provider candidates")
    parser.add_argument("--top", type=int, default=4)
    parser.add_argument("--strict", action="store_true", help="Exit 1 when a required slot is unresolved")
    parser.add_argument("--json", action="store_true", dest="as_json")
    parser.add_argument("--out", help="Write the build plan JSON to this path")
    args = parser.parse_args()

    if not any([args.recipe, args.pattern, args.intent]):
        parser.error("provide a recipe, --pattern, or --intent")

    inventory = None
    if args.inventory:
        inventory = _load_json(args.inventory)

    provider_candidates = None
    if args.provider_candidates:
        payload = _load_json(args.provider_candidates)
        if isinstance(payload, dict):
            provider_candidates = payload.get("shortlist") or payload.get("candidates") or []
        elif isinstance(payload, list):
            provider_candidates = payload

    try:
        if args.pattern:
            result = resolve_pattern(args.pattern, inventory=inventory, project=args.project, context=args.context,
                                     top=args.top, domain=args.domain, provider_candidates=provider_candidates)
        elif args.intent:
            result = resolve_intent(args.intent, inventory=inventory, project=args.project, context=args.context,
                                    top=args.top, domain=args.domain, provider_candidates=provider_candidates)
        else:
            result = resolve(args.recipe, inventory=inventory, project=args.project, context=args.context,
                             top=args.top, domain=args.domain, provider_candidates=provider_candidates)
    except (FileNotFoundError, ValueError, json.JSONDecodeError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    if args.out:
        Path(args.out).write_text(json.dumps(result, indent=2), encoding="utf-8")
    if args.as_json:
        print(json.dumps(result, indent=2))
    elif not args.out:
        if result.get("mode") == "intent":
            intent = result["intent"]
            print(f"intent: domain={intent['domain']} entity={intent['primary_entity']} pattern={intent['primary_pattern']} density={intent['density']}")
        if result.get("mode") == "pattern" or result.get("mode") == "intent":
            _print_pattern(result)
        else:
            print(f"recipe: {result['recipe']} ({result['archetype']}, {result['density']}) → pattern {result.get('pattern', {}).get('id') if result.get('pattern') else 'n/a'}\n")
            for section in result["sections"]:
                resolved = section["resolved"]
                if not resolved:
                    print(f"  [----] {section['slot']:<12} UNRESOLVED — needs {', '.join(section['needed_capabilities'])}")
                    continue
                tag = {"project": "REUSE", "installed": "USE  ", "catalog": "GET  "}[resolved["source"]]
                print(f"  [{tag}] {section['slot']:<12} {resolved['id']:<34} {resolved.get('path') or resolved.get('install') or ''}")
            if result.get("budget_usage"):
                usage = result["budget_usage"]
                print(f"\nbudget: visual {usage['visual']}/{usage['visual_budget']} · motion {usage['motion']}/{usage['motion_budget']}"
                      + ("  OVER" if usage["over_visual"] or usage["over_motion"] else "  OK"))
            for w in result["warnings"]:
                print(f"WARN  {w}")

    unresolved = result.get("unresolved_slots", result.get("unresolved", []))
    if args.strict and unresolved:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
