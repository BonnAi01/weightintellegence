#!/usr/bin/env python3
"""Materialize a screen blueprint from a pattern/request and run structural audits.

Usage:
  python3 blueprint_engine.py --pattern entity-list --json
  python3 blueprint_engine.py --intent "Build crypto portfolio" --json
  python3 blueprint_engine.py --intent "Build a CRM dashboard." --cards cards.json --json

Importable: blueprint(request=None, pattern=None, inventory=None, domain=None) -> dict
           audit_structure(plan) -> [finding]
           audit_cards(cards, region_count=None) -> [finding]

Structural rules live in engine/blueprint.json; anti-generic detection in engine/anti-generic.json.
"""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalog_loader  # noqa: E402
import prompt_expander  # noqa: E402

SKILL_ROOT = catalog_loader.SKILL_ROOT
ENGINE = SKILL_ROOT / "engine"

RESPONSIVE_BY_PRIORITY = {
    "high": {"1280": "visible", "1024": "visible", "768": "visible (priority columns)", "390": "visible (primary workflow)"},
    "medium": {"1280": "visible", "1024": "visible", "768": "condensed or collapsed", "390": "behind tab or drawer"},
    "low": {"1280": "visible", "1024": "condensed", "768": "hidden or behind disclosure", "390": "omitted"},
}


def _load(name):
    return json.loads((ENGINE / name).read_text(encoding="utf-8-sig"))


def structure_for(pattern_id):
    blueprint = _load("blueprint.json")
    for entry in blueprint.get("selection", []):
        if pattern_id in entry.get("patterns", []):
            return entry["structure"]
    return "metric-supporting-rail"


def _materialize(structure_id):
    blueprint = _load("blueprint.json")
    structure = blueprint["structures"][structure_id]
    regions = []
    for region in structure["regions"]:
        priority = region.get("priority", "medium")
        regions.append({
            "region": region["region"],
            "purpose": region["purpose"],
            "visual_weight": region["visual_weight"],
            "grid_span": region["grid_span"],
            "density": region["density"],
            "priority": priority,
            "responsive": RESPONSIVE_BY_PRIORITY.get(priority, RESPONSIVE_BY_PRIORITY["medium"]),
        })
    return regions


def audit_structure(plan):
    anti = _load("anti-generic.json")
    issues = {issue["id"]: issue for issue in anti["issues"]}
    findings = []
    regions = plan.get("regions", [])
    weights = [r.get("visual_weight") for r in regions]

    if regions and "high" not in weights:
        findings.append({"id": "EQUAL_WEIGHT", "severity": issues["EQUAL_WEIGHT"]["severity"],
                         "evidence": "no region carries high visual weight", "recovery": issues["EQUAL_WEIGHT"]["recovery"]})
    if weights.count("high") > 2:
        findings.append({"id": "EQUAL_WEIGHT", "severity": "medium",
                         "evidence": f"{weights.count('high')} regions claim high visual weight",
                         "recovery": ["promote one dominant region", "demote the rest"]})
    spans = [r.get("grid_span") for r in regions if r.get("grid_span") not in ("full", "inline", "overlay")]
    if len(regions) > 3 and not spans:
        findings.append({"id": "UNIFORM_GRID", "severity": issues["UNIFORM_GRID"]["severity"],
                         "evidence": "all regions are full-width; no primary work surface spans wider",
                         "recovery": issues["UNIFORM_GRID"]["recovery"]})
    region_ids = [r.get("region") for r in regions]
    has_work_surface = any(rid in ("primary-surface", "search") for rid in region_ids)
    if "insight-band" in region_ids and not has_work_surface:
        findings.append({"id": "KPI_ROW_DEFAULT", "severity": issues["KPI_ROW_DEFAULT"]["severity"],
                         "evidence": "metric band with no work surface below it",
                         "recovery": issues["KPI_ROW_DEFAULT"]["recovery"]})
    if not any(r.get("priority") == "high" for r in regions):
        findings.append({"id": "EQUAL_WEIGHT", "severity": "medium",
                         "evidence": "no region has high responsive priority", "recovery": ["assign mobile priority per region"]})
    return findings


