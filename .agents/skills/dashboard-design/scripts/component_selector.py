#!/usr/bin/env python3
"""Resolve a UI requirement to components: project-first, then installed, then registry.

Usage:
  python3 component_selector.py "compact CRM data table" --project . 
  python3 component_selector.py "command palette" --project . --context dense-enterprise --json
  python3 component_selector.py --require "data-table,sortable,filterable" --project .

Importable: select(requirement=None, capabilities=None, project=None, inventory=None, ...) -> dict
"""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalog_loader  # noqa: E402

PROJECT_NAME_HINTS = {
    "action": ["button", "cta", "action"],
    "data-table": ["datatable", "table", "grid"],
    "virtualized-table": ["virtualtable", "virtualizedtable"],
    "sortable": ["datatable", "table", "grid"],
    "filterable": ["datatable", "table", "grid", "filterbar", "filters"],
    "selectable": ["datatable", "table", "grid"],
    "bulk-actions": ["datatable", "table", "bulkbar", "selectionbar"],
    "pagination": ["datatable", "table", "pagination"],
    "sticky-header": ["datatable", "table"],
    "inline-edit": ["datatable", "table", "editablecell"],
    "command-menu": ["command", "commandpalette", "commandmenu", "omnibox"],
    "global-search": ["command", "search", "globalsearch"],
    "keyboard-first": ["command", "hotkeys", "shortcuts"],
    "dialog": ["dialog", "modal", "alertdialog"],
    "drawer": ["drawer", "sheet", "sidesheet"],
    "sheet": ["sheet", "drawer"],
    "toast": ["sonner", "toaster", "toast", "notifications"],
    "notification": ["sonner", "toaster", "toast", "notification", "bell"],
    "sidebar": ["sidebar", "nav", "navigation", "shell"],
    "navigation": ["nav", "navigation", "sidebar", "breadcrumb"],
    "breadcrumb": ["breadcrumb"],
    "tabs": ["tabs", "tabstrip"],
    "segmented-control": ["segment", "segmented", "toggle-group", "toggle-group"],
    "select": ["select", "combobox", "picker"],
    "combobox": ["combobox", "select", "autocomplete"],
    "input": ["input", "field", "textfield", "search"],
    "textarea": ["textarea", "textfield"],
    "form": ["form", "field"],
    "form-validation": ["form", "field"],
    "checkbox": ["checkbox"],
    "switch": ["switch", "toggle"],
    "radio": ["radio"],
    "slider": ["slider", "range"],
    "calendar": ["calendar", "datepicker", "daterange"],
    "date-picker": ["datepicker", "calendar"],
    "date-range": ["daterange", "datepicker", "calendar"],
    "badge": ["badge", "tag", "pill", "chip"],
    "status": ["badge", "status", "indicator", "pill", "chip"],
    "avatar": ["avatar", "user", "profile"],
    "skeleton": ["skeleton", "shimmer", "loading"],
    "loading": ["skeleton", "spinner", "loading", "shimmer"],
    "spinner": ["spinner", "loader", "loading"],
    "progress": ["progress", "meter", "bar"],
    "empty-state": ["empty", "emptystate", "blank"],
    "pagination": ["pagination", "pager"],
    "chart": ["chart", "graph", "revenuechart", "sparkline", "trend"],
    "line-chart": ["chart", "linechart", "trend", "sparkline", "area"],
    "bar-chart": ["chart", "barchart", "breakdown"],
    "area-chart": ["chart", "areachart", "trend"],
    "kpi": ["kpi", "metriccard", "statcard", "stat", "metric"],
    "metric-card": ["metriccard", "statcard", "kpi", "metric"],
    "metric-delta": ["delta", "trend", "metriccard", "stat"],
    "timeline": ["timeline", "activityfeed", "activityitem", "feed", "history"],
    "activity-feed": ["activityfeed", "activity", "feed", "timeline"],
    "activity": ["activity", "feed", "timeline"],
    "contribution-history": ["githubactivity", "contribution", "heatmap", "activity"],
    "animated-number": ["animatedcounter", "counter", "odometer", "numberticker"],
    "number-animation": ["animatednumber", "numberticker", "counter", "odometer"],
    "metric": ["metriccard", "statcard", "kpi", "metric"],
    "unread-indicator": ["notification", "bell", "inbox", "badge"],
    "task-list": ["tasklist", "todo", "checklist", "tasks"],
    "tasks": ["tasklist", "todo", "tasks"],
    "checklist": ["checklist", "todo", "tasklist"],
    "stepper": ["stepper", "steps", "stepindicator", "wizard"],
    "workflow": ["workflow", "stepper", "pipeline", "tasklist"],
    "sequence": ["stepper", "steps", "sequence", "stepplayer"],
    "process-status": ["stepper", "steps", "process", "stepplayer"],
    "destructive-action": ["delete", "trash", "remove", "destructive"],
    "confirmation": ["confirm", "delete", "alertdialog", "confirmation"],
    "ai-loading": ["gridreveal", "generation", "loader", "thinking"],
    "progressive-reveal": ["gridreveal", "reveal", "generation"],
    "image-generation": ["imagegen", "generation", "gridreveal", "imagen"],
    "assistant": ["orb", "assistant", "agent", "ai"],
    "voice": ["voice", "orb", "audio", "mic", "waveform"],
    "ambient-animation": ["orb", "ambient", "glow", "shader"],
    "visual-focus": ["orb", "spotlight", "hero"],
    "decorative-motion": ["gravity", "letters", "confetti", "particles"],
    "reaction": ["emoji", "reaction", "like"],
    "folder": ["folder", "directory", "collection"],
    "file-management": ["folder", "filemanager", "files", "assets"],
    "tooltip": ["tooltip"],
    "popover": ["popover", "floating"],
    "dropdown-menu": ["dropdown", "dropdownmenu", "menu"],
    "context-menu": ["contextmenu", "menu"],
    "scroll-area": ["scrollarea", "scroller", "viewport"],
    "file-upload": ["upload", "dropzone", "fileupload", "attachment"],
    "code-block": ["codeblock", "code", "syntax"],
    "diff": ["diff", "filechange"],
    "chat": ["chat", "conversation", "message", "thread"],
    "message": ["message", "bubble", "chat"],
    "streaming": ["stream", "streaming", "live"],
    "prompt-input": ["prompt", "composer", "chatinput"],
    "agent-activity": ["agent", "activity", "trace", "run", "step"],
    "tool-call": ["tool", "functioncall", "toolcall"],
    "approval": ["approval", "approve", "confirm", "permission"],
    "kanban": ["kanban", "board", "pipeline"],
    "theme-toggle": ["themetoggle", "theme", "darkmode"],
    "wallet-card": ["walletcard", "wallet"],
    "wallet-connect": ["walletconnect", "connectwallet", "connectbutton", "authcard"],
    "wallet-switcher": ["walletswitcher", "walletpicker", "accountswitcher", "walletsheet"],
    "address-display": ["addressdisplay", "truncatedaddress", "address"],
    "blockchain-identity": ["identitycard", "identity", "web3profile"],
    "token-card": ["tokencard", "tokenrow", "assetcard", "tokenicon"],
    "token-input": ["tokeninput", "amountinput"],
    "token-pair": ["tokenpair"],
    "token-command": ["tokencommand", "tokensearch", "tokenselector", "tokenpicker"],
    "balance-display": ["balancecard", "balancedisplay", "balance"],
    "crypto-price": ["tokenprice", "assetprice", "pricecell"],
    "swap": ["swapbox", "swapform", "swap"],
    "trade-action": ["tradebutton", "buybutton", "sellbutton", "tradebuttons"],
    "order-book": ["orderbook", "depthchart", "marketdepth"],
    "order-form": ["orderform", "limitorder"],
    "slippage": ["slippage"],
    "priority-fee": ["priorityfee", "feeselector"],
    "leverage": ["leverageslider", "leverage", "margin"],
    "route-summary": ["routesummary", "swaproute"],
    "price-chart": ["pricechart", "candlestick", "marketchart"],
    "price-ticker": ["priceticker", "ticker", "tvlwidget"],
    "portfolio": ["portfolio", "holdings", "positions"],
    "allocation": ["allocation", "allocationchart"],
    "pool-position": ["poolcard", "pooltable", "pool", "positioncard", "positiontable"],
    "gauge": ["gauge"],
    "transaction-status": ["transactionstatus", "txstatus", "signaturestatus"],
    "transaction-history": ["transactiontable", "txntable", "transactionhistory", "transactions"],
    "transaction-toast": ["transactiontoast", "txtoast"],
    "signature-status": ["signaturedisplay", "signature"],
    "blockchain-activity": ["activityfeed", "txnfeed", "walletactivity"],
    "qr-code": ["qrcode", "qr"],
    "nft-card": ["nftcard", "nft"],
    "event-card": ["eventcard"],
    "prediction": ["predictioncard", "outcomemarket"],
    "checkout": ["checkoutcard", "checkout"],
    "subscription": ["subscriptioncard", "subscription"],
    "trend": ["trendbadge", "deltabadge"],
    "progress-ring": ["progressring", "radialprogress"],
    "digit-transition": ["digitswap", "odometer"],
    "error-state": ["errorstate", "errorcard"],
}

