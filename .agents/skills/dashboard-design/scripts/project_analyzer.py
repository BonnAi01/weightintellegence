#!/usr/bin/env python3
"""Detect the UI stack of a project before building anything.

Usage:
  python3 project_analyzer.py .                 # human summary
  python3 project_analyzer.py . --json          # full inventory JSON (inventory.schema.json)
  python3 project_analyzer.py . --out .ui-inventory.json

Importable: analyze(root) -> dict
"""

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ui_inventory  # noqa: E402

SKIP_DIRS = ui_inventory.SKIP_DIRS
FONT_NAMES = ["Inter", "Geist", "Geist_Mono", "Manrope", "IBM_Plex_Sans", "DM_Sans", "Plus_Jakarta_Sans",
              "Roboto", "Lato", "Poppins", "Space_Grotesk", "Instrument_Sans", "Figtree", "Outfit", "JetBrains_Mono"]
LOCKFILES = [("pnpm-lock.yaml", "pnpm"), ("bun.lock", "bun"), ("bun.lockb", "bun"),
             ("yarn.lock", "yarn"), ("package-lock.json", "npm")]


def _read(path):
    try:
        return Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def _read_json(path):
    text = _read(path)
    if not text:
        return None
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return None


def _major(version):
    if not version:
        return None
    m = re.search(r"(\d+)", version)
    return int(m.group(1)) if m else None


def _has(deps, *names):
    return [n for n in names if n in deps]


def _some(deps, prefix):
    return [k for k in deps if k.startswith(prefix)]


def _find_files(root, names, limit=5):
    hits = []
    for path in root.rglob("*"):
        if path.is_file() and path.name in names and not any(p in SKIP_DIRS for p in path.parts):
            hits.append(path.relative_to(root).as_posix())
            if len(hits) >= limit:
                break
    return hits


def _detect_routes(root, framework):
    routes = []
    app_dir = next((p for p in (root / "app", root / "src" / "app") if p.is_dir()), None)
    pages_dir = next((p for p in (root / "pages", root / "src" / "pages") if p.is_dir()), None)
    if app_dir and framework.get("router") == "app-router":
        for page in sorted(app_dir.rglob("page.tsx")):
            rel = page.parent.relative_to(app_dir).as_posix()
            route = "/" + "/".join(p for p in rel.split("/") if not p.startswith("(") and p != ".") if rel != "." else "/"
            routes.append(route)
    if pages_dir and framework.get("router") == "pages-router":
        for page in sorted(pages_dir.rglob("*.tsx")):
            rel = page.relative_to(pages_dir).as_posix()
            if rel.startswith("_") or "/_" in rel:
                continue
            routes.append("/" + rel.rsplit(".", 1)[0].replace("/index", ""))
    if framework.get("router") in ("react-router", "tanstack-router"):
        for path in list(root.rglob("*.tsx")) + list(root.rglob("*.jsx")):
            if any(p in SKIP_DIRS for p in path.parts):
                continue
            text = _read(path)
            if "<Routes" in text or "createBrowserRouter" in text or "createFileRoute" in text:
                routes.extend(re.findall(r'path=["\']([^"\'{}]+)["\']', text))
    return sorted(set(r for r in routes if r))[:40]


