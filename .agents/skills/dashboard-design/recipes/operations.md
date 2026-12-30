# Recipe: Operations / monitoring

**Archetype**: operations · **Density**: compact · **Intensity budget**: 2 · **Context**: dense-enterprise

Operations surfaces are read constantly and acted on rarely; their job is anomaly detection at a glance: what is healthy, what is degraded, what needs a human. Status must be unambiguous and stable — no re-layouting, no motion in the core loop.

## Anatomy

1. **Status summary** — one line of truth: overall state (operational/degraded/down) + counts by severity + last checked timestamp. Statuses include text, never color alone.
2. **Alert banner** — current incidents only, with severity, affected scope, time, and a link. Dismissed alerts stay in the log, not the banner.
3. **Filters** — status, service/region, environment, date range, search. Saved views ("My on-call queue").
4. **Operations table** — the work queue: service/entity, status, severity, owner, last event, duration/age, actions. Live-append rows respect scroll position; "N new" pill to jump without yanking the viewport.
5. **Detail drawer** — event timeline, metrics snapshot, linked runbook/incident, ack/resolve actions with confirmation.
6. **Activity / incident log** — chronological feed of state changes with actors and timestamps; group by day.
7. **Refresh affordances** — auto-refresh toggle (with interval), manual refresh, "updated 12s ago" that ticks. Refreshing never blanks the table.

## Build plan

```json
{
  "recipe": "operations",
  "pattern": "monitoring",
  "archetype": "operations",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "Service", "fields": ["id", "name", "region", "environment", "status", "severity", "owner", "last_event_at"]},
    {"name": "Incident", "fields": ["id", "service", "severity", "state", "started_at", "resolved_at", "acknowledged_by"]},
    {"name": "Event", "fields": ["id", "entity", "type", "message", "actor", "created_at", "metadata"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "status-summary", "capabilities": ["status", "kpi", "badge"], "required": true},
    {"slot": "alerts", "capabilities": ["banner", "alert", "action"], "required": true},
    {"slot": "filters", "capabilities": ["search", "filterable", "date-range", "saved-views"], "required": true},
    {"slot": "queue-table", "capabilities": ["data-table", "sortable", "selectable", "bulk-actions", "sticky-header", "pagination"], "required": true},
    {"slot": "detail-drawer", "capabilities": ["drawer", "timeline", "action"], "required": true},
    {"slot": "activity-log", "capabilities": ["activity-feed", "timeline"], "required": false},
    {"slot": "feedback", "capabilities": ["skeleton", "empty-state", "toast", "alert"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "degraded", "incident-active", "auto-refreshing", "acknowledged"],
  "responsive": {
    "1280+": "summary strip + full queue + right rail (alerts/activity)",
    "1024": "rail moves below; queue keeps 6 columns",
    "768": "priority columns (service, status, severity, age); horizontal scroll; drawer full-width",
    "390": "cards: service, status, severity, last event; actions via row menu"
  },
  "qa": [
    "Severity and status are readable in grayscale (icon/text, not hue alone)",
    "Live updates never blank the table or steal scroll; new-row count offers a jump",
    "'Updated Xs ago' is accurate and ticks; auto-refresh can be paused",
    "Acknowledge/resolve are explicit and reversible where possible; audit trail intact",
    "Empty state means 'all clear', not 'no data' — copy should say so"
  ]
}
```
