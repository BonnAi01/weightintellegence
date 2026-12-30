# Evaluation Protocol

Purpose: measure whether the dashboard-design skill actually improves agent output. Claims about quality must be backed by repeatable runs, not inspection.

## Setup

- Starter project: a real-ish app with an existing UI system (use `tests/fixtures/next-shadcn-app` for smoke runs; a production-like repo for serious evals).
- Two conditions, identical prompt, identical starter:
  - **BASELINE**: agent runs with no dashboard-design skill available.
  - **ENHANCED**: agent runs with the skill installed and its workflow available.
- One prompt per run; fresh agent context per run; do not let runs see each other's output.
- Prompts live in `eval/prompts.json` (8 prompts). Each names its expected pattern and success criteria.

## Run procedure

1. Branch/copy the starter per condition: `cp -r starter baseline/` and `cp -r starter enhanced/`.
2. Run the prompt in the baseline directory. When finished, freeze the output (no manual cleanup).
3. Run the same prompt in the enhanced directory. Freeze.
4. Score both: `python3 eval/run_eval.py --baseline baseline --enhanced enhanced`.
5. Scorecard lands in `enhanced/eval-scorecard.json`; keep it with the run artifacts.
6. Optionally add the qualitative rubric below (reviewer-assessed).
7. Classify every deviation with `eval/failure-taxonomy.json` and fix the owning layer before the next run.

## Deterministic metrics (run_eval.py)

| Metric | Direction | What it catches |
|---|---|---|
| hallucinated_imports | lower | packages imported but not in package.json (API hallucination / dependency not installed) |
| unresolved_local_imports | lower | imports to files that do not exist (invented components) |
| placeholders | lower | lorem ipsum, Acme, User 1, example.com (data realism) |
| hardcoded_hex | lower | colors outside token/theme files (design-system discipline) |
| state_count | higher | loading/empty/no-results/error present in source |
| a11y_total | higher | aria/role/alt/focus-visible signal count |
| responsive_signals | higher | breakpoint classes, media/container queries |
| duplicate_components | lower | two Card/Button/Table implementations |
| dependency_count | context | total deps; judge alongside ui_systems (no second system) |
| components / routes | context | implementation completeness |

The harness is deliberately conservative: it measures presence, not beauty. A high score does not prove good design; a low score does prove specific defects. Treat `enhanced-better` on ≥6 of the 9 directional metrics as the working bar, and investigate any `baseline-better`.

## Qualitative rubric (reviewer, 1–5 each)

Score both outputs blind (hide which is which):

1. **Hierarchy** — can you find location, what matters, and the primary action in 2 seconds?
2. **Density fit** — does the surface match the product type (compact data UI vs comfortable settings)?
3. **Component consistency** — one system, consistent radii/spacing/typography; no demo-styled imports.
4. **State completeness** — are loading/empty/no-results/error visibly designed, not accidental?
5. **Responsive behavior** — does it restructure (sheets, priority columns, stacked cards) or just shrink?
6. **Data realism** — would a domain expert believe the numbers and relationships?
7. **Calm** — intensity/motion within budget; nothing competes with the data.
8. **Code quality** — typed, reusable, no duplicated primitives, readable structure.

## Self-test

`python3 eval/run_eval.py --self-test` scores the bundled `eval/samples/{good,bad}` fixtures and must print `SELF-TEST PASSED`. Run it after any change to the harness.

## Reporting

For each run record: prompt id, condition, scorecard JSON, rubric scores, reviewer notes (3 bullets max), and failure classifications with their owner layers. A skill change is justified only by a metric or rubric delta with the deterministic suite still green.
