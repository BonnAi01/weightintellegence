# Recipe: Notification center

**Pattern**: `notification-center` · **Archetype**: activity · **Density**: default · **Intensity**: 6/6 · **Context**: default-saas

An inbox for product events: scannable, groupable, and honest about unread state. Preferences live one click away; noise is a tuning problem, not a scroll problem.

## Anatomy

1. **Header** — title + unread count + Mark all read (reversible via undo) + preferences link.
2. **Filter tabs** — All / Unread / Mentions / Assigned / System, with counts.
3. **Notification list** — grouped by day (Today, Yesterday, date); row: actor avatar, action text with entity link, type icon, unread dot, relative time, hover actions (mark read/unread, snooze, open).
4. **Empty states** — inbox zero ("You're all caught up") distinct from filtered empty.
5. **Load more** — batch loading, "Showing 50 of 320", keeps position.
6. **Preferences** — per-type channels (in-app/email/slack) matrix, digest frequency; accessible from header and user menu.

## Build plan

```json
{
  "recipe": "notifications",
  "pattern": "notification-center",
  "archetype": "activity",
  "density": "default",
  "intensity_budget": 1,
  "data_models": [
    {"name": "Notification", "fields": ["id", "type", "actor", "entity", "text", "read", "created_at", "deep_link"]},
    {"name": "NotificationPreference", "fields": ["type", "in_app", "email", "slack", "digest_frequency"]}
  ],
  "requires": [
    {"slot": "tabs", "capabilities": ["tabs", "badge", "action"], "required": true},
    {"slot": "feed", "capabilities": ["activity-feed", "notification", "avatar", "status"], "required": true},
    {"slot": "preferences", "capabilities": ["form", "switch", "select"], "required": true},
    {"slot": "feedback", "capabilities": ["empty-state", "skeleton", "toast"], "required": true}
  ],
  "states": ["loading", "empty", "error", "all-read", "no-results"],
  "responsive": {
    "1280+": "list with grouped rows and inline actions",
    "1024": "unchanged; preferences as sub-page",
    "768": "single column; tabs scrollable",
    "390": "dense rows; swipe or menu actions"
  },
  "qa": [
    "Unread count matches rendered rows exactly",
    "Mark-all-read offers undo",
    "Day grouping with sticky labels",
    "Deep links land on the exact entity, not the app home"
  ]
}
```
