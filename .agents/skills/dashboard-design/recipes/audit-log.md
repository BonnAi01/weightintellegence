# Recipe: Audit log

**Pattern**: `audit-log` · **Archetype**: list · **Density**: compact · **Intensity**: 6/4 · **Context**: dense-enterprise

Append-only, authoritative, read-only. The reader is answering "who did what, when, from where" — often under compliance pressure. Precision and export matter more than aesthetics.

## Anatomy

1. **Shell** — sidebar: Audit log, Security, Compliance exports, Retention.
2. **Toolbar** — actor filter (user/service), action filter (created, updated, deleted, permission_changed, exported…), target type filter, date range, search in metadata, saved filters.
3. **Event table** — timestamp (absolute, ms), actor (avatar + name + role), action badge, target (linked entity), source (IP, user agent icon), metadata expander. Virtualized for large volumes.
4. **Event detail** — drawer with structured before/after diff where applicable, request context, session info, related events.
5. **Export** — filtered export (CSV/JSON) with row-count confirmation and async job progress; exports are themselves audited.
6. **Retention notice** — visible retention window and immutability statement.

## Build plan

```json
{
  "recipe": "audit-log",
  "pattern": "audit-log",
  "archetype": "list",
  "density": "compact",
  "intensity_budget": 1,
  "data_models": [
    {"name": "AuditEvent", "fields": ["id", "timestamp", "actor", "actor_role", "action", "target_type", "target_id", "target_name", "ip", "user_agent", "metadata", "before", "after"]}
  ],
  "requires": [
    {"slot": "toolbar", "capabilities": ["filterable", "date-range", "search", "saved-views"], "required": true},
    {"slot": "events", "capabilities": ["data-table", "virtualized-table", "sortable", "pagination", "status"], "required": true},
    {"slot": "detail", "capabilities": ["drawer", "diff", "code-block"], "required": true},
    {"slot": "export", "capabilities": ["action", "progress", "toast"], "required": true},
    {"slot": "feedback", "capabilities": ["empty-state", "skeleton", "alert"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "permission", "exporting"],
  "responsive": {
    "1280+": "full table + metadata drawer",
    "1024": "drop source column",
    "768": "actor / action / target / time with scroll",
    "390": "event rows, tap to expand metadata"
  },
  "qa": [
    "No editing or deleting affordances anywhere",
    "Timestamps absolute by default, relative on hover",
    "Before/after diffs use +/− markers, not color alone",
    "Export count matches active filters exactly"
  ]
}
```
