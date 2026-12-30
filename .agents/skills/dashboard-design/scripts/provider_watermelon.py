#!/usr/bin/env python3
"""Watermelon UI provider adapter: canonical v1 API, hosted MCP, registry checks, grammar extraction.

Usage:
  python3 provider_watermelon.py state --json
  python3 provider_watermelon.py summary --json
  python3 provider_watermelon.py entries --kind dashboards --limit 5 --json
  python3 provider_watermelon.py entry --kind dashboards --slug astrix-dashboard --json
  python3 provider_watermelon.py mcp-tools --json
  python3 provider_watermelon.py grammar --kind dashboards --slug astrix-dashboard --json
  python3 provider_watermelon.py registry --url https://registry.watermelon.sh/r/announcement-1.json --json

Importable: api_state, summary, list_entries, get_entry, mcp_state, mcp_call, extract_grammar,
            classify_intended_use, normalize_implementation, normalize_reference, registry_check,
            install_command, harvest_patterns, plan_reference_queries

Canonical API: https://ui.watermelon.sh/api/v1 (unversioned /api/* aliases carry Deprecation/Sunset
headers and are never used by this adapter). No authentication exists; credentials are never invented.
"""

import argparse
import hashlib
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import net_guard  # noqa: E402

SKILL_ROOT = Path(__file__).resolve().parent.parent
PROVIDER_DIR = SKILL_ROOT / "providers" / "watermelon"
ORIGIN = "https://ui.watermelon.sh"
API_BASE = f"{ORIGIN}/api/v1"
MCP_URL = "https://mcp.watermelon.sh/mcp"
REGISTRY_HOST = "https://registry.watermelon.sh"
DEFAULT_CACHE_ROOT = SKILL_ROOT / ".provider-cache" / "watermelon"
KINDS = ["components", "animated-components", "blocks", "dashboards", "templates", "showcases"]
DEFAULT_LIMIT = 20
MAX_LIMIT = 50
USER_AGENT = "dashboard-design-watermelon/1.0"


class WatermelonError(Exception):
    def __init__(self, code, message, hint=None, status=None, retryable=False):
        super().__init__(message)
        self.code = code
        self.hint = hint
        self.status = status
        self.retryable = retryable

    def as_dict(self):
        return {"error": self.code, "message": str(self), "hint": self.hint, "status": self.status,
                "retryable": self.retryable}


def _utcnow(now=None):
    return now or datetime.now(timezone.utc)


def _iso(now=None):
    return _utcnow(now).replace(microsecond=0).isoformat()


def _load(name):
    try:
        return json.loads((PROVIDER_DIR / name).read_text(encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError):
        return None


def _default_opener(url, headers=None, timeout=25):
    net_guard.assert_allowed(url)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json",
                                                   **(headers or {})})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace"), dict(response.headers)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", "replace"), dict(exc.headers)
    except Exception as exc:  # noqa: BLE001
        raise WatermelonError("network_error", f"{type(exc).__name__}: {exc}", retryable=True)


def _default_mcp_post(url, payload, headers=None, timeout=30):
    net_guard.assert_allowed(url)
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT,
                                                              "Content-Type": "application/json",
                                                              "Accept": "application/json, text/event-stream",
                                                              **(headers or {})})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            text = response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        raise WatermelonError("mcp_http_error", f"MCP returned {exc.code}", status=exc.code, retryable=exc.code >= 500)
    except Exception as exc:  # noqa: BLE001
        raise WatermelonError("network_error", f"{type(exc).__name__}: {exc}", retryable=True)
    for line in text.splitlines():
        if line.startswith("data:"):
            return json.loads(line[5:].strip())
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        raise WatermelonError("mcp_parse_error", "MCP response was neither JSON nor SSE data")


def rate_from_headers(headers):
    headers = headers or {}
    lowered = {str(key).lower(): value for key, value in headers.items()}
    def pick(name):
        for key, value in lowered.items():
            if key == name:
                return value
        return None
    limit = pick("ratelimit-limit")
    remaining = pick("ratelimit-remaining")
    reset = pick("ratelimit-reset")
    policy = pick("ratelimit-policy")
    if limit is None and remaining is None:
        return None
    return {"limit": int(limit) if limit and str(limit).isdigit() else limit,
            "remaining": int(remaining) if remaining and str(remaining).isdigit() else remaining,
            "reset_seconds": int(reset) if reset and str(reset).isdigit() else reset,
            "policy": policy}


