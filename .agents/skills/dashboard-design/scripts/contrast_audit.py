#!/usr/bin/env python3
"""Contrast + hardcoded-color audit for dashboard UI token files.

Usage:
  python contrast_audit.py tokens.css
  python contrast_audit.py tokens.css --theme light
  python contrast_audit.py tokens.css --pairs "text-primary:surface,text-muted:background"
  python contrast_audit.py --scan src
  python contrast_audit.py tokens.css --scan src --json

Exit codes: 0 = pass, 1 = failures found, 2 = usage/parse error.
"""

import argparse
import json
import re
import sys
from pathlib import Path

HEX_RE = re.compile(r"#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b")
BLOCK_RE = re.compile(r"([^{}]+)\{([^{}]*)\}")
TOKEN_RE = re.compile(r"(--[\w-]+)\s*:\s*([^;]+);")
SCAN_EXT = {".css", ".scss", ".less", ".ts", ".tsx", ".js", ".jsx", ".vue", ".svelte", ".html", ".astro"}
SKIP_DIRS = {"node_modules", "dist", "build", ".next", ".git", "coverage", "out", ".turbo", ".cache"}
TOKEN_FILE_HINTS = ("token", "theme", "variables", "design-system", "globals")

DEFAULT_PAIRS = [
    ("text-primary", "background", 4.5),
    ("text-primary", "surface", 4.5),
    ("text-primary", "surface-elevated", 4.5),
    ("text-secondary", "surface", 4.5),
    ("text-secondary", "background", 4.5),
    ("text-muted", "surface", 4.5),
    ("text-muted", "background", 4.5),
    ("accent-text", "background", 4.5),
    ("accent-text", "surface", 4.5),
    ("accent", "surface", 3.0),
    ("success", "surface", 4.5),
    ("warning", "surface", 4.5),
    ("danger", "surface", 4.5),
    ("info", "surface", 4.5),
    ("text-on-accent", "accent", 4.5),
    ("text-disabled", "surface", 2.0),
]


def parse_hex(value):
    value = value.strip().lstrip("#")
    if len(value) == 3:
        value = "".join(c * 2 for c in value)
    if len(value) != 6:
        return None
    try:
        return tuple(int(value[i : i + 2], 16) / 255 for i in (0, 2, 4))
    except ValueError:
        return None


def luminance(rgb):
    def channel(c):
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (channel(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_ratio(rgb1, rgb2):
    l1, l2 = luminance(rgb1), luminance(rgb2)
    lo, hi = sorted((l1, l2))
    return (hi + 0.05) / (lo + 0.05)


def parse_token_file(path):
    text = Path(path).read_text(encoding="utf-8", errors="replace")
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    themes = {"base": {}, "light": {}}
    for selector, body in BLOCK_RE.findall(text):
        sel = selector.strip().lower()
        theme = "light" if "light" in sel else "base"
        for name, value in TOKEN_RE.findall(body):
            if HEX_RE.fullmatch(value.strip()):
                themes[theme][name] = parse_hex(value)
    if not themes["base"] and not themes["light"]:
        raise ValueError(f"No hex-valued tokens found in {path}")
    return themes


def audit_theme(tokens, fallback, theme_name, pairs):
    merged = {**fallback, **tokens}
    results = []
    for fg_name, bg_name, required in pairs:
        fg, bg = merged.get("--" + fg_name), merged.get("--" + bg_name)
        if fg is None or bg is None:
            continue
        ratio = contrast_ratio(fg, bg)
        exempt = fg_name == "text-disabled"
        status = "exempt" if exempt and ratio >= required else ("pass" if ratio >= required else "fail")
        results.append(
            {
                "theme": theme_name,
                "pair": f"--{fg_name} on --{bg_name}",
                "ratio": round(ratio, 2),
                "required": required,
                "status": status,
            }
        )
    return results


def scan_sources(root):
    findings = []
    for path in sorted(Path(root).rglob("*")):
        if not path.is_file() or path.suffix.lower() not in SCAN_EXT:
            continue
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if any(hint in path.name.lower() for hint in TOKEN_FILE_HINTS):
            continue
        try:
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            continue
        for i, line in enumerate(lines, 1):
            for match in HEX_RE.finditer(line):
                findings.append({"file": str(path), "line": i, "value": match.group(0)})
    return findings


def print_table(results):
    if not results:
        print("No token pairs could be evaluated (check token names).")
        return
    header = f"{'THEME':<7} {'PAIR':<42} {'RATIO':>7} {'MIN':>5}  RESULT"
    print(header)
    print("-" * len(header))
    for r in results:
        marker = {"pass": "PASS", "fail": "FAIL", "exempt": "EXEMPT"}[r["status"]]
        print(f"{r['theme']:<7} {r['pair']:<42} {r['ratio']:>7} {r['required']:>5}  {marker}")


def main():
    parser = argparse.ArgumentParser(description="Audit design-token contrast and stray hex colors.")
    parser.add_argument("token_file", nargs="?", help="CSS file containing token definitions")
    parser.add_argument("--theme", choices=["base", "light", "all"], default="all")
    parser.add_argument("--pairs", help='Comma pairs "fg:bg" (tokens without --), optional ":min" suffix')
    parser.add_argument("--scan", metavar="DIR", help="Additionally scan a source tree for hardcoded hex colors")
    parser.add_argument("--allow-unsanctioned", type=int, default=0, help="Allowed hardcoded hex count (default 0)")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    if not args.token_file and not args.scan:
        parser.error("provide a token file and/or --scan DIR")

    pairs = DEFAULT_PAIRS
    if args.pairs:
        pairs = []
        for chunk in args.pairs.split(","):
            parts = chunk.strip().split(":")
            if len(parts) >= 2:
                required = float(parts[2]) if len(parts) > 2 else 4.5
                pairs.append((parts[0], parts[1], required))

    results, theme_names, scan_hits = [], [], []
    failed = False

    if args.token_file:
        try:
            themes = parse_token_file(args.token_file)
        except (OSError, ValueError) as exc:
            print(f"error: {exc}", file=sys.stderr)
            return 2
        selected = ["base", "light"] if args.theme == "all" else [args.theme]
        for name in selected:
            tokens = themes.get(name, {})
            if not tokens and name != "base":
                continue
            results.extend(audit_theme(tokens, themes["base"], name, pairs))
        failed = failed or any(r["status"] == "fail" for r in results)

    if args.scan:
        scan_hits = scan_sources(args.scan)
        if len(scan_hits) > args.allow_unsanctioned:
            failed = True

    if args.as_json:
        print(json.dumps(
            {"contrast": results, "hardcodedColors": scan_hits, "failed": failed},
            indent=2,
        ))
        return 1 if failed else 0

    if results:
        print_table(results)
        print()

    if args.scan:
        if scan_hits:
            print(f"Hardcoded colors outside token files: {len(scan_hits)} (allowed: {args.allow_unsanctioned})")
            for hit in scan_hits[:40]:
                print(f"  {hit['file']}:{hit['line']}  {hit['value']}")
            if len(scan_hits) > 40:
                print(f"  ... and {len(scan_hits) - 40} more")
        else:
            print("Hardcoded colors outside token files: 0")

    failures = [r for r in results if r["status"] == "fail"]
    if failures:
        print(f"\n{len(failures)} contrast failure(s). Fix token values — do not ship failing text pairs.")
    elif results:
        print("\nAll audited text pairs pass.")
    print("Overall: FAILED" if failed else "Overall: PASS")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
