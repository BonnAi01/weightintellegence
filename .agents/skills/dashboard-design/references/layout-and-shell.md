# Layout & Shell Architecture

Read this during Phase 2 and when building any page structure. The shell is the product's skeleton: it must make location, workflow, and hierarchy obvious before a single pixel of content is styled.

## Application shell

```
┌───────────────────────────────────────────────────────┐
│ Header  48–56px  breadcrumb/context · global search · │
│                  create · ⌘K · notifications · avatar │
├───────────┬───────────────────────────────────────────┤
│ Sidebar   │ Page header   title · desc · actions      │
│ 240–260px │ Toolbar       search · filters · sort     │
│ collapse  │ Content       table / cards / charts      │
│ → 64 rail │ (scrolls independently)                   │
└───────────┴───────────────────────────────────────────┘
```

- Only the **content region scrolls**; sidebar and page header stay anchored. Sticky toolbars belong to the content scroll container.
- Backgrounds: canvas `--background`; sidebar and header `--surface` separated by a 1px `--border`; content cards `--surface` on `--background`. Pick one convention: *all surfaces on background* or *solid sidebar with canvas content* — don't mix.
- Content padding 24px (32px ≥1440px, 16px mobile). Tables/charts may run full-bleed within padding; forms/settings max-width 640–720px.

### Sidebar

Contents, top to bottom: product/workspace identity + switcher → primary navigation (grouped) → optional secondary/utility group → user menu at the bottom edge.

Navigation rules:
- 6–9 top-level items max. If more are needed, group under 11px uppercase overline labels ("Workspace", "Analytics", "Admin") with 16–24px section gaps.
- Order by frequency in the workflow: daily-use pages first, configuration last.
- Item spec: height 30–32px, padding 8–10px horizontal, radius 6, icon 16px + label 13px/500, gap 10, optional badge right-aligned (10–11px, neutral or accent background).
- States: hover `--surface-hover`; active `--surface-active` bg + `--text-primary` label + accent icon; `aria-current="page"`. No accent-filled active pills unless the product language calls for it — restraint reads as premium.
- Collapsed rail (56–64px): icons centered, tooltips on hover with label + shortcut, badges become 6px dots.
- Nesting: max 2 levels. Second level is a section or an outline within the page, not a deeper tree. Never a third level.
- Workspace switcher: name + chevron in 32px row; menu shows workspaces, "Create workspace", settings link.
- User menu: avatar + name/email, then Account, Preferences, Theme, Help, Sign out. Sign out last, separated, danger text.

### Header

48–56px tall, bottom border. Contents (left→right): breadcrumb or page context (detail pages), global search trigger (styled as a 240–280px input with `/` or ⌘K hint), create button (primary if creating is the core loop), notifications, help, avatar. Keep it sparse — the header is orientation and global reach, not another toolbar.

### Page header

Every page starts with it: breadcrumb (detail pages only) → title 20/28/600 + optional status badge → one-line description 13 `--text-secondary` (only if it adds information; no filler) → actions on the right (one primary, 0–2 secondary, overflow menu for the rest) → optional tabs row (underline tabs, 2px accent indicator, counts as badges). Tabs are same-page views of one entity; different entities get different nav items.

### Toolbar

One row, 32–36px controls, sits 12–16px above content, same surface as content (no separate card unless the table is carded). Order is stable across the product:

`search (200–280px, left) · filter button (count badge when active) · group-by / sort · view switcher (table/board/list) · spacer · density or export · primary action (if not in page header)`

- Active filters render as removable chips under the toolbar: `Status: Active ×`, `Owner: Dana ×`, plus "Clear all". Never make users guess whether a filter is applied.
- Below 768px the toolbar wraps to two rows: search full-width; filter/sort/view collapse into a "Filters" button opening a sheet, with an active-count badge.
- Filter/search/sort/pagination state must be URL-synced (`?status=active&sort=-updated`) so views are shareable and back works.

## Page archetypes

### 1. Data list page (tables, pipelines, records)
Anatomy: page header (title, description, primary action) → toolbar → optional KPI/summary strip (3–4 inline metrics, not cards, if the data supports it) → table (see `data-tables.md`) → pagination → bulk-action bar on selection.
Use title size 20 and let the table dominate: this page has one job — scan, filter, act.

