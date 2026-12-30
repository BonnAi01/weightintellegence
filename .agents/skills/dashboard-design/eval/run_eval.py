#!/usr/bin/env python3
"""Deterministic evaluation harness: score agent outputs for the with/without protocol.

Usage:
  python3 eval/run_eval.py --outputs path/to/app                # score one output
  python3 eval/run_eval.py --baseline path/base --enhanced path/enh   # compare
  python3 eval/run_eval.py --self-test                          # verify the scorer itself
  python3 eval/run_eval.py --baseline b --enhanced e --json

Metrics (deterministic, no LLM):
  hallucinated_imports, unresolved_local_imports, placeholders, hardcoded_hex,
  state_coverage (loading/empty/no-results/error), a11y_signals, responsive_signals,
  duplicate_components, dependency_count, ui_systems, effect_libraries, routes, components.
"""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import project_analyzer  # noqa: E402
import ui_inventory  # noqa: E402

CODE_EXT = {".tsx", ".ts", ".jsx", ".js", ".vue", ".svelte"}
ALIASES = ("@/", "~/", "#/")
SKIP_EXT = {".css", ".scss", ".md", ".json", ".svg", ".png", ".jpg", ".webp", ".gif", ".ico", ".txt", ".yml", ".yaml", ".toml", ".woff", ".woff2"}
BUILTIN = {"react", "react-dom", "next", "vue", "svelte", "node:fs", "node:path", "fs", "path"}
PLACEHOLDER_PATTERNS = [
    r"lorem ipsum", r"\blorem\b", r"\bipsum\b", r"\buser\s?1\b", r"\buser\s?2\b", r"\bacme\b",
    r"\bfoo\s?bar\b", r"\bcompany\s?a\b", r"\btest\s+data\b", r"\bjohn\s+doe\b", r"\bjane\s+doe\b",
    r"\bexample\.com\b", r"\bplaceholder\s+text\b",
]
STATE_PATTERNS = {
    "loading": r"skeleton|animate-pulse|aria-busy|isLoading|<Spinner|spinner",
    "empty": r"empty[-_ ]?state|EmptyState|No [a-z]+ yet|Create your first|Get started",
    "no-results": r"no[-_ ]?results|No results|Clear filters|Clear all",
    "error": r"error\.tsx|ErrorBoundary|Something went wrong|Couldn't load|Retry|retry",
}
A11Y_PATTERNS = ["aria-label", "aria-current", "aria-sort", "aria-live", "aria-busy", "role=", "alt=", "focus-visible"]
RESPONSIVE_PATTERNS = [r"\bsm:", r"\bmd:", r"\blg:", r"\bxl:", r"\b2xl:", r"@media", r"useMediaQuery", r"@container"]


def _walk(root):
    root = Path(root)
    for path in root.rglob("*"):
        if path.is_file() and path.suffix.lower() in CODE_EXT and not any(p in ui_inventory.SKIP_DIRS for p in path.parts):
            yield path


def _read(path):
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def _resolve_local(root, spec):
    base = None
    for alias in ALIASES:
        if spec.startswith(alias):
            base = spec[len(alias):]
            break
    if base is None and spec.startswith("."):
        return "relative"  # resolved per-file in check_imports
    if base is None:
        return None
    for candidate_root in (root / "src", root):
        candidate = candidate_root / base
        for suffix in ("", ".tsx", ".ts", ".jsx", ".js", ".vue", ".svelte", "/index.tsx", "/index.ts", "/index.jsx"):
            if Path(str(candidate) + suffix).is_file():
                return "ok"
    return "missing"


def check_imports(root, pkg):
    deps = set((pkg.get("dependencies") or {})) | set((pkg.get("devDependencies") or {})) | set((pkg.get("peerDependencies") or {}))
    hallucinated, unresolved_local = [], []
    import_re = re.compile(r"""(?:from|import)\s+['"]([^'"]+)['"]""")
    for path in _walk(root):
        text = _read(path)
        for spec in import_re.findall(text):
            if spec.startswith(".") :
                target = (path.parent / spec).resolve()
                if target.suffix in SKIP_EXT:
                    continue
                candidates = [target] if target.suffix else [
                    Path(str(target) + ext) for ext in (".tsx", ".ts", ".jsx", ".js", ".vue", ".svelte")
                ] + [target / "index.tsx", target / "index.ts"]
                if not any(c.is_file() for c in candidates):
                    unresolved_local.append({"file": path.relative_to(root).as_posix(), "spec": spec})
                continue
            if spec.startswith(ALIASES):
                if _resolve_local(root, spec) == "missing":
                    unresolved_local.append({"file": path.relative_to(root).as_posix(), "spec": spec})
                continue
            root_pkg = "/".join(spec.split("/")[:2]) if spec.startswith("@") else spec.split("/")[0]
            if root_pkg in BUILTIN or root_pkg in deps or spec.endswith(".css"):
                continue
            hallucinated.append({"file": path.relative_to(root).as_posix(), "spec": spec})
    return hallucinated, unresolved_local


