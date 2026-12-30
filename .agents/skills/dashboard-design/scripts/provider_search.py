#!/usr/bin/env python3
"""Query planning, shortlisting, quality gating and marketplace audits for live providers.

Usage:
  python3 provider_search.py --requirement "Build a premium AI agent dashboard" --pattern agent-console --project . --json
  python3 provider_search.py --requirement "execution trace" --capabilities agent-activity,timeline --plan-only --json

Importable: plan_queries, search_decision, score_candidate, quality_gate, shortlist, run_search,
            audit_marketplace, audit_search_plan, design_grammar

Only capability-level searches are planned; primitives are suppressed; candidates are
quality-gated against this product's design grammar before admission.
"""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalog_loader  # noqa: E402
import component_selector  # noqa: E402
import provider_21st  # noqa: E402
import prompt_expander  # noqa: E402

SKILL_ROOT = catalog_loader.SKILL_ROOT
PROVIDER_DIR = SKILL_ROOT / "providers" / "21st-dev"
ENGINE = SKILL_ROOT / "engine"

PRIMITIVE_FALLBACK = {"action", "form", "input", "textarea", "select", "combobox", "checkbox", "radio", "switch",
                      "slider", "dialog", "drawer", "sheet", "popover", "tooltip", "dropdown-menu", "context-menu",
                      "badge", "avatar", "tabs", "segmented-control", "breadcrumb", "pagination", "status",
                      "skeleton", "spinner", "progress", "scroll-area", "container", "layout"}


def _load_json(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError):
        return None


def load_strategy():
    return _load_json(PROVIDER_DIR / "query-strategy.json") or {}


def load_quality_rules():
    return _load_json(PROVIDER_DIR / "quality-rules.json") or {}


def load_anti_generic():
    return _load_json(ENGINE / "anti-generic.json") or {"issues": []}


def _primitives():
    strategy = load_strategy()
    return set(strategy.get("suppressed_capabilities") or PRIMITIVE_FALLBACK)


def _search_worthy():
    strategy = load_strategy()
    return set(strategy.get("search_worthy_capabilities") or [])


def design_grammar(taste_id=None, density=None, budget=None):
    taste = _load_json(ENGINE / "taste.json") or {}
    archetypes = taste.get("archetypes") or {}
    chosen = archetypes.get(taste_id) if taste_id else None
    if chosen is None:
        chosen = archetypes.get(taste.get("default", "PRECISION_ENTERPRISE")) or {}
    grammar_density = density or chosen.get("density") or "default"
    max_visual = 3 if grammar_density == "compact" else 4
    return {
        "character": taste_id or taste.get("default", "PRECISION_ENTERPRISE"),
        "density": grammar_density,
        "radius": chosen.get("surface_strategy", "restrained"),
        "surface": "flat-layered",
        "contrast": "moderate",
        "motion": "low" if grammar_density == "compact" else "moderate",
        "accent": "restrained",
        "max_visual_intensity": (budget or {}).get("visual", max_visual),
        "max_motion_intensity": (budget or {}).get("motion", 2 if grammar_density == "compact" else 3),
    }


def plan_queries(requirement=None, capabilities=(), pattern=None, limit=None):
    strategy = load_strategy()
    limits = strategy.get("limits") or {}
    max_queries = limit or limits.get("max_queries", 6)
    min_queries = limits.get("min_queries", 2)
    templates = strategy.get("capability_queries") or {}
    sections = strategy.get("section_queries") or {}
    suppressed = _primitives()
    bad = {q.lower() for q in strategy.get("bad_queries") or []}
    planned, seen = [], set()

    def add(query, capability, kind):
        normalized = query.lower().strip()
        if not normalized or normalized in seen or normalized in bad:
            return
        seen.add(normalized)
        planned.append({"query": query, "capability": capability, "kind": kind})

    usable = [capability for capability in (capabilities or []) if capability and capability not in suppressed]
    if pattern and sections.get(pattern) and usable:
        add(sections[pattern][0], None, "section")
    for capability in usable:
        if capability in seen:
            continue
        for query in templates.get(capability, []):
            add(query, capability, "component")
            break
    if requirement and usable and len(planned) < min_queries:
        cleaned = re.sub(r"^(build|create|make|design)\s+(me\s+)?(a|an|the)?\s*", "", requirement.strip(), flags=re.I)
        cleaned = cleaned.rstrip(".")
        if cleaned and cleaned.lower() not in bad:
            add(cleaned[:60], None, "requirement")
    return planned[:max_queries]


