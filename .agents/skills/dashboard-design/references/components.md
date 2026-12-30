# Component Rules

Read before Phase 4 and whenever building a control. Two disciplines: (1) compose from primitives — never re-style a control per page; (2) every component defines its states up front, not as an afterthought.

**Composition discipline**
- Inventory existing primitives first. If a variant is needed, add it to the primitive's variant map — a new component is the last resort, not the first.
- One variant API shape across the library: `variant`, `size`, `disabled`, `loading` — typed, mapped, not boolean soup.
- Every interactive primitive owns its own hover/focus/disabled/aria behavior so pages never reimplement it.
- Sizes come in the 3-step ladder: `sm 28 · md 32 · lg 36` (compact tier shifts down ~2px). One control family, one ladder.

---

## Button

Hierarchy (never more than one primary per view):
`primary` filled accent (the one core action) · `secondary` surface + border (common alternative) · `ghost` hover-only bg (toolbar/table actions) · `danger` filled red (destructive confirm only) · `link` text-accent (inline navigation).

Anatomy: height 28/32/36; padding-x 10/12/14; radius 6; icon 14–16px; icon-label gap 6–8; font 13/500 (sm 12.5). States: hover (accent-hover / surface-hover / border-strong), active (one step darker + 0.5px translate down or none — pick one product-wide), focus-visible ring, disabled (40% opacity, `not-allowed`, still ≥3:1 border), loading (spinner replaces or precedes label, width locked, click ignored, `aria-busy`).
Don't: vary radius/padding per instance; stack 3+ buttons without hierarchy; use primary for Cancel.

## IconButton
32×32 (sm 28), radius 6, ghost by default. Requires `aria-label` and a tooltip (visible on hover **and** keyboard focus). Icon 16px. Use for row actions, toolbar utilities, icon-only affordances with obvious meaning (close, more). Uncommon actions get icon + label.

## Badge / StatusDot

- Shape: height 20–22, padding 6–8, radius 5–6 (pill only if the design language is explicitly pill-based), font 11–12/500.
- Color: subtle status recipe from `design-system.md` (≈14% alpha bg + solid text). Neutral (`surface-active` + `text-secondary`) is the default for non-status tags.
- With dot: 6px dot + label, dot in the solid status color — dot + text is the colorblind-safe pattern; the dot alone is not.
- Content: 1–2 words ("Active", "At risk", "Enterprise"). Numbers in counters are tabular.
- Don't: rainbow-fill every tag; use badges as buttons (make clickable tags proper chips with hover + remove affordance); exceed ~5 hues on a view.