def scan_metrics(root):
    root = Path(root)
    files = list(_walk(root))
    joined = "\n".join(_read(p) for p in files)
    pkg = json.loads(_read(root / "package.json") or "{}")

    hallucinated, unresolved_local = check_imports(root, pkg)

    placeholders = []
    for pattern in PLACEHOLDER_PATTERNS:
        for match in re.finditer(pattern, joined, re.IGNORECASE):
            placeholders.append(match.group(0))
            if len(placeholders) >= 40:
                break

    hex_hits = []
    for path in files:
        name = path.name.lower()
        if any(hint in name for hint in ("token", "theme", "globals", "variables")):
            continue
        for line_no, line in enumerate(_read(path).splitlines(), 1):
            for match in re.finditer(r"#[0-9a-fA-F]{3,8}\b", line):
                hex_hits.append({"file": path.relative_to(root).as_posix(), "line": line_no, "value": match.group(0)})
    hex_hits = hex_hits[:60]

    states = {name: bool(re.search(pattern, joined, re.IGNORECASE)) for name, pattern in STATE_PATTERNS.items()}
    a11y = {attr: len(re.findall(re.escape(attr), joined)) for attr in A11Y_PATTERNS}
    responsive = sum(len(re.findall(pattern, joined)) for pattern in RESPONSIVE_PATTERNS)

    try:
        inventory = project_analyzer.analyze(root)
        framework = inventory["framework"]["name"]
        ui_systems = inventory["ui_system"]
        routes = len(inventory["routes"])
        components = len(inventory["existing_components"])
        names = [c["name"] for c in inventory["existing_components"]]
        duplicates = sorted({n for n in names if names.count(n) > 1})
        effect_libraries = sorted({lib for lib in ("aceternity", "react-bits", "beui") if lib in (inventory["registries"] or {})})
    except Exception:
        framework, ui_systems, routes, components, duplicates, effect_libraries = "unknown", [], 0, 0, [], []

    return {
        "root": str(root),
        "framework": framework,
        "dependency_count": len(pkg.get("dependencies") or {}) + len(pkg.get("devDependencies") or {}),
        "ui_systems": ui_systems,
        "effect_libraries": effect_libraries,
        "routes": routes,
        "components": components,
        "hallucinated_imports": hallucinated,
        "unresolved_local_imports": unresolved_local,
        "placeholders": placeholders,
        "hardcoded_hex": hex_hits,
        "state_coverage": states,
        "state_count": sum(1 for v in states.values() if v),
        "a11y_signals": a11y,
        "a11y_total": sum(a11y.values()),
        "responsive_signals": responsive,
        "duplicate_components": duplicates,
    }


LOWER_IS_BETTER = {"hallucinated_imports", "unresolved_local_imports", "placeholders", "hardcoded_hex", "duplicate_components"}
METRIC_KEYS = ["hallucinated_imports", "unresolved_local_imports", "placeholders", "hardcoded_hex",
               "state_count", "a11y_total", "responsive_signals", "duplicate_components", "dependency_count", "components"]


def _value(metrics, key):
    value = metrics[key]
    return len(value) if isinstance(value, list) else value


def compare(baseline, enhanced):
    rows = []
    for key in METRIC_KEYS:
        base_value, enh_value = _value(baseline, key), _value(enhanced, key)
        if base_value == enh_value:
            verdict = "same"
        elif key in LOWER_IS_BETTER:
            verdict = "enhanced-better" if enh_value < base_value else "baseline-better"
        else:
            verdict = "enhanced-better" if enh_value > base_value else "baseline-better"
        rows.append({"metric": key, "baseline": base_value, "enhanced": enh_value, "verdict": verdict})
    tally = {"enhanced-better": 0, "baseline-better": 0, "same": 0}
    for row in rows:
        tally[row["verdict"]] += 1
    return {"rows": rows, "tally": tally}


