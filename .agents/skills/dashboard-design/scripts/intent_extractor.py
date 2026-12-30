#!/usr/bin/env python3
"""Extract structured UI requirements + a design decision record from a natural-language request.

Usage:
  python3 intent_extractor.py "Build a CRM where salespeople can manage companies and see which accounts need attention"
  python3 intent_extractor.py "AI agent dashboard with runs, tokens and cost" --json

Deterministic, lexicon-based, offline. Output conforms to engine/schemas/intent.schema.json
and feeds composition_engine.py --intent.
"""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalog_loader  # noqa: E402

PATTERNS_PATH = catalog_loader.SKILL_ROOT / "engine" / "patterns.json"

DOMAIN_LEXICON = {
    "crm": ["crm", "sales", "leads", "deals", "accounts", "companies", "contacts", "customers", "pipeline", "opportunities"],
    "analytics": ["analytics", "metrics", "reporting", "reports", "growth", "traffic", "conversion", "retention", "cohort", "attribution", "mrr", "kpi", "insights", "trends"],
    "ai": ["ai", "agent", "agents", "llm", "assistant", "copilot", "chatbot", "prompt", "inference", "tokens"],
    "crypto": ["solana", "wallet", "wallets", "crypto", "token", "tokens", "swap", "defi", "nft", "blockchain", "staking",
               "validator", "airdrop", "dex", "usdc", "usdt", "portfolio", "on-chain", "tokenized", "web3"],
    "financial": ["financial", "finance", "revenue", "expenses", "cash", "transactions", "accounting", "forecast", "budget", "variance"],
    "operations": ["operations", "ops", "incidents", "uptime", "monitoring", "on-call", "infrastructure", "status", "health", "slo"],
    "developer": ["developer", "deployments", "pull requests", "repos", "repositories", "ci", "builds", "releases", "pull request"],
    "admin": ["admin", "administrator", "users", "members", "roles", "permissions", "access", "teams", "seats"],
    "project": ["project", "projects", "tasks", "issues", "sprints", "backlog", "roadmap", "kanban", "board"],
    "support": ["support", "tickets", "helpdesk", "queue", "conversations", "requester", "sla"],
    "marketing": ["marketing", "campaigns", "channels", "ads", "seo", "attribution", "cac", "roas"],
    "ecommerce": ["orders", "products", "checkout", "fulfillment", "store", "catalog"],
    "files": ["files", "documents", "assets", "folders", "storage", "file manager"],
    "notifications": ["notifications", "inbox", "mentions", "alerts center", "unread"],
    "billing": ["billing", "invoices", "subscription", "plans", "payments", "renewal", "pricing"],
    "logs": ["logs", "log viewer", "events", "traces", "debug", "log stream"],
    "audit": ["audit", "compliance", "who did what", "audit trail"],
}

DOMAIN_DEFAULT_ENTITY = {
    "crm": "company", "analytics": "metric", "ai": "agent", "crypto": "wallet", "financial": "transaction", "operations": "service",
    "developer": "deployment", "admin": "member", "project": "task", "support": "ticket", "marketing": "campaign",
    "ecommerce": "order", "files": "file", "notifications": "notification", "billing": "subscription",
    "logs": "event", "audit": "audit_event", "generic": "record",
}

ENTITY_LEXICON = [
    (["companies", "company", "accounts", "account"], "company"),
    (["deals", "deal", "opportunities", "opportunity"], "deal"),
    (["contacts", "contact"], "contact"),
    (["tickets", "ticket"], "ticket"),
    (["invoices", "invoice"], "invoice"),
    (["subscriptions", "subscription"], "subscription"),
    (["users", "user", "members", "member", "people"], "member"),
    (["agents", "agent"], "agent"),
    (["runs", "run", "executions"], "run"),
    (["projects", "project"], "project"),
    (["tasks", "task", "todos"], "task"),
    (["issues", "issue", "bugs"], "issue"),
    (["files", "file", "documents", "document", "assets"], "file"),
    (["orders", "order"], "order"),
    (["products", "product"], "product"),
    (["events", "event", "logs", "log"], "event"),
    (["campaigns", "campaign"], "campaign"),
    (["notifications", "notification", "alerts", "alert"], "notification"),
    (["keys", "api keys", "api key"], "api_key"),
    (["deployments", "deployment", "releases", "release"], "deployment"),
    (["repos", "repositories", "repository"], "repository"),
    (["prompts", "prompt"], "prompt"),
    (["models", "model"], "model"),
    (["sessions", "session"], "session"),
    (["metrics", "metric", "kpis", "kpi"], "metric"),
    (["wallets", "wallet"], "wallet"),
    (["tokens", "token"], "token"),
    (["nfts", "nft"], "nft"),
    (["pools", "pool", "liquidity"], "pool"),
    (["signatures", "signature"], "signature"),
    (["positions", "holdings"], "position"),
]