def _api_get(path, params=None, opener=None, timeout=25):
    opener = opener or _default_opener
    url = API_BASE + path + (("?" + urllib.parse.urlencode(params)) if params else "")
    status, body, headers = opener(url, None, timeout)
    rate = rate_from_headers(headers)
    if status == 200:
        try:
            return json.loads(body), rate
        except json.JSONDecodeError:
            raise WatermelonError("parse_error", "API returned non-JSON", status=status)
    payload = None
    try:
        payload = json.loads(body)
    except json.JSONDecodeError:
        pass
    if status == 400 and isinstance(payload, dict):
        raise WatermelonError(payload.get("error", "invalid_request"), payload.get("message", "bad request"),
                              hint=payload.get("hint"), status=status)
    if status == 404 and isinstance(payload, dict):
        raise WatermelonError(payload.get("error", "not_found"), payload.get("message", "not found"),
                              hint=payload.get("hint"), status=status)
    if status == 429:
        raise WatermelonError("rate_limited", "rate limit exceeded", hint="serve cache until RateLimit-Reset",
                              status=status, retryable=True)
    if status in (401, 403):
        raise WatermelonError("unauthorized", "provider unexpectedly requires authentication; do not fabricate credentials",
                              status=status)
    raise WatermelonError("http_error", f"API returned {status}", status=status, retryable=status >= 500)


def summary(opener=None, use_cache=True, cache_root=None, now=None):
    if use_cache:
        cached = cache_get("catalog_summary", "v1", root=cache_root, now=now)
        if cached:
            return {**cached["value"], "cached": True, "fetched_at": cached["fetched_at"]}
    payload, rate = _api_get("/catalog/summary", opener=opener)
    result = {**payload, "api_version": "v1", "rate_limit": rate, "cached": False, "fetched_at": _iso(now)}
    if use_cache:
        cache_put("catalog_summary", "v1", {k: v for k, v in result.items() if k not in ("cached",)}, root=cache_root, now=now)
    return result


def _validate_kind(kind):
    if kind not in KINDS:
        raise WatermelonError("invalid_kind", f"kind '{kind}' is not supported",
                              hint=f"Use one of: {', '.join(KINDS)}")
    return kind


def list_entries(kind, category=None, query=None, limit=None, opener=None, use_cache=True, cache_root=None, now=None):
    _validate_kind(kind)
    requested = limit or DEFAULT_LIMIT
    effective = min(requested, MAX_LIMIT)
    clamped = effective != requested
    cache_key = f"{kind}|{category or ''}|{query or ''}|{effective}"
    if use_cache:
        cached = cache_get("entries_listing", cache_key, root=cache_root, now=now)
        if cached:
            return {**cached["value"], "cached": True, "fetched_at": cached["fetched_at"]}
    params = {"kind": kind, "limit": effective}
    if category:
        params["category"] = category
    if query:
        params["query"] = query
    payload, rate = _api_get("/catalog/entries", params=params, opener=opener)
    result = {**payload, "requested_limit": requested, "clamped": clamped, "api_version": "v1",
              "rate_limit": rate, "cached": False, "fetched_at": _iso(now)}
    if use_cache:
        cache_put("entries_listing", cache_key, {k: v for k, v in result.items() if k != "cached"},
                  root=cache_root, now=now)
    return result


def get_entry(kind, slug, opener=None, use_cache=True, cache_root=None, now=None):
    _validate_kind(kind)
    cache_key = f"{kind}/{slug}"
    if use_cache:
        cached = cache_get("entry_detail", cache_key, root=cache_root, now=now)
        if cached:
            return {**cached["value"], "cached": True, "fetched_at": cached["fetched_at"]}
    try:
        payload, rate = _api_get(f"/catalog/entries/{urllib.parse.quote(kind)}/{urllib.parse.quote(slug)}", opener=opener)
    except WatermelonError as exc:
        if exc.code == "entry_not_found":
            return {"found": False, "entry": None, "error": exc.as_dict()}
        raise
    result = {"found": bool(payload.get("found")), "entry": payload.get("entry"),
              "api_version": "v1", "rate_limit": rate, "cached": False, "fetched_at": _iso(now)}
    if use_cache and result["found"]:
        cache_put("entry_detail", cache_key, result, root=cache_root, now=now)
    return result


