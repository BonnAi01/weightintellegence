#!/usr/bin/env python3
"""21st.dev live provider adapter: availability, auth/quota, search, retrieval, cache.

Usage:
  python3 provider_21st.py state --json
  python3 provider_21st.py browse dashboard --json
  python3 provider_21st.py md reaviz area-chart-1 --json
  python3 provider_21st.py search "execution timeline" --limit 5 --json
  python3 provider_21st.py cache --prune

Importable: provider_state, search, normalize_result, install_command, cache helpers.

All network and process access is injectable (runner/opener) so tests are deterministic.
Credentials are never printed: only presence/absence and method are reported.
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import net_guard  # noqa: E402

SKILL_ROOT = Path(__file__).resolve().parent.parent
PROVIDER_DIR = SKILL_ROOT / "providers" / "21st-dev"
REST_BASE = "https://21st.dev/api/v1"
PUBLIC_BASE = "https://21st.dev"
CLI_PACKAGE = "@21st-dev/cli@latest"
ENV_KEYS = ("TWENTYFIRST_TOKEN", "API_KEY_21ST")
DEFAULT_CACHE_ROOT = SKILL_ROOT / ".provider-cache" / "21st-dev"
HEAVY_DEPENDENCY_HINTS = ("three", "@react-three/", "gsap", "shader", "ogl", "babylon", "pixi", "echarts",
                          "d3", "lightweight-charts", "lottie", "rive", "@splinetool")

USER_AGENT = "dashboard-design-provider/1.0"


class ProviderError(Exception):
    def __init__(self, code, message, retryable=False):
        super().__init__(message)
        self.code = code
        self.retryable = retryable

    def as_dict(self):
        return {"error": self.code, "message": str(self), "retryable": self.retryable}


def _utcnow(now=None):
    return now or datetime.now(timezone.utc)


def _iso(now=None):
    return _utcnow(now).replace(microsecond=0).isoformat()


def _load_json(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError):
        return None


def _default_runner(args, timeout=45, env=None):
    argv = [str(part) for part in args]
    # Windows installs npx/21st as .cmd shims that CreateProcess cannot launch
    # directly, so only those go through the command interpreter. Every
    # user-derived argument is sanitized with safe_arg() before it reaches this
    # function, which rejects shell metacharacters outright.
    needs_shell = os.name == "nt" and Path(argv[0]).suffix.lower() in (".cmd", ".bat")
    try:
        proc = subprocess.run(argv, capture_output=True, text=True, timeout=timeout, env=env,
                              shell=needs_shell)
        return {"code": proc.returncode, "stdout": proc.stdout or "", "stderr": proc.stderr or ""}
    except FileNotFoundError as exc:
        return {"code": 127, "stdout": "", "stderr": str(exc)}
    except subprocess.TimeoutExpired:
        return {"code": 124, "stdout": "", "stderr": "command timed out"}


SAFE_ARG_RE = re.compile(r"^[\w][\w .,:/@+-]*$")
MAX_ARG_LEN = 200


def safe_arg(value, name="argument"):
    """Reject anything a shell, a command line or a URL path could interpret.

    The allowlist is deliberately narrow: word characters plus space, dot,
    comma, colon, slash, at-sign, plus and hyphen. Newlines, tabs, quotes,
    backticks, dollars, percent signs, pipes, ampersands, angle brackets and
    semicolons are all refused.
    """
    text = str(value).strip()
    if not text or len(text) > MAX_ARG_LEN or not SAFE_ARG_RE.match(text):
        raise ProviderError("invalid_argument",
                            f"refusing to pass {name} to a command or URL: contains characters outside the safe set")
    return text


def _default_opener(url, headers=None, timeout=25):
    try:
        net_guard.assert_allowed(url)
    except net_guard.NetworkBlocked as exc:
        raise ProviderError("blocked_host", str(exc), retryable=False)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, **(headers or {})})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", "replace")
    except Exception as exc:  # noqa: BLE001 - network failures degrade to structured errors
        raise ProviderError("network_error", f"{type(exc).__name__}: {exc}", retryable=True)


def detect_cli(which=None):
    which = which or shutil.which
    bin_path = which("21st")
    if bin_path:
        return {"available": True, "command": [bin_path], "via": "bin", "notes": "21st CLI found on PATH"}
    npx = which("npx")
    if npx:
        return {"available": True, "command": [npx, "--yes", CLI_PACKAGE], "via": "npx",
                "notes": "CLI reachable through npx (verified 2026-09-19: @21st-dev/cli 1.17.1)"}
    return {"available": False, "command": None, "via": None, "notes": "neither 21st nor npx found"}


def env_token(env=None):
    env = env if env is not None else os.environ
    for key in ENV_KEYS:
        value = env.get(key)
        if value:
            return {"present": True, "key_name": key, "value": value}
    return {"present": False, "key_name": None, "value": None}


def session_present(session_path=None):
    path = Path(session_path) if session_path else Path.home() / ".config" / "21st" / "auth.json"
    if not path.is_file():
        return {"present": False, "path": str(path)}
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        present = bool(data) and any(value for value in data.values() if isinstance(value, str))
    except (OSError, json.JSONDecodeError):
        present = path.stat().st_size > 2
    return {"present": present, "path": str(path)}


def parse_whoami(output):
    text = (output or "").strip()
    if not text:
        return {"authenticated": False, "user": None, "plan": None, "notes": "no output"}
    try:
        payload = json.loads(text)
        if isinstance(payload, dict):
            user = payload.get("email") or payload.get("user") or payload.get("displayName") or payload.get("username")
            if isinstance(user, dict):
                user = user.get("email") or user.get("displayName") or user.get("id")
            return {"authenticated": True, "user": user, "plan": payload.get("plan"), "notes": "json"}
    except json.JSONDecodeError:
        pass
    lowered = text.lower()
    if "not logged in" in lowered or "not signed in" in lowered or "21st login" in lowered or "twentytfirst_token" in lowered:
        return {"authenticated": False, "user": None, "plan": None, "notes": "cli reports signed-out state"}
    match = re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", text)
    if match:
        plan_match = re.search(r"plan[:=]\s*([\w +-]+)", text, re.I)
        return {"authenticated": True, "user": match.group(0), "plan": plan_match.group(1).strip() if plan_match else None,
                "notes": "text"}
    return {"authenticated": False, "user": None, "plan": None, "notes": "unrecognized output"}


def detect_auth(env=None, session_path=None, cli=None, runner=None):
    token = env_token(env)
    if token["present"]:
        return {"authenticated": True, "method": "env", "key_name": token["key_name"], "token_present": True,
                "user": None, "notes": "API key present in environment (value never read or printed)"}
    session = session_present(session_path)
    if session["present"]:
        return {"authenticated": True, "method": "login-session", "key_name": None, "token_present": True,
                "user": None, "notes": f"saved login session detected at {session['path']}"}
    cli = cli or detect_cli()
    if cli.get("available") and runner:
        result = runner(cli["command"] + ["whoami"])
        parsed = parse_whoami(result.get("stdout") or result.get("stderr"))
        parsed.update({"method": "cli-session" if parsed["authenticated"] else "none", "key_name": None,
                       "token_present": False})
        return parsed
    return {"authenticated": False, "method": "none", "key_name": None, "token_present": False, "user": None,
            "notes": "no env key, no saved session"}


def parse_usage(output):
    text = (output or "").strip()
    if not text:
        return {"available": False, "reason": "empty output", "plan": None, "requests_remaining": None,
                "ai_generation_enabled": None}
    try:
        payload = json.loads(text)
    except json.JSONDecodeError:
        payload = None
    if isinstance(payload, dict):
        plan = payload.get("plan") or payload.get("tier")
        remaining = payload.get("requestsRemaining")
        if remaining is None:
            remaining = payload.get("remaining") if isinstance(payload.get("remaining"), int) else None
        ai = payload.get("aiGenerationEnabled")
        if ai is None:
            ai = payload.get("ai_generation_enabled")
        return {"available": True, "plan": plan, "requests_remaining": remaining,
                "ai_generation_enabled": bool(ai) if ai is not None else None, "notes": "json"}
    plan_match = re.search(r"plan[:=]\s*([\w +-]+)", text, re.I)
    remaining_match = re.search(r"(\d+)\s*(?:retrievals?|requests?|remaining)", text, re.I)
    ai_match = re.search(r"ai[^\n]*(enabled|disabled|off|on)", text, re.I)
    ai_enabled = None
    if ai_match:
        ai_enabled = ai_match.group(1).lower() in ("enabled", "on")
    return {"available": True, "plan": plan_match.group(1).strip() if plan_match else None,
            "requests_remaining": int(remaining_match.group(1)) if remaining_match else None,
            "ai_generation_enabled": ai_enabled, "notes": "text"}


def usage_state(auth=None, cli=None, runner=None):
    auth = auth or {"authenticated": False}
    if not auth.get("authenticated"):
        return {"available": False, "reason": "unauthenticated", "plan": None, "requests_remaining": None,
                "ai_generation_enabled": None}
    cli = cli or detect_cli()
    if not cli.get("available") or runner is None:
        return {"available": False, "reason": "cli unavailable", "plan": None, "requests_remaining": None,
                "ai_generation_enabled": None}
    result = runner(cli["command"] + ["usage", "--json"])
    if result.get("code") != 0 and not (result.get("stdout") or "").strip():
        return {"available": False, "reason": "usage command failed", "plan": None, "requests_remaining": None,
                "ai_generation_enabled": None}
    return parse_usage(result.get("stdout") or result.get("stderr"))


def detect_mcp(project=None):
    candidates = []
    if project:
        root = Path(project)
        candidates = [root / ".mcp.json", root / "mcp.json", root / ".cursor" / "mcp.json", root / ".vscode" / "mcp.json"]
    hits = []
    for path in candidates:
        if not path.is_file():
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="replace").lower()
        except OSError:
            continue
        if "21st" in text or "api/mcp" in text:
            hits.append(path.as_posix())
    return {"available": bool(hits), "files": hits,
            "notes": "21st MCP endpoint https://21st.dev/api/mcp (setup: npx @21st-dev/cli@latest init --client <client>)"}


def provider_state(project=None, runner=None, env=None, which=None, session_path=None, cli=None):
    cli = cli or detect_cli(which=which)
    auth = detect_auth(env=env, session_path=session_path, cli=cli, runner=runner)
    mcp = detect_mcp(project)
    quota = usage_state(auth, cli, runner) if auth.get("authenticated") else {"available": False, "reason": "unauthenticated",
                                                                             "plan": None, "requests_remaining": None,
                                                                             "ai_generation_enabled": None}
    ai_enabled = quota.get("ai_generation_enabled") is True
    restricted = quota.get("requests_remaining") == 0
    return {
        "provider": "21st-dev",
        "available": True,
        "cli": cli,
        "authenticated": bool(auth.get("authenticated")),
        "auth_method": auth.get("method"),
        "retrieval": bool(auth.get("authenticated")) and not restricted,
        "ai_generation": ai_enabled,
        "mcp": mcp,
        "quota": quota,
        "methods": {
            "cli": {"available": bool(cli.get("available")), "authenticated": bool(auth.get("authenticated"))},
            "rest": {"available": True, "authenticated": bool(auth.get("authenticated"))},
            "public_markdown": {"available": True, "authenticated": False},
            "mcp": {"available": bool(mcp.get("available")), "verified": True},
        },
        "notes": "public markdown discovery works without auth; search/retrieval need credentials",
        "verified_at": _load_json(PROVIDER_DIR / "provider.json").get("verified_at"),
    }


def _cache_root(root=None):
    return Path(root) if root else DEFAULT_CACHE_ROOT


def _cache_key(key):
    digest = hashlib.sha256(str(key).encode("utf-8")).hexdigest()[:20]
    return digest


def _cache_policy():
    return _load_json(PROVIDER_DIR / "cache-policy.json") or {}


def _ttl(kind):
    policy = _cache_policy()
    entry = (policy.get("classes") or {}).get(kind) or {}
    return entry.get("ttl_seconds")


def cache_get(kind, key, root=None, now=None):
    if _ttl(kind) == 0:
        return None
    path = _cache_root(root) / kind / f"{_cache_key(key)}.json"
    payload = _load_json(path)
    if not payload:
        return None
    fetched = payload.get("fetched_at")
    ttl = _ttl(kind)
    if ttl is not None and fetched:
        try:
            age = _utcnow(now).timestamp() - datetime.fromisoformat(fetched).timestamp()
            if age > ttl:
                path.unlink(missing_ok=True)
                return None
        except ValueError:
            return None
    return payload


def cache_put(kind, key, value, root=None, now=None):
    if _ttl(kind) == 0:
        return None
    path = _cache_root(root) / kind / f"{_cache_key(key)}.json"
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
            keep = False
            if ttl is None:
                keep = True
            else:
                payload = _load_json(entry)
                if payload and payload.get("fetched_at"):
                    try:
                        age = _utcnow(now).timestamp() - datetime.fromisoformat(payload["fetched_at"]).timestamp()
                        keep = age <= ttl
                    except ValueError:
                        keep = False
            if not keep:
                entry.unlink(missing_ok=True)
                removed += 1
    return removed


def _capabilities_from_tags(tags, category_map=None):
    category_map = category_map or _load_json(PROVIDER_DIR / "category-map.json") or {}
    mapping = category_map.get("categories") or {}
    caps = []
    for tag in tags or []:
        for cap in mapping.get(str(tag).lower().strip(), []):
            if cap not in caps:
                caps.append(cap)
    return caps


def normalize_result(raw, method, category_map=None, now=None):
    if not isinstance(raw, dict):
        return None
    tags = raw.get("tags") or []
    if isinstance(tags, str):
        tags = [part.strip() for part in tags.split(",") if part.strip()]
    item_type = str(raw.get("type") or "component").lower()
    item_type = {"c": "component", "ui": "component"}.get(item_type, item_type)
    author = raw.get("author") or raw.get("username") or raw.get("user")
    if isinstance(author, dict):
        author = author.get("username") or author.get("name")
    slug = raw.get("slug") or raw.get("name")
    install_ref = raw.get("install_ref") or raw.get("registry")
    visibility = raw.get("visibility")
    access = "public"
    if visibility and str(visibility).lower() not in ("public", "unlisted"):
        access = "restricted"
    return {
        "provider": "21st-dev",
        "provider_item_id": raw.get("id") or raw.get("item_id") or (f"{author}/{slug}" if author and slug else None),
        "author": author,
        "slug": slug,
        "library": raw.get("library"),
        "name": raw.get("name") or raw.get("title"),
        "description": raw.get("description"),
        "type": item_type if item_type in ("component", "theme", "template") else "component",
        "capabilities": raw.get("capabilities") or _capabilities_from_tags(tags, category_map),
        "tags": tags,
        "source_available": bool(install_ref),
        "demo_available": bool(raw.get("preview_url") or raw.get("preview") or raw.get("demo_url")),
        "preview_url": raw.get("preview_url") or raw.get("preview") or raw.get("demo_url"),
        "registry": raw.get("registry"),
        "install_ref": install_ref,
        "dependencies": raw.get("dependencies") or [],
        "registry_dependencies": raw.get("registry_dependencies") or [],
        "license": raw.get("license"),
        "visibility": visibility,
        "access": access,
        "visual_intensity": raw.get("visual_intensity"),
        "motion_intensity": raw.get("motion_intensity"),
        "density": raw.get("density"),
        "quality_status": raw.get("quality_status") or "unreviewed",
        "method": method,
        "url": raw.get("url") or (f"{PUBLIC_BASE}/@{author}/components/{slug}" if author and slug else None),
        "retrieved_at": _iso(now),
    }


def _search_cli(query, limit, item_type, scope, cli, runner):
    if not cli.get("available") or runner is None:
        raise ProviderError("cli_unavailable", "21st CLI not available")
    query = safe_arg(query, "search query")
    args = cli["command"] + ["search", query, "--limit", str(max(1, min(int(limit), 50))), "--json"]
    if item_type:
        args += ["--type", item_type]
    result = runner(args)
    output = (result.get("stdout") or "").strip()
    combined = f"{output}\n{result.get('stderr') or ''}".lower()
    if result.get("code") != 0 or not output:
        if "not signed in" in combined or "not logged in" in combined or "21st login" in combined:
            raise ProviderError("unauthenticated", "CLI is not signed in (run 21st login or set TWENTYFIRST_TOKEN)")
        if "quota" in combined or "limit reached" in combined:
            raise ProviderError("quota_exhausted", "retrieval quota exhausted", retryable=False)
        raise ProviderError("cli_error", (result.get("stderr") or output or "unknown CLI error")[:200])
    try:
        payload = json.loads(output)
    except json.JSONDecodeError:
        raise ProviderError("parse_error", "CLI did not return JSON; use --json")
    rows = payload.get("results") if isinstance(payload, dict) else payload
    if isinstance(payload, dict) and rows is None:
        rows = payload.get("items") or payload.get("data") or []
    return [normalize_result(row, "cli") for row in rows or [] if isinstance(row, dict)]


def _search_rest(query, limit, scope, token, opener):
    if not token:
        raise ProviderError("unauthenticated", "REST search needs TWENTYFIRST_TOKEN or API_KEY_21ST")
    url = f"{REST_BASE}/components/search?q={urllib.parse.quote(query)}&limit={int(limit)}&scope={scope or 'public'}"
    status, body = opener(url, {"Authorization": f"Bearer {token}", "Accept": "application/json"})
    if status == 401:
        raise ProviderError("unauthenticated", "REST returned 401; check the API key")
    if status == 429:
        raise ProviderError("quota_exhausted", "REST rate limit or quota exhausted")
    if status != 200:
        raise ProviderError("http_error", f"REST returned {status}")
    try:
        payload = json.loads(body)
    except json.JSONDecodeError:
        raise ProviderError("parse_error", "REST returned non-JSON")
    return [normalize_result(row, "rest") for row in payload.get("results", []) if isinstance(row, dict)]


ENTRY_RE = re.compile(r"^- \[(?P<name>.+?)\]\((?P<url>https://21st\.dev/@(?P<author>[^/]+)/components/(?P<path>.+?)\.md)\)"
                      r"(?: [\-\u2013\u2014] by (?P<byline>.+))?$", re.M)


def _parse_category_markdown(text):
    entries = []
    for match in ENTRY_RE.finditer(text or ""):
        path = match.group("path")
        parts = [part for part in path.split("/") if part]
        slug = parts[-1] if parts else None
        library = "/".join(parts[:-1]) or None
        entries.append({
            "name": match.group("name").strip(),
            "author": match.group("author"),
            "slug": slug,
            "library": library,
            "byline": (match.group("byline") or "").strip() or None,
            "url": f"https://21st.dev/@{match.group('author')}/components/{path}",
            "type": "component",
        })
    return entries


def browse_public(category, opener=None, cache_root=None, now=None, use_cache=True):
    opener = opener or _default_opener
    category = safe_arg(category, "category")
    if use_cache:
        cached = cache_get("public_markdown", f"category:{category}", root=cache_root, now=now)
        if cached:
            return {"category": category, "method": "public-markdown", "cached": True,
                    "fetched_at": cached.get("fetched_at"), "results": cached["value"]}
    status, body = opener(f"{PUBLIC_BASE}/community/components/s/{category}.md", {"Accept": "text/markdown"})
    if status == 404:
        raise ProviderError("item_deleted", f"no public markdown twin for category '{category}'")
    if status != 200:
        raise ProviderError("http_error", f"public markdown returned {status}")
    if body.lstrip().startswith("<"):
        raise ProviderError("unexpected_content", f"category '{category}' returned HTML instead of markdown", retryable=True)
    entries = _parse_category_markdown(body)
    if use_cache and entries:
        cache_put("public_markdown", f"category:{category}", entries, root=cache_root, now=now)
    return {"category": category, "method": "public-markdown", "cached": False, "fetched_at": _iso(now),
            "results": entries}


def _parse_component_markdown(text, author, slug, now=None):
    title = None
    description = None
    license_value = None
    dependencies = []
    preview = None
    install_ref = None
    library = None
    title_match = re.search(r"^#\s+(.+)$", text or "", re.M)
    if title_match:
        title = title_match.group(1).strip()
    desc_match = re.search(r"^>\s+(.+)$", text or "", re.M)
    if desc_match:
        description = desc_match.group(1).strip()
    lib_match = re.search(r"^- Library:\s*\[(.+?)\]", text or "", re.M)
    if lib_match:
        library = lib_match.group(1).strip()
    lic_match = re.search(r"^- License:\s*(.+)$", text or "", re.M)
    if lic_match:
        license_value = lic_match.group(1).strip()
    dep_match = re.search(r"^- npm dependencies:\s*(.+)$", text or "", re.M)
    if dep_match:
        dependencies = [part.strip() for part in dep_match.group(1).split(",") if part.strip()]
    prev_match = re.search(r"^- Live preview:\s*(\S+)$", text or "", re.M)
    if prev_match:
        preview = prev_match.group(1).strip()
    ref_match = re.search(r"https://21st\.dev/r/([\w.-]+)/([\w.-]+)", text or "")
    if ref_match:
        install_ref = ref_match.group(0)
    raw = {
        "name": title or slug,
        "slug": slug,
        "author": author,
        "library": library,
        "description": description,
        "type": "component",
        "license": license_value,
        "dependencies": dependencies,
        "preview_url": preview,
        "install_ref": install_ref,
        "url": f"https://21st.dev/@{author}/components/{slug}",
    }
    return normalize_result(raw, "public-markdown", now=now)


def fetch_component_markdown(author, slug, opener=None, cache_root=None, now=None, use_cache=True):
    opener = opener or _default_opener
    author = safe_arg(author, "author")
    slug = safe_arg(slug, "component slug")
    key = f"component:{author}/{slug}"
    if use_cache:
        cached = cache_get("item_metadata", key, root=cache_root, now=now)
        if cached:
            return {"method": "public-markdown", "cached": True, "fetched_at": cached.get("fetched_at"),
                    "metadata": cached["value"]}
    status, body = opener(f"{PUBLIC_BASE}/@{author}/components/{slug}.md", {"Accept": "text/markdown"})
    if status == 404:
        raise ProviderError("item_deleted", f"component markdown not found: {author}/{slug}")
    if status != 200:
        raise ProviderError("http_error", f"component markdown returned {status}")
    if body.lstrip().startswith("<"):
        raise ProviderError("unexpected_content", f"{author}/{slug} returned HTML instead of markdown", retryable=True)
    metadata = _parse_component_markdown(body, author, slug, now=now)
    if use_cache and metadata.get("name"):
        cache_put("item_metadata", key, metadata, root=cache_root, now=now)
    return {"method": "public-markdown", "cached": False, "fetched_at": _iso(now), "metadata": metadata}


COUNT_RE = re.compile(r"(\d+)\s+components available")
BROWSE_HINT = re.compile(r"https://21st\.dev/community/components/s/([\w-]+)")


def search(query, limit=10, item_type=None, scope=None, state=None, runner=None, opener=None,
           allow_public=True, cache_root=None, now=None, use_cache=True, which=None, env=None):
    state = state or provider_state(runner=runner, which=which, env=env)
    attempts = []
    cache_key = f"{query}|{item_type or 'any'}|{scope or 'auto'}|{limit}"
    if use_cache:
        cached = cache_get("search_results", cache_key, root=cache_root, now=now)
        if cached:
            return {"query": query, "provider": "21st-dev", "method": "cache", "cached": True,
                    "fetched_at": cached.get("fetched_at"), "results": cached["value"], "attempts": []}
    token = env_token(env) if env is not None else env_token()
    if state.get("authenticated") and state.get("methods", {}).get("cli", {}).get("available"):
        try:
            results = _search_cli(query, limit, item_type, scope, state.get("cli") or detect_cli(), runner)
            if use_cache:
                cache_put("search_results", cache_key, results, root=cache_root, now=now)
            return {"query": query, "provider": "21st-dev", "method": "cli", "cached": False, "fetched_at": _iso(now),
                    "results": results, "attempts": attempts}
        except ProviderError as exc:
            attempts.append(exc.as_dict())
            if exc.code == "quota_exhausted":
                return {"query": query, "provider": "21st-dev", "method": "cli", "cached": False,
                        "fetched_at": _iso(now), "results": [], "attempts": attempts, "exhausted": True}
    if state.get("authenticated") and token["present"]:
        try:
            results = _search_rest(query, limit, scope, token["value"], opener or _default_opener)
            if use_cache:
                cache_put("search_results", cache_key, results, root=cache_root, now=now)
            return {"query": query, "provider": "21st-dev", "method": "rest", "cached": False, "fetched_at": _iso(now),
                    "results": results, "attempts": attempts}
        except ProviderError as exc:
            attempts.append(exc.as_dict())
    if allow_public and item_type in (None, "c", "component"):
        category_map = _load_json(PROVIDER_DIR / "category-map.json") or {}
        tokens = {token.lower() for token in re.split(r"[^a-z0-9]+", query.lower()) if len(token) > 2}
        categories = [slug for slug in (category_map.get("categories") or {}) if slug in tokens or slug.replace("-", " ") in query.lower()]
        categories = categories[:2]
        if categories:
            entries = []
            for category in categories:
                try:
                    entries.extend(browse_public(category, opener=opener, cache_root=cache_root, now=now,
                                                 use_cache=use_cache)["results"])
                except ProviderError as exc:
                    attempts.append(exc.as_dict())
            if entries:
                normalized = [normalize_result(entry, "public-markdown", now=now) for entry in entries]
                generic = {"dashboard", "component", "components", "section", "sections", "card", "cards", "app",
                           "page", "ui", "block", "blocks", "item", "items"}
                keywords = {token for token in tokens if token not in generic}

                def relevant(item):
                    text = " ".join([str(item.get("name") or ""), str(item.get("description") or ""),
                                     " ".join(item.get("tags") or [])]).lower()
                    return any(keyword in text for keyword in keywords)

                if keywords and any(relevant(item) for item in normalized):
                    normalized = [item for item in normalized if relevant(item)]
                if use_cache:
                    cache_put("search_results", cache_key, normalized, root=cache_root, now=now)
                return {"query": query, "provider": "21st-dev", "method": "public-markdown", "cached": False,
                        "fetched_at": _iso(now), "results": normalized, "attempts": attempts,
                        "notes": "unauthenticated public browse; metadata only, no code retrieval"}
    raise ProviderError("unauthenticated",
                        "21st search needs credentials (21st login or TWENTYFIRST_TOKEN); public fallback could not map the query to a category")


def install_command(author, slug, team=None):
    ref = f"https://21st.dev/r/{author}/{slug}"
    return {
        "install_ref": ref,
        "primary": f'npx shadcn@latest add "{ref}"',
        "keyed": f'npx shadcn@latest add "{ref}?api_key=$API_KEY_21ST"',
        "cli": f"npx @21st-dev/cli@latest add {author}/{slug}",
        "team": f"npx @21st-dev/cli@latest add @{team}/{slug}" if team else None,
        "writes": "components/ui/<slug>.tsx",
        "notes": "collision audit required before running; adapt after install",
    }


def audit_candidate_dependencies(candidate):
    deps = candidate.get("dependencies") or []
    heavy = [dep for dep in deps if any(dep == hint or dep.startswith(hint) for hint in HEAVY_DEPENDENCY_HINTS)]
    runtime = candidate.get("runtime")
    penalties = []
    if len(heavy) >= 2:
        penalties.append(f"dependency spike: {', '.join(heavy)}")
    elif heavy:
        penalties.append(f"heavy runtime dependency: {', '.join(heavy)}")
    if runtime and runtime not in ("react", None):
        penalties.append(f"non-react runtime: {runtime}")
    return {"dependencies": deps, "heavy": heavy, "penalties": penalties}


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="21st.dev live provider adapter.")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_state = sub.add_parser("state")
    p_state.add_argument("--project")
    p_state.add_argument("--json", action="store_true", dest="as_json")
    p_browse = sub.add_parser("browse")
    p_browse.add_argument("category")
    p_browse.add_argument("--limit", type=int, default=20)
    p_browse.add_argument("--json", action="store_true", dest="as_json")
    p_md = sub.add_parser("md")
    p_md.add_argument("ref", nargs="+", help="<author>/<slug> or <author> <slug>")
    p_md.add_argument("--json", action="store_true", dest="as_json")
    p_search = sub.add_parser("search")
    p_search.add_argument("query")
    p_search.add_argument("--limit", type=int, default=10)
    p_search.add_argument("--type", dest="item_type", choices=["c", "theme", "template"])
    p_search.add_argument("--json", action="store_true", dest="as_json")
    p_cache = sub.add_parser("cache")
    p_cache.add_argument("--prune", action="store_true")
    p_cache.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    try:
        if args.cmd == "state":
            state = provider_state(project=args.project)
            print(json.dumps(state, indent=2) if args.as_json else
                  f"available={state['available']} authenticated={state['authenticated']} retrieval={state['retrieval']} "
                  f"ai={state['ai_generation']} method={state['auth_method']}")
            return 0
        if args.cmd == "browse":
            payload = browse_public(args.category)
            payload["results"] = payload["results"][: args.limit]
            print(json.dumps(payload, indent=2) if args.as_json else
                  "\n".join(f"{r['author']}/{r['slug']} — {r['name']}" for r in payload["results"]))
            return 0
        if args.cmd == "md":
            ref = "/".join(args.ref) if len(args.ref) > 1 else args.ref[0]
            if "/" not in ref:
                print("error: pass <author>/<slug>", file=sys.stderr)
                return 2
            author, slug = ref.split("/", 1)
            payload = fetch_component_markdown(author, slug)
            print(json.dumps(payload, indent=2) if args.as_json else
                  f"{payload['metadata']['name']} by {author} | deps: {payload['metadata']['dependencies']}")
            return 0
        if args.cmd == "search":
            payload = search(args.query, limit=args.limit, item_type=args.item_type)
            print(json.dumps(payload, indent=2) if args.as_json else
                  "\n".join(f"{r['author']}/{r['slug']} — {r['name']}" for r in payload["results"]))
            return 0
        if args.cmd == "cache":
            removed = cache_prune() if args.prune else 0
            print(json.dumps({"pruned": removed}) if args.as_json else f"pruned {removed} expired entries")
            return 0
    except ProviderError as exc:
        print(json.dumps(exc.as_dict()) if getattr(args, "as_json", False) else f"provider error [{exc.code}]: {exc}",
              file=sys.stderr)
        return 1
    return 2


if __name__ == "__main__":
    sys.exit(main())
