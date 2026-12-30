# Live Provider Evaluation — 21st.dev

Purpose: determine whether live discovery actually improves generated output. No quality claim is valid without this evidence.

## Protocol (A/B)

Run the same task twice against the same starter repo, model, prompt and time budget:

| Arm | Configuration |
|---|---|
| A | provider disabled (`provider_search.py` short-circuit: no live searches; static + project + custom only) |
| B | provider enabled (plan queries → search → shortlist → retrieve top 1–2 → adapt) |

Record from `provider_search.run_search(...)["telemetry"]` (arm B) and from the build itself (both arms):

- queries issued, results returned, items shortlisted, items retrieved, items installed
- items rejected with reasons (functional, visual, dependency, collision, access)
- quota state at start/end (`provider_state`)
- dependencies added, files added, files replaced
- compile/typecheck result
- state coverage, a11y signals, responsive signals (`eval/run_eval.py`)
- final screenshots at 1440 / 1024 / 390 and the critic findings (`references/screenshot-critic.md`)
- visual coherence judgement: "does any component look foreign?" (yes/no per surface)

## Scenarios

1. AI agent dashboard (expectation: provider helpful for execution trace/inspector)
2. Financial analytics (expectation: provider helpful for distinctive chart/breakdown sections)
3. Developer API monitoring (expectation: modest; static catalog usually sufficient)
4. CRM (expectation: provider rarely needed; project table/forms win)
5. Project management (expectation: provider only for board/detail specialties)
6. Settings (expectation: provider should not be searched; primitives only)

The hypothesis is directionally: **provider value grows with specialization and polish requirements, and approaches zero for primitive-heavy CRUD surfaces**.

## Watermelon B/A/B (composition evaluation)

Same protocol, different hypothesis: Watermelon should improve **composition quality**, not component count.

| Arm | Configuration |
|---|---|
| A | Watermelon disabled (blueprint + project/static/21st only) |
| B | Watermelon enabled (scope-routed references → grammar extraction → blueprint refinement) |

Compare generated output on: screen composition, focal point clarity, card reduction (fewer wrappers for the same information), section relationships, section order vs the information story, responsive transformation, visual coherence, dependency count, a11y, implementation completeness. Also record reference telemetry: queries issued, references retrieved, grammar confidence, corroborating/conflicting references, whether any grammar was copied literally (must be zero).

**Failure signal**: if Watermelon ON yields more external components, more dependencies or more visual noise without a measurably better composition, the integration has failed for that scenario — report it.

## Anti-fabrication rule

Until arms A and B have been run on real generated output and scored, report provider capability and process metrics only — never "UI quality improved".
