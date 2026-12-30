#!/usr/bin/env python3
"""Scan a project for existing components and design tokens.

Usage:
  python3 ui_inventory.py .                 # human summary
  python3 ui_inventory.py . --json          # machine output
  python3 ui_inventory.py . --out inv.json  # write to file

Importable: scan_components(root) -> list[dict], scan_tokens(root) -> dict
"""

import argparse
import json
import re
import sys
from pathlib import Path

CODE_EXT = {".tsx", ".jsx", ".vue", ".svelte"}
SKIP_DIRS = {"node_modules", "dist", "build", ".next", ".git", "coverage", "out", ".turbo", ".cache", ".vercel", "storybook-static"}
EXPORT_RE = re.compile(r"export\s+(?:default\s+)?(?:function|const|class)\s+([A-Z][A-Za-z0-9_]*)")
EXPORT_LIST_RE = re.compile(r"export\s*\{([^}]+)\}")
IMPORT_RE = re.compile(r"""(?:from|import)\s+['"]([^'"]+)['"]""")
TOKEN_RE = re.compile(r"(--[A-Za-z0-9-]+)\s*:")
IMPORT_CAPABILITY_MAP = {
    "@tanstack/react-table": ["data-table", "sortable", "filterable"],
    "@tanstack/table-core": ["data-table", "sortable"],
    "ag-grid-community": ["data-table", "virtualized-table", "sortable", "filterable"],
    "ag-grid-react": ["data-table", "virtualized-table"],
    "@mui/x-data-grid": ["data-table", "virtualized-table"],
    "material-react-table": ["data-table"],
    "handsontable": ["data-table", "inline-edit"],
    "cmdk": ["command-menu", "keyboard-first", "global-search", "search"],
    "recharts": ["chart", "line-chart", "bar-chart", "area-chart", "sparkline"],
    "@nivo/core": ["chart"],
    "@tremor/react": ["chart", "kpi", "metric-card"],
    "echarts": ["chart"], "echarts-for-react": ["chart"],
    "chart.js": ["chart"], "react-chartjs-2": ["chart"],
    "@visx/shape": ["chart"],
    "react-day-picker": ["calendar", "date-picker"],
    "vaul": ["drawer"],
    "sonner": ["toast", "notification"],
    "react-hot-toast": ["toast", "notification"],
    "@radix-ui/react-dialog": ["dialog"],
    "@radix-ui/react-alert-dialog": ["dialog", "approval"],
    "@radix-ui/react-tabs": ["tabs"],
    "@radix-ui/react-dropdown-menu": ["dropdown-menu"],
    "@radix-ui/react-context-menu": ["context-menu"],
    "@radix-ui/react-popover": ["popover"],
    "@radix-ui/react-tooltip": ["tooltip"],
    "@radix-ui/react-select": ["select"],
    "@radix-ui/react-checkbox": ["checkbox", "selectable"],
    "@radix-ui/react-switch": ["switch"],
    "@radix-ui/react-slider": ["slider"],
    "@radix-ui/react-progress": ["progress"],
    "@radix-ui/react-avatar": ["avatar"],
    "@radix-ui/react-scroll-area": ["scroll-area"],
    "@radix-ui/react-navigation-menu": ["navigation", "topbar"],
    "@radix-ui/react-collapsible": ["accordion"],
    "@radix-ui/react-radio-group": ["radio"],
    "@dnd-kit/core": ["drag-and-drop", "kanban"],
    "@hello-pangea/dnd": ["drag-and-drop", "kanban"],
    "react-beautiful-dnd": ["drag-and-drop", "kanban"],
    "react-dropzone": ["file-upload"],
    "react-resizable-panels": ["resizable", "layout"],
    "embla-carousel-react": ["carousel"],
    "react-syntax-highlighter": ["code-block"],
    "shiki": ["code-block"],
    "react-markdown": ["markdown"],
    "motion": ["animation"], "framer-motion": ["animation"],
    "gsap": ["animation"], "@react-spring/web": ["animation"],
}
DARK_RE = re.compile(r"(\.dark\b|\[data-theme[^\]]*\]|@media\s*\(prefers-color-scheme:\s*dark\))")
OKLCH_RE = re.compile(r"oklch\(")


def pascal_case(stem):
    parts = re.split(r"[-_.\s]+", stem)
    return "".join(p[:1].upper() + p[1:] for p in parts if p)