ACTION_LEXICON = [
    (["manage", "management"], "manage"),
    (["create", "add", "new", "invite", "upload", "import"], "create"),
    (["edit", "update", "change", "rename"], "edit"),
    (["delete", "remove", "archive", "purge"], "delete"),
    (["filter", "segment", "facet"], "filter"),
    (["search", "find", "lookup", "query"], "search"),
    (["view", "see", "browse", "explore", "list", "review", "open"], "view"),
    (["track", "monitor", "watch", "observe", "follow"], "track"),
    (["approve", "review", "triage", "moderate"], "approve"),
    (["assign", "route", "escalate"], "assign"),
    (["export", "download", "report", "share"], "export"),
    (["schedule", "plan", "prioritize"], "schedule"),
    (["reconcile", "forecast", "audit", "verify"], "reconcile"),
    (["collaborate", "comment", "mention"], "collaborate"),
    (["configure", "customize", "set up", "settings"], "configure"),
]

DOMAIN_INFO = {
    "crm": [("pipeline value", "secondary"), ("stage", "secondary"), ("owner", "secondary"), ("last activity", "secondary"), ("probability", "secondary")],
    "analytics": [("change vs previous period", "secondary"), ("trend series", "primary"), ("segment breakdown", "secondary")],
    "ai": [("status", "secondary"), ("model", "secondary"), ("tokens", "secondary"), ("cost", "secondary"), ("latency", "secondary"), ("success rate", "secondary")],
    "financial": [("balance", "primary"), ("cashflow", "primary"), ("variance vs plan", "secondary"), ("period", "secondary")],
    "crypto": [("balance", "primary"), ("portfolio value", "primary"), ("change vs period", "primary"), ("allocation", "secondary"), ("positions", "secondary"), ("activity", "secondary"), ("network", "secondary")],
    "operations": [("status", "primary"), ("severity", "secondary"), ("service", "secondary"), ("last event", "secondary"), ("age", "secondary")],
    "developer": [("build status", "primary"), ("deploy status", "primary"), ("error rate", "secondary"), ("open PRs", "secondary")],
    "admin": [("role", "secondary"), ("status", "secondary"), ("last active", "secondary"), ("mfa", "secondary")],
    "project": [("status", "primary"), ("assignee", "secondary"), ("priority", "secondary"), ("due date", "secondary"), ("progress", "secondary")],
    "support": [("priority", "primary"), ("status", "secondary"), ("requester", "secondary"), ("sla", "secondary"), ("age", "secondary")],
    "marketing": [("channel", "primary"), ("spend", "secondary"), ("conversions", "secondary"), ("cac", "secondary"), ("roas", "secondary")],
    "ecommerce": [("order value", "primary"), ("status", "secondary"), ("customer", "secondary"), ("fulfillment", "secondary")],
    "files": [("name", "primary"), ("owner", "secondary"), ("size", "secondary"), ("modified", "secondary")],
    "notifications": [("type", "secondary"), ("actor", "secondary"), ("unread state", "primary"), ("time", "secondary")],
    "billing": [("plan", "primary"), ("mrr", "secondary"), ("seats used", "secondary"), ("renewal date", "secondary"), ("invoice status", "secondary")],
    "logs": [("level", "primary"), ("service", "secondary"), ("timestamp", "secondary"), ("message", "primary"), ("trace", "secondary")],
    "audit": [("actor", "primary"), ("action", "primary"), ("target", "primary"), ("timestamp", "secondary"), ("ip", "secondary")],
    "generic": [("status", "primary"), ("owner", "secondary"), ("last updated", "secondary")],
}

