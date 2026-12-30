#!/usr/bin/env python3
"""Lazy code retrieval plus dependency, collision, style and provenance audits for provider candidates.

Usage:
  python3 provider_get.py retrieve --candidate candidate.json --shortlisted --json
  python3 provider_get.py audit --candidate candidate.json --project . --json
  python3 provider_get.py audit --candidate candidate.json --source components/ui/hero.tsx --json

Importable: retrieve_candidate, audit_dependencies, audit_collisions, audit_style, assess_retrieved, provenance_for

Retrieval is shortlist-gated and metered: never call it for unshortlisted candidates and never
retry a quota-exhausted retrieval.
"""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import provider_21st  # noqa: E402

HEAVY = provider_21st.HEAVY_DEPENDENCY_HINTS
STYLE_PATTERNS = {
    "hardcoded_hex": re.compile(r"#[0-9a-fA-F]{3,8}\b"),
    "hardcoded_rgb": re.compile(r"\brgba?\("),
    "hardcoded_hsl": re.compile(r"\bhsla?\("),
    "big_radius": re.compile(r"\brounded-(?:2xl|3xl|full)\b|border-radius:\s*(?:1[6-9]|[2-9]\d|\d{3,})px"),
    "foreign_font": re.compile(r"font-family:\s*['\"]?(?!inherit|var\()", ),
    "heavy_blur": re.compile(r"backdrop-blur-(?:xl|2xl|3xl)|blur-\(\d{2,}px\)"),
    "arbitrary_shadow": re.compile(r"shadow-\[(?!var\()"),
}
A11Y_PATTERNS = {
    "labels": re.compile(r"aria-label|aria-labelledby|htmlFor"),
    "roles": re.compile(r"role="),
    "focus": re.compile(r"focus-visible|:focus"),
    "keyboard": re.compile(r"onKeyDown|onKeyUp|tabIndex"),
    "reduced_motion": re.compile(r"prefers-reduced-motion|useReducedMotion|motion-reduce"),
}


def retrieve_candidate(candidate, state=None, shortlisted=False, runner=None, opener=None):
    if not shortlisted:
        raise provider_21st.ProviderError("retrieval_guard",
                                          "code retrieval is allowed only for shortlisted candidates")
    if candidate.get("access") == "restricted":
        raise provider_21st.ProviderError("retrieval_denied",
                                          "restricted/private item; do not retrieve without authorization")
    state = state or provider_21st.provider_state(runner=runner)
    item_id = candidate.get("provider_item_id") or candidate.get("id")
    author, slug = candidate.get("author"), candidate.get("slug")
    provenance = provenance_for(candidate)
    if state.get("authenticated") and state.get("methods", {}).get("cli", {}).get("available") and item_id is not None:
        result = provider_21st._default_runner(state["cli"]["command"] + ["get", str(item_id), "--json"]) if runner is None \
            else runner(state["cli"]["command"] + ["get", str(item_id), "--json"])
        combined = f"{result.get('stdout') or ''}\n{result.get('stderr') or ''}".strip()
        if result.get("code") != 0:
            lowered = combined.lower()
            if "not signed in" in lowered or "not logged in" in lowered:
                raise provider_21st.ProviderError("unauthenticated", "CLI session expired; run 21st login")
            if "quota" in lowered or "limit" in lowered and "reached" in lowered:
                raise provider_21st.ProviderError("quota_exhausted", "retrieval quota exhausted")
            raise provider_21st.ProviderError("retrieval_failed", combined[:200])
        try:
            payload = json.loads(result.get("stdout") or "")
        except json.JSONDecodeError:
            payload = {"code": result.get("stdout"), "dependencies": candidate.get("dependencies") or []}
        return {"kind": "code", "payload": payload, "provenance": provenance,
                "fetched_at": provider_21st._iso(), "method": "cli"}
    token = provider_21st.env_token()
    if state.get("authenticated") and token["present"] and author and slug:
        url = f"{provider_21st.REST_BASE}/components/install/{author}/{slug}"
        status, body = (opener or provider_21st._default_opener)(url, {"Authorization": f"Bearer {token['value']}",
                                                                       "Accept": "application/json"})
        if status == 401:
            raise provider_21st.ProviderError("unauthenticated", "REST returned 401; check the API key")
        if status in (403, 451):
            raise provider_21st.ProviderError("retrieval_denied", "this item requires authorized access")
        if status == 404:
            raise provider_21st.ProviderError("item_deleted", "item no longer exists")
        if status == 429:
            raise provider_21st.ProviderError("quota_exhausted", "retrieval quota exhausted")
        if status != 200:
            raise provider_21st.ProviderError("retrieval_failed", f"REST returned {status}")
        try:
            payload = json.loads(body)
        except json.JSONDecodeError:
            raise provider_21st.ProviderError("parse_error", "install payload was not JSON")
        return {"kind": "install-payload", "payload": payload, "provenance": provenance,
                "fetched_at": provider_21st._iso(), "method": "rest"}
    raise provider_21st.ProviderError("unauthenticated",
                                      "code retrieval needs credentials (21st login or TWENTYFIRST_API_KEY); "
                                      "use the metadata for reference only")