INSTALL_HINTS = {
    "shadcn": lambda inv: "shadcn" in inv.get("ui_system", []),
    "beui": lambda inv: "motion" in inv.get("animation", []),
    "aceternity": lambda inv: "motion" in inv.get("animation", []),
    "react-bits": lambda inv: bool({"motion", "gsap"} & set(inv.get("animation", []))),
    "beautiful-ui": lambda inv: "shadcn" in inv.get("ui_system", []),
    "rare-ui": lambda inv: any("rare" in str(r).lower() for r in inv.get("registries", [])),
    "oxygen-ui": lambda inv: any("oxygen" in str(r).lower() for r in inv.get("registries", [])),
}
ROLE_BONUS = {
    "dense-enterprise": {"application-foundation": 1.5, "motion-primitives": 0.5, "visual-enhancement": -4.0,
                         "motion-expression": -4.0, "design-taste-guidance": -0.5,
                         "specialized-interaction-and-motion": -0.5, "web3-solana-product-layer": 0.5},
    "default-saas": {"application-foundation": 1.0, "motion-primitives": 1.0, "visual-enhancement": 0.0,
                     "motion-expression": -0.5, "design-taste-guidance": 0.0,
                     "specialized-interaction-and-motion": 0.5, "web3-solana-product-layer": 0.5},
    "ai-product": {"application-foundation": 0.5, "motion-primitives": 2.0, "visual-enhancement": 0.0,
                   "motion-expression": -1.0, "design-taste-guidance": 1.0,
                   "specialized-interaction-and-motion": 1.5, "web3-solana-product-layer": 0.5},
    "onboarding-marketing": {"application-foundation": 0.5, "motion-primitives": 0.5, "visual-enhancement": 2.0,
                             "motion-expression": 2.0, "design-taste-guidance": 0.5,
                             "specialized-interaction-and-motion": 1.0, "web3-solana-product-layer": 0.5},
}
BASELINE_STATES = ["loading", "empty", "error"]
WEB3_FAMILY = {"web3", "solana", "crypto", "cryptocurrency", "blockchain", "nft", "defi", "wallet",
               "trading", "token", "fintech", "dex", "amm"}