def audit_cards(cards, region_count=None):
    """cards: [{'name': str, 'anatomy': str, 'content_units': int}]"""
    anti = _load("anti-generic.json")
    issues = {issue["id"]: issue for issue in anti["issues"]}
    findings = []
    if not cards:
        return findings
    anatomies = {}
    for card in cards:
        anatomy = str(card.get("anatomy") or "").strip()
        if anatomy:
            anatomies[anatomy] = anatomies.get(anatomy, 0) + 1
    repeated = {anatomy: count for anatomy, count in anatomies.items() if count > 2}
    if repeated:
        worst = max(repeated.items(), key=lambda kv: kv[1])
        findings.append({"id": "REPEATED_CARD_ANATOMY", "severity": issues["REPEATED_CARD_ANATOMY"]["severity"],
                         "evidence": f"{worst[1]} cards share the anatomy '{worst[0]}'",
                         "recovery": issues["REPEATED_CARD_ANATOMY"]["recovery"]})
    metric_only = [c for c in cards if (c.get("content_units") or 99) <= 2]
    if len(cards) >= 4 and len(metric_only) >= 4 and len(metric_only) / len(cards) > 0.7:
        findings.append({"id": "KPI_ROW_DEFAULT", "severity": issues["KPI_ROW_DEFAULT"]["severity"],
                         "evidence": f"{len(metric_only)} of {len(cards)} cards carry one or two values",
                         "recovery": issues["KPI_ROW_DEFAULT"]["recovery"]})
    if region_count is not None and region_count > 0 and len(cards) >= region_count:
        findings.append({"id": "CARD_SOUP", "severity": issues["CARD_SOUP"]["severity"],
                         "evidence": "every region is wrapped in a card",
                         "recovery": issues["CARD_SOUP"]["recovery"]})
    return findings


COMPOSITION_CHECKS = [
    "PRIMARY_SURFACE_EXISTS", "FOCAL_POINT_CLEAR", "SUPPORTING_REGION_PRESENT", "VISUAL_WEIGHTS_DIFFER",
    "METRICS_SEMANTICALLY_CONNECTED", "CARD_RATIO_VARIETY_JUSTIFIED", "SECTION_ORDER_LOGICAL",
    "DETAILS_RECEDING", "RESPONSIVE_TRANSFORMATION_DEFINED",
]


def critique_composition(plan):
    regions = plan.get("regions", [])
    ids = [region.get("region") for region in regions]
    weights = [region.get("visual_weight") for region in regions]
    findings = []

    def add(check, severity, evidence, fix):
        findings.append({"id": check, "severity": severity, "evidence": evidence, "fix": fix})

    if not any(rid in ("primary-surface", "search") for rid in ids):
        add("PRIMARY_SURFACE_EXISTS", "high", "no primary work surface region",
            "give the page one dominant table/chart/board/terminal surface")
    high_count = weights.count("high")
    if high_count == 0:
        add("FOCAL_POINT_CLEAR", "high", "no region claims high visual weight",
            "promote the primary insight to high weight")
    elif high_count > 2:
        add("FOCAL_POINT_CLEAR", "medium", f"{high_count} regions claim high visual weight",
            "keep at most two dominant regions; demote the rest")
    if not any(rid in ("insight-band", "context-rail", "detail-surface", "toolbar", "search") for rid in ids):
        add("SUPPORTING_REGION_PRESENT", "medium", "no supporting region for context",
            "add a metric band, context rail or detail surface")
    if len(set(weights)) <= 1 and len(weights) > 1:
        add("VISUAL_WEIGHTS_DIFFER", "high", "all regions carry the same visual weight",
            "differentiate importance instead of uniform emphasis")
    if "insight-band" in ids and not any(rid in ("primary-surface", "search", "detail-surface") for rid in ids):
        add("METRICS_SEMANTICALLY_CONNECTED", "high", "metrics exist without a surface that explains them",
            "connect the metric band to the analytic/work surface it summarizes")
    spans = [region.get("grid_span") for region in regions]
    if len(regions) > 2 and all(span == "full" for span in spans):
        add("CARD_RATIO_VARIETY_JUSTIFIED", "low", "every region spans full width",
            "use an asymmetric span for the primary surface or a rail")
    order_indexes = [ids.index(name) for name in ("identity", "insight-band", "primary-surface", "detail-surface")
                     if name in ids]
    if order_indexes != sorted(order_indexes):
        add("SECTION_ORDER_LOGICAL", "high", "regions do not follow the information story order",
            "order identity -> insight -> work surface -> detail")
    for region in regions:
        if region.get("region") == "detail-surface" and region.get("visual_weight") == "high":
            add("DETAILS_RECEDING", "medium", "detail surface competes with the primary surface",
                "demote detail rows below the primary insight")
    for region in regions:
        if "390" not in (region.get("responsive") or {}):
            add("RESPONSIVE_TRANSFORMATION_DEFINED", "medium", f"{region.get('region')} has no mobile mapping",
                "define how the region transforms below 640px")
            break
    return findings