def _print_report(metrics, compare_result=None):
    print(f"output: {metrics['root']}")
    print(f"framework: {metrics['framework']} | deps: {metrics['dependency_count']} | ui systems: {', '.join(metrics['ui_systems']) or 'none'}")
    print(f"components: {metrics['components']} | routes: {metrics['routes']} | duplicate components: {metrics['duplicate_components'] or 'none'}")
    print(f"hallucinated imports: {len(metrics['hallucinated_imports'])}")
    for hit in metrics["hallucinated_imports"][:5]:
        print(f"    {hit['file']}: {hit['spec']}")
    print(f"unresolved local imports: {len(metrics['unresolved_local_imports'])}")
    print(f"placeholders: {len(metrics['placeholders'])} {sorted(set(metrics['placeholders']))[:5]}")
    print(f"hardcoded hex outside tokens: {len(metrics['hardcoded_hex'])}")
    print(f"state coverage: {metrics['state_count']}/4 {metrics['state_coverage']}")
    print(f"a11y signals: {metrics['a11y_total']} | responsive signals: {metrics['responsive_signals']}")
    if compare_result:
        print("\nbaseline → enhanced:")
        for row in compare_result["rows"]:
            print(f"  {row['metric']:<26} {row['baseline']:>4} → {row['enhanced']:<4} {row['verdict']}")
        print(f"  tally: enhanced-better={compare_result['tally']['enhanced-better']} "
              f"baseline-better={compare_result['tally']['baseline-better']} same={compare_result['tally']['same']}")


def self_test():
    samples = Path(__file__).resolve().parent / "samples"
    good = scan_metrics(samples / "good")
    bad = scan_metrics(samples / "bad")
    checks = {
        "good: no hallucinated imports": len(good["hallucinated_imports"]) == 0,
        "good: no placeholders": len(good["placeholders"]) == 0,
        "good: no hardcoded hex": len(good["hardcoded_hex"]) == 0,
        "good: state coverage >= 3": good["state_count"] >= 3,
        "good: a11y signals > 5": good["a11y_total"] > 5,
        "good: responsive signals > 3": good["responsive_signals"] > 3,
        "bad: flags hallucinated imports": len(bad["hallucinated_imports"]) >= 1,
        "bad: flags unresolved local imports": len(bad["unresolved_local_imports"]) >= 1,
        "bad: flags placeholders": len(bad["placeholders"]) >= 2,
        "bad: flags hardcoded hex": len(bad["hardcoded_hex"]) >= 3,
        "bad: state coverage <= 1": bad["state_count"] <= 1,
    }
    failed = [name for name, ok in checks.items() if not ok]
    for name, ok in checks.items():
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")
    print("SELF-TEST " + ("PASSED" if not failed else f"FAILED ({len(failed)})"))
    return 0 if not failed else 1


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Deterministic evaluation harness for dashboard-design outputs.")
    parser.add_argument("--outputs", help="Score a single output directory")
    parser.add_argument("--baseline", help="Baseline output directory (no skill)")
    parser.add_argument("--enhanced", help="Enhanced output directory (with skill)")
    parser.add_argument("--self-test", action="store_true", dest="self_test")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    if args.self_test:
        return self_test()
    if not args.outputs and not (args.baseline and args.enhanced):
        parser.error("provide --outputs, --baseline/--enhanced, or --self-test")

    if args.outputs:
        metrics = scan_metrics(Path(args.outputs))
        if args.as_json:
            print(json.dumps(metrics, indent=2))
        else:
            _print_report(metrics)
        return 0

    baseline = scan_metrics(Path(args.baseline))
    enhanced = scan_metrics(Path(args.enhanced))
    result = compare(baseline, enhanced)
    if args.as_json:
        print(json.dumps({"baseline": baseline, "enhanced": enhanced, "compare": result}, indent=2))
    else:
        _print_report(enhanced, compare_result=result)
        with open(Path(args.enhanced) / "eval-scorecard.json", "w", encoding="utf-8") as handle:
            json.dump({"baseline": baseline, "enhanced": enhanced, "compare": result}, handle, indent=2)
        print(f"\nscorecard written to {Path(args.enhanced) / 'eval-scorecard.json'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