FINANCIAL_FAMILY = WEB3_FAMILY | {"financial", "markets", "investing", "banking", "payments", "brokerage", "treasury"}
DOMAIN_GATE_PENALTY = 12.0


def _domain_tokens(value):
    if not value:
        return set()
    return {part for part in re.split(r"[^a-z0-9]+", str(value).lower()) if part}


def detect_product_domains(text=None, inventory=None, explicit=None):
    """Infer the product's domain(s) from the request, the inventory and an explicit hint.
    Used by the domain gate: domain-specific libraries only lead when the product matches."""
    capmap = catalog_loader.load_capability_map()
    lexicon = capmap.get("domain_lexicon", {}).get("domains", {})
    domains = set(_domain_tokens(explicit))
    haystack = f" {str(text or '').lower()} "
    for name, spec in lexicon.items():
        strong, weak = (spec.get("strong", []), spec.get("weak", [])) if isinstance(spec, dict) else (spec, [])
        def hits(phrases):
            return [p for p in phrases if re.search(r"(?<![\w-])" + re.escape(p) + r"(?![\w-])", haystack)]
        if hits(strong) or len(hits(weak)) >= 2:
            domains.add(name)
    for value in (inventory or {}).get("domains", []) or []:
        domains |= _domain_tokens(value)
    return domains