def apply_references(plan, references):
    regions = {region.get("region") for region in plan.get("regions", [])}
    corroborating, conflicts, notes = [], [], []
    confidence = 0.4
    for reference in references or []:
        grammar = reference.get("grammar") or {}
        marker = f"{reference.get('kind')}:{reference.get('slug')}"
        matched = []
        if grammar.get("context_rail") and "context-rail" in regions:
            matched.append("context rail")
        if grammar.get("focal_point") == "primary-analytic-story" and "primary-surface" in regions:
            matched.append("primary analytic focal point")
        if "metric-strip" in (grammar.get("major_regions") or []) and "insight-band" in regions:
            matched.append("metric strip")
        if "detail-work-surface" in (grammar.get("major_regions") or []) and "detail-surface" in regions:
            matched.append("detail rows recede below the primary surface")
        if matched:
            confidence = min(0.9, round(confidence + 0.15 * len(matched), 2))
            corroborating.append({"reference": marker, "confirms": matched})
        elif grammar.get("confidence") in ("medium", "high"):
            conflicts.append({"reference": marker, "note": "grammar differs from the current composition; "
                                                             "review before adopting"})
    if corroborating:
        notes.append(f"{len(corroborating)} reference(s) corroborate the current composition")
    if conflicts:
        notes.append(f"{len(conflicts)} reference(s) disagree; neither side is copied automatically")
    if not references:
        notes.append("no composition references consulted; confidence stays baseline")
    return {
        "regions": plan.get("regions"),
        "composition_confidence": confidence,
        "corroborating_references": corroborating,
        "conflicts": conflicts,
        "notes": notes,
        "critique": critique_composition(plan),
    }


def blueprint(request=None, pattern=None, inventory=None, domain=None, cards=None, references=None):
    blueprint_spec = _load("blueprint.json")
    expansion = None
    if request:
        expansion = prompt_expander.expand(request, inventory=inventory, domain=domain)
        pattern_id = expansion["pattern"]
    else:
        pattern_id = pattern or "entity-list"
    structure_id = structure_for(pattern_id)
    regions = _materialize(structure_id)
    structure = blueprint_spec["structures"][structure_id]
    findings = audit_structure({"pattern": pattern_id, "structure": structure_id, "regions": regions})
    if cards:
        findings += audit_cards(cards, region_count=len(regions))
    taste = (expansion or {}).get("visual_character") or {}
    return {
        "pattern": pattern_id,
        "domain": (expansion or {}).get("domain"),
        "structure": structure_id,
        "structure_when": structure["when"],
        "story": (expansion or {}).get("story", []),
        "visual_character": taste,
        "regions": regions,
        "card_guidance": blueprint_spec["card_necessity"],
        "asymmetry": blueprint_spec["asymmetry"],
        "novelty_budget": _load("taste.json")["novelty_budget"],
        "findings": findings,
        "composition_critique": critique_composition({"regions": regions}),
        "composition": apply_references({"regions": regions}, references) if references else None,
    }


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Materialize and audit a screen blueprint before component selection.")
    parser.add_argument("--intent", help="Tiny request, e.g. 'Build a CRM dashboard.'")
    parser.add_argument("--pattern", help="Pattern id (when no request is given)")
    parser.add_argument("--project", help="Project root to analyze")
    parser.add_argument("--inventory", help="Precomputed inventory JSON")
    parser.add_argument("--domain", help="Explicit product domain hint")
    parser.add_argument("--cards", help="JSON file: [{'name','anatomy','content_units'}] to audit card usage")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    if not args.intent and not args.pattern:
        parser.error("provide --intent or --pattern")

    inventory = None
    if args.inventory:
        inventory = json.loads(Path(args.inventory).read_text(encoding="utf-8"))
    elif args.project:
        import project_analyzer
        inventory = project_analyzer.analyze(Path(args.project))

    cards = json.loads(Path(args.cards).read_text(encoding="utf-8")) if args.cards else None
    plan = blueprint(request=args.intent, pattern=args.pattern, inventory=inventory, domain=args.domain, cards=cards)

    if args.as_json:
        print(json.dumps(plan, indent=2))
    else:
        print(f"pattern: {plan['pattern']} | structure: {plan['structure']} ({plan['structure_when']})")
        print(f"story: {' > '.join(plan['story']) or 'n/a'}")
        for region in plan["regions"]:
            print(f"  {region['region']:<16} {region['visual_weight']:<6} {region['grid_span']:<8} density={region['density']:<7} priority={region['priority']}")
        for finding in plan["findings"]:
            print(f"FINDING {finding['id']} ({finding['severity']}): {finding['evidence']}")
        print("card rules: " + " | ".join(plan["card_guidance"]["rules"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