## Avatar
Sizes 20/24/32/40 (table 24, nav 24, detail header 40). Circle, image with `alt`, initials fallback on a deterministic neutral background (hash the name; don't randomize per render). AvatarGroup: overlap -6 to -8px, 1.5px border matching surface, show 4 + "+3" counter with tooltip listing the rest. Broken images fall back to initials.

## Inputs (Input, Textarea, Select, Combobox, Checkbox, Radio, Switch)

- Height 32 (sm 28, lg 36), radius 6, padding-x 10, font 13. Background `--surface` (dark: `--background` inside cards optionally), border 1px `--border`.
- States: hover (`--border-strong`), focus (border accent + 2px ring at 20–30% accent or offset ring; never just a color change), filled, disabled (50% opacity, no pointer), error (danger border + 12px danger helper text with `aria-describedby`), read-only (dimmer bg, still selectable).
- Labels: visible label above, 12/500 `--text-secondary`, 6px gap. Placeholder only as example input, never as label. Requiredness shown as "Optional" on the exceptions rather than `*` on everything.
- Select/menu: 32px rows, 8–10px menu padding, checked item shows accent check; combobox filters as you type, highlights match, arrows navigate, Enter selects, Esc reverts.
- Checkbox 16px (radius 4), radio 16px, switch 36×20; all have visible focus and hit area ≥ 32px.
- Validation timing: validate on blur and on submit, not on every keystroke; show one error per field, positioned where the fix happens.

## Tabs
Two patterns only: **underline tabs** for same-entity views (height 36–40, active = `text-primary` + 2px accent underline, inactive `text-secondary`; counts as small neutral counters) and **segmented control** for view mode (height 28–32 in a `surface-active` track, active segment = `--surface-elevated` + shadow-sm). Above 7 tabs → overflow dropdown. Tabs are for local context; navigation is the sidebar. Keyboard: `←→` move, `Home/End` jump, `role="tablist"` + `aria-selected`.

## Dropdown menu
Trigger is usually IconButton (⋯). Panel: `--surface-elevated`, border, radius 8–10, `--shadow-md`, padding 4–6, min-width 180–220, appears 4px below trigger with 150ms opacity+4px translate. Items 32px, radius 6, icon 14–16 + label 13, hover `--surface-hover`, shortcut hints right-aligned 11px muted. Groups separated by 4px gaps + 1px divider. Destructive items last, danger text, separated. Keyboard: arrows, typeahead, Enter, Esc; focus returns to trigger.

## Tooltip
150–250ms delay on hover, instant on focus. 11.5–12px, dark elevated surface, radius 6, padding 6–8, `--shadow-md`, max-width 240, arrow optional. Never contains interactive content (use Popover). Never the only source of critical info.

## Dialog (modal)
Width 480–560 (sm 400), radius 12–14, `--surface-elevated`, `--shadow-lg`, overlay `rgba(0,0,0,.5)` (+2px blur max). Anatomy: title 16/600 (one line) → description 13 secondary (≤2 lines) → body → footer: right-aligned actions, Cancel ghost/secondary left of primary; destructive dialogs use danger primary with the **entity name in the copy**. Max height 85vh, body scrolls internally. Behavior: focus moves to first field (or the dialog for reading dialogs), trap focus, Esc/overlay closes unless destructive confirm, focus restores to trigger, background scroll locked, enter submits when a primary form action exists.
Don't: use dialogs for multi-step flows, editing rich entities, or anything needing underlying context — that's a page or drawer.

## Drawer
Right side, 400–560px (wide 640 for detail-rich), full height, `--surface` + left border + `--shadow-lg`, overlay light or none if non-modal. Header: title + close; optional footer with actions; content scrolls. Use for: entity detail from tables, edit-with-context, activity panels. Enter/exit 220ms translateX (from +24px, not from off-screen). Same focus rules as dialogs. On mobile it becomes a full-screen sheet.

## Toast
Placement: bottom-right (desktop), bottom-center (mobile). Width 320–380, radius 10, border + `--shadow-lg`, icon (semantic color) + title 13/500 + optional description 12.5 secondary + optional action ("Undo", "View") + close. Durations: success 4s, info 5s, error 8s or sticky, loading → replaced by result. Max 3 stacked, newest on top, 8px gaps, pause on hover. `role="status"` / `aria-live="polite"` (assertive for errors). Rules: errors also appear inline at the cause — a toast alone is not error handling; success toasts only for async results the user can't see (background saves), with Undo for reversible destructive actions.

## Command palette (⌘K)
Top-center overlay, panel 560–640, radius 12, `--shadow-lg`, input 44px with search icon, results grouped: Recent → Navigation → Actions → Entity results (with avatars/badges). Items 36–40px, icon + label + breadcrumb hint, highlighted match text. Footer hints bar. Behavior: opens focused, fuzzy search, arrows navigate, Enter runs, Esc closes, recent items persist. It shortcuts, never replaces, visible navigation.

## Filter bar
Controls: search · filter button (badge with active count) · dimension selects (Status, Owner, Stage, Segment) · date range · saved-view switcher ("My open deals ▾" + "Save view"). Active filters as chips below: `Owner: Dana ×`; "Clear all" when ≥1. Chip removal updates results immediately (optimistic). Filter menus support multi-select with checkboxes + counts, "Select all", and an explicit Apply/Clear footer for heavy menus; lightweight selects apply instantly. Always sync to URL. Empty result after filtering = no-results state with "Clear filters", not the regular empty state.

## Cards (container)
Radius 10, `--surface`, 1px border, no shadow, padding 16 (12 compact). Optional header: title 13/500–600 + description 12.5 + right-aligned actions/overflow, divider `--border-subtle` below header when the body needs separation. Cards group related content; if a card contains exactly one row of data, it's probably not a card. Never nest cards — flatten to sections with dividers. Card hover effects only when the whole card is clickable (border-strong + 2–3% bg shift; no lift/scale).

## Metric / KPI card
Anatomy in strict order: label 12/500 `--text-secondary` → value 26/600 tabular (`$124,230` or `1,284`) → delta row: arrow icon + `+18.4%` in success/danger + "vs last month" 11.5 muted → optional sparkline (right-aligned, 40–80×24, accent at 60% + area 8%) → optional target/progress line. Variants: compact (label+value+delta inline), hero (only one per page, larger 32px value). Rules: deltas carry context (comparison period always stated); "flat/neutral" deltas are muted gray, not green; a KPI card without a comparison is just a number — say what it means instead.

## Activity feed / Timeline
Item: 24px avatar or 24px icon in a 28px circle, then `**Dana** moved Stripe to Negotiation` (13, name 500, object 500, verb/secondary), then relative time 11.5 muted; optional inline metadata (amount chip). Group by day with 11px muted sticky labels ("Today", "Yesterday", "Mar 12"). Vertical connector line 1px `--border-subtle` through icon column. Unread dot 6px accent. Actions on hover (edit, delete) revealed right. New items animate in with a single fade+4px slide, once.

## Progress
Linear: 4–6px height, radius full, track `--surface-active`, fill accent (success when completing a target), optional label row (left: label, right: `64%` tabular). Indeterminate only for <2s waits; longer waits get skeletons. Circular only for compact spots (24px); progress rings for goals allowed in KPI cards. Never multiple competing progress bars in one view.

## Skeleton
Mirror the final layout exactly: same columns, same row heights, same card shapes — this prevents layout shift and communicates what's loading. Shapes: text bar 12–14px height radius 4–6, avatar circle, chip pill, chart block (bars/lines ghosted at 6–8% opacity). Animation: pulse opacity 0.5→0.8 at 1.5–2s, or a very subtle shimmer; keep it calmer than the content. Count rule: 1.5× viewport; no more than 8 rows. Never skeleton something that's already cached — refresh keeps data visible.

## Empty states
Two distinct cases: **no data yet** (explanation + primary action + optional secondary "Learn more") and **no results** (offer "Clear filters" and show the active filter chips). Anatomy: 40px icon circle (muted bg, 20px icon) → title 14/600 one line → description 12.5 secondary ≤2 lines, concrete ("Deals you create will appear here") → action button(s), primary first. Centered in the content region, vertically positioned ~120–160px from top (not dead-center of an empty page). Make copy specific to the entity.

## Alert / Banner
Inline page or card-level notice: icon (semantic) + title 13/500 + description 12.5 + optional inline action/link + dismiss. Radius 8–10, subtle status bg (8–12% alpha), 1px status border optional. Use for: degraded states, permission notices, partial failures, upgrade prompts. One banner max per region; never stack. Errors inside a section are banners; errors about a field are inline text.

## Breadcrumb
Detail pages only; `Companies / Stripe` (13px, `--text-secondary` links, current page `--text-primary`, separator 12px muted chevron). Truncate middles for long names, keep first + last. Never use breadcrumbs as primary navigation helpers — the sidebar is.

## Pagination
Footer row 40–48px: left `1–25 of 342` (tabular) and rows-per-page select (25/50/100); right: first/prev/page-indicator/next/last (IconButtons 28–32px, disabled states at bounds). Page numbers as compact `3 / 14` when total ≤20 pages, else "Page 3". Activity feeds: "Load more" button or infinite scroll with a sentinel and "Showing X of Y" label — never infinite scroll for record tables where position matters.

## Segmented control
2–4 options, height 28–32, track `--surface-active` radius 8, active segment `--surface-elevated` + `shadow-sm` + `text-primary`, inactive `text-secondary`. Use for view mode / time granularity. More than 4 options → select or tabs.

## Onboarding checklist
Card with progress bar (completes = success), 3–5 items: checkbox/step icon + title 13/500 + one-line description + action link. Completed items get success check + strikethrough-free de-emphasis. Auto-detect completion. Dismiss after 100%; never re-show. 

## Stepper (multi-step forms)
Horizontal steps with numbers/checks, connector line, current step accent, completed success. Steps 3–5 max; each step one decision group; "Back" always available; validation per step; final step reviews a summary. Step labels visible on desktop, collapsed to `Step 2 of 4` on mobile.
