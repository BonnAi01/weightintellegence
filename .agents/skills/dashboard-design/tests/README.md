# Tests

Deterministic regression suite for the knowledge system. It runs offline and fast (stdlib Python only).

```bash
python3 tests/run_tests.py          # full suite
python3 tests/run_tests.py -v       # verbose
```

## What is covered

| Area | Tests |
|---|---|
| Project analysis | `next-shadcn-app` (Next 15 + Tailwind v4 + shadcn + registries + tokens + components + routes), `vite-mui-app` (Vite + MUI + react-router), `plain-css-app` (no Tailwind, CSS tokens with dark theme) |
| Project-first selection | CRM table reuse beats catalog candidates; command palette reuses project `Command`; dedupe prevents recommending an item the project already has |
| Budget enforcement | Dense-enterprise context penalizes visual intensity above the budget, with a reason recorded |
| Six product scenarios | `tests/scenarios.json`: CRM, AI agent, financial, operations, settings, data-heavy table — each asserts action, candidate presence and top-of-budget behavior |
| Composition | All 8 recipes resolve with zero unresolved required slots and full baseline states; the CRM table slot resolves to the project component |
| Refresh safety | Merge adds new items, preserves manual fields, deprecates missing auto items, and produces schema-valid skeleton items |
| Knowledge integrity | Catalog validation passes; every requirement capability has at least one candidate; install commands are registry-shaped; no embedded source code; SKILL.md references all resolve |
| Design tokens | WCAG contrast audit passes for both themes |

## The with/without evaluation (for humans or agent harnesses)

The suite above guards the *engine*. To evaluate the *skill's effect on agent output* (the "WITH vs WITHOUT" comparison from the upgrade brief), run the six scenarios as live tasks:

1. **Without**: give an agent the scenario prompt only ("Build a CRM dashboard for …") with no skill.
2. **With**: same prompt, with this skill installed and available.
3. Compare: component reuse, API correctness (do imports/props exist?), visual consistency, dependency additions (`git diff package.json`), state coverage, responsive behavior, design quality, code quality.
4. A quick objective slice: run `scripts/project_analyzer.py` + `scripts/component_selector.py` on both outputs and count (a) duplicated primitives, (b) unverified external imports, (c) new dependencies, (d) missing states.

The deterministic suite should pass before any such run, and again after — it is the regression floor.

## Adding a fixture

Fixtures are miniature but real-shaped projects under `tests/fixtures/`. Keep them representative (dependency lists drive detection), and add assertions in `run_tests.py` for the behaviors the new fixture exercises.
