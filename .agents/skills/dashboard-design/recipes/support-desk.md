# Recipe: Support / helpdesk

**Pattern**: `entity-list` (+ entity-detail) · **Archetype**: list · **Density**: compact · **Intensity**: 12/8 · **Context**: dense-enterprise

A ticket queue optimized for triage speed: priority and SLA first, context one click away, replies without losing the queue.

## Anatomy

1. **Shell** — sidebar: Inbox, My tickets, Unassigned, Team, Canned responses, Reporting, Settings.
2. **Header** — view name (Inbox), queue counts by state, SLA-at-risk indicator, assignment rules shortcut.
3. **Toolbar** — search (subject/requester/ID), filters (priority, status, assignee, channel, tag, SLA risk), saved views ("My open", "At risk", "Unassigned"), sort (SLA due / newest / priority).
4. **Ticket table** — priority indicator (text + icon), subject (with unread dot + channel icon), requester (name + org), assignee avatar, status, tags, SLA countdown (danger when <1h), last message age. Row click opens the conversation view.
5. **Conversation view** — message thread (email/chat rendering), internal notes distinct from replies, reply composer with canned responses + attachments + macro preview, requester context rail (plan, org, past tickets, sentiment).
6. **SLA & states** — states: new, open, pending, on-hold, solved. Pending reasons recorded; solved requires resolution code.
7. **Bulk** — assign, tag, change priority, merge duplicates, close.

## Build plan

```json
{
  "recipe": "support-desk",
  "pattern": "entity-list",
  "archetype": "list",
  "density": "compact",
  "intensity_budget": 1,
  "data_models": [
    {"name": "Ticket", "fields": ["id", "subject", "requester", "org", "channel", "priority", "status", "assignee", "tags", "sla_due_at", "first_response_at", "resolution", "message_count", "updated_at"]},
    {"name": "Message", "fields": ["id", "ticket", "author", "channel", "internal", "body", "created_at", "attachments"]},
    {"name": "CannedResponse", "fields": ["id", "title", "body", "scope", "usage_count"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "toolbar", "capabilities": ["search", "filterable", "saved-views", "sortable"], "required": true},
    {"slot": "queue", "capabilities": ["data-table", "selectable", "bulk-actions", "status", "pagination"], "required": true},
    {"slot": "conversation", "capabilities": ["drawer", "chat", "message", "streaming"], "required": true},
    {"slot": "composer", "capabilities": ["prompt-input", "file-upload", "action"], "required": true},
    {"slot": "context", "capabilities": ["avatar", "badge", "activity-feed"], "required": false},
    {"slot": "feedback", "capabilities": ["toast", "empty-state", "skeleton"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "permission", "offline"],
  "responsive": {
    "1280+": "queue + conversation side by side",
    "1024": "queue + conversation toggle",
    "768": "queue list; conversation full-screen with back",
    "390": "ticket cards with priority + SLA first"
  },
  "qa": [
    "SLA countdown has a text state ('due in 42m', 'overdue 2h'), not only color",
    "Internal notes visually distinct and never sent to customers",
    "Bulk merges confirm with both ticket IDs",
    "Requester context doesn't require leaving the conversation"
  ]
}
```