def _walk(root, exts):
    root = Path(root)
    for path in root.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in exts:
            continue
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if path.name.endswith((".test.tsx", ".test.jsx", ".spec.tsx", ".spec.jsx", ".stories.tsx", ".stories.jsx")):
            continue
        yield path


def _read(path):
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def scan_components(root):
    """Return a component inventory list: name, file, dir (ui|domain), exports, lines."""
    root = Path(root)
    found = []
    for path in _walk(root, CODE_EXT):
        lower_parts = [p.lower() for p in path.parts]
        in_components = any("component" in p for p in lower_parts)
        in_app = any(p in ("app", "pages", "src") for p in lower_parts) and not in_components
        if not (in_components or in_app):
            continue
        stem = path.stem
        if stem.lower() in ("index", "layout", "page", "template", "error", "loading", "not-found", "globals", "_app", "_document"):
            continue
        rel = path.relative_to(root).as_posix()
        text = _read(path)
        exports = EXPORT_RE.findall(text)
        for chunk in EXPORT_LIST_RE.findall(text):
            for name in chunk.split(","):
                name = name.strip().split(" as ")[-1].strip()
                if name and name[0].isupper():
                    exports.append(name)
        exports = sorted(set(exports))[:6]
        imports = sorted({
            spec for spec in IMPORT_RE.findall(text)
            if not spec.startswith(".") and not spec.startswith("@/") and not spec.startswith("~/")
        })
        inferred = sorted({cap for pkg in imports for cap in IMPORT_CAPABILITY_MAP.get(pkg, [])})
        dir_kind = "ui" if any(p == "ui" for p in lower_parts) else "domain"
        found.append({
            "name": pascal_case(stem),
            "file": rel,
            "dir": dir_kind,
            "exports": exports,
            "lines": text.count("\n") + 1 if text else 0,
            "imports": imports[:12],
            "inferred_capabilities": inferred,
        })
    found.sort(key=lambda c: (c["dir"] != "ui", c["name"].lower()))
    return found


def scan_tokens(root):
    """Return design-token file summary for CSS files with a meaningful number of custom properties."""
    root = Path(root)
    files = []
    for path in _walk(root, {".css", ".scss"}):
        text = _read(path)
        tokens = sorted(set(TOKEN_RE.findall(text)))
        if len(tokens) < 3:
            continue
        rel = path.relative_to(root).as_posix()
        files.append({
            "file": rel,
            "count": len(tokens),
            "sample": tokens[:15],
            "dark": bool(DARK_RE.search(text)),
            "oklch": bool(OKLCH_RE.search(text)),
            "tailwind": '@import "tailwindcss"' in text or "@theme" in text or "@tailwind" in text,
        })
    files.sort(key=lambda f: f["count"], reverse=True)
    primary = files[0] if files else None
    return {
        "files": [f["file"] for f in files[:10]],
        "count": primary["count"] if primary else 0,
        "oklch": any(f["oklch"] for f in files),
        "dark_selector": "dark" if any(f["dark"] for f in files) else None,
        "details": files[:5],
    }


def main():
    parser = argparse.ArgumentParser(description="Inventory components and tokens in a project.")
    parser.add_argument("root", nargs="?", default=".", help="Project root (default: current directory)")
    parser.add_argument("--json", action="store_true", dest="as_json")
    parser.add_argument("--out", help="Write JSON output to this path")
    args = parser.parse_args()

    root = Path(args.root)
    if not root.is_dir():
        print(f"error: not a directory: {root}", file=sys.stderr)
        return 2

    result = {"root": str(root.resolve()), "components": scan_components(root), "tokens": scan_tokens(root)}

    if args.out:
        Path(args.out).write_text(json.dumps(result, indent=2), encoding="utf-8")
    if args.as_json:
        print(json.dumps(result, indent=2))
    elif not args.out:
        comps = result["components"]
        print(f"Components: {len(comps)} ({sum(1 for c in comps if c['dir'] == 'ui')} ui, {sum(1 for c in comps if c['dir'] == 'domain')} domain)")
        for c in comps[:40]:
            print(f"  [{c['dir']:<6}] {c['name']:<28} {c['file']}")
        if len(comps) > 40:
            print(f"  ... and {len(comps) - 40} more")
        tok = result["tokens"]
        print(f"Token files: {', '.join(tok['files']) or 'none'} | tokens: {tok['count']} | dark: {tok['dark_selector'] or 'n/a'} | oklch: {tok['oklch']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
