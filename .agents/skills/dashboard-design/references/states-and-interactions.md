# States, Feedback & Interaction Design

Read when wiring behavior or before QA. Rule of thumb: **for every element, ask "what happens when the user touches it, and what if it fails?"** If either answer is undefined, the component is unfinished. A UI that only exists in its happy state is a mockup.

## 1. State matrix (required coverage)

| Element | default | hover | active | focus-visible | disabled | loading | error | selected | empty |
|---|---|---|---|---|---|---|---|---|---|
| Button | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — |
| Input | ✓ | ✓ | — | ✓ | ✓ | — | ✓ | — | ✓ (placeholder) |
| Nav item | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ active | — |
| Table row | ✓ | ✓ | — | ✓ | — | — | — | ✓ | — |
| Card (clickable) | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — |
| Menu item | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — |
| Chart | ✓ | tooltip | — | — | — | ✓ | ✓ | — | ✓ |
| Page region | ✓ | — | — | — | — | ✓ | ✓ | — | ✓ |

Rule: define hover/focus together — anything hoverable must be focusable with an equivalent affordance (e.g., row actions that appear on hover must appear on focus-within).

## 2. Page-level state catalog

1. **First load** — layout-faithful skeletons; header/toolbar render immediately (never skeleton the whole page frame).
2. **Refresh with data** — keep existing data visible; subtle 2px indeterminate bar under the toolbar or a dimmed table; never blank a populated view.
3. **Mutation in progress** — local: button spinner + disabled (width locked); global: element-level busy state, not a page overlay.
4. **Empty (no data)** — explain the entity, one primary action, optional secondary. Copy names the entity ("No deals yet").
5. **No results (filters)** — different copy + "Clear filters". Never show creation CTAs when data exists but is filtered out.
6. **Error** — message formula: **what happened** + **why (likely)** + **what to do** + Retry. Scoped to the failed region; page-level error only if the shell itself failed. Never expose stack traces or raw codes to users (log them; show a support reference if needed).
7. **Permission / read-only** — "View only — ask an admin for edit access"; disable controls with tooltips explaining why, not silent failures.
8. **Offline / stale** — banner: "Showing cached data from 10:24" + Retry; queue mutations if feasible.
9. **Success confirmation** — inline check + toast; auto-dismiss; reversible actions get Undo instead of pre-confirmation.
10. **First-run/onboarding** — guided checklist or sample data (see `layout-and-shell.md`).

## 3. Feedback taxonomy

- **Immediate (<100ms)**: press states, checkbox toggle, hover. If input feels unresponsive, add optimistic UI, not spinners.
- **Toast** (results of async actions): 4s success / 5s info / 8s or sticky error, max 3, bottom-right, with an action when one is useful (Undo, View). Errors also render inline at the failure point — a toast alone is not error handling.
- **Inline validation**: on blur + on submit; never on every keystroke (except strength meters); one message per field, placed at the field.
- **Banner**: persistent conditions (degraded mode, billing warning, permission limits), dismissible if informational, not dismissible if it blocks action.
- **Confirm dialog**: destructive or irreversible only, with the entity named in the title/body and the specific consequence stated. Reversible → do it + Undo toast.
- **Type-to-confirm**: only for catastrophic actions (delete workspace, purge data) — require typing the resource name; never for routine deletes.

## 4. Optimistic UI

Use for: toggles, renames, inline status edits, drag/drop reorder, checking items, follow/star.
Pattern: apply local state immediately → send request → on failure revert + error toast ("Couldn't save — reverted") + keep focus at the element. Do **not** use for: anything with server-computed results (totals that will disagree), payments, or destructive bulk operations.

## 5. Loading hierarchy (prefer top items)

1. Skeletons matching final layout.
2. Inline spinners inside the mutated control (button 14–16px, 0.8–1s rotation, accent stroke).
3. Progress bar for known-duration/known-size (uploads).
4. Full-region loader only for first paint of an unmeasured region.
Never: full-screen overlays for partial updates, spinners without context, or skeleton + spinner together.

## 6. Motion catalog

| Interaction | Property | Duration | Easing |
|---|---|---|---|
| Hover/press | bg/border/color | 100–120ms | ease-out |
| Tooltip in/out | opacity (+2px) | 120/80ms | ease-out/in |
| Dropdown/popover | opacity + translateY(4–6px) + scale(.98→1) | 150–160ms | ease-out |
| Modal | opacity + scale(.96→1) | 200ms in / 140ms out | ease-out/in |
| Drawer | translateX(24px→0) + opacity | 220ms in / 160ms out | ease-out/in |
| Tabs indicator | translateX | 160ms | ease-out |
| Toast enter/exit | translateY(8px) + opacity | 180/120ms | ease-out/in |
| New list item | opacity + translateY(4px) | 160ms, once | ease-out |
| Skeleton pulse | opacity .5→.8 | 1.5–2s loop | ease-in-out |

Rules: transform/opacity only; exits faster than entrances; no springs/bounce; no animation on scroll-in for data views; a user-triggered action's animation must never delay the result (feedback is immediate, animation is decoration on top). Under `prefers-reduced-motion: reduce`: opacity-only ≤80ms, no transforms, no pulses.

## 7. Focus & overlay management

- Opening an overlay: lock background scroll, move focus to the first meaningful element, trap Tab/Shift+Tab.
- Closing (Esc, cancel, completion): restore focus to the triggering element — always.
- Menus: arrow keys + typeahead; Escape closes and returns focus; opening does not steal scroll position.
- Forms: Enter submits; submit errors move focus to the first invalid field; success returns focus sensibly (not to the top of the page).
- Skip-link to main content on keyboard nav for the shell.
- After async updates (filtering, deletion), announce via `aria-live="polite"` ("342 results, sorted by value").

## 8. Copy patterns

| Situation | Bad | Good |
|---|---|---|
| Empty | "No data" | "No deals yet — start by adding your first deal, or import from a CSV." |
| Error | "Error 500" | "Couldn't load companies. This is usually temporary. Retry, or contact support with ref #8f2a." |
| Destructive | "Are you sure?" | "Delete 3 companies? Their deal history will be removed. This can't be undone." |
| Permission | "Forbidden" | "You need admin access to export. Ask an admin to enable it." |
| Loading slow | "Please wait..." | "Loading companies…" / "Importing 1,240 rows — this can take a minute." |

Tone: direct, calm, specific, sentence case, no exclamation marks, no jokes in error paths. Buttons are verbs and name their object.

## 9. Interaction QA

- Every interactive element has hover + focus-visible + pressed feedback; every async control has a loading state; every failure has a visible recovery path.
- Tab order is logical; nothing traps focus unintentionally; overlays behave per §7; Esc closes the topmost layer only.
- Reversible destructive actions offer Undo; irreversible ones confirm with the entity named.
- Timings within the catalog; nothing animates longer than 300ms; reduced-motion verified.
- The page never blanks during refresh; skeletons match final dimensions.
- Every empty/error/no-results state reachable via a quick simulation (clear data, filter nonsense, fail the request) and looks intentional.
