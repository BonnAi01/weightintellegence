#!/usr/bin/env python3
"""Network guard for dashboard-design scripts.

Every outbound request made by this skill goes through here: HTTPS only, and
only to hosts that belong to the component-library / provider allowlist below.
Nothing else is ever fetched.

Extend the allowlist for a private registry without editing code:

    DASHBOARD_SKILL_ALLOW_HOSTS=registry.example.com,ui.example.dev

Local addresses are blocked unless a caller explicitly opts in
(`allow_local=True`, used by tests only).
"""

import ipaddress
import json
import os
import urllib.error
import urllib.request
from urllib.parse import urlparse

# Registries and documentation endpoints of the libraries and providers this
# skill supports. Verified against official sources on 2026-09-19.
DEFAULT_ALLOWED_HOSTS = (
    # curated libraries
    "ui.shadcn.com",
    "beui.dev",
    "mcp.beui.dev",
    "ui.aceternity.com",
    "reactbits.dev",
    "www.beautifului.dev",
    "www.rareui.com",
    "www.oxygenui.xyz",
    # live providers
    "21st.dev",
    "ui.watermelon.sh",
    "registry.watermelon.sh",
    "mcp.watermelon.sh",
    # registries referenced by catalog refresh
    "registry.npmjs.org",
    "github.com",
    "raw.githubusercontent.com",
)

LOCAL_HOSTS = ("localhost", "127.0.0.1", "::1")
ENV_KEY = "DASHBOARD_SKILL_ALLOW_HOSTS"
USER_AGENT = "dashboard-design-provider/1.0"


class NetworkBlocked(Exception):
    """Raised when a request targets a scheme/host outside the allowlist."""


def allowed_hosts():
    hosts = list(DEFAULT_ALLOWED_HOSTS)
    extra = os.environ.get(ENV_KEY, "")
    for host in extra.split(","):
        host = host.strip().lower()
        if host and host not in hosts:
            hosts.append(host)
    return hosts


def assert_allowed(url, allow_local=False):
    """Return the parsed URL or raise NetworkBlocked. HTTPS + allowlist only."""
    parsed = urlparse(str(url))
    if parsed.scheme != "https":
        raise NetworkBlocked(f"refusing non-HTTPS request: {parsed.scheme or 'no scheme'}")
    host = (parsed.hostname or "").lower()
    if not host:
        raise NetworkBlocked("refusing request without a host")
    if allow_local and host in LOCAL_HOSTS:
        return parsed
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        address = None
    if address is not None:
        raise NetworkBlocked(f"refusing request to a bare IP address: {host}")
    allowed = allowed_hosts()
    if host in allowed or any(host.endswith(f".{entry}") for entry in allowed):
        return parsed
    raise NetworkBlocked(f"host not in allowlist: {host} (extend with {ENV_KEY})")


def request(url, headers=None, timeout=25, allow_local=False):
    """Guarded urlopen. Returns (status, text)."""
    assert_allowed(url, allow_local=allow_local)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", "replace")


def fetch_text(url, headers=None, timeout=25, allow_local=False):
    status, body = request(url, headers=headers, timeout=timeout, allow_local=allow_local)
    if status != 200:
        raise NetworkBlocked(f"HTTP {status} for {url}")
    return body


def fetch_json(url, headers=None, timeout=25, allow_local=False):
    body = fetch_text(url, headers=headers, timeout=timeout, allow_local=allow_local)
    return json.loads(body)


if __name__ == "__main__":
    import sys

    target = sys.argv[1] if len(sys.argv) > 1 else ""
    if not target:
        print("\n".join(allowed_hosts()))
        raise SystemExit(0)
    try:
        assert_allowed(target)
        print(f"allowed: {target}")
    except NetworkBlocked as exc:
        print(f"blocked: {exc}")
        raise SystemExit(1)
