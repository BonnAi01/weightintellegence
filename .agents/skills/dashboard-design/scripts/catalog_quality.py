#!/usr/bin/env python3
"""Catalog quality metrics per library. Identifies weak areas for enrichment.

Usage:
  python3 catalog_quality.py            # human report
  python3 catalog_quality.py --json
  python3 catalog_quality.py --fail-under 40   # exit 1 if overall enriched% below threshold
"""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalog_loader  # noqa: E402

PRIORITY_CAPABILITIES = [
    "data-table", "sortable", "filterable", "selectable", "bulk-actions", "pagination", "saved-views",
    "command-menu", "global-search", "keyboard-first", "search", "filterable",
    "sidebar", "navigation", "breadcrumb", "tabs", "segmented-control", "topbar",
    "dialog", "drawer", "sheet", "popover", "tooltip", "dropdown-menu", "context-menu",
    "select", "combobox", "multi-select", "date-picker", "date-range", "calendar", "input", "form", "form-validation",
    "badge", "status", "avatar", "progress", "skeleton", "loading", "spinner", "empty-state", "toast", "notification",
    "kpi", "metric-card", "metric-delta", "number-animation", "chart", "line-chart", "bar-chart", "area-chart",
    "heatmap", "sparkline", "funnel", "timeline", "activity-feed", "kanban", "drag-and-drop", "virtualized-table",
    "agent-activity", "tool-call", "approval", "chat", "message", "streaming", "prompt-input",
    "file-upload", "code-block", "diff", "logging", "terminal", "scroll-area", "container", "layout", "resizable", "dock",
]


def priority_coverage(items, compose_only):
    coverage = {}
    for capability in PRIORITY_CAPABILITIES:
        hits = [i["id"] for i in items if capability in i.get("capabilities", [])]
        coverage[capability] = {"count": len(hits), "examples": hits[:3], "compose_only": capability in compose_only}
    return coverage


def library_metrics(library):
    items = library["catalog"].get("items", [])
    total = len(items)
    manual = sum(1 for i in items if i.get("manual"))
    metrics = {
        "slug": library["slug"],
        "name": library["profile"].get("name"),
        "enrichment_policy": library["profile"].get("enrichment_policy", "curated"),
        "total": total,
        "manual": manual,
        "auto": total - manual,
        "with_capabilities": sum(1 for i in items if i.get("capabilities")),
        "with_best_for": sum(1 for i in items if i.get("best_for")),
        "with_avoid_for": sum(1 for i in items if i.get("avoid_for")),
        "with_dependencies": sum(1 for i in items if i.get("dependencies")),
        "with_source": sum(1 for i in items if i.get("source")),
        "verified": sum(1 for i in items if i.get("last_verified")),
        "with_composition": sum(1 for i in items if i.get("compatible_with") or i.get("composition_patterns")),
        "with_data_shape": sum(1 for i in items if i.get("data_shape")),
    }
    metrics["enriched"] = sum(1 for i in items if i.get("capabilities") and i.get("best_for"))
    metrics["enriched_pct"] = round(metrics["enriched"] / total * 100, 1) if total else 0.0
    metrics["composition_pct"] = round(metrics["with_composition"] / total * 100, 1) if total else 0.0
    return metrics


def report(root=None):
    libraries = catalog_loader.load_libraries((Path(root) if root else catalog_loader.SKILL_ROOT / "libraries"))
    all_items = catalog_loader.all_items((Path(root) if root else catalog_loader.SKILL_ROOT / "libraries"))
    capmap = catalog_loader.load_capability_map()
    compose_only = set(capmap.get("compose_only", []))
    coverage = priority_coverage(all_items, compose_only)
    gaps = [cap for cap, data in coverage.items() if data["count"] == 0 and not data["compose_only"]]
    return {
        "libraries": [library_metrics(lib) for lib in libraries],
        "totals": {
            "items": len(all_items),
            "enriched": sum(1 for i in all_items if i.get("capabilities") and i.get("best_for")),
            "with_capabilities": sum(1 for i in all_items if i.get("capabilities")),
            "with_composition": sum(1 for i in all_items if i.get("compatible_with") or i.get("composition_patterns")),
        },
        "priority_coverage": coverage,
        "priority_gaps": gaps,
    }


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Catalog quality metrics per library.")
    parser.add_argument("--json", action="store_true", dest="as_json")
    parser.add_argument("--fail-under", type=float, default=None,
                        help="Exit 1 if overall enriched%% is below this threshold")
    args = parser.parse_args()

    data = report()
    totals = data["totals"]
    overall_pct = round(totals["enriched"] / totals["items"] * 100, 1) if totals["items"] else 0.0

    if args.as_json:
        data["totals"]["enriched_pct"] = overall_pct
        print(json.dumps(data, indent=2))
    else:
        print(f"{'LIBRARY':<14} {'TOTAL':>5} {'MANUAL':>6} {'CAPS':>5} {'BEST':>5} {'COMPOS':>6} {'ENRICHED':>9}")
        for metrics in data["libraries"]:
            print(f"{metrics['slug']:<14} {metrics['total']:>5} {metrics['manual']:>6} {metrics['with_capabilities']:>5} "
                  f"{metrics['with_best_for']:>5} {metrics['with_composition']:>6} {metrics['enriched_pct']:>8}%")
        print(f"\noverall: {totals['items']} items, {totals['enriched']} enriched ({overall_pct}%), "
              f"{totals['with_composition']} with composition metadata")
        if data["priority_gaps"]:
            print(f"priority capability gaps (no catalog item, not compose-only): {', '.join(data['priority_gaps'])}")
        else:
            print("priority capability coverage: complete")
        weak = [m for m in data["libraries"] if m["enriched_pct"] < 25 and m["enrichment_policy"] != "selective-decorative"]
        intentional = [m for m in data["libraries"] if m["enriched_pct"] < 25 and m["enrichment_policy"] == "selective-decorative"]
        if weak:
            print("weak areas: " + ", ".join(f"{m['slug']} ({m['enriched_pct']}%)" for m in weak))
        if intentional:
            print("low enrichment by design: " + ", ".join(f"{m['slug']} ({m['enriched_pct']}% — decorative library, curated subset only)" for m in intentional))

    if args.fail_under is not None and overall_pct < args.fail_under:
        print(f"FAIL: overall enriched {overall_pct}% < {args.fail_under}%", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