def _project_names(inventory):
    return {comp["name"].lower() for comp in (inventory or {}).get("existing_components", [])}


def search_decision(capability, inventory=None, local_strength=0.0, provider_state=None, context="default-saas"):
    state = provider_state or {}
    if state.get("available") is False:
        return {"search": False, "reason": "provider unavailable"}
    if capability in _primitives():
        return {"search": False, "reason": f"'{capability}' is a primitive; project/foundation components own it"}
    if local_strength >= 0.5:
        return {"search": False, "reason": "a strong local candidate already covers this capability"}
    hints = component_selector.PROJECT_NAME_HINTS.get(capability, [])
    if inventory and hints:
        names = _project_names(inventory)
        if any(hint in name for name in names for hint in hints):
            return {"search": False, "reason": "project component matches this capability (project-first)"}
    if capability in _search_worthy():
        return {"search": True, "reason": "specialized capability with no strong local candidate"}
    return {"search": False, "reason": "capability is not specialist enough to justify live discovery"}


def _claims_capability(candidate, capability):
    if not capability:
        return True
    if capability in set(candidate.get("capabilities") or []):
        return True
    haystack = " ".join([str(candidate.get("name") or ""), str(candidate.get("description") or ""),
                         " ".join(candidate.get("tags") or [])]).lower()
    words = [word for word in re.split(r"[^a-z0-9]+", capability.lower()) if len(word) > 2]
    return bool(words) and all(word in haystack for word in words)


def score_candidate(candidate, capability=None, grammar=None, project_primitives=None, selected=None):
    grammar = grammar or design_grammar()
    selected = selected or []
    bonuses, penalties, notes = [], [], []
    score = 0.0
    caps = set(candidate.get("capabilities") or [])
    if capability and capability in caps:
        score += 3.0
        bonuses.append(f"capability match: {capability}")
    elif capability and _claims_capability(candidate, capability):
        score += 1.5
        bonuses.append(f"keyword match for {capability}")
    density = candidate.get("density")
    if density and density == grammar.get("density"):
        score += 1.0
        bonuses.append("density matches the screen grammar")
    visual = candidate.get("visual_intensity")
    if visual is not None:
        if visual <= grammar.get("max_visual_intensity", 3):
            score += 0.5
            bonuses.append("visual intensity within budget")
        elif visual - grammar.get("max_visual_intensity", 3) >= 2:
            score -= 2.0
            penalties.append(f"visual intensity {visual} conflicts with a {grammar['density']} surface")
        else:
            penalties.append(f"visual intensity {visual} slightly over budget; normalize before use")
    else:
        notes.append("intensity unverified (metadata only); needs visual review")
    dep_audit = provider_21st.audit_candidate_dependencies(candidate)
    for penalty in dep_audit["penalties"]:
        score -= 1.5
        penalties.append(penalty)
    if selected:
        authors = {item.get("author") for item in selected if item.get("author")}
        libraries = {item.get("library") for item in selected if item.get("library")}
        if candidate.get("author") and candidate["author"] in authors:
            score += 1.5
            bonuses.append("same author as an already-selected component")
        elif candidate.get("library") and candidate["library"] in libraries:
            score += 1.0
            bonuses.append("same library as an already-selected component")
        elif authors:
            score -= 0.75
            penalties.append("new author adds visual language to normalize")
        if capability and any(capability in set(item.get("capabilities") or []) for item in selected):
            score -= 4.0
            penalties.append("duplicate function already selected on this surface")
    primitives = _primitives()
    if project_primitives and caps & primitives:
        score -= 12.0
        penalties.append("would replace a stable project primitive")
    if candidate.get("access") == "restricted":
        score -= 6.0
        penalties.append("restricted/private access; reference only unless authorized")
    if candidate.get("type") in ("theme", "template"):
        score -= 1.0
        notes.append("reference artifact; not a direct install")
    return {"score": round(score, 2), "bonuses": bonuses, "penalties": penalties, "notes": notes}