def mcp_state(opener=None, use_cache=True, cache_root=None, now=None):
    if use_cache:
        cached = cache_get("mcp_tools", "v1", root=cache_root, now=now)
        if cached:
            return {**cached["value"], "cached": True, "fetched_at": cached["fetched_at"]}
    post = opener or _default_mcp_post
    init = post(MCP_URL, {"jsonrpc": "2.0", "id": 1, "method": "initialize",
                          "params": {"protocolVersion": "2025-06-18", "capabilities": {},
                                     "clientInfo": {"name": "dashboard-design", "version": "1.0"}}})
    server = (init.get("result") or {}).get("serverInfo") or {}
    tools_payload = post(MCP_URL, {"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
    tools = []
    for tool in (tools_payload.get("result") or {}).get("tools", []):
        schema = tool.get("inputSchema") or {}
        tools.append({"name": tool.get("name"), "description": tool.get("description"),
                      "params": sorted((schema.get("properties") or {}).keys()),
                      "required": schema.get("required") or []})
    result = {"provider": "watermelon", "available": True, "server": server.get("name"), "version": server.get("version"),
              "protocol": (init.get("result") or {}).get("protocolVersion"), "tools": tools,
              "auth_required": False, "discovered_at": _iso(now), "cached": False}
    if use_cache:
        cache_put("mcp_tools", "v1", result, root=cache_root, now=now)
    return result


def mcp_call(tool, arguments, opener=None, timeout=40):
    post = opener or _default_mcp_post
    payload = post(MCP_URL, {"jsonrpc": "2.0", "id": 7, "method": "tools/call",
                             "params": {"name": tool, "arguments": arguments or {}}}, timeout=timeout)
    if "error" in payload:
        error = payload["error"]
        raise WatermelonError("mcp_tool_error", error.get("message", "tool call failed"),
                              hint=str(error.get("data")) if error.get("data") else None)
    content = (payload.get("result") or {}).get("content") or []
    text = "\n".join(part.get("text", "") for part in content if part.get("type") == "text")
    return {"tool": tool, "arguments": arguments or {}, "text": text}


def _parse_mcp_list(text):
    refs = []
    for line in (text or "").splitlines():
        match = re.match(r"^\s*[-*]\s+(?P<title>.+?)(?:\s+\((?P<kind>[a-z-]+)\))?:\s+(?P<url>https://\S+)", line)
        if not match:
            continue
        url = match.group("url")
        slug_match = re.search(r"/(?:dashboard|block|showcase|template|component)/([\w.-]+)$", url)
        refs.append({"title": match.group("title").strip(), "kind": match.group("kind"), "url": url,
                     "slug": slug_match.group(1) if slug_match else None})
    return refs


def mcp_search(query, kinds=None, limit=None, opener=None):
    arguments = {"query": query}
    if kinds:
        arguments["kinds"] = kinds
    if limit:
        arguments["limit"] = limit
    payload = mcp_call("search", arguments, opener=opener)
    return {"tool": "search", "query": query, "references": _parse_mcp_list(payload["text"]), "raw_text": payload["text"]}


def mcp_inspiration(prompt, kinds=None, limit=None, opener=None):
    arguments = {"prompt": prompt}
    if kinds:
        arguments["kinds"] = kinds
    if limit:
        arguments["limit"] = limit
    payload = mcp_call("get_inspiration", arguments, opener=opener)
    return {"tool": "get_inspiration", "prompt": prompt, "references": _parse_mcp_list(payload["text"]),
            "raw_text": payload["text"]}


def mcp_compose_page(prompt, sections, opener=None):
    payload = mcp_call("compose_page", {"prompt": prompt, "sections": list(sections or [])[:8]}, opener=opener)
    plan = []
    for line in (payload["text"] or "").splitlines():
        match = re.match(r"^\s*(?P<section>.+?):\s+(?P<title>.+?)\s+\((?P<url>https://\S+)\)", line)
        if match:
            slug_match = re.search(r"/block/([\w.-]+)$", match.group("url"))
            plan.append({"section": match.group("section").strip(), "block_title": match.group("title").strip(),
                         "url": match.group("url"), "slug": slug_match.group(1) if slug_match else None})
    return {"tool": "compose_page", "prompt": prompt, "plan": plan, "raw_text": payload["text"],
            "advisory": True, "note": "verify each suggested block against its entry detail before adopting"}


def mcp_get_component(slug, kind=None, opener=None):
    arguments = {"slug": slug}
    if kind:
        arguments["kind"] = kind
    payload = mcp_call("get_component", arguments, opener=opener)
    text = payload["text"] or ""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    title = lines[0] if lines else None
    description = lines[1] if len(lines) > 1 and not lines[1].startswith(("Preview:", "Install:", "Note:")) else None
    preview = next((line.split("Preview:", 1)[1].strip() for line in lines if line.startswith("Preview:")), None)
    install = next((line.split("Install:", 1)[1].strip() for line in lines if line.startswith("Install:")), None)
    note = next((line.split("Note:", 1)[1].strip() for line in lines if line.startswith("Note:")), None)
    registry_ok = not (note and "404" in note)
    return {"tool": "get_component", "slug": slug, "kind": kind, "title": title, "description": description,
            "preview_url": preview, "install_command": install, "note": note, "registry_available": registry_ok,
            "raw_text": text}


def classify_intended_use(kind, registry_available=False, project_context="existing", user_intent="reference"):
    kind_map = _load("kind-map.json") or {}
    spec = (kind_map.get("kinds") or {}).get(kind) or {}
    default = spec.get("intended_use", "REFERENCE_ONLY")
    if kind == "templates":
        if project_context == "new" and user_intent == "start":
            return "IMPLEMENTATION"
        return "TEMPLATE_REFERENCE"
    if kind in ("components", "animated-components"):
        return "IMPLEMENTATION" if registry_available else "REFERENCE_ONLY"
    return default


def normalize_implementation(entry, registry_available=False, now=None):
    kind_map = _load("kind-map.json") or {}
    density = ((kind_map.get("kinds") or {}).get(entry.get("kind")) or {}).get("default_density")
    return {
        "source_type": "provider",
        "provider": "watermelon",
        "kind": entry.get("kind"),
        "slug": entry.get("slug"),
        "title": entry.get("title"),
        "description": entry.get("description"),
        "category": entry.get("category"),
        "path": entry.get("path"),
        "capabilities": [],
        "dependencies": entry.get("dependencies") or [],
        "registry_url": entry.get("registryUrl"),
        "visual_intensity": None,
        "motion_intensity": None,
        "density": density,
        "quality_status": "unreviewed",
        "registry_available": registry_available,
        "intended_use": classify_intended_use(entry.get("kind"), registry_available=registry_available),
        "retrieved_at": _iso(now),
    }


def normalize_reference(entry, grammar=None, role="COMPOSITION_REFERENCE", now=None):
    return {
        "provider": "watermelon",
        "kind": entry.get("kind"),
        "role": role,
        "title": entry.get("title"),
        "slug": entry.get("slug"),
        "description": entry.get("description"),
        "screen_capabilities": [],
        "layout_features": [],
        "visual_features": [],
        "grammar": grammar,
        "source": {
            "path": entry.get("path"),
            "preview_url": entry.get("previewUrl") or entry.get("preview_url"),
            "registry_url": entry.get("registryUrl"),
            "category": entry.get("category"),
        },
        "retrieved_at": _iso(now),
    }


_REGION_HIT_RE = re.compile(r"[a-z0-9-]+")


def extract_grammar(entry, detail_text=None, now=None):
    learning = _load("composition-learning.json") or {}
    vocabulary = learning.get("region_vocabulary") or {}
    treatments = learning.get("treatment_detection") or {}
    density_rules = learning.get("density_inference") or {}
    weight_rules = learning.get("weight_inference") or {}
    text = " ".join(str(part) for part in (entry.get("title"), entry.get("description"), entry.get("category")) if part)
    if detail_text:
        text = f"{text} {detail_text}"
    lowered = text.lower()

    regions, first_positions = [], {}
    for region, words in vocabulary.items():
        hits = [word for word in words if word in lowered]
        if hits:
            regions.append({"region": region, "evidence": hits[:4]})
            first_positions[region] = min(lowered.find(word) for word in hits if lowered.find(word) >= 0)
    region_names = [item["region"] for item in regions]
    region_order = sorted(region_names, key=lambda name: first_positions.get(name, 10 ** 6))

    focal = None
    if region_names:
        scored = sorted(regions, key=lambda item: (-len(item["evidence"]), region_order.index(item["region"])))
        if len(regions) == 1 or len(scored[0]["evidence"]) > len(scored[1]["evidence"]):
            focal = scored[0]["region"]

    weights = {"high": [], "medium": [], "low": []}
    for name in region_names:
        if name in ("primary-analytic-story", "page-context") and weight_rules.get("high"):
            weights["high"].append(name)
        elif name in ("detail-work-surface", "supporting-breakdown", "metric-strip", "pipeline"):
            weights["medium"].append(name)
        else:
            weights["low"].append(name)

    density = None
    for level, words in (density_rules or {}).items():
        if words and any(word in lowered for word in words):
            density = level
            break

    def treatment(group):
        for label, words in (treatments.get(group) or {}).items():
            if any(word in lowered for word in words):
                return label
        return None

    context_rail = any(name in ("context-rail", "navigation") for name in region_names)
    source = "detail-payload" if detail_text else "catalog-description"
    region_count = len(region_names)
    if detail_text and region_count >= 3:
        confidence = "high"
    elif region_count >= 2:
        confidence = "medium"
    else:
        confidence = "low"

    return {
        "screen_type": entry.get("category") or entry.get("kind"),
        "major_regions": region_names,
        "region_order": region_order,
        "column_structure": None,
        "grid_ratio": "8/4" if context_rail and "primary-analytic-story" in region_names else None,
        "focal_point": focal,
        "primary_surface": "primary-analytic-story" if "primary-analytic-story" in region_names
        else ("detail-work-surface" if "detail-work-surface" in region_names else None),
        "secondary_surfaces": [name for name in region_names
                               if name in ("supporting-breakdown", "metric-strip", "context-rail", "pipeline")],
        "context_rail": context_rail,
        "metric_treatment": treatment("metric_treatment"),
        "table_treatment": treatment("table_treatment"),
        "chart_treatment": treatment("chart_treatment"),
        "section_spacing": None,
        "visual_weight_distribution": {level: names for level, names in weights.items() if names},
        "density_distribution": density,
        "responsive_transformation": "explicit" if any(word in lowered for word in ("responsive", "mobile", "tablet", "breakpoint")) else "unknown",
        "derived_from": source,
        "confidence": confidence,
        "derived_at": _iso(now),
    }


def harvest_patterns(grammars, seeds=None):
    if seeds is None:
        seeds = (_load("learned-patterns.json") or {}).get("patterns") or []
    observations = []
    for seed in seeds:
        corroboration = dict(seed.get("corroboration") or {"required": 2, "sources": []})
        sources = list(corroboration.get("sources") or [])
        for grammar in grammars or []:
            regions = set(grammar.get("major_regions") or [])
            pattern_id = seed.get("id")
            matched = (
                (pattern_id == "PRIMARY_ANALYTIC_CONTEXT_RAIL" and {"primary-analytic-story", "context-rail"} <= regions)
                or (pattern_id == "WORK_SURFACE_INSPECTOR" and {"detail-work-surface", "context-rail"} <= regions)
                or (pattern_id == "COMPACT_METRIC_STRIP" and "metric-strip" in regions and len(regions) >= 3)
                or (pattern_id == "VISUALIZATION_WITH_BREAKDOWN" and {"primary-analytic-story", "supporting-breakdown"} <= regions)
                or (pattern_id == "PAGE_RHYTHM_QUIET_EXPRESSIVE" and len(regions) >= 4)
                or (pattern_id == "SECTION_WITHOUT_CARD_CONTAINER" and "settings" in regions)
            )
            if matched:
                ref = grammar.get("_source") or {}
                marker = f"{ref.get('kind', 'unknown')}:{ref.get('slug', 'unknown')}"
                if marker not in sources:
                    sources.append(marker)
        corroboration["sources"] = sources
        status = "observed" if len(sources) >= corroboration.get("required", 2) else seed.get("status", "seed")
        observations.append({
            "id": seed.get("id"),
            "pattern": seed.get("pattern"),
            "observation": seed.get("observation"),
            "use_when": seed.get("use_when") or [],
            "status": status,
            "corroboration": corroboration,
            "origin": seed.get("origin", "internal-design-system"),
            "abstraction": True,
        })
    return observations


def registry_check(registry_url, opener=None, use_cache=True, cache_root=None, now=None):
    if not registry_url:
        return {"url": None, "available": False, "status": None, "reason": "entry has no registryUrl",
                "checked_at": _iso(now)}
    if use_cache:
        cached = cache_get("registry_check", registry_url, root=cache_root, now=now)
        if cached:
            return {**cached["value"], "cached": True}
    status, body, _ = (opener or _default_opener)(registry_url, {"Accept": "application/json"})
    available = status == 200 and body.lstrip().startswith("{")
    result = {"url": registry_url, "available": available, "status": status, "checked_at": _iso(now),
              "note": None if available else "registry item unavailable at check time; installation is gated"}
    if use_cache:
        cache_put("registry_check", registry_url, result, root=cache_root, now=now)
    return result


def install_command(entry, registry=None, allow_unverified=False):
    entry = entry or {}
    registry_url = entry.get("registryUrl") or entry.get("registry_url")
    provided = entry.get("installCommand") or entry.get("install_command")
    if provided:
        primary = provided
    elif registry_url:
        primary = f'npx shadcn@latest add "{registry_url}"'
    else:
        return {"available": False, "reason": "entry exposes no registryUrl or installCommand", "verified": False}
    if registry and not registry.get("available") and not allow_unverified:
        return {"available": False, "reason": "registry unreachable; reference mode only", "verified": False,
                "registry": registry}
    return {"available": True, "primary": primary, "install_ref": registry_url, "verified": bool(registry and registry.get("available")),
            "writes": "components/ui/<slug>.tsx", "notes": "collision + dependency audit required; adapt after install"}


def plan_reference_queries(scope=None, domain=None, sections=(), requirement=None, limit=None):
    strategy = _load("query-strategy.json") or {}
    limits = strategy.get("limits") or {}
    max_queries = limit or limits.get("max_queries", 4)
    scope = scope or "screen"
    kinds = (strategy.get("scope_kinds") or {}).get(scope) or []
    queries = []
    if domain and (strategy.get("domain_queries") or {}).get(domain):
        queries.append({"query": strategy["domain_queries"][domain][0], "kinds": kinds, "scope": scope})
    for section in sections or []:
        template = (strategy.get("section_queries") or {}).get(section)
        if template:
            queries.append({"query": template[0], "kinds": (strategy.get("scope_kinds") or {}).get("section") or ["blocks"],
                            "scope": "section"})
    if requirement and not queries:
        queries.append({"query": requirement, "kinds": kinds, "scope": scope})
    return queries[:max_queries]


def audit_queries(queries, previous=()):
    findings = []
    normalized = [str(entry.get("query", "")).lower().strip() for entry in queries]
    seen, duplicates = set(), []
    for query in normalized:
        if query in seen:
            duplicates.append(query)
        seen.add(query)
    repeats = [query for query in normalized if query in {q.lower().strip() for q in previous or []}]
    limit = ((_load("query-strategy.json") or {}).get("limits") or {}).get("max_queries", 4)
    if duplicates:
        findings.append({"id": "WATERMELON_PROVIDER_SPAM", "severity": "medium",
                         "evidence": f"duplicate queries: {duplicates}"})
    if repeats:
        findings.append({"id": "WATERMELON_PROVIDER_SPAM", "severity": "medium",
                         "evidence": f"queries repeated from a previous plan: {repeats}"})
    if len(normalized) > limit:
        findings.append({"id": "WATERMELON_PROVIDER_SPAM", "severity": "medium",
                         "evidence": f"{len(normalized)} queries exceeds the {limit}-query budget"})
    return {"ok": not findings, "findings": findings}


def audit_references(references, project_context="existing"):
    findings = []
    kinds = [ref.get("kind") for ref in references or []]
    if kinds.count("templates") and project_context == "existing":
        findings.append({"id": "WATERMELON_TEMPLATE_OVERWRITE", "severity": "high",
                         "evidence": "template reference considered for a mature application",
                         "recovery": ["keep as architecture reference", "reuse at most one section"]})
    if any(ref.get("role") == "IMPLEMENTATION" and ref.get("kind") in ("dashboards", "showcases", "templates")
           for ref in references or []):
        findings.append({"id": "WATERMELON_REFERENCE_AS_COMPONENT", "severity": "high",
                         "evidence": "a screen-level reference was classified as an implementation candidate",
                         "recovery": ["reclassify by kind/scope before scoring"]})
    categories = {((ref.get("source") or {}).get("category") or ref.get("category")) for ref in references or []}
    if len([ref for ref in references or [] if ref.get("kind") == "blocks"]) >= 3 and len(categories) > 2:
        findings.append({"id": "WATERMELON_BLOCK_COLLAGE", "severity": "medium",
                         "evidence": f"{len(references)} blocks across {len(categories)} categories without hierarchy",
                         "recovery": ["order blocks by the information story", "normalize and drop weak sections"]})
    return findings


def audit_animation_budget(components, motion_budget=2):
    findings = []
    animated = [c for c in components or []
                if c.get("kind") == "animated-components" or c.get("animated") is True]
    over_budget = [c for c in components or [] if (c.get("motion_intensity") or 0) > motion_budget]
    if len(animated) > 1:
        findings.append({"id": "WATERMELON_ANIMATION_SPAM", "severity": "medium",
                         "evidence": f"{len(animated)} animated components on one surface (budget allows one accent)",
                         "recovery": ["cut to the motion budget", "keep at most one animated accent per surface"]})
    if over_budget:
        findings.append({"id": "WATERMELON_ANIMATION_SPAM", "severity": "medium",
                         "evidence": f"motion intensity over budget {motion_budget}: "
                                     f"{[c.get('slug') or c.get('name') for c in over_budget]}",
                         "recovery": ["prefer the calm option", "reduce motion or remove the component"]})
    return findings


def _cache_root(root=None):
    return Path(root) if root else DEFAULT_CACHE_ROOT


def _cache_key_value(key):
    return hashlib.sha256(str(key).encode("utf-8")).hexdigest()[:20]


def _ttl(kind):
    policy = _load("cache-policy.json") or {}
    return ((policy.get("classes") or {}).get(kind) or {}).get("ttl_seconds")


def cache_get(kind, key, root=None, now=None):
    ttl = _ttl(kind)
    if ttl == 0:
        return None
    path = _cache_root(root) / kind / f"{_cache_key_value(key)}.json"
    try:
        payload = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError):
        return None
    if ttl is not None and payload.get("fetched_at"):
        try:
            age = _utcnow(now).timestamp() - datetime.fromisoformat(payload["fetched_at"]).timestamp()
            if age > ttl:
                path.unlink(missing_ok=True)
                return None
        except ValueError:
            return None
    return payload


def cache_put(kind, key, value, root=None, now=None):
    if _ttl(kind) == 0:
        return None
    path = _cache_root(root) / kind / f"{_cache_key_value(key)}.json"
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"key": str(key), "fetched_at": _iso(now), "value": value}, indent=2) + "\n",
                        encoding="utf-8")
    except OSError:
        return None
    return str(path)


