# Recipe: File manager

**Pattern**: `file-manager` · **Archetype**: workspace · **Density**: default · **Intensity**: 10/6 · **Context**: default-saas

Browse, upload, organize, preview. The grid is for recognition (images, media), the table is for precision (name, owner, size, date); the same folder, two lenses.

## Anatomy

1. **Shell** — sidebar: All files, Recent, Shared, Starred, Trash, Storage usage meter.
2. **Header** — breadcrumb path (clickable, drag targets), view toggle (grid/list), upload button + drop zone coverage for the whole content area.
3. **Toolbar** — search in folder, type filter (documents/images/media/archives), owner filter, sort (name/modified/size), selection mode.
4. **Grid view** — tiles with thumbnail/preview, name (2-line clamp), meta (owner, modified), hover actions (⋯ menu: open, share, download, move, rename, delete). Multi-select with marquee or checkboxes in selection mode.
5. **List view** — table: name (icon + extension badge), owner, size, modified, shared indicator. Sortable, keyboard navigable.
6. **Preview drawer** — image/PDF/text preview, metadata panel, share controls, version list, activity.
7. **Upload queue** — per-file progress, cancel/retry, conflict handling (replace/keep both/skip) dialog.
8. **Trash** — restore/permanently delete with confirmation; retention notice.
9. **Optional Rare UI accents** — Folder (featured/collection folders in grid view only), Task List (onboarding checklist for empty storage). Optional: never inside dense tables.

## Build plan

```json
{
  "recipe": "file-manager",
  "pattern": "file-manager",
  "archetype": "workspace",
  "density": "default",
  "intensity_budget": 1,
  "data_models": [
    {"name": "FileEntry", "fields": ["id", "name", "type", "size", "owner", "modified_at", "shared", "starred", "parent", "thumbnail_url", "versions"]},
    {"name": "Upload", "fields": ["id", "name", "size", "progress", "status", "error"]},
    {"name": "Share", "fields": ["id", "file", "audience", "permission", "link", "expires_at"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "header", "capabilities": ["breadcrumb", "segmented-control", "action"], "required": true},
    {"slot": "toolbar", "capabilities": ["search", "filterable", "sortable"], "required": true},
    {"slot": "content", "capabilities": ["data-table", "file-upload", "selectable", "container"], "required": true},
    {"slot": "preview", "capabilities": ["drawer", "scroll-area", "activity-feed"], "required": true},
    {"slot": "folder-accent", "capabilities": ["folder", "file-management"], "required": false, "notes": "Rare UI Folder for featured/collection folders in grid view only — never inside dense tables."},
    {"slot": "task-checklist", "capabilities": ["task-list", "checklist"], "required": false, "notes": "Optional onboarding checklist for empty storage states."},
    {"slot": "upload", "capabilities": ["progress", "toast", "dialog"], "required": true},
    {"slot": "feedback", "capabilities": ["empty-state", "skeleton", "alert"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "uploading", "permission"],
  "responsive": {
    "1280+": "grid 4-6 tiles or full table; preview drawer",
    "1024": "grid 3 tiles; drop size column",
    "768": "grid 2 tiles; breadcrumb condensed",
    "390": "list rows with prominent upload button; preview full-screen"
  },
  "qa": [
    "Drag-and-drop never the only path (upload button + file input)",
    "Upload failures show per-file retry with reason",
    "Delete confirms with file name; trash restore works",
    "Keyboard can reach every tile/row action"
  ]
}
```