EXPLICIT_PATTERN_SIGNALS = [
    (["swap screen", "swap interface", "swap box", "token swap", "swap"], "swap-interface"),
    (["trading terminal", "trading dashboard", "order book", "orderbook", "candlestick", "leverage", "perps", "futures"], "trading-terminal"),
    (["transaction monitor", "transaction history", "pending transactions", "confirmations"], "transaction-monitor"),
    (["block explorer", "explorer", "address lookup", "transaction lookup"], "blockchain-explorer"),
    (["token dashboard", "token page", "token detail", "asset page", "token price"], "token-overview"),
    (["wallet dashboard", "wallet overview", "wallet page", "wallet"], "wallet-dashboard"),
    (["crypto portfolio", "portfolio", "holdings", "allocation"], "portfolio-overview"),
    (["kanban", "board view", "drag and drop", "drag-and-drop"], "kanban"),
    (["command palette", "cmd+k", "spotlight"], "command-interface"),
    (["settings", "preferences", "configuration"], "settings"),
    (["audit", "compliance"], "audit-log"),
    (["log viewer", "logs", "log stream", "traces"], "logs"),
    (["search page", "search results", "global search page"], "search"),
    (["file manager", "file browser", "documents", "assets"], "file-manager"),
    (["notification", "inbox", "mentions"], "notification-center"),
    (["invoice", "billing", "subscription", "plans", "payments"], "billing"),
    (["uptime", "incidents", "monitoring", "status page", "slo", "alerts"], "monitoring"),
    (["pipeline stages", "deal stages", "forecast"], "pipeline"),
    (["timeline", "history"], "timeline"),
    (["activity feed", "recent updates", "what changed"], "activity-feed"),
]

DOMAIN_PATTERN_DEFAULTS = {
    "crm": ("entity-list", ["entity-detail", "pipeline"]),
    "analytics": ("analytics-overview", ["kpi-grid"]),
    "ai": ("agent-console", ["kpi-grid"]),
    "crypto": ("portfolio-overview", ["wallet-dashboard", "token-overview", "transaction-monitor"]),
    "financial": ("analytics-overview", ["kpi-grid"]),
    "operations": ("monitoring", ["activity-feed"]),
    "developer": ("analytics-overview", ["entity-list"]),
    "admin": ("user-management", ["audit-log"]),
    "project": ("project-board", ["kanban"]),
    "support": ("entity-list", ["entity-detail"]),
    "marketing": ("analytics-overview", []),
    "ecommerce": ("entity-list", ["entity-detail"]),
    "files": ("file-manager", []),
    "notifications": ("notification-center", []),
    "billing": ("billing", ["settings"]),
    "logs": ("logs", ["monitoring"]),
    "audit": ("audit-log", []),
    "generic": ("entity-list", ["entity-detail"]),
}

DENSITY_BY_DOMAIN = {
    "crm": "compact", "analytics": "compact", "ai": "default", "crypto": "compact", "financial": "compact", "operations": "compact",
    "developer": "compact", "admin": "compact", "project": "compact", "support": "default", "marketing": "default",
    "ecommerce": "compact", "files": "default", "notifications": "default", "billing": "default",
    "logs": "compact", "audit": "compact", "generic": "default",
}

USER_BY_DOMAIN = {
    "crm": "sales representatives and managers", "analytics": "analysts and growth leads",
    "ai": "AI engineers and operators", "crypto": "crypto users, traders and operators", "financial": "finance teams", "operations": "on-call engineers and operators",
    "developer": "software engineers", "admin": "workspace administrators", "project": "project managers and contributors",
    "support": "support agents", "marketing": "marketing managers", "ecommerce": "store operators",
    "files": "team members", "notifications": "all active users", "billing": "billing owners",
    "logs": "engineers debugging production", "audit": "compliance and security staff", "generic": "the product team",
}

VISUAL_LANGUAGE_BY_DOMAIN = {
    "ai": "modern technical (calm dark, one accent, motion communicates state)",
    "developer": "technical precise (dense, monospace accents, minimal chrome)",
    "logs": "technical precise (monospace, high density)",
    "operations": "technical precise (status-first, restrained color)",
    "crypto": "crypto terminal (numeric density, high precision, transaction states, restrained accent)",
    "financial": "serious and dense (exact decimals, restrained color)",
    "analytics": "analytics clean (one accent, charts first)",
    "crm": "enterprise SaaS neutral (dense, scannable)",
}