def _domain_adjustment(item, product_domains):
    """Tier-aware domain gate. Returns (bonus, penalty, reasons)."""
    tags = item.get("tags", []) or []
    tier = next((t for t in tags if t.startswith("tier:")), None)
    library = item.get("_library", {})
    lib_domain = _domain_tokens(library.get("domain"))
    lib_is_domain = bool(lib_domain & WEB3_FAMILY)
    web3_item = tier in ("tier:web3", "tier:trading") or (tier is None and lib_is_domain)
    if web3_item:
        if product_domains & WEB3_FAMILY:
            return 2.5, 0.0, ["domain match: web3/Solana product"]
        return 0.0, DOMAIN_GATE_PENALTY, ["domain gate: web3/Solana-specific component outside a web3 product"]
    if tier == "tier:financial":
        if product_domains & FINANCIAL_FAMILY:
            return 1.0, 0.0, ["domain match: financial/markets product"]
        if product_domains:
            return 0.0, 6.0, [f"domain gate: financial-domain component in a {'/'.join(sorted(product_domains))} product"]
        return 0.0, 2.0, ["domain unconfirmed: financial-domain component needs a payments/markets context"]
    return 0.0, 0.0, []


def _context_budget(context):
    capmap = catalog_loader.load_capability_map()
    ctx = capmap.get("intensity_contexts", {}).get(context, {})
    return ctx.get("max_visual_intensity", 3), ctx.get("max_motion_intensity", 3)


def _project_matches(caps, project_components):
    """Match required capabilities against project components using name hints AND
    capabilities inferred from package imports (e.g. @tanstack/react-table -> data-table)."""
    matches = {}
    for comp in project_components:
        name = comp["name"].lower()
        inferred = set(comp.get("inferred_capabilities", []))
        hit_caps = [cap for cap in caps if cap in inferred or any(h in name for h in PROJECT_NAME_HINTS.get(cap, []))]
        if hit_caps:
            matches[comp["name"]] = hit_caps
    return matches


def _load_inventory(args):
    if args.inventory:
        return json.loads(Path(args.inventory).read_text(encoding="utf-8"))
    if args.project:
        import project_analyzer
        return project_analyzer.analyze(Path(args.project))
    return None


def _provider_primitives():
    return set(catalog_loader.load_capability_map().get("provider_primitives") or [])


def _provider_install(candidate):
    if candidate.get("install"):
        return candidate["install"]
    author, slug = candidate.get("author"), candidate.get("slug")
    if author and slug:
        return f'npx shadcn@latest add "https://21st.dev/r/{author}/{slug}"'
    return candidate.get("install_ref")