def audit_dependencies(candidate, payload=None):
    dependencies = list((payload or {}).get("dependencies") or candidate.get("dependencies") or [])
    registry_dependencies = list((payload or {}).get("registry_dependencies") or candidate.get("registry_dependencies") or [])
    heavy = [dep for dep in dependencies if any(dep == hint or dep.startswith(hint) for hint in HEAVY)]
    penalties = []
    if len(heavy) >= 2:
        penalties.append(f"dependency spike: {', '.join(heavy)}")
    elif heavy:
        penalties.append(f"heavy runtime dependency: {', '.join(heavy)}")
    intensity = candidate.get("motion_intensity") or candidate.get("visual_intensity") or 0
    if heavy and intensity <= 2:
        penalties.append("heavy runtime for a modest visual/motion effect; prefer CSS or a lighter candidate")
    return {"dependencies": dependencies, "registry_dependencies": registry_dependencies,
            "heavy": heavy, "penalties": penalties, "acceptable": len(heavy) < 2}


def _target_files(candidate, payload=None, project=None):
    files = []
    for entry in (payload or {}).get("files") or []:
        path = entry.get("path") if isinstance(entry, dict) else None
        if path:
            files.append(path)
    if not files and candidate.get("slug"):
        files.append(f"components/ui/{candidate['slug']}.tsx")
    return files


def audit_collisions(candidate, inventory=None, payload=None, project=None):
    targets = {Path(path).name: path for path in _target_files(candidate, payload=payload, project=project)}
    existing = {}
    for component in (inventory or {}).get("existing_components", []):
        existing[Path(component.get("file", "")).name] = component.get("file")
    collisions = []
    for name, target in targets.items():
        if name in existing:
            collisions.append({"file": target, "existing": existing[name], "name": name})
    resolutions = []
    for collision in collisions:
        if collision["name"] in ("button.tsx", "card.tsx", "dialog.tsx", "table.tsx", "input.tsx", "badge.tsx"):
            resolutions.append({"file": collision["file"],
                                "action": "blocked",
                                "note": "primitive collision: reuse the project component or rename intentionally"})
        else:
            resolutions.append({"file": collision["file"],
                                "action": "rename-or-merge",
                                "note": "existing component present; adapt rather than overwrite"})
    blocked = any(item["action"] == "blocked" for item in resolutions)
    return {"targets": list(targets.values()), "collisions": collisions, "resolutions": resolutions, "blocked": blocked}


def audit_style(source=None, candidate=None):
    findings = []
    if source:
        for kind, pattern in STYLE_PATTERNS.items():
            matches = pattern.findall(source)
            if matches:
                findings.append({"kind": kind, "count": len(matches),
                                 "evidence": ", ".join(sorted({str(m) for m in matches})[:5])})
        a11y = {key: bool(pattern.search(source)) for key, pattern in A11Y_PATTERNS.items()}
        return {"findings": findings, "a11y": a11y, "needs_normalization": bool(findings),
                "a11y_review_required": not (a11y["labels"] and a11y["focus"])}
    flags = candidate.get("style_flags") if candidate else None
    if flags:
        findings = [{"kind": flag, "count": 1, "evidence": flag} for flag in flags]
    return {"findings": findings, "a11y": None, "needs_normalization": bool(findings) if flags is not None else None,
            "a11y_review_required": True}