DOMAIN_LABEL = {
    "crm": "CRM", "analytics": "analytics platform", "ai": "AI product", "crypto": "crypto/web3 product", "financial": "financial reporting tool",
    "operations": "operations/status tool", "developer": "developer platform", "admin": "admin workspace",
    "project": "project management tool", "support": "support desk", "marketing": "marketing analytics workspace",
    "ecommerce": "commerce operations tool", "files": "file workspace", "notifications": "notification center",
    "billing": "billing portal", "logs": "log explorer", "audit": "audit and compliance log", "generic": "application",
}


def _load_patterns():
    return json.loads(PATTERNS_PATH.read_text(encoding="utf-8-sig"))


def _count_matches(text, words):
    return sum(1 for word in words if re.search(r"\b" + re.escape(word) + r"\b", text))


def _first_entity(text):
    best = None
    for words, entity in ENTITY_LEXICON:
        for word in words:
            match = re.search(r"\b" + re.escape(word) + r"\b", text)
            if match and (best is None or match.start() < best[0]):
                best = (match.start(), entity)
    return best[1] if best else None


def extract(request):
    text = request.lower()
    assumptions = []

    domain_scores = {d: _count_matches(text, words) for d, words in DOMAIN_LEXICON.items()}
    primary_domain = max(domain_scores, key=lambda d: domain_scores[d])
    if domain_scores[primary_domain] == 0:
        primary_domain = "generic"
        assumptions.append("No domain signal found; defaulted to a generic entity list. Confirm the product domain.")
    secondary_domains = sorted([d for d, s in domain_scores.items() if s > 0 and d != primary_domain], key=lambda d: -domain_scores[d])[:3]

    entity = _first_entity(text) or DOMAIN_DEFAULT_ENTITY[primary_domain]
    if domain_scores.get(primary_domain, 0) and _first_entity(text) is None:
        assumptions.append(f"No entity noun matched; defaulted to '{entity}' for this {primary_domain} domain.")

    secondary_entities = sorted({e for _, e in ENTITY_LEXICON if any(re.search(r"\b" + re.escape(w) + r"\b", text) for w in _) and e != entity})[:4]

    actions = sorted({verb for words, verb in ACTION_LEXICON if _count_matches(text, words) > 0}) or ["view", "search", "filter"]

    info = DOMAIN_INFO.get(primary_domain, DOMAIN_INFO["generic"])
    important_information = [name for name, tier in info if tier == "primary"] + [name for name, tier in info if tier == "secondary"][:4]

    primary_pattern, secondary_patterns = DOMAIN_PATTERN_DEFAULTS[primary_domain]
    for words, pattern_id in EXPLICIT_PATTERN_SIGNALS:
        if _count_matches(text, words) > 0:
            if pattern_id != primary_pattern:
                secondary_patterns = [primary_pattern] + [p for p in secondary_patterns if p != pattern_id]
                primary_pattern = pattern_id
            break
    patterns = _load_patterns()
    known = {p["id"] for p in patterns.get("patterns", [])}
    if primary_pattern not in known:
        assumptions.append(f"Pattern '{primary_pattern}' not found in patterns.json; defaulted to entity-list.")
        primary_pattern = "entity-list"
    secondary_patterns = [p for p in secondary_patterns if p in known and p != primary_pattern][:3]

    density = DENSITY_BY_DOMAIN.get(primary_domain, "default")
    if "spacious" in text or "consumer" in text:
        density = "comfortable"

    if "beautiful" in text or "modern" in text or "polished" in text:
        assumptions.append("Aesthetics language detected ('beautiful/modern/polished'); mapped to measurable quality: hierarchy, spacing, states, realistic data — not decoration.")

    pattern = next((p for p in patterns.get("patterns", []) if p["id"] == primary_pattern), {})
    budget = pattern.get("budget", {"visual": 18, "motion": 8})
    responsive = pattern.get("responsive", {"768": "single column with priority content", "390": "stacked rows with primary action sticky"})

    user = USER_BY_DOMAIN.get(primary_domain, "the product team")
    primary_action = f"{actions[0].capitalize()} {entity}" if actions else f"Manage {entity}"
    product = f"{DOMAIN_LABEL.get(primary_domain, 'Application')} for {user}"
    workflow = _workflow_for(primary_domain, entity, actions)

    intent = {
        "request": request,
        "domain": primary_domain,
        "secondary_domains": secondary_domains,
        "primary_entity": entity,
        "secondary_entities": secondary_entities,
        "primary_actions": actions,
        "important_information": important_information,
        "primary_pattern": primary_pattern,
        "secondary_patterns": secondary_patterns,
        "density": density,
        "visual_style": VISUAL_LANGUAGE_BY_DOMAIN.get(primary_domain, "enterprise SaaS neutral"),
        "confidence": {
            "domain": "high" if domain_scores.get(primary_domain, 0) >= 2 else ("medium" if domain_scores.get(primary_domain, 0) == 1 else "low"),
            "entity": "high" if _first_entity(text) else "low",
            "pattern": "high" if primary_pattern != "entity-list" or domain_scores.get("crm", 0) else "medium",
        },
        "assumptions": assumptions,
        "decision_record": {
            "product": product,
            "user": user,
            "workflow": workflow,
            "page_type": primary_pattern,
            "density": density,
            "theme": "follow project tokens (verify both dark and light if the project supports both)",
            "visual_language": VISUAL_LANGUAGE_BY_DOMAIN.get(primary_domain, "enterprise SaaS neutral"),
            "primary_action": primary_action,
            "primary_information": important_information[:5],
            "secondary_information": important_information[5:] or ["metadata", "tags", "timestamps"],
            "component_strategy": "project-first: reuse existing components; one foundation library + at most one effect/motion layer; adapt every retrieved component to project tokens",
            "motion_budget": budget.get("motion", 8),
            "visual_intensity_budget": budget.get("visual", 18),
            "responsive_strategy": responsive,
        },
    }
    return intent


