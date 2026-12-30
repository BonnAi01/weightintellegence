# Recipe: Monitoring / status wall

**Pattern**: `monitoring` · **Archetype**: monitoring · **Density**: compact · **Intensity**: 14/8 · **Context**: dense-enterprise

A wall, not a report: health at a glance, incidents in focus, everything else one click away. Read-only by default; the only writes are acknowledge/resolve.

## Anatomy

1. **Shell** — sidebar: Status, Services, Incidents, On-call, SLOs, Runbooks, Settings.
2. **Status summary** — overall state line (operational / degraded / outage) + counts by severity + "checked 12s ago" (ticking) + auto-refresh toggle.
3. **Incident banner** — active incidents only: severity, affected services, duration, owner, link to incident page.
4. **Service table** — service, environment, region, status, severity, latency p95 (with sparkline), error %, last event, ack action. Groupable by team/region.
5. **SLO panel** — error budget remaining per objective (progress bars with burn indicator).
6. **Activity log** — chronological state changes with actor + timestamp, grouped by day.
7. **Incident detail** — timeline (detected → acknowledged → identified → monitoring → resolved), impact, responders, postmortem link.

## Build plan

```json
{
  "recipe": "monitoring",
  "pattern": "monitoring",
  "archetype": "monitoring",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "Service", "fields": ["id", "name", "team", "region", "environment", "status", "severity", "latency_p95_ms", "error_rate_pct", "last_event_at"]},
    {"name": "Incident", "fields": ["id", "services", "severity", "state", "impact", "started_at", "resolved_at", "responders", "acknowledged_by"]},
    {"name": "Slo", "fields": ["id", "service", "objective_pct", "budget_remaining_pct", "window_days", "burn_rate"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "status-summary", "capabilities": ["status", "kpi", "badge"], "required": true},
    {"slot": "incidents", "capabilities": ["banner", "status", "action"], "required": true},
    {"slot": "services-table", "capabilities": ["data-table", "status", "sortable", "filterable", "sticky-header"], "required": true},
    {"slot": "slo", "capabilities": ["progress", "kpi"], "required": false},
    {"slot": "activity", "capabilities": ["activity-feed", "timeline"], "required": true},
    {"slot": "latency-chart", "capabilities": ["line-chart", "chart", "sparkline"], "required": false},
    {"slot": "feedback", "capabilities": ["skeleton", "empty-state", "alert"], "required": true}
  ],
  "states": ["loading", "empty", "error", "degraded", "partial", "refreshing", "disabled"],
  "responsive": {
    "1280+": "summary + services + right rail (incidents/activity)",
    "1024": "rail below; SLO 2-up",
    "768": "priority columns (service, status, latency, age)",
    "390": "service cards with status first; incidents pinned top"
  },
  "qa": [
    "All-clear copy explicit ('All systems operational'), not an empty table",
    "Live updates never blank the table or steal scroll; new-event count with jump",
    "Status/severity readable in grayscale; ack/resolve leave audit residue",
    "Auto-refresh pause state visible"
  ]
}
```