def provenance_for(candidate, retrieved_at=None):
    return {
        "provider": candidate.get("provider") or "21st-dev",
        "author": candidate.get("author"),
        "slug": candidate.get("slug"),
        "name": candidate.get("name"),
        "provider_item_id": candidate.get("provider_item_id"),
        "library": candidate.get("library"),
        "install_ref": candidate.get("install_ref"),
        "url": candidate.get("url"),
        "license": candidate.get("license"),
        "retrieved_at": retrieved_at or candidate.get("retrieved_at") or provider_21st._iso(),
        "quality_status": candidate.get("quality_status"),
    }


def assess_retrieved(candidate, payload=None, inventory=None, source=None):
    dependencies = audit_dependencies(candidate, payload=payload)
    collisions = audit_collisions(candidate, inventory=inventory, payload=payload)
    style = audit_style(source=source, candidate=candidate)
    reasons = []
    status = "GOOD_ADAPTATION_REQUIRED"
    if collisions["blocked"]:
        status = "REJECTED"
        reasons.append("collision with a project primitive")
    elif not dependencies["acceptable"]:
        status = "REJECTED"
        reasons.extend(dependencies["penalties"])
    else:
        reasons.extend(dependencies["penalties"])
        if style.get("needs_normalization"):
            reasons.append("hardcoded styling must be normalized to project tokens")
        if style.get("a11y_review_required"):
            reasons.append("accessibility signals need review (labels/keyboard/reduced motion)")
        if not reasons:
            status = "VERIFIED_HIGH_CONFIDENCE"
    updated = dict(candidate)
    updated.update({"quality_status": status, "quality_reasons": reasons, "code_retrieved": bool(payload or source),
                    "normalized": False})
    return {"candidate": updated, "dependencies": dependencies, "collisions": collisions, "style": style,
            "provenance": provenance_for(updated)}


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Retrieve and audit shortlisted provider candidates.")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_retrieve = sub.add_parser("retrieve")
    p_retrieve.add_argument("--candidate", required=True)
    p_retrieve.add_argument("--shortlisted", action="store_true")
    p_retrieve.add_argument("--json", action="store_true", dest="as_json")
    p_audit = sub.add_parser("audit")
    p_audit.add_argument("--candidate", required=True)
    p_audit.add_argument("--project")
    p_audit.add_argument("--source", help="Path to retrieved source for style/a11y audit")
    p_audit.add_argument("--payload", help="Path to retrieval payload JSON")
    p_audit.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    candidate = json.loads(Path(args.candidate).read_text(encoding="utf-8-sig"))
    try:
        if args.cmd == "retrieve":
            result = retrieve_candidate(candidate, shortlisted=args.shortlisted)
            print(json.dumps({k: v for k, v in result.items() if k != "payload"}, indent=2) if args.as_json
                  else f"retrieved {result['kind']} via {result['method']} ({result['provenance']['author']}/{result['provenance']['slug']})")
            return 0
        inventory = None
        if args.project:
            import project_analyzer
            inventory = project_analyzer.analyze(Path(args.project))
        payload = json.loads(Path(args.payload).read_text(encoding="utf-8-sig")) if args.payload else None
        source = Path(args.source).read_text(encoding="utf-8", errors="replace") if args.source else None
        result = assess_retrieved(candidate, payload=payload, inventory=inventory, source=source)
        if args.as_json:
            print(json.dumps(result, indent=2))
        else:
            print(f"status: {result['candidate']['quality_status']}")
            for reason in result["candidate"]["quality_reasons"]:
                print(f"  - {reason}")
        return 0 if result["candidate"]["quality_status"] != "REJECTED" else 1
    except provider_21st.ProviderError as exc:
        print(json.dumps(exc.as_dict()) if getattr(args, "as_json", False) else f"provider error [{exc.code}]",
              file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