def select(requirement=None, capabilities=None, project=None, inventory=None, library=None, top=10,
           context="default-saas", require_all=False, explain=False, domain=None, provider_candidates=None):
    inventory = inventory or {}
    provider_candidates = [candidate for candidate in (provider_candidates or [])
                           if candidate.get("type", "component") == "component"]
    caps = list(capabilities or [])
    matched_phrases = []
    if requirement:
        expanded, matched_phrases = catalog_loader.expand_requirement(requirement)
        caps = list(dict.fromkeys(expanded + caps))
        requirements_text = requirement
    else:
        requirements_text = " ".join(caps)

    product_domains = detect_product_domains(text=requirement or requirements_text, inventory=inventory, explicit=domain)
    visual_budget, motion_budget = _context_budget(context)
    candidates, warnings = [], []

    primary = caps[0] if caps else None

    # 1. Project-first: existing components always lead (within equal capability coverage)
    project_hits = _project_matches(caps, inventory.get("existing_components", []))
    for comp_name, hit_caps in project_hits.items():
        entry = next(c for c in inventory["existing_components"] if c["name"] == comp_name)
        candidates.append({
            "source": "project",
            "id": f"project/{entry['name']}",
            "name": entry["name"],
            "title": entry["name"],
            "library": "project",
            "path": entry["file"],
            "capabilities": hit_caps,
            "visual_intensity": None,
            "motion_intensity": None,
            "coverage": len(set(hit_caps)),
            "primary_match": bool(primary and primary in hit_caps),
            "exact_match": bool(primary and primary == re.sub(r"[^a-z0-9]", "", comp_name.lower())),
            "score": 12.0 + 3.0 * len(hit_caps),
            "reuse": True,
            "why": [f"existing component matches capability:{c}" for c in hit_caps],
        })

    # 2. Installed / retrievable catalog items (skipping duplicates of project components)
    def _norm(value):
        return re.sub(r"[^a-z0-9]", "", str(value or "").lower())

    project_names = {_norm(n) for n in project_hits} if project_hits else set()

    phrase_mode = bool(requirement)
    for item in catalog_loader.all_items():
        slug = item["_library"]["slug"]
        if library and slug != library:
            continue
        if project_names and (_norm(item.get("name")) in project_names or _norm(item.get("title")) in project_names):
            continue
        if not phrase_mode and caps and not (set(item.get("capabilities", [])) & set(caps)):
            continue
        score, why = catalog_loader.score_item(item, requirements_text, caps)
        if score <= 0:
            continue
        installed = INSTALL_HINTS.get(slug, lambda _inv: False)(inventory)
        if installed:
            score += 2.0
            why.append("library present in project")
        elif item.get("install"):
            score -= 2.0
            why.append("requires install")
        visual = item.get("visual_intensity") or 0
        motion = item.get("motion_intensity") or 0
        over = max(0, visual - visual_budget)
        if over:
            score -= 3.0 * over
            why.append(f"intensity {visual} over budget {visual_budget}")
        motion_over = max(0, motion - motion_budget)
        if motion_over:
            score -= 1.5 * motion_over
            why.append(f"motion {motion} over budget {motion_budget}")
        score += ROLE_BONUS.get(context, {}).get(item["_library"]["role"], 0)
        domain_bonus, domain_penalty, domain_reasons = _domain_adjustment(item, product_domains)
        score += domain_bonus - domain_penalty
        why.extend(domain_reasons)
        item_caps = set(item.get("capabilities", []))
        penalty_entries = []
        if domain_penalty:
            penalty_entries.append({"penalty": domain_penalty, "reason": domain_reasons[-1]})
        if item.get("install") and not installed:
            penalty_entries.append({"penalty": 2.0, "reason": "requires install (no matching project component or installed library)"})
        if over:
            penalty_entries.append({"penalty": round(3.0 * over, 1), "reason": f"visual intensity {visual} over budget {visual_budget} for {context}"})
        if motion_over:
            penalty_entries.append({"penalty": round(1.5 * motion_over, 1), "reason": f"motion intensity {motion} over budget {motion_budget} for {context}"})
        candidates.append({
            "source": "installed" if installed else "catalog",
            "id": item["id"],
            "name": item["name"],
            "title": item.get("title"),
            "library": slug,
            "library_name": item["_library"]["name"],
            "category": item.get("category"),
            "tags": item.get("tags", []),
            "capabilities": item.get("capabilities", []),
            "coverage": len(item_caps & set(caps)),
            "primary_match": bool(primary and primary in item_caps),
            "exact_match": bool(primary and primary == _norm(item.get("name"))),
            "visual_intensity": visual,
            "motion_intensity": motion,
            "score": round(score, 2),
            "reuse": False,
            "requires_install": bool(item.get("install")) and not installed,
            "install": item.get("install"),
            "source_url": item.get("source"),
            "why": sorted(set(why))[:8],
            "penalties": penalty_entries,
        })

    provider_primitives = _provider_primitives()
    for candidate in provider_candidates:
        item_caps = set(candidate.get("capabilities") or [])
        if not phrase_mode and caps and not (item_caps & set(caps)):
            continue
        view = {
            "name": candidate.get("name") or candidate.get("slug") or "",
            "title": candidate.get("name") or candidate.get("slug") or "",
            "capabilities": sorted(item_caps),
            "tags": candidate.get("tags") or [],
            "best_for": candidate.get("best_for") or [],
            "purpose": candidate.get("description") or "",
        }
        score, why = catalog_loader.score_item(view, requirements_text, caps)
        if score <= 0:
            continue
        score -= 2.0
        why.append("requires live-provider retrieval")
        penalty_entries = [{"penalty": 2.0, "reason": "requires live-provider retrieval (shortlist before code retrieval)"}]
        visual = candidate.get("visual_intensity")
        motion = candidate.get("motion_intensity")
        if visual is None:
            why.append("intensity unverified (metadata-only candidate)")
        else:
            over = max(0, visual - visual_budget)
            if over:
                score -= 3.0 * over
                why.append(f"intensity {visual} over budget {visual_budget}")
                penalty_entries.append({"penalty": round(3.0 * over, 1),
                                        "reason": f"visual intensity {visual} over budget {visual_budget} for {context}"})
        if motion is None:
            why.append("motion unverified (metadata-only candidate)")
        else:
            motion_over = max(0, motion - motion_budget)
            if motion_over:
                score -= 1.5 * motion_over
                why.append(f"motion {motion} over budget {motion_budget}")
                penalty_entries.append({"penalty": round(1.5 * motion_over, 1),
                                        "reason": f"motion intensity {motion} over budget {motion_budget} for {context}"})
        primitive_overlap = item_caps & provider_primitives
        if primitive_overlap and _project_matches(primitive_overlap, inventory.get("existing_components", [])):
            score -= 12.0
            why.append("would replace a stable project primitive (project-first)")
            penalty_entries.append({"penalty": 12.0,
                                    "reason": "marketplace candidate would replace a project primitive"})
        if candidate.get("access") == "restricted":
            score -= 6.0
            why.append("restricted access; reference only unless authorized")
            penalty_entries.append({"penalty": 6.0, "reason": "restricted/private item access"})
        candidates.append({
            "source": "provider",
            "id": candidate.get("id") or f"21st-dev/{candidate.get('author')}/{candidate.get('slug')}",
            "name": candidate.get("name") or candidate.get("slug"),
            "title": candidate.get("name") or candidate.get("slug"),
            "library": "21st-dev",
            "library_name": "21st.dev",
            "provider": "21st-dev",
            "provider_item_id": candidate.get("provider_item_id"),
            "author": candidate.get("author"),
            "slug": candidate.get("slug"),
            "access": candidate.get("access"),
            "quality_status": candidate.get("quality_status"),
            "demo_available": candidate.get("demo_available"),
            "preview_url": candidate.get("preview_url"),
            "capabilities": sorted(item_caps),
            "coverage": len(item_caps & set(caps)),
            "primary_match": bool(primary and primary in item_caps),
            "exact_match": False,
            "visual_intensity": visual,
            "motion_intensity": motion,
            "score": round(score, 2),
            "reuse": False,
            "requires_install": True,
            "install": _provider_install(candidate),
            "source_url": candidate.get("url"),
            "why": sorted(set(why))[:8],
            "penalties": penalty_entries,
        })

    rejected = []
    if explain and caps:
        kept = {c["id"] for c in candidates}
        for item in catalog_loader.all_items():
            if item.get("id") in kept or (library and item["_library"]["slug"] != library):
                continue
            overlap = sorted(set(caps) & set(item.get("capabilities", [])))
            if not overlap:
                continue
            rejected.append({
                "id": item.get("id"),
                "matched": overlap,
                "reason": "capability overlap but below score threshold (weaker keyword match, higher cost, or over budget)",
                "visual_intensity": item.get("visual_intensity"),
                "motion_intensity": item.get("motion_intensity"),
                "requires_install": bool(item.get("install")),
            })
        rejected.sort(key=lambda r: (-len(r["matched"]), r["id"]))
        rejected = rejected[:15]

    if require_all and capabilities:
        candidates = [c for c in candidates if c["source"] == "project" or set(capabilities) <= set(c["capabilities"])]

    def _source_rank(candidate):
        if candidate["source"] == "project":
            return 0
        if candidate["source"] == "provider":
            return 3
        return 1

    candidates.sort(key=lambda c: (
        not c.get("primary_match"),               # the primary capability of a slot comes first
        _source_rank(c),                          # then project-first, then installed/catalog, then live providers
        not c.get("exact_match", False),          # then a component named exactly like the capability
        -(c.get("coverage") or 0),                # then breadth of the match
        -c["score"],
        c.get("visual_intensity") or 0,
        c.get("id") or "",
    ))

    top_candidate = candidates[0] if candidates else None

    compose_only = set(catalog_loader.load_capability_map().get("compose_only", []))
    primary_composed = bool(primary and primary in compose_only)
    if primary_composed:
        warnings.append(
            f"'{primary}' is a composed pattern, not a single component — build it from primitives "
            f"(see references/composition.md); listed candidates only cover secondary needs.")
        action = "compose"
        guidance = (f"The primary capability '{primary}' is a composition. Assemble it from project primitives "
                    f"following references/composition.md; use candidates only for supporting parts.")
    elif top_candidate and top_candidate["source"] == "project":
        action = "reuse"
        guidance = "Use the existing project component; extend its variants rather than creating a parallel one."
    elif top_candidate and top_candidate["source"] == "installed":
        action = "use-installed"
        guidance = "Library is already present; retrieve the current item source via the registry/CLI (never from memory), then adapt to tokens."
    elif top_candidate:
        action = "retrieve"
        guidance = "No project equivalent found. Verify the item (view/dry-run), install it, then adapt to the project's tokens, density and states."
        if top_candidate["visual_intensity"] and top_candidate["visual_intensity"] > visual_budget:
            warnings.append(f"Top candidate exceeds the {context} visual budget ({top_candidate['visual_intensity']} > {visual_budget}); justify it or pick a calmer candidate.")
    else:
        action = "compose"
        guidance = "No catalog or project component matched. Compose from project primitives following references/components.md and references/composition.md."

    penalties = [
        {"candidate": c["id"], "penalty": p["penalty"], "reason": p["reason"]}
        for c in candidates[:top] for p in c.get("penalties", [])
    ]
    penalties.sort(key=lambda p: -p["penalty"])

    return {
        "requirement": requirement,
        "capabilities": caps,
        "matched_phrases": sorted(set(matched_phrases)),
        "context": context,
        "domains": sorted(product_domains),
        "provider_candidates_count": len(provider_candidates),
        "budget": {"visual": visual_budget, "motion": motion_budget},
        "recommendation": {"action": action, "top": top_candidate, "guidance": guidance},
        "candidates": candidates[:top],
        "candidate_count": len(candidates),
        "penalties": penalties,
        "rejected": rejected if explain else [],
        "warnings": warnings,
    }


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Project-first component selection across catalogs.")
    parser.add_argument("requirement", nargs="?", help="Natural-language requirement, e.g. 'compact CRM data table'")
    parser.add_argument("--require", help="Comma-separated capability tags that must all be present")
    parser.add_argument("--project", help="Project root to analyze (project-first matching)")
    parser.add_argument("--inventory", help="Precomputed inventory JSON (skips analysis)")
    parser.add_argument("--context", default="default-saas",
                        choices=["dense-enterprise", "default-saas", "ai-product", "onboarding-marketing"])
    parser.add_argument("--domain", help="Product domain hint (e.g. crypto, solana, fintech); auto-detected from the inventory and requirement when omitted")
    parser.add_argument("--library", help="Restrict catalog candidates to one library slug")
    parser.add_argument("--provider-candidates", help="JSON file with normalized provider candidates (provider_search.py output)")
    parser.add_argument("--live-provider", action="store_true", help="Attempt live provider search (21st.dev) for missing capabilities")
    parser.add_argument("--top", type=int, default=10)
    parser.add_argument("--explain", action="store_true", help="Include rejected near-misses and their reasons")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    if not args.requirement and not args.require:
        parser.error("provide a requirement or --require")

    caps = [c.strip() for c in args.require.split(",")] if args.require else None
    inventory = _load_inventory(args)

    provider_candidates = []
    if args.provider_candidates:
        payload = json.loads(Path(args.provider_candidates).read_text(encoding="utf-8-sig"))
        if isinstance(payload, dict):
            provider_candidates = payload.get("shortlist") or payload.get("candidates") or []
        elif isinstance(payload, list):
            provider_candidates = payload
    if args.live_provider and args.requirement:
        try:
            import provider_search
            expanded, _ = catalog_loader.expand_requirement(args.requirement)
            live = provider_search.run_search(requirement=args.requirement,
                                              capabilities=list(dict.fromkeys(expanded + (caps or []))),
                                              inventory=inventory)
            live_shortlist = list(live.get("shortlist") or [])
            provider_candidates = list(provider_candidates) + live_shortlist
            if not live.get("searched"):
                print("WARN  live provider search skipped (no specialist capability or provider unavailable)", file=sys.stderr)
            elif not args.as_json:
                print(f"LIVE  provider shortlist: {len(live_shortlist)} candidate(s) · "
                      f"queries: {live.get('telemetry', {}).get('queries_issued', 0)} · "
                      f"method: {', '.join(live.get('telemetry', {}).get('methods') or []) or 'n/a'}\n")
        except Exception as exc:  # noqa: BLE001 - live discovery must never break selection
            print(f"WARN  live provider unavailable: {type(exc).__name__}: {exc}", file=sys.stderr)

    result = select(requirement=args.requirement, capabilities=caps, inventory=inventory,
                    library=args.library, top=args.top, context=args.context, require_all=bool(args.require),
                    explain=args.explain, domain=args.domain, provider_candidates=provider_candidates)

    if args.as_json:
        print(json.dumps(result, indent=2))
    else:
        rec = result["recommendation"]
        print(f"requirement: {result['requirement'] or result['capabilities']}")
        print(f"context: {result['context']} | domains: {', '.join(result.get('domains') or []) or 'none'} | budget v{result['budget']['visual']}/m{result['budget']['motion']}")
        print(f"capabilities: {', '.join(result['capabilities']) or '(keyword only)'}")
        print(f"ACTION: {rec['action'].upper()} — {rec['guidance']}\n")
        for c in result["candidates"]:
            flag = "REUSE " if c["reuse"] else ("INSTALL" if c.get("requires_install") else "USE   ")
            print(f"  {c['score']:>5}  [{flag}] {c['id']:<36} {c.get('library_name', '')}")
        for p in result["penalties"][:5]:
            print(f"  penalty {p['penalty']:>4}  {p['candidate']}: {p['reason']}")
        if result["rejected"]:
            print("\nrejected near-misses:")
            for r in result["rejected"][:10]:
                print(f"  {r['id']:<36} matched {', '.join(r['matched'])} — {r['reason']}")
        for w in result["warnings"]:
            print(f"WARN  {w}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