### 2. Detail page (record view)
Anatomy: breadcrumb (`Companies / Stripe`) → entity header: avatar/logo + name (20/600) + status badge + key identifiers (domain, ID, owner) + actions (primary edit/advance, overflow for destructive) → tab row (Overview, Activity, Deals, Files, Notes) → two-column body: main content 2fr (summary facts, timeline/activity, related records table) + metadata rail 280–320px (owner, dates, stage, tags, custom fields) → collapses to single column ≤1024px with rail moved below.
Tabs are lazy sections, not separate routes — except when deep-linking matters (then real routes with tab query state). A drawer version of this page is valid when users drill in from a table and must retain context; a full page is better for complex entities.

### 3. Settings page
Anatomy: page header → two-column: sub-nav 180–200px (Profile, Workspace, Members, Billing, Integrations, API) + content column max 640–720px → groups: section title 15/600 + description 12.5 secondary + fields 16px apart, groups 24–32px apart, group dividers `--border-subtle` → save pattern: sticky footer bar that appears only when the form is dirty (`Save` primary + `Discard` ghost), or autosave per-section for toggles with a subtle "Saved" indicator. Never two save patterns in one app.

### 4. Analytics page
Anatomy: page header (title + date-range control prominent: `Last 30 days ▾`; comparison indicator "vs prev period"; export/overflow) → KPI row: 3–5 metric cards (see `data-viz.md`) → charts: one wide primary chart (2/3 width) + secondary (1/3) or a 2×2 grid → breakdown table (top segments/pages/campaigns) → each chart card: title 13/600, current value, overflow menu (export, view data), and its own empty/loading state.
Date range is a first-class control: presets (7/30/90 days, MTD, QTD, custom) + visible selected range + timezone when relevant.

### 5. Onboarding / first-run home
Anatomy: greeting + one clear next step (not a wall of options) → setup checklist card (3–5 items, progress bar, each item links to the real flow, auto-checks on completion, dismissible once all done) → optional "explore sample data" toggle that loads seeded demo content. Rule: the fastest path to value goes first, and the checklist disappears permanently after completion — no permanent onboarding furniture.

## Grid & rhythm

Think in a 12-column mental model (CSS Grid, `gap: 12–16px`):

| Content | Width |
|---|---|
| Tables, charts | Full width within padding |
| KPI row | 3–5 equal columns (3 on lg, 2 on md, 1 on mobile) |
| Detail layout | `1fr 300px` rail, collapses ≤1024 |
| Forms/settings | Single column max 640–720px |
| Reading content | 680–760px |

Vertical rhythm: 4px base unit; section spacing ladder 16 → 24 → 32 → 48 (never 40 between two 24s). **Alignment anchors**: the left edge of the page title, toolbar, first table column, and card titles must align; numeric columns share one right edge. This single discipline separates professional work from amateur.

## Overlay placement rules

| Need | Component | Width |
|---|---|---|
| Create/edit a few fields, focused | Dialog | 480–560px |
| Edit/detail while keeping page context | Drawer (right) | 400–560px |
| Complex multi-step workflow | Dedicated page | — |
| Row/entity quick actions | Dropdown menu | 200–240px |
| Global search/actions | Command palette (⌘K) | 560–640px |
| Mobile versions of dialogs | Full-screen sheet | 100% |

Command palette: top-center, 560–640px, input 44px, grouped results (Recent, Navigation, Actions, entities), fuzzy match, keyboard-only operable, `Esc` closes, hint row with `↑↓ Navigate · ↵ Open · Esc Close`. Shortcuts: `/` focuses search, `⌘K/Ctrl K` palette, `Esc` closes topmost layer, `Enter` submits focused form, `←→` tabs, `↑↓` menus.

## Z-index & layering

Use the token scale from `design-system.md`; overlays stack predictably: dropdown 30 < drawer 40 < modal 50 < toast 60. A drawer opening from a table keeps the underlying page visible (no scrim) only if it's non-modal; prefer a light scrim (`rgba(0,0,0,.4)` + optional 2px blur) for modal drawers.

## Shell QA

- Sidebar collapsed state renders correctly (labels hidden, tooltips work, badges degrade to dots).
- Page header actions never wrap or overflow; overflow menu holds the rest.
- Scrolling the content never moves the sidebar or header; table headers stick.
- Deep links reconstruct state (filters, tabs, pagination) from URL.
- At 768px: sidebar becomes drawer/rail; at 390px: single column, 16px padding, no horizontal page scroll.