def analyze(root):
    root = Path(root)
    pkg = _read_json(root / "package.json") or {}
    deps = {}
    deps.update(pkg.get("dependencies", {}) or {})
    deps.update(pkg.get("devDependencies", {}) or {})
    notes = []

    # framework
    fw = {"name": "unknown", "version": None, "router": None}
    for name, dep in (("nextjs", "next"), ("nuxt", "nuxt"), ("astro", "astro"), ("remix", "@remix-run/react"),
                      ("sveltekit", "@sveltejs/kit"), ("angular", "@angular/core"), ("vue", "vue"), ("vite", "vite"),
                      ("react", "react")):
        if dep in deps:
            fw = {"name": name, "version": deps[dep], "router": None}
            break
    if fw["name"] == "nextjs":
        fw["router"] = "app-router" if (root / "app").is_dir() or (root / "src" / "app").is_dir() else ("pages-router" if (root / "pages").is_dir() or (root / "src" / "pages").is_dir() else None)
    elif _has(deps, "react-router-dom", "react-router"):
        fw["router"] = "react-router"
    elif _has(deps, "@tanstack/react-router"):
        fw["router"] = "tanstack-router"
    elif "vue-router" in deps:
        fw["router"] = "vue-router"

    # package manager
    pm = "unknown"
    if pkg.get("packageManager"):
        pm = str(pkg["packageManager"]).split("@")[0]
    else:
        for lock, name in LOCKFILES:
            if (root / lock).exists():
                pm = name
                break

    # styling
    tw_version = deps.get("tailwindcss")
    tw_config = next((p for p in _find_files(root, {"tailwind.config.js", "tailwind.config.ts", "tailwind.config.mjs", "tailwind.config.cjs"}, 1)), None)
    tw_css = None
    for path in root.rglob("*.css"):
        if any(p in SKIP_DIRS for p in path.parts):
            continue
        text = _read(path)
        if '@import "tailwindcss"' in text or "@tailwind" in text or "@theme" in text:
            tw_css = path.relative_to(root).as_posix()
            break
    tailwind = {"version": tw_version, "config": tw_config, "css": tw_css} if (tw_version or tw_css) else None
    others = []
    for label, dep in (("styled-components", "styled-components"), ("emotion", "@emotion/react"),
                       ("sass", "sass"), ("less", "less"), ("vanilla-extract", "@vanilla-extract/css"),
                       ("css-modules", None)):
        if dep and dep in deps:
            others.append(label)
    if any(p.suffix == ".module.css" for p in root.rglob("*.module.css") if not any(s in SKIP_DIRS for s in p.parts)):
        others.append("css-modules")

    # ui systems
    ui = []
    components_json = _read_json(root / "components.json")
    if components_json or (root / "components" / "ui").is_dir() or (root / "src" / "components" / "ui").is_dir():
        ui.append("shadcn")
    if _some(deps, "@radix-ui/react-"):
        ui.append("radix")
    if _has(deps, "@base-ui-components/react", "@base-ui/react"):
        ui.append("base-ui")
    if "bootstrap" in deps:
        ui.append("bootstrap")
    if "nextui" in deps or "@heroui/react" in deps:
        ui.append("heroui")
    def push(container, label, dep_names):
        if any(d in deps for d in dep_names):
            container.append(label)

    for label, names in (("mui", ["@mui/material"]), ("chakra", ["@chakra-ui/react"]),
                         ("antd", ["antd"]), ("mantine", ["@mantine/core"]), ("primereact", ["primereact"])):
        push(ui, label, names)

    icons = []
    for label, names in (("lucide", ["lucide-react", "lucide"]), ("heroicons", ["@heroicons/react"]),
                         ("phosphor", ["@phosphor-icons/react"]), ("radix-icons", ["@radix-ui/react-icons"]),
                         ("react-icons", ["react-icons"]), ("tabler", ["@tabler/icons-react"])):
        push(icons, label, names)
    charts = []
    for label, names in (("recharts", ["recharts"]), ("nivo", ["@nivo/core"]), ("tremor", ["@tremor/react"]),
                         ("echarts", ["echarts", "echarts-for-react"]), ("chartjs", ["chart.js", "react-chartjs-2"]),
                         ("visx", ["@visx/shape"]), ("victory", ["victory"])):
        push(charts, label, names)
    if _some(deps, "@nivo/"):
        push(charts, "nivo", [])
    tables = []
    for label, names in (("tanstack", ["@tanstack/react-table"]), ("ag-grid", ["ag-grid-community", "ag-grid-react"]),
                         ("mui-x", ["@mui/x-data-grid"]), ("material-react-table", ["material-react-table"]),
                         ("handsontable", ["handsontable"])):
        push(tables, label, names)
    animation = []
    for label, names in (("motion", ["motion", "framer-motion"]), ("react-spring", ["@react-spring/web"]),
                         ("gsap", ["gsap"]), ("auto-animate", ["@formkit/auto-animate"])):
        push(animation, label, names)
    state = []
    for label, names in (("zustand", ["zustand"]), ("redux", ["@reduxjs/toolkit", "redux"]), ("jotai", ["jotai"]),
                         ("valtio", ["valtio"]), ("mobx", ["mobx"]), ("pinia", ["pinia"]), ("xstate", ["xstate"])):
        push(state, label, names)
    data_fetching = []
    for label, names in (("tanstack-query", ["@tanstack/react-query"]), ("swr", ["swr"]), ("apollo", ["@apollo/client"]),
                         ("urql", ["urql"]), ("trpc", ["@trpc/client", "trpc"])):
        push(data_fetching, label, names)

    # theme / tokens
    tokens = ui_inventory.scan_tokens(root)
    theme = {"modes": ["dark"] if tokens.get("dark_selector") else ["light"], "mechanism": [], "tokens": tokens}
    if "next-themes" in deps:
        theme["mechanism"].append("next-themes")
    tw_text = _read(root / tw_config) if tw_config else ""
    if 'darkMode' in tw_text:
        theme["mechanism"].append("tailwind-darkmode")
    if tokens.get("dark_selector"):
        theme["modes"] = ["light", "dark"]
    theme["modes"] = sorted(set(theme["modes"]))

    # fonts
    font_mechanism, font_hits = [], set()
    layout_files = []
    for candidate in ("app/layout.tsx", "src/app/layout.tsx", "app/layout.jsx", "src/main.tsx", "src/App.tsx", "index.html"):
        p = root / candidate
        if p.is_file():
            layout_files.append(p)
    for p in layout_files:
        text = _read(p)
        if "next/font" in text:
            font_mechanism.append("next/font")
        if "fonts.googleapis.com" in text:
            font_mechanism.append("google-fonts")
        if "@fontsource" in text or "@fontsource-variable" in text:
            font_mechanism.append("@fontsource")
        for name in FONT_NAMES:
            if re.search(r"\b" + name + r"\b", text):
                font_hits.add(name.replace("_", " "))
    fonts = {"detected": sorted(font_hits), "mechanism": sorted(set(font_mechanism))}

    # product domains (web3/crypto signal for the domain gate)
    domains = []
    solana_deps = [d for d in deps if d.startswith(("@solana/", "@coral-xyz/", "@metaplex-foundation/", "@project-serum/", "@solana-program/"))]
    if "solana" in deps or "solana-web3" in deps or solana_deps:
        domains.extend(["solana", "web3", "crypto"])
    elif any(d in deps for d in ("wagmi", "viem", "ethers", "@rainbow-me/rainbowkit", "@web3modal/wagmi", "@web3modal/ethers", "@thirdweb-dev/react", "thirdweb")):
        domains.extend(["web3", "crypto"])
    if any(d in deps for d in ("@solana/spl-token", "@solana/wallet-adapter-react", "wagmi")):
        domains.append("wallet")
    if "trading" in _read(root / "package.json").lower() and any(d in deps for d in ("lightweight-charts", "@visx/shape")):
        domains.append("trading")
    domains = sorted(set(domains))

    # registries / mcp
    registries = (components_json or {}).get("registries", {}) or {}
    mcp_files = _find_files(root, {".mcp.json", "mcp.json"}, 5) + _find_files(root, {"mcp.json"}, 5)
    for extra in (".cursor/mcp.json", ".vscode/mcp.json"):
        if (root / extra).exists():
            mcp_files.append(extra)
    mcp_files = sorted(set(mcp_files))
    shadcn_mcp = any("shadcn" in _read(root / f).lower() for f in mcp_files)

    # components + routes
    components = ui_inventory.scan_components(root)
    component_dirs = sorted({str(Path(c["file"]).parent.as_posix()) for c in components})
    routes = _detect_routes(root, fw)

    if components_json and not any(c["dir"] == "ui" for c in components):
        notes.append("components.json exists but no ui components were found on disk")
    if tailwind and not tw_config and not tw_css:
        notes.append("tailwindcss is a dependency but no config or entry CSS was detected (Tailwind v4 CSS-first?)")

    confidence = {
        "framework": "high" if pkg else "low",
        "styling": "high" if (tw_version or others) else "medium",
        "ui_system": "high" if (components_json or ui) else "low",
        "theme": "medium",
        "fonts": "medium" if font_hits else "low",
        "routes": "high" if routes else "low",
    }

    return {
        "root": str(root.resolve()),
        "analyzed_at": datetime.now(timezone.utc).isoformat(),
        "framework": fw,
        "package_manager": pm,
        "typescript": (root / "tsconfig.json").exists() or "typescript" in deps,
        "styling": {"tailwind": tailwind, "others": sorted(set(others))},
        "ui_system": ui,
        "domains": domains,
        "icons": icons,
        "charts": sorted(set(charts)),
        "tables": tables,
        "animation": animation,
        "state": state,
        "data_fetching": data_fetching,
        "theme": theme,
        "fonts": fonts,
        "shadcn": components_json,
        "registries": registries,
        "mcp": {"files": mcp_files, "shadcn_mcp": shadcn_mcp},
        "existing_components": components,
        "component_dirs": component_dirs,
        "routes": routes,
        "confidence": confidence,
        "notes": notes,
    }


