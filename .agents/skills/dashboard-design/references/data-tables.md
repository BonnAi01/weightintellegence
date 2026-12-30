# Data Table Engine

Read before building any table, list, pipeline, or record grid — the most common (and most scrutinized) surface in these products. A great table is: scannable in one pass, honest about state, operable by keyboard, and quiet visually.

## 1. Column system

**Column taxonomy** — every column is one of: Identity · Attribute · Metric · Status · Temporal · Actions.

**Priority worksheet** (decide before coding; revisit for ≤1024px):

| Priority | Columns | Mobile behavior |
|---|---|---|
| P0 | Identity (name/logo), Status | Always visible |
| P1 | Primary metric (value/amount), Updated | Visible ≥768, else inside detail |
| P2 | Owner, secondary metric | Visible ≥1024 |
| P3 | Tags, dates, custom fields | ≥1280 or detail view only |

Rules:
- 5–8 visible columns. More → hide behind "Columns" visibility control (persisted per user) or move to detail.
- Widths: set `min-width` per column (identity 220–280, badges 120–160, owner 140–180, currency 110–140, dates 120–140, actions 40–48 fixed). Use a real column sizing strategy (TanStack `size`/`minSize`) — never let the browser auto-layout jitter between renders.
- First column is the anchor: aligned with the page title/toolbar left edge (alignment anchors matter).
- Actions column: fixed 40–48px, right edge, sticky when horizontally scrolling.

## 2. Cell rendering rules

| Data type | Rule |
|---|---|
| Entity name | Logo/avatar 20–24px + name 13/500 (text-primary) + optional secondary line (domain, email) 11.5 muted. Truncate with ellipsis + `title`, never wrap past 1 line here. |
| Status | Badge with dot (status recipe from design system). One status column. |
| Stage / probability | Text + mini bar (2px height, 60–80px wide, accent fill) or `72%` tabular — not a badge rainbow. |
| Currency | Right-aligned, tabular-nums. Table: compact (`$124.2k`); detail: full (`$124,230`). Currency symbol consistent per column. |
| Integers (counts, seats) | Right-aligned tabular. No separators under 10,000. |
| Percent | Right-aligned; deltas signed (`+18.4%`) and colored only if direction is meaningful. |
| Delta vs goal | Value + arrow icon + color; tooltip states comparison period. |
| Dates | Relative (<7 days: "2d ago", "3h ago") else `Mar 12` (this year) / `Mar 12, 2025`. Consistent per column. Right-align if numeric-feeling (dates in a timeline column), left if text-like. |
| Tags | 1 badge + `+2` counter with tooltip; never more than 2 chips in a cell. |
| Empty cell | `—` in `text-muted` (never blank, never "N/A"). |

Text casing: sentence case. No ALL CAPS except overline headers (avoid even there in tables).

## 3. Row anatomy & density

- Height: compact 40 · default 44 · comfortable 52 (fixed per product, not per table, unless density toggle exists).
- Borders: 1px bottom `--border-subtle` between rows; no vertical lines; no zebra.
- Hover: `--surface-hover` + reveal row actions; row is a hover surface, not a lift.
- Selected: 8–10% accent tint + checkbox checked; keep text colors unchanged.
- Focus: row focus ring (2px accent inset or outline) when navigated by keyboard; `focus-within` reveals actions too.
- Padding-x: 12–16 (first cell gets page/table padding), cell gap 16.
- First cell may include the checkbox; checkbox column 40px, vertically centered, `aria-label="Select {name}"`.

## 4. Interactions

**Sorting** — meaningful default (usually `-updated_at`). Click cycles asc → desc → off (off only if a natural default exists). Header shows chevron on hover/active; `aria-sort` set. Sorting preserves selection and filters; loading during sort = keep rows, dim slightly + inline progress (never full skeleton on re-sort).

**Selection & bulk actions** — tri-state header checkbox (none/partial/all on page). Selecting ≥1 replaces the toolbar with a sticky selection bar directly above the table: `3 selected · $412,400 total · [Assign owner] [Export] · Clear`. Bulk bar aggregates the metric that matters (sum of value, count by status). Esc clears. Selection survives pagination via "select all matching" affordance ("Select all 342 matching filters").

**Row click** — opens detail (drawer for lightweight, page for complex) — unless a cell contains its own interactive element (link, checkbox, menu), which wins. Middle-click/Ctrl-click on the name opens a new tab if it's a route.

