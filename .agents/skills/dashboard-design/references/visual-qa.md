# Visual QA & Polish

Read before declaring any UI complete — and when reviewing/redesigning existing UI. QA is not "looks good to me"; it is a sequence of narrow passes, each checking one property, plus mechanical checks that catch what eyes miss.

## 1. Method

Work in **single-property passes** over the whole screen: spacing → alignment → typography → color → states → copy → responsive. Multi-property editing (fixing whatever you notice next) reliably leaves inconsistencies. Between passes, when a renderer/screenshot tool exists, re-render at 1280 and inspect; otherwise re-read the code diff with the pass in mind.

If a browser/screenshot tool is available: follow the capture loop in `references/screenshot-qa.md` — render at **390 / 768 / 1280 / 1600**, screenshot, inspect each, classify findings with `engine/qa-issues.json`, fix, re-capture. Then run the three-pass refinement and critic format in `references/screenshot-critic.md` before declaring done. If no tooling exists, state that visual verification was code-level only and run the static fallback described there.

## 2. Mechanical checks (run these, don't eyeball)

```bash
# 1. Hardcoded colors outside token files (expect zero)
rg -n "#[0-9A-Fa-f]{3,8}\b|rgb\(|hsl\(" src --glob '!**/tokens*' --glob '!**/*.svg'

# 2. Off-scale spacing (expect zero outside documented exceptions)
rg -n "(gap|padding|margin)[^;]*:.*\b(5|7|9|11|13|15|17|18|22|26|28|30|34|38|44|52|56)px" src

# 3. Placeholder data (expect zero)
rg -ni "lorem|ipsum|user ?[0-9]|acme|foo ?bar|company ?a\b|test ?data|example\.com" src

# 4. !important / inline styles in components (expect zero)
rg -n "!important|style=\{\{" src

# 5. Contrast & token audit (use `py` instead of python3 on Windows)
python3 scripts/contrast_audit.py path/to/design-tokens.css --scan src

# 6. Knowledge system still valid (when catalogs/recipes were touched)
python3 scripts/catalog_validate.py

# 7. Every external import exists and resolves (typecheck catches invented APIs)
npx tsc --noEmit            # or the project's typecheck script
```

## 3. Visual passes

**Spacing pass** — same relationship ⇒ same gap, everywhere: card padding identical across the page; field gaps 16; group gaps 24–32; button padding identical per variant. Nothing off-scale. No "almost aligned" paddings (15 vs 16).

**Alignment pass** — trace the vertical anchors: page title, description, toolbar first control, first table column text, card titles all share one left x. Numeric columns share one right edge. Icon-only buttons optically centered (adjust padding ±1–2px if needed). Cards in a row share the same top/bottom edges. Table row content vertically centered (not baseline-ledge).

**Typography pass** — no more than 6 size/weight combos on screen; every role uses its scale entry; all numbers tabular; truncation with tooltip where needed; no orphan/wrapped titles; line lengths ≤80ch for prose; hierarchy check with unfocused eyes: title > section > body > meta reads in the right order.

**Color pass** — one accent; status colors used only for status; muted text still readable (not below 4.5:1 where informative); no color-only meaning; dark surfaces ladder correctly (background < surface < elevated); hover states visible but not loud; grayscale test passes (hierarchy survives without hue).

**State pass** — physically exercise: hover every row/button/nav; tab through the entire page (focus ring on every stop, correct order); open/close every overlay (traps + restores focus, Esc works); trigger loading, empty, no-results, error, disabled, read-only; confirm destructive flow copy names the entity; check button loading locks double-submit.

**Copy pass** — sentence case everywhere; buttons are verbs with objects; no lorem/placeholder; error messages follow the what/why/what-to-do formula; empty states name the entity and the next step; dates/currency formatted via `Intl`; consistent terminology (one word per concept product-wide: "deal" never alternates with "opportunity").

**Responsive pass** — 390/768/1024/1280/1600: no horizontal page scroll; tables use the priority strategy (scroll/collapse), not clipping; toolbars wrap or collapse to sheet; drawers/dialogs become sheets on mobile; sidebars rail/drawer; touch targets ≥40px; text doesn't reflow into overlap or orphan lines; KPI grids reflow 4→2→1.

