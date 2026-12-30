# Recipe: Pipeline / Kanban board

**Archetype**: pipeline · **Density**: compact · **Intensity budget**: 2 · **Context**: dense-enterprise

The pipeline answers "where is everything and what's stuck?" — a horizontal board of stages with deal/issue cards. Cards must be scannable at a glance; drag is a convenience, never the only way to move a record (keyboard and menu paths are required).

## Anatomy

1. **Shell + page header** — title, board switcher (Saved views: All deals / My deals / Team), primary action (Add deal), view toggle (Board / Table / List of the same data).
2. **Summary strip** — per-stage totals (count + value) + board total; clicks filter. Weighted total shown with the probability convention named.
3. **Board** — fixed-width columns (280–320px) with sticky headers (stage name, count, value, stage menu). Horizontal scroll; columns never squish to fit.
4. **Cards** — identity (logo + name), value (right, tabular), owner avatar, probability bar, age/staleness indicator, tags. Hover reveals quick actions; card click opens the drawer.
5. **Drag & drop** — dragging shows a lifted card ghost, valid columns highlight, drop updates stage optimistically with toast + Undo. Cross-column moves update probability defaults and log activity.
6. **WIP limits / warnings** — column header shows over-limit warning state (amber) when a stage exceeds its cap; stale cards (>N days no activity) get a quiet danger accent.
7. **Detail drawer** — same as the CRM recipe: entity header, facts, activity, stage-specific fields.
8. **Board keyboard path** — focus a card, `Space` lifts, arrows move between columns/positions, `Space` drops; menu alternative "Move to →".

## Build plan

```json
{
  "recipe": "pipeline",
  "pattern": "pipeline",
  "archetype": "pipeline",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "Stage", "fields": ["id", "name", "probability_default", "wip_limit", "order"]},
    {"name": "Card", "fields": ["id", "name", "entity", "value", "currency", "owner", "stage", "probability", "last_activity_at", "tags[]"]},
    {"name": "StageSummary", "fields": ["stage", "count", "value_sum", "weighted_value"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "view-switcher", "capabilities": ["segmented-control", "saved-views"], "required": true},
    {"slot": "summary-strip", "capabilities": ["kpi", "metric-delta"], "required": true},
    {"slot": "board", "capabilities": ["kanban", "drag-and-drop", "sticky-header"], "required": true},
    {"slot": "card", "capabilities": ["container", "avatar", "status", "metric-delta"], "required": true},
    {"slot": "detail", "capabilities": ["drawer", "activity-feed", "status"], "required": true},
    {"slot": "feedback", "capabilities": ["toast", "empty-state", "skeleton"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "dragging", "over-wip-limit", "stale-card", "optimistic-pending"],
  "responsive": {
    "1280+": "all stages visible or horizontal scroll with 4-5 columns visible",
    "1024": "3 columns visible + scroll; card secondary metadata hidden",
    "768": "stage switcher tabs + single-column card list; drag via 'Move to' menu",
    "390": "list per stage with stage picker; no horizontal board"
  },
  "qa": [
    "Card move is possible without pointer drag (menu + keyboard paths exist)",
    "Optimistic stage change rolls back with an error toast on failure",
    "Stage headers stay sticky while scrolling the board and each column scrolls independently",
    "Column totals match the cards shown (and update during optimistic moves)",
    "Stale/WIP states use restrained accents (amber/danger text + icon), not loud backgrounds"
  ]
}
```