def summarize(inv):
    fw = inv["framework"]
    lines = [
        f"Framework: {fw['name']} {fw.get('version') or ''} ({fw.get('router') or 'no router detected'})",
        f"Package manager: {inv['package_manager']} | TypeScript: {inv['typescript']}",
        f"Styling: tailwind {((inv['styling']['tailwind'] or {}).get('version')) or 'no'} | others: {', '.join(inv['styling']['others']) or 'none'}",
        f"UI system: {', '.join(inv['ui_system']) or 'none'} | icons: {', '.join(inv['icons']) or 'none'} | domains: {', '.join(inv.get('domains') or []) or 'none'}",
        f"Charts: {', '.join(inv['charts']) or 'none'} | tables: {', '.join(inv['tables']) or 'none'} | animation: {', '.join(inv['animation']) or 'none'}",
        f"State: {', '.join(inv['state']) or 'none'} | data: {', '.join(inv['data_fetching']) or 'none'}",
        f"Theme: {', '.join(inv['theme']['modes'])} | tokens: {inv['theme']['tokens'].get('count', 0)} in {len(inv['theme']['tokens'].get('files', []))} file(s)",
        f"Fonts: {', '.join(inv['fonts']['detected']) or 'not detected'} ({', '.join(inv['fonts']['mechanism']) or 'n/a'})",
        f"Registries: {json.dumps(inv['registries']) if inv['registries'] else 'none'} | shadcn MCP: {inv['mcp']['shadcn_mcp']}",
        f"Components: {len(inv['existing_components'])} ({sum(1 for c in inv['existing_components'] if c['dir'] == 'ui')} ui)",
        f"Routes: {len(inv['routes'])}",
    ]
    if inv["notes"]:
        lines.append("Notes: " + "; ".join(inv["notes"]))
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Detect the UI stack of a project (framework, styling, libraries, components, tokens).")
    parser.add_argument("root", nargs="?", default=".", help="Project root (default: current directory)")
    parser.add_argument("--json", action="store_true", dest="as_json")
    parser.add_argument("--out", help="Write the inventory JSON to this path")
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args()

    root = Path(args.root)
    if not root.is_dir():
        print(f"error: not a directory: {root}", file=sys.stderr)
        return 2

    inv = analyze(root)
    if args.out:
        Path(args.out).write_text(json.dumps(inv, indent=2), encoding="utf-8")
    if args.as_json:
        print(json.dumps(inv, indent=2))
    elif not args.quiet:
        print(summarize(inv))
        if not args.out:
            print("\n(tip: --out .ui-inventory.json writes the full inventory for the selector)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
