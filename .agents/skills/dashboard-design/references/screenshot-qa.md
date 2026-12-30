# Screenshot-Driven Visual QA

Read after implementing (Phase 7) and whenever a browser tool is available. UI quality is verified by looking at renders, not by reading code. If no browser tooling exists, run the same checklist statically over markup/CSS and say so in the final report.

## The loop (browser-equipped agents)

```
1. Start the dev server (project's own command; note the URL)
2. Open the target routes
3. Capture screenshots: 1600, 1280, 768, 390 (full page + viewport)
4. Inspect each capture against the checklist below
5. Classify every finding with engine/qa-issues.json issue types
6. Fix the top findings (critical → high → medium)
7. Re-capture the changed view; repeat until no critical/high findings remain
8. Close the loop: 2-second test + squint test on the final capture
```

Capture tooling (use what the environment has): Playwright (`npx playwright screenshot --viewport-size=1280,800 <url> out.png`), Puppeteer script, an MCP browser tool, or the project's visual-test suite, or manual screenshots if the agent is operated by a human. The method matters more than the tool.

## Capture matrix

| Views | Why |
|---|---|
| Primary list/table route (1280) | Density, alignment, numeric columns, row states |
| Same route at 768 and 390 | Priority-column strategy, toolbar wrapping, touch targets |
| Detail/drawer open at 1280 | Overlay spacing, focus, rail collapse |
| Loading state (throttle network or force skeleton) | Layout-faithful skeletons, no CLS |
| Empty state (fresh account or cleared data) | Copy + action, not blank regions |
| Error/no-results (kill API or filter nonsense) | Recovery paths visible |
| Dark + light (if both supported) | Surface ladder, contrast, borders |

## Checklist per capture

1. **Orientation** — where am I (nav active state, breadcrumb); what page (title); can I find the primary action in 2s.
2. **Alignment** — title / toolbar / table first column share one left origin; numbers share a right edge; card titles align; icons optically centered.
3. **Vertical rhythm** — spacing steps feel equal within a column; section gaps larger than intra-section gaps; nothing off-scale.
4. **Density** — rows 40–52px; no giant empty bands in data surfaces; header sizes restrained (no hero headings in-app).
5. **Table quality** — sticky header while scrolling; truncation + tooltip; hover row state; status badges restrained; currency/date/number formatting consistent per column.
6. **Typography** — ≤6 size/weight combos; numbers tabular; muted text readable; no wrapped titles.
7. **Contrast** — run `scripts/contrast_audit.py` in addition to the visual check; badges and muted metadata included.
8. **Component consistency** — one button family, one dialog, one toast; radii/borders/shadows consistent across similar components; retrieved components match the project's tokens.
9. **Hierarchy** — one dominant region; secondary and tertiary elements quieter; nothing competes with data.
10. **Overflow / clipping** — no horizontal page scroll (tables scroll internally); tooltips/menus not clipped; sticky elements don't overlap content.
11. **Whitespace** — deliberate, not accidental: consistent page padding; no orphan areas; empty regions read as intentional.
12. **Responsive behavior** — restructure, not shrink: sheets for filters, priority columns, stacked cards at 390; sidebar rail/drawer behavior; ≥40px touch targets.
13. **States** — loading/empty/no-results/error visibly designed, not accidental; refreshing keeps data.
14. **Motion** — nothing animates ambiently; transitions ≤300ms; reduced-motion verified once.
15. **Decoration audit** — every gradient/shadow/effect earns its place; intensity budget respected (≤1 element at top of budget per viewport).
16. **Realism** — read 10 rows aloud; no placeholders, correlated values, plausible dates.

## Fix-loop discipline

- Fix findings classified **critical** (contrast, accessibility) and **high** (alignment, overflow, responsive, state coverage) first.
- Re-capture only the affected views after each fix; do a final full pass at the end.
- A "finding" without a screenshot reference is not actionable — describe what was seen and where.
- Record what could not be verified (e.g., no dark-mode data) in the handoff note instead of assuming it passes.

## Static fallback (no browser)

Run the same checklist against the code: grep for the mechanical signals (`visual-qa.md` §2), inspect the responsive class strategy per breakpoint, verify state branches exist in the component tree, and run `contrast_audit.py`. State clearly in the report: "visual QA performed statically; screenshots not captured."