## 3b. Component-intelligence & adaptation passes

Run these whenever third-party components were retrieved or the project had existing components to reuse.

**Reuse audit** — list every primitive rendered on the surface (button, dialog, table, toast, badge…). Each should resolve to exactly one implementation: a project component or a single library item. Two implementations of anything (two toast systems, a second modal, a local Button next to `components/ui/button.tsx`) is a bug: consolidate. Verify with the analyzer + a quick grep of imports.

**API audit** — every import of a non-project component must trace to a fetched/verified item: `npx shadcn@latest view <item>` output, the item JSON, or the raw source file you actually read. Check that props/variants used in JSX exist in that source. Typecheck (`tsc --noEmit`) or build must pass — "it compiles" is the floor, not the goal, but an invented prop fails here.

**Adaptation audit** — for each retrieved component compare against the design system:
- No foreign colors/classes: no palette classes like `bg-zinc-800`, no hardcoded hex, no library-specific CSS variables left in place.
- Radius/border/shadow/control-height match the project's scale.
- Density matches the product tier (compact rows/controls where required).
- Missing states were added: hover/focus/disabled/loading/error/empty.
- Demo content and demo-only props removed; unused variants pruned.
- Reduced-motion fallback present for anything animated.

**Intensity audit** — count visual-intensity ≥3 elements per viewport. More than one (or any, in a dense-enterprise core surface) fails the budget from `references/library-selection.md`. Verify with fresh eyes on a screenshot, not from the component list.

**Motion audit** — every animation answers "what does it communicate?" Transitions ≤300ms; transform/opacity only; exits shorter than entrances; no infinite ambient animation in the product; `prefers-reduced-motion` verified in the browser/emulation.

**Dependency audit** — `git diff package.json`: zero new dependencies unless each was justified in one line. No second icon/chart/animation/UI library. Chart configs and heavy effect components lazy-loaded where the stack allows.

**Consistency audit** — the new surface next to the oldest existing surface in the product: same radius, spacing rhythm, color roles, type scale, table density. If they look like two products, the adaptation failed.

## 4. Anti-pattern master table