def quality_gate(candidate, capability=None, grammar=None, project_primitives=None, retrieved=False):
    grammar = grammar or design_grammar()
    reasons = []
    if not _claims_capability(candidate, capability):
        return {"status": "REJECTED", "reasons": [f"functional fit: does not claim '{capability}'"]}
    if candidate.get("type") == "template":
        return {"status": "REFERENCE_ONLY", "reasons": ["templates are structural references; never blind-install"]}
    if candidate.get("type") == "theme":
        return {"status": "REFERENCE_ONLY", "reasons": ["themes inform palette only; project tokens stay authoritative"]}
    if candidate.get("access") == "restricted":
        return {"status": "REFERENCE_ONLY", "reasons": ["restricted access; use as reference only unless authorized"]}
    caps = set(candidate.get("capabilities") or [])
    if project_primitives and caps & _primitives():
        return {"status": "REJECTED", "reasons": ["would replace a stable project primitive"]}
    dep_audit = provider_21st.audit_candidate_dependencies(candidate)
    if len(dep_audit["heavy"]) >= 2:
        return {"status": "REJECTED", "reasons": [f"dependency spike: {', '.join(dep_audit['heavy'])}"]}
    visual = candidate.get("visual_intensity")
    if visual is not None and visual - grammar.get("max_visual_intensity", 3) >= 2:
        return {"status": "REJECTED", "reasons": ["visual grammar conflict; reject rather than decorate"]}
    if visual is not None and visual > grammar.get("max_visual_intensity", 3):
        reasons.append("slightly over the visual budget; normalize")
    if not candidate.get("source_available") and not candidate.get("install_ref"):
        reasons.append("source availability unverified")
    if not retrieved:
        reasons.append("code not retrieved yet; adaptation review required")
    elif not candidate.get("code_retrieved"):
        reasons.append("retrieval unavailable; metadata-only")
    if not reasons:
        return {"status": "VERIFIED_HIGH_CONFIDENCE", "reasons": []}
    return {"status": "GOOD_ADAPTATION_REQUIRED", "reasons": reasons}


def shortlist(candidates, capability=None, grammar=None, project_primitives=None, max_items=3):
    grammar = grammar or design_grammar()
    scored = []
    for candidate in candidates or []:
        gate = quality_gate(candidate, capability=capability, grammar=grammar, project_primitives=project_primitives)
        breakdown = score_candidate(candidate, capability=capability, grammar=grammar,
                                    project_primitives=project_primitives)
        entry = dict(candidate)
        entry.update({"quality_status": gate["status"], "quality_reasons": gate["reasons"],
                      "score": breakdown["score"], "bonuses": breakdown["bonuses"],
                      "penalties": breakdown["penalties"], "notes": breakdown["notes"]})
        if gate["status"] == "REJECTED":
            entry["rejected"] = True
        scored.append(entry)
    accepted = [entry for entry in scored if not entry.get("rejected")]
    accepted.sort(key=lambda item: (-item["score"], item.get("author") or "", item.get("slug") or ""))
    chosen, per_author = [], {}
    for entry in accepted:
        author = entry.get("author") or "unknown"
        if per_author.get(author, 0) >= 2:
            continue
        per_author[author] = per_author.get(author, 0) + 1
        chosen.append(entry)
        if len(chosen) >= max_items:
            break
    return chosen