def _workflow_for(domain, entity, actions):
    base = {
        "crm": [f"scan the {entity} list for accounts needing attention", "open a record and review context", "log activity or update stage", "follow up or hand off"],
        "analytics": ["choose a period and scope", "read the headline metrics", "inspect the trend and breakdowns", "act on the insight or export it"],
        "ai": ["review run status and usage", "inspect the execution trace", "approve or correct tool actions", "re-run or tune the agent"],
        "crypto": ["check balances and portfolio value", "review allocation and positions", "inspect a transaction or asset", "swap, send or stake"],
        "financial": ["select the period and account scope", "review position and cashflow", "drill into transactions", "reconcile or export"],
        "operations": ["check overall status", "triage alerts by severity", "acknowledge and investigate an incident", "resolve and confirm recovery"],
        "developer": ["check build and deploy status", "review failing pipelines", "inspect the change or log", "re-run or ship"],
        "admin": ["review members and roles", "invite or adjust access", "audit recent admin actions", "update workspace settings"],
        "project": ["scan the board for status", "open a task and update it", "move work between stages", "review progress and blockers"],
        "support": ["triage the queue by priority", "open a ticket and read context", "reply or escalate", "resolve and close"],
        "marketing": ["choose the period and channel", "compare campaign performance", "inspect attribution", "reallocate or export"],
        "ecommerce": ["scan orders needing action", "open order details", "update fulfillment state", "resolve exceptions"],
        "files": ["browse or search for a file", "open a preview", "upload or organize", "share or download"],
        "notifications": ["scan unread items", "open the source context", "act or mark as read", "tune preferences"],
        "billing": ["review plan and usage", "inspect invoices", "update payment method or seats", "download receipts"],
        "logs": ["query by service and level", "scan the stream", "open a line's context", "tail live or export"],
        "audit": ["filter by actor, action or period", "scan the event list", "open event metadata", "export for compliance"],
        "generic": [f"scan the {entity} list", f"open a {entity}", "take the primary action", "confirm the result"],
    }
    return base.get(domain, base["generic"])


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Extract structured UI intent from a natural-language request.")
    parser.add_argument("request", help="The user request, quoted")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    intent = extract(args.request)
    if args.as_json:
        print(json.dumps(intent, indent=2))
    else:
        rec = intent["decision_record"]
        print(f"domain: {intent['domain']} (secondary: {', '.join(intent['secondary_domains']) or 'none'})")
        print(f"entity: {intent['primary_entity']} (secondary: {', '.join(intent['secondary_entities']) or 'none'})")
        print(f"actions: {', '.join(intent['primary_actions'])}")
        print(f"pattern: {intent['primary_pattern']} (secondary: {', '.join(intent['secondary_patterns']) or 'none'})")
        print(f"density: {intent['density']} | budgets: visual {rec['visual_intensity_budget']} / motion {rec['motion_budget']}")
        print(f"primary action: {rec['primary_action']}")
        print(f"information: {', '.join(intent['important_information'])}")
        for assumption in intent["assumptions"]:
            print(f"assumption: {assumption}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