| # | Anti-pattern | Why it fails | Replace with |
|---|---|---|---|
| 1 | Rainbow badges/statuses | Color noise, no hierarchy, colorblind issues | ≤5 semantic hues, neutral default |
| 2 | Radius >16px on containers | Toy-like, fights enterprise tone | 6/10/14 ladder |
| 3 | Pure black + pure white | Harsh halation, harsh contrast | `#0B0B0C` / `#ECECEF` ladder |
| 4 | Shadow on every card | Muddy depth, cheap feel | borders now, shadows on overlays |
| 5 | Gradients for decoration | Distracts from data | Flat surfaces, one accent |
| 6 | Glassmorphism everywhere | Legibility + contrast failures | Flat with clean borders |
| 7 | Two primary buttons per view | Competing actions | One primary; rest quiet |
| 8 | Hero/oversized heading in-app | Wastes density, pushes data down | 20/28 page title |
| 9 | Giant whitespace in data UI | Scanning cost, scroll cost | Density tier + on-scale gaps |
| 10 | Card-in-card-in-card | Visual nesting noise | Flatten, dividers + section titles |
| 11 | 15-item navigation | Unfindable, cognitive overload | ≤9 grouped items, search/⌘K |
| 12 | Centered/proportional numbers | Columns don't scan | Right align + `tabular-nums` |
| 13 | Full-page spinner | Layout thrash, feels slow | Skeletons at final size |
| 14 | Placeholder data | Kills credibility instantly | Seeded domain-realistic data |
| 15 | Icon-only uncommon actions | Unknowable affordance | Icon + label, or tooltip+aria |
| 16 | Confirm-free destructive | Data loss | Confirm with entity name / Undo |
| 17 | Zebra + borders + hover lines | Over-signaled rows | Border-subtle + hover only |
| 18 | Off-scale spacing/type | Subtle amateur signal | Snap to scale |
| 19 | Mixed icon families/weights | Incoherent | One family, one size ladder |
| 20 | Duplicate components per page | Drift + maintenance | Extend primitive variants |
| 21 | Inverted light theme as dark | Washed grays, bad contrast | Designed dark ladder |
| 22 | Fake charts, meaningless viz | Decorative, misleading | Chart answers a question or delete |
| 23 | Desktop-only layout | Broken on half of usage | Breakpoint behaviors planned |
| 24 | Animations everywhere | Distracts, feels cheap | Motion catalog only |
| 25 | Unlabeled inputs / icon-only nav | A11y failure | Labels + aria |
| 26 | Contrast below 4.5:1 | Unreadable for many | Token audit script |
| 27 | Second primitive system "just for this one page" | Double maintenance, inconsistent behavior | Project-first: extend existing variants |
| 28 | Retrieved component shipped with demo styling | Foreign look breaks the design system | Adaptation pass §3b before shipping |
| 29 | Importing props/variants that don't exist (guessed API) | Runtime breakage, wasted cycles | Verify source via view/raw/MCP first |
| 30 | Intensity pile-up (shader bg + animated cards + glowing borders) | Amateur, unreadable, slow | Intensity budget; one top-budget element max |
| 31 | Rare UI decoration spam (several orbs/gravity letters on one page) | Motion noise, reads as a demo | At most one decorative accent per surface (`RARE_UI_DECORATION_SPAM`) |
| 32 | Swapping a working project sidebar for an animated one | Lost navigation conventions + a11y regressions | Keep the nav architecture (`RARE_UI_SIDEBAR_REPLACEMENT`) |
| 33 | Rare UI orbs/nav layered over beUI/Aceternity effects | Competing motion systems, incoherent | Rare UI utility accents only; one effect layer (`RARE_UI_LIBRARY_MIXING`) |
| 34 | Decorative animation inside dense analytics | Distracts from data, spends the motion budget | Utility items only (`RARE_UI_ANALYTICS_NOISE`) |
| 35 | Adding Rare UI's counter/bell/stepper when the project has one | Duplicated primitives and behavior drift | Project-first: reuse the existing component (`RARE_UI_COMPONENT_DUPLICATION`) |

## 5. "Amateur tells" quick scan

Looking for any of these? Fix immediately:
- A table where one column's text touches the next column's edge.
- Two different grays for borders on the same screen.
- A button with different horizontal padding than its neighbor.
- Row hover that changes text color but not background (or neither).
- A "Cancel" that closes without warning when data is dirty.
- Empty state that says "No data" with no action.
- Chart axes in library-default purple/teal hues.
- An avatar that letter-falls-back to a random background per render.
- Focus outline removed somewhere "because it looked bad".
- Timestamps in three formats on one page ("2d ago", "March 12th", "2025-03-12").

## 6. Final ship checklist

1. Design Brief + token decisions existed before code; assumptions stated to the user.
2. Mechanical checks §2 clean; `contrast_audit.py` passes.
3. All §3 passes completed; issues fixed and re-rendered.
4. Every list/table: loading, empty, no-results, error, permission states implemented.
5. Keyboard walkthrough completed: focus visible, logical order, overlays correct, Esc works.
6. Responsive renders at 390/768/1280/1600 with no clipping/overflow/overlap.
7. Data realism read-aloud test passes; formatting centralized.
8. Nothing dead: every control produces a visible result or explains its disabled state.
9. 2-second test passes per page: location, what matters, primary action.
10. Grayscale test passes; accent and status colors restrained.
11. Self-review question answered honestly: credible as a daily-use professional product?
12. Project was analyzed; existing components reused; no duplicated primitives; one foundation + ≤1 effect layer (§3b reuse audit).
13. Every external component verified against its real source; typecheck/build passes; zero invented imports (§3b API audit).
14. Retrieved components adapted to tokens/density/states; nothing looks like its demo (§3b adaptation audit).
15. Intensity and motion budgets respected; dependency diff contains no unjustified additions (§3b intensity/motion/dependency audits).

If any line fails: fix, re-render, re-check that pass — do not ship.
