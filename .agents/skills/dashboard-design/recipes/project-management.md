# Recipe: Project management

**Pattern**: `project-board` · **Archetype**: kanban · **Density**: compact · **Intensity**: 16/10 · **Context**: dense-enterprise

Projects, tasks and sprints in one workspace: a board for flow, a list for triage, a drawer for the task itself. Board and list are the same dataset, never two sources of truth.

## Anatomy

1. **Shell** — sidebar: Projects, My tasks, Views (saved), Team, Settings.
2. **Page header** — project name + status badge + member avatars + primary action (New task); view switcher (Board / List / Timeline) as a segmented control.
3. **Toolbar** — search, sprint/milestone filter, assignee filter, priority filter, saved views, sort. Active filters as chips.
4. **Board** — columns per stage (Backlog, In progress, In review, Done) with WIP counts; cards show title, assignee, priority, due date, labels and blocked indicator. Drag is convenience; `Move to` menu and keyboard are the guaranteed paths.
5. **Task drawer** — title, description, status/assignee/priority editors, subtasks checklist, attachments, activity feed, comment composer.
6. **List view** — virtualized rows: title, status, assignee, priority, due, updated. Bulk actions: assign, set priority, move stage, delete.
7. **Signals** — overdue as text + icon, blocked tasks flagged, sprint burndown only if sprints exist.
8. **Optional Rare UI accents** — Task List (lightweight setup/onboarding checklist), Animated Counter (one sprint metric). Optional: the task drawer remains the real task model.

## Build plan

```json
{
  "recipe": "project-management",
  "pattern": "project-board",
  "archetype": "kanban",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "Project", "fields": ["id", "name", "status", "members", "due_date", "progress"]},
    {"name": "Task", "fields": ["id", "project", "title", "stage", "assignee", "priority", "labels", "due_date", "blocked", "updated_at"]},
    {"name": "Comment", "fields": ["id", "task", "author", "body", "created_at"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation", "topbar"], "required": true},
    {"slot": "view-switcher", "capabilities": ["segmented-control", "saved-views"], "required": true},
    {"slot": "board", "capabilities": ["kanban", "drag-and-drop", "sticky-header"], "required": true},
    {"slot": "list", "capabilities": ["data-table", "sortable", "selectable", "bulk-actions"], "required": true},
    {"slot": "task-detail", "capabilities": ["drawer", "prompt-input", "file-upload", "activity-feed"], "required": true},
    {"slot": "task-checklist", "capabilities": ["task-list", "checklist"], "required": false, "notes": "Rare UI Task List for lightweight setup/onboarding checklists; the task drawer keeps the real task model."},
    {"slot": "metric-accent", "capabilities": ["animated-number", "metric"], "required": false, "notes": "At most one animated counter (e.g. completed this sprint)."},
    {"slot": "feedback", "capabilities": ["toast", "empty-state", "skeleton"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "optimistic", "read-only"],
  "responsive": {
    "1280+": "board 4-5 columns + list toggle",
    "1024": "3 columns + horizontal scroll",
    "768": "list view default; board via tab",
    "390": "single-column list with status menu; detail full-screen"
  },
  "qa": [
    "Board and list render the same dataset in the same order",
    "Optimistic move/reorder visibly rolls back on failure",
    "Overdue uses text + icon, not color alone",
    "Empty project guides first task creation"
  ]
}
```