def cache_prune(root=None, now=None):
    removed = 0
    base = _cache_root(root)
    if not base.is_dir():
        return 0
    for kind_dir in base.iterdir():
        if not kind_dir.is_dir():
            continue
        ttl = _ttl(kind_dir.name)
        for entry in kind_dir.glob("*.json"):
            keep = True
            if ttl is not None:
                try:
                    payload = json.loads(entry.read_text(encoding="utf-8-sig"))
                    age = _utcnow(now).timestamp() - datetime.fromisoformat(payload["fetched_at"]).timestamp()
                    keep = age <= ttl
                except (OSError, json.JSONDecodeError, KeyError, ValueError):
                    keep = False
            if not keep:
                entry.unlink(missing_ok=True)
                removed += 1
    return removed


def api_state(opener=None, mcp_opener=None, use_cache=True, cache_root=None):
    provider = _load("provider.json") or {}
    mcp = {"available": None, "server": None, "tools": []}
    try:
        mcp = mcp_state(opener=mcp_opener, use_cache=use_cache, cache_root=cache_root)
    except WatermelonError:
        mcp = {"available": False, "server": None, "tools": []}
    return {
        "provider": "watermelon",
        "available": True,
        "api": {"version": "v1", "canonical_base": API_BASE, "auth_required": False,
                "kinds": KINDS, "max_limit": MAX_LIMIT},
        "mcp": {"available": mcp.get("available"), "server": mcp.get("server"), "version": mcp.get("version"),
                "tools": [tool["name"] for tool in mcp.get("tools", [])]},
        "registry": {"advertised": f"{REGISTRY_HOST}/r/{{slug}}.json",
                     "available_at_verification": False,
                     "note": "registry host returned 404 at verification; installation is gated behind a live check"},
        "auth": {"required": False, "mode": "none"},
        "capabilities": provider.get("capabilities") or [],
        "verified_at": provider.get("verified_at"),
    }


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Watermelon UI provider adapter (canonical v1 API + MCP).")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_state = sub.add_parser("state")
    p_state.add_argument("--json", action="store_true", dest="as_json")
    p_summary = sub.add_parser("summary")
    p_summary.add_argument("--json", action="store_true", dest="as_json")
    p_entries = sub.add_parser("entries")
    p_entries.add_argument("--kind", required=True)
    p_entries.add_argument("--category")
    p_entries.add_argument("--query")
    p_entries.add_argument("--limit", type=int, default=12)
    p_entries.add_argument("--json", action="store_true", dest="as_json")
    p_entry = sub.add_parser("entry")
    p_entry.add_argument("--kind", required=True)
    p_entry.add_argument("--slug", required=True)
    p_entry.add_argument("--json", action="store_true", dest="as_json")
    p_mcp = sub.add_parser("mcp-tools")
    p_mcp.add_argument("--json", action="store_true", dest="as_json")
    p_grammar = sub.add_parser("grammar")
    p_grammar.add_argument("--kind", required=True)
    p_grammar.add_argument("--slug", required=True)
    p_grammar.add_argument("--json", action="store_true", dest="as_json")
    p_registry = sub.add_parser("registry")
    p_registry.add_argument("--url", required=True)
    p_registry.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    try:
        if args.cmd == "state":
            payload = api_state()
            print(json.dumps(payload, indent=2) if args.as_json else
                  f"api v{payload['api']['version']} auth={payload['api']['auth_required']} "
                  f"mcp={payload['mcp']['available']} registry={payload['registry']['available_at_verification']}")
            return 0
        if args.cmd == "summary":
            payload = summary()
            print(json.dumps(payload, indent=2) if args.as_json else
                  f"{payload['totalEntries']} entries: {json.dumps(payload['counts'])}")
            return 0
        if args.cmd == "entries":
            payload = list_entries(args.kind, category=args.category, query=args.query, limit=args.limit)
            entries = payload.get("entries", [])
            print(json.dumps(payload, indent=2) if args.as_json else
                  "\n".join(f"{entry['kind']}/{entry['slug']} — {entry['title']}" for entry in entries))
            return 0
        if args.cmd == "entry":
            payload = get_entry(args.kind, args.slug)
            print(json.dumps(payload, indent=2) if args.as_json else
                  (f"{payload['entry']['title']}" if payload.get("found") else "not found"))
            return 0 if payload.get("found") else 1
        if args.cmd == "mcp-tools":
            payload = mcp_state()
            print(json.dumps(payload, indent=2) if args.as_json else
                  f"server {payload['server']} v{payload['version']}: " + ", ".join(t["name"] for t in payload["tools"]))
            return 0
        if args.cmd == "grammar":
            payload = get_entry(args.kind, args.slug)
            if not payload.get("found"):
                print("entry not found", file=sys.stderr)
                return 1
            grammar = extract_grammar(payload["entry"])
            print(json.dumps(grammar, indent=2) if args.as_json else
                  f"regions: {', '.join(grammar['major_regions']) or 'none'} | focal: {grammar['focal_point']} "
                  f"| confidence: {grammar['confidence']}")
            return 0
        if args.cmd == "registry":
            payload = registry_check(args.url)
            print(json.dumps(payload, indent=2) if args.as_json else
                  f"{payload['url']} -> {payload['status']} available={payload['available']}")
            return 0 if payload.get("available") else 1
    except WatermelonError as exc:
        print(json.dumps(exc.as_dict()) if getattr(args, "as_json", False) else f"watermelon error [{exc.code}]: {exc}",
              file=sys.stderr)
        return 1
    return 2


if __name__ == "__main__":
    sys.exit(main())
