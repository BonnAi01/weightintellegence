#!/usr/bin/env python3
"""Expand a tiny request into a complete internal product spec.

Usage:
  python3 prompt_expander.py "Build a CRM dashboard." --json
  python3 prompt_expander.py "Build crypto portfolio." --project .

Importable: expand(request, inventory=None, domain=None) -> dict

The expansion is an internal artifact: the agent acts on it instead of asking the
user to make design decisions. Confidence per field follows engine/prompt-expansion.json.
"""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalog_loader  # noqa: E402
import component_selector  # noqa: E402
import intent_extractor  # noqa: E402

SKILL_ROOT = catalog_loader.SKILL_ROOT
ENGINE = SKILL_ROOT / "engine"


def _load(name):
    return json.loads((ENGINE / name).read_text(encoding="utf-8-sig"))


def _taste_for(domain, pattern):
    taste = _load("taste.json")
    for entry in taste.get("selection", []):
        if pattern and pattern in entry.get("patterns", []):
            return taste["archetypes"][entry["archetype"]], entry["archetype"]
    for entry in taste.get("selection", []):
        if domain and domain in entry.get("domains", []):
            return taste["archetypes"][entry["archetype"]], entry["archetype"]
    return taste["archetypes"][taste.get("default", "PRECISION_ENTERPRISE")], taste.get("default", "PRECISION_ENTERPRISE")


def _dedupe(items):
    return list(dict.fromkeys(items))


def expand(request, inventory=None, domain=None):
    intent = intent_extractor.extract(request)
    expansion = _load("prompt-expansion.json")
    stories = _load("stories.json")
    patterns = _load("patterns.json")
    pattern_id = intent["primary_pattern"]
    pattern = next((p for p in patterns.get("patterns", []) if p["id"] == pattern_id), {})
    domain_key = intent["domain"]
    domain_spec = expansion["domain_expansions"].get(domain_key) or expansion["domain_expansions"]["generic"]
    detected = component_selector.detect_product_domains(text=request, inventory=inventory, explicit=domain)
    taste_spec, taste_id = _taste_for(domain_key, pattern_id)

    story = stories["pattern_stories"].get(pattern_id) or stories["domain_stories"].get(domain_key) or []

    defaults = expansion["defaults"]
    states = _dedupe(defaults["states"] + [s for s in domain_spec["state_requirements"] if s not in defaults["states"]])
    responsive = pattern.get("responsive") or defaults["responsive"]
    budgets = pattern.get("budget") or defaults["budgets"]

    domain_hits = len([d for d in detected if d])
    explicit_domain = bool(domain)
    confidence = {
        "domain": "high" if explicit_domain or domain_hits >= 2 else ("medium" if domain_hits == 1 else "low"),
        "entity": intent["confidence"]["entity"],
        "pattern": intent["confidence"]["pattern"],
        "visual_character": "high" if taste_id else "medium",
        "density": "high",
        "states": "high",
        "responsive": "high" if pattern.get("responsive") else "medium",
    }

    assumptions = list(intent["assumptions"])
    if confidence["domain"] == "low":
        assumptions.append("Domain signal is weak; defaulting to a generic product shape. State this assumption in the brief.")
    if confidence["visual_character"] == "medium":
        assumptions.append(f"Visual character defaulted to {taste_id}.")
    if pattern_id != intent["primary_pattern"]:
        assumptions.append(f"Pattern normalized to {pattern_id}.")
    assumptions.append(f"Structure will be chosen from engine/blueprint.json for pattern '{pattern_id}' (never a default KPI row).")

    record = dict(intent["decision_record"])
    record.update({
        "product_type": domain_spec["product_type"],
        "domains": sorted(detected),
        "story": story,
        "visual_character": taste_id,
        "state_requirements": states,
        "budgets": budgets,
        "structure_source": "engine/blueprint.json",
    })

    return {
        "request": request,
        "product_type": domain_spec["product_type"],
        "domain": domain_key,
        "domains": sorted(detected),
        "likely_user": record["user"],
        "primary_questions": domain_spec["primary_questions"],
        "page_goals": domain_spec["page_goals"],
        "likely_components": expansion["pattern_components"].get(pattern_id, []),
        "density": intent["density"],
        "visual_character": {"id": taste_id, "character": taste_spec["character"], "accent_usage": taste_spec["accent_usage"], "motion": taste_spec["motion"]},
        "visual_style": intent["visual_style"],
        "state_requirements": states,
        "responsive_strategy": responsive,
        "budgets": budgets,
        "story": story,
        "pattern": pattern_id,
        "secondary_patterns": intent["secondary_patterns"],
        "entity": intent["primary_entity"],
        "actions": intent["primary_actions"],
        "confidence": confidence,
        "assumptions": assumptions,
        "open_questions": [],
        "decision_record": record,
    }


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Expand a tiny UI request into a full internal product spec.")
    parser.add_argument("request", help="The minimal user request, quoted")
    parser.add_argument("--project", help="Project root to analyze (domain + component awareness)")
    parser.add_argument("--inventory", help="Precomputed inventory JSON")
    parser.add_argument("--domain", help="Explicit product domain hint")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    inventory = None
    if args.inventory:
        inventory = json.loads(Path(args.inventory).read_text(encoding="utf-8"))
    elif args.project:
        import project_analyzer
        inventory = project_analyzer.analyze(Path(args.project))

    spec = expand(args.request, inventory=inventory, domain=args.domain)
    if args.as_json:
        print(json.dumps(spec, indent=2))
    else:
        print(f"request: {spec['request']}")
        print(f"product: {spec['product_type']} | user: {spec['likely_user']} | pattern: {spec['pattern']} | structure from blueprint.json")
        print(f"density: {spec['density']} | character: {spec['visual_character']['id']} | domains: {', '.join(spec['domains']) or 'none'}")
        print(f"story: {' > '.join(spec['story'])}")
        print("questions: " + " | ".join(spec["primary_questions"]))
        print("components: " + ", ".join(spec["likely_components"]))
        print("states: " + ", ".join(spec["state_requirements"]))
        print("confidence: " + json.dumps(spec["confidence"]))
        for assumption in spec["assumptions"]:
            print(f"assumption: {assumption}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