def audit_search_plan(queries, previous=()):
    strategy = load_strategy()
    limits = strategy.get("limits") or {}
    max_queries = limits.get("max_queries", 6)
    findings = []
    normalized = [q.get("query", "").lower().strip() for q in queries]
    seen, duplicates = set(), []
    for query in normalized:
        if query in seen:
            duplicates.append(query)
        seen.add(query)
    previous_set = {q.lower().strip() for q in (previous or [])}
    repeats = [query for query in normalized if query in previous_set]
    bad = {q.lower() for q in strategy.get("bad_queries") or []}
    banned = [query for query in normalized if query in bad]
    if duplicates:
        findings.append({"id": "TWENTYFIRST_SEARCH_SPAM", "severity": "medium",
                         "evidence": f"duplicate queries in one plan: {duplicates}"})
    if repeats:
        findings.append({"id": "TWENTYFIRST_SEARCH_SPAM", "severity": "medium",
                         "evidence": f"queries repeated from a previous plan: {repeats}"})
    if len(normalized) > max_queries:
        findings.append({"id": "TWENTYFIRST_SEARCH_SPAM", "severity": "medium",
                         "evidence": f"{len(normalized)} queries exceeds the {max_queries}-query plan budget"})
    if banned:
        findings.append({"id": "TWENTYFIRST_SEARCH_SPAM", "severity": "high",
                         "evidence": f"aesthetic-only queries are banned: {banned}"})
    return {"ok": not findings, "findings": findings}


def audit_marketplace(components, project_primitives=None):
    provider_components = [c for c in components or []
                           if c.get("provider") == "21st-dev" or c.get("source") == "provider"]
    anti = {issue["id"]: issue for issue in load_anti_generic().get("issues", [])}
    findings = []

    def recovery(issue_id, fallback):
        return anti.get(issue_id, {}).get("recovery", fallback)

    authors = {c.get("author") for c in provider_components if c.get("author")}
    if len(provider_components) > 3 or len(authors) > 2:
        findings.append({"id": "TWENTYFIRST_COMPONENT_COLLAGE", "severity": "high",
                         "evidence": f"{len(provider_components)} marketplace components from {len(authors)} author(s) on one surface",
                         "recovery": recovery("TWENTYFIRST_COMPONENT_COLLAGE", ["reduce externals", "normalize styling"])})
    if project_primitives:
        primitives = _primitives()
        for candidate in provider_components:
            if set(candidate.get("capabilities") or []) & primitives:
                findings.append({"id": "TWENTYFIRST_PRIMITIVE_REPLACEMENT", "severity": "high",
                                 "evidence": f"{candidate.get('name') or candidate.get('id')} replaces a project primitive",
                                 "recovery": recovery("TWENTYFIRST_PRIMITIVE_REPLACEMENT", ["reuse the project primitive"])})
                break
    if any(len(provider_21st.audit_candidate_dependencies(c)["heavy"]) >= 2 for c in provider_components):
        findings.append({"id": "TWENTYFIRST_DEPENDENCY_SPIKE", "severity": "high",
                         "evidence": "a marketplace component pulls two or more heavy runtime dependencies",
                         "recovery": recovery("TWENTYFIRST_DEPENDENCY_SPIKE", ["prefer a lighter candidate"])})
    if any(c.get("normalized") is False or c.get("style_drift") for c in provider_components):
        findings.append({"id": "TWENTYFIRST_STYLE_DRIFT", "severity": "medium",
                         "evidence": "an external component still carries foreign styling",
                         "recovery": recovery("TWENTYFIRST_STYLE_DRIFT", ["normalize tokens or remove"])})
    return findings


