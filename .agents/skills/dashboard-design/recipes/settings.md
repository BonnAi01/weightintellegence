# Recipe: Settings

**Archetype**: settings · **Density**: comfortable/default · **Intensity budget**: 1 · **Context**: default-saas

Settings pages are a contract: change something, understand what it affects, save or discard safely. The layout is deliberately calm — the complexity lives in the descriptions and the save behavior, not the visuals.

## Anatomy

1. **Sub-navigation** — vertical list (Profile, Workspace, Members, Notifications, Billing, Integrations, API, Security), current section highlighted, URL-synced. On mobile → select or horizontal scroll tabs.
2. **Section pattern** — title (15/600) + one-line description (12.5 muted) + form group. Groups 24–32px apart with 16px field gaps; group dividers subtle. Content column max 640–720px, left-aligned (not centered).
3. **Field rules** — visible labels, helper text under the field for format hints, errors replace helper text in danger color with `aria-describedby`. Requiredness shown as "Optional" on exceptions.
4. **Save model — pick ONE per app**:
   - *Dirty footer*: sticky bar appears when the form differs from saved state: "You have unsaved changes" + Discard (ghost) + Save (primary). Leaving with dirty state warns.
   - *Autosave sections*: toggles and simple selects save instantly with a subtle "Saved" indicator and optimistic rollback on failure. Never autosave multi-field text.
5. **Danger zone** — destructive and account-level actions last, visually separated, with type-to-confirm for irreversible ones.
6. **Personal vs workspace scope** — clearly labeled sections ("Your preferences" vs "Workspace settings"); permission-gated sections show read-only state with an explanation.

## Build plan

```json
{
  "recipe": "settings",
  "pattern": "settings",
  "archetype": "settings",
  "density": "comfortable",
  "intensity_budget": 1,
  "data_models": [
    {"name": "Profile", "fields": ["name", "email", "avatar", "timezone", "language"]},
    {"name": "WorkspaceSettings", "fields": ["name", "slug", "logo", "default_role", "retention_days"]},
    {"name": "NotificationPrefs", "fields": ["channel", "event", "enabled", "frequency"]},
    {"name": "Session", "fields": ["device", "location", "last_active_at", "current"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "section-nav", "capabilities": ["tabs", "navigation"], "required": true, "notes": "tabs for local sections, sidebar for global nav"},
    {"slot": "form-controls", "capabilities": ["form", "input", "textarea", "select", "switch", "form-validation"], "required": true},
    {"slot": "save-pattern", "capabilities": ["action", "toast"], "required": true},
    {"slot": "danger-zone", "capabilities": ["alert", "dialog", "approval"], "required": false},
    {"slot": "sessions", "capabilities": ["data-table", "action"], "required": false},
    {"slot": "feedback", "capabilities": ["skeleton", "empty-state", "alert"], "required": true}
  ],
  "states": ["loading", "empty", "clean", "dirty", "saving", "saved", "error", "validation-error", "read-only", "permission"],
  "responsive": {
    "1280+": "left sub-nav + 640-720px content column",
    "1024": "sub-nav becomes horizontal tabs above content",
    "768": "single column; groups stack; sticky save bar full-width",
    "390": "sections as accordions or stacked cards; every control ≥40px touch target"
  },
  "qa": [
    "Exactly one save pattern in the whole app; dirty-state warning on navigation",
    "Every toggle states its immediate effect; autosave failures revert visibly",
    "Errors appear at the field on blur/submit; focus moves to the first invalid field",
    "Read-only/permission variants exist for every section, with an explanation",
    "Long forms have section anchors; browser back works with URL-synced sections"
  ]
}
```
