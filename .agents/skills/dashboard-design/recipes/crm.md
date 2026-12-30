# Recipe: CRM (list → detail)

**Archetype**: list · **Density**: compact · **Intensity budget**: 2 · **Context**: dense-enterprise

The CRM list is the canonical data-dense surface: one dominant table, a quiet toolbar, contextual detail without navigation. Every decision below follows `references/layout-and-shell.md` and `references/data-tables.md`.

## Anatomy

1. **Shell** — persistent sidebar (workspaces, nav groups: Pipeline, Records, Reporting, Settings), 52px header with global search + create.
2. **Page header** — title + live description ("342 accounts · updated 2m ago") + primary action (Add company). No KPI cards here; the table is the page.
3. **Toolbar** — search (240px), Filter button with active count, dimension filters (Owner, Stage, Segment), saved views, sort. Active filters render as removable chips with Clear all. All state URL-synced.
4. **Table** — 7 columns max: identity, segment, owner, open deals, pipeline value (right, tabular), probability (bar+%), last activity. Row height 44, borders only, hover reveals row actions, click opens the drawer.
5. **Bulk bar** — replaces the toolbar on selection: "N selected · $X pipeline · Assign owner · Export · Clear".
6. **Entity drawer** — opens over the table: header (logo, name, status, owner), key facts, activity timeline with composer, related deals. "Open full page" for the full detail route.
7. **Detail page** — breadcrumb, entity header, tabs (Overview / Activity / Deals / Files), main + 300px metadata rail.

**Pipeline variant**: same shell/header/toolbar; replace the table with a kanban board (stage columns, cards with value + owner + probability, drag between stages with optimistic update + toast undo). Keep columns fixed-width with horizontal scroll rather than squishing.

## Build plan

```json
{
  "recipe": "crm",
  "pattern": "entity-list",
  "archetype": "list",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "Company", "fields": ["id", "name", "domain", "segment", "owner", "open_deals", "pipeline_value", "probability", "last_activity_at", "status"]},
    {"name": "Deal", "fields": ["id", "company", "stage", "value", "probability", "owner", "close_date", "next_step"]},
    {"name": "Activity", "fields": ["id", "actor", "verb", "entity", "metadata", "created_at"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation", "topbar"], "required": true},
    {"slot": "page-header", "capabilities": ["action"], "required": true, "notes": "one primary action: create"},
    {"slot": "toolbar", "capabilities": ["search", "filterable", "saved-views", "sortable"], "required": true},
    {"slot": "table", "capabilities": ["data-table", "selectable", "bulk-actions", "pagination", "sticky-header"], "required": true},
    {"slot": "row-actions", "capabilities": ["dropdown-menu", "context-menu"], "required": false},
    {"slot": "detail", "capabilities": ["drawer", "status", "activity-feed"], "required": true},
    {"slot": "feedback", "capabilities": ["toast", "empty-state", "skeleton"], "required": true},
    {"slot": "probabilities", "capabilities": ["status", "badge"], "required": false}
  ],
  "states": ["loading", "empty", "no-results", "error", "permission", "refreshing", "bulk-in-progress"],
  "responsive": {
    "1280+": "full 7-column table, persistent sidebar",
    "1024": "drop Segment and Open deals, keep Owner/Value/Probability/Last",
    "768": "priority columns (Company, Value, Status) + horizontal scroll; filters in sheet; drawer becomes full-width",
    "390": "stacked row cards: name, value, status, owner; toolbar collapses to search icon + Filters sheet"
  },
  "qa": [
    "Numbers right-aligned with tabular numerals; currency compact ($412k) in table, full in drawer",
    "Row hover reveals actions; keyboard focus does too; Enter opens drawer",
    "Bulk bar aggregates pipeline value correctly for the selection",
    "No filters active state is guessable — chips show every applied filter",
    "Empty (no data) and no-results (filtered) render different copy and actions"
  ]
}
```