def run_search(requirement=None, capabilities=(), pattern=None, inventory=None, state=None, runner=None, opener=None,
               cache_root=None, limit=None, previous_queries=()):
    strategy = load_strategy()
    limits = strategy.get("limits") or {}
    per_query = min(limit or limits.get("max_results_per_query", 12), 25)
    state = state or provider_21st.provider_state(project=(inventory or {}).get("root"), runner=runner)
    capability_list = [cap for cap in capabilities if cap]
    decisions = {cap: search_decision(cap, inventory=inventory, provider_state=state) for cap in capability_list}
    planned = plan_queries(requirement=requirement, capabilities=[cap for cap, d in decisions.items() if d["search"]],
                           pattern=pattern)
    plan_audit = audit_search_plan(planned, previous=previous_queries)
    results, errors = [], []
    methods = set()
    for entry in planned:
        try:
            payload = provider_21st.search(entry["query"], limit=per_query, state=state, runner=runner, opener=opener,
                                           cache_root=cache_root, item_type=None)
            methods.add(payload.get("method"))
            for result in payload.get("results", []):
                result["matched_query"] = entry["query"]
                results.append(result)
        except provider_21st.ProviderError as exc:
            errors.append({"query": entry["query"], **exc.as_dict()})
    deduped, seen = [], set()
    for result in results:
        key = (result.get("author"), result.get("slug"))
        if key in seen:
            continue
        seen.add(key)
        deduped.append(result)
    primary = capability_list[0] if capability_list else None
    project_primitives = _project_names(inventory)
    shortlisted = shortlist(deduped, capability=primary, project_primitives=project_primitives,
                            max_items=limits.get("shortlist_size", 3))
    searched = any(decision["search"] for decision in decisions.values()) and bool(planned)
    return {
        "provider": "21st-dev",
        "searched": searched,
        "state": {"available": state.get("available"), "authenticated": state.get("authenticated"),
                  "retrieval": state.get("retrieval"), "methods": state.get("methods")},
        "capabilities": capability_list,
        "decisions": decisions,
        "queries": planned,
        "plan_audit": plan_audit,
        "results": deduped,
        "shortlist": shortlisted,
        "attempts": errors,
        "telemetry": {
            "queries_issued": len(planned),
            "results_returned": len(deduped),
            "shortlisted": len(shortlisted),
            "methods": sorted(method for method in methods if method),
            "errors": len(errors),
        },
    }


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Plan 21st.dev searches and gate marketplace candidates.")
    parser.add_argument("--requirement")
    parser.add_argument("--capabilities", help="Comma-separated capability tags")
    parser.add_argument("--pattern")
    parser.add_argument("--project")
    parser.add_argument("--taste", help="Taste archetype id (defaults to the engine default)")
    parser.add_argument("--plan-only", action="store_true")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    capabilities = [cap.strip() for cap in (args.capabilities or "").split(",") if cap.strip()]
    inventory = None
    if args.project:
        import project_analyzer
        inventory = project_analyzer.analyze(Path(args.project))

    taste_id = args.taste
    if not taste_id and args.requirement:
        taste_id = prompt_expander.expand(args.requirement)["visual_character"]["id"]

    if args.plan_only:
        plan = plan_queries(requirement=args.requirement, capabilities=capabilities, pattern=args.pattern)
        audit = audit_search_plan(plan)
        payload = {"queries": plan, "audit": audit, "grammar": design_grammar(taste_id)}
        print(json.dumps(payload, indent=2) if args.as_json else
              "\n".join(f"- [{entry['kind']}] {entry['query']}" for entry in plan))
        return 0

    result = run_search(requirement=args.requirement, capabilities=capabilities, pattern=args.pattern,
                        inventory=inventory)
    if args.as_json:
        print(json.dumps(result, indent=2))
    else:
        state = result["state"]
        print(f"provider available={state['available']} authenticated={state['authenticated']} "
              f"searched={result['searched']}")
        for entry in result["queries"]:
            print(f"  query [{entry['kind']}] {entry['query']}")
        for item in result["shortlist"]:
            print(f"  shortlist {item.get('author')}/{item.get('slug')} score={item['score']} status={item['quality_status']}")
        for error in result["attempts"]:
            print(f"  provider error: {error.get('error')} ({error.get('query')})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
