# Screenshot Critic — Capture, Critique, Fix

Read when a browser/screenshot tool exists — and as the acceptance gate for visually significant work.

**If browser/screenshot tooling is available, the agent MUST use it.** Do not declare completion after code compiles. Compiling is the floor.

## 1. The loop (mandatory when tooling exists)

```
IMPLEMENT → RUN APP → CAPTURE DESKTOP (1440)
           → CAPTURE NARROW DESKTOP (1024)
           → CAPTURE MOBILE (390)
           → CRITIQUE (see §3)
           → FIX
           → CAPTURE AGAIN
```

Repeat until no critical/high findings remain. If tooling does not exist, perform the same checks statically on markup/CSS and **state explicitly** that visual verification was code-level only.

## 2. Three-pass refinement

Do not polish micro-details before macro issues. Run the passes in order:

**PASS 1 — MACRO**: layout, hierarchy, grid, focal point, card proportions, screen balance, structure fit (does the blueprint story read top-to-bottom?), empty/loading silhouettes.
**PASS 2 — SYSTEM**: spacing rhythm, typography roles, surfaces, borders, density, charts, tables, states, responsive transitions.
**PASS 3 — MICRO**: icon alignment, badge sizing, hover/focus, truncation, numeric precision, tooltips, copy, animation timing.

Each pass is single-property-focused across the whole screen, not targeted nits. Finish a pass before starting the next.

## 3. Finding format (highest impact first)

```json
{
  "category": "visual-hierarchy",
  "severity": "high",
  "location": "top metrics",
  "observation": "all four metrics have identical visual weight",
  "reason": "the primary business metric is not visually dominant",
  "fix": "promote the primary metric into the main analytics surface and reduce secondary metrics to a compact strip",
  "confidence": "high"
}
```

Categories: visual-hierarchy · composition · spacing · typography · color-contrast · density · states · data-viz · tables · responsive · interaction · accessibility · product-realism · genericness. Severities: critical / high / medium / low.

Sort findings by (severity, impact). Fix the top findings, re-capture, repeat. Report unresolved findings honestly with reasons.

## 4. Genericness recovery (when the critic flags "generated-looking")

Map findings to `engine/anti-generic.json` ids and apply the recovery playbook — **never add decoration**:

1. KPI_ROW_DEFAULT → promote the primary metric, flatten the rest into a strip or drop the row.
2. REPEATED_CARD_ANATOMY → merge into one grouped surface with a shared header.
3. CARD_SOUP → remove boundaries that carry no meaning; dividers + section titles.
4. EQUAL_WEIGHT → assign visual_weight; one dominant element per region.
5. UNIFORM_GRID → asymmetric span for the primary surface.
6. GLASS_EVERYWHERE / GRADIENT_ABUSE / GIANT_RADIUS → flatten, tokenize, radius ladder.
7. FAKE_DATA → regenerate with `scripts/seed_data.py` (correlated invariants).
8. DECORATIVE_MOTION → delete motion that communicates nothing.

## 5. Critic checklist (per capture)

- 2-second test: where am I, what matters, primary action — all findable instantly.
- Squint test: nothing competes with the primary surface; one accent in use.
- Story test: the information story order from `engine/stories.json` reads top-to-bottom.
- Card test: can any boundary be removed without losing meaning?
- Density test: per-region density still matches the plan.
- Gutter/alignment test: shared left anchors; numeric right anchors; no near-miss paddings.
- State test: loading/empty/no-results/error captured or explicitly out of scope.
- Mobile test: primary workflow completable at 390; context demoted, not deleted.
- Grayscale test: hierarchy survives without hue.
- Coherence test: if library names were hidden, does it read as one product?

## 6. Reporting

End with: captures taken (viewports), top findings with status (fixed / accepted), unresolved findings with reasons, and whether the final capture passes the ship checklist in `references/visual-qa.md` §6.