**Inline actions** — on hover/focus, 1–2 IconButtons appear at row end (e.g., Edit, ⋯ menu); keep permanent actions to `⋯` only when hover-reveal is unsuitable for touch (then show on all rows at reduced opacity, full opacity on hover).

**Context menu** (right-click / ⋯): grouped actions (Open, Edit, Duplicate | Assign, Change status | Export | Delete danger, separated last).

**Inline editing** — only for high-frequency single fields (status, owner, stage). Click → inline control appears in place, Enter commits, Esc cancels, optimistic update + rollback on failure. Never inline-edit multi-field data; that's the drawer.

**Expandable rows** — for P2/P3 content on medium screens: chevron at row start, expanded panel shows the deprioritized fields as a definition list, 12–16px padding, no nested table.

## 5. States

| State | Rendering |
|---|---|
| Initial loading | 7 skeleton rows at exact row height; header real; optional skeleton shimmer on cells at 1.5× viewport |
| Refreshing (has data) | Keep rows; 2px indeterminate progress under toolbar; disable header checkbox only while bulk ops run |
| Empty (no records) | In-table empty: icon, "No companies yet", "Add your first company to get started", primary CTA. Table chrome (header) may stay. |
| No results (filters) | "No companies match these filters", active chips shown, "Clear filters" action |
| Error | "Couldn't load companies" + likely cause + `Retry` button, centered in table body; keep header |
| Permission | "You don't have access to these records" + request-access affordance where possible |
| Bulk op running | Selection bar shows progress ("Assigning 3…"), rows unaffected until confirmed, then optimistic update + toast |
| Partial page | Pagination shows what loaded; footer notes "Showing 1–25 of 342" honestly |

## 6. Sticky, scroll, virtualization

- Sticky header inside the scroll container (`position: sticky; top: 0`), solid background + bottom border; on horizontal scroll, sticky identity column with a subtle right shadow/hairline.
- Horizontal scroll is acceptable for P2/P3 columns when a responsive fallback is impractical — but scrollbar must be styled/visible and the actions column must stay pinned.
- Virtualize >200 rows (TanStack Virtual / react-window when available) with fixed row heights; keep the header out of the virtual window.

## 7. Keyboard & accessibility

- Rows: `↑/↓` move a roving focus, `Home/End` jump, `Enter` opens detail, `Space` toggles selection, `⌘/Ctrl+A` selects visible, `Esc` clears selection.
- Header checkbox: `Space` toggles; indeterminate state via `indeterminate` prop, not a different icon alone.
- Announce result-count changes to screen readers: `aria-live="polite"` on a visually hidden "342 results" region after filter/sort changes.
- Semantics: real `<table>` with `<thead>/<th scope="col">`, `<caption class="sr-only">`, `aria-sort`, `role="row"` sizes; sortable headers are `<button>`s inside `<th>`.
- Every truncation has `title` (or tooltip) exposing the full value; icon-only actions have `aria-label`.

## 8. Example component API

```ts
type Column<T> = {
  id: string;
  header: string;
  accessor: (row: T) => ReactNode;   // rendered cell
  sortable?: boolean;
  align?: "left" | "right";
  width?: number; minWidth?: number;
  priority?: 0 | 1 | 2 | 3;          // responsive collapse
  hiddenByDefault?: boolean;
};

<DataTable
  data={rows} columns={cols}
  getRowId={(r) => r.id}
  density="compact"                   // compact | default | comfortable
  selectable multiSort={false}
  sort={{ id: "updatedAt", dir: "desc" }}
  onSortChange={...} onRowClick={...}
  bulkActions={[...]}                 // rendered in selection bar
  emptyState={<EmptyNoCompanies />}
  loading={isLoading} error={error} onRetry={refetch}
  pagination={{ page, pageSize, total, onPageChange }}
/>
```

Build it once, use it for every list: pipelines, invoices, members, logs. If a surface needs a different interaction (kanban, calendar), that's a different component — not a hacked table.

## 9. Table QA

- Alignment: numbers right + tabular; names left; badges left; identical x-origins across rows.
- Header, cells, and toolbar share the same horizontal padding/alignment anchors.
- Hover reveals actions; keyboard focus also reveals them; selected rows remain legible.
- Empty/no-results/error/permission states all reachable and styled; loading matches final dimensions (no CLS).
- At 768px and 390px the priority-column strategy produces a usable view (scroll or collapsed rows), not a clipped mess.
- Data passes the realism read-aloud test; formatting consistent per column (`Intl.NumberFormat`).
