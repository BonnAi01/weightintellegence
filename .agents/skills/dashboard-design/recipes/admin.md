# Recipe: Admin / internal tooling

**Archetype**: workspace · **Density**: compact · **Intensity budget**: 1 · **Context**: dense-enterprise

Admin tools are judged by how fast a staff member can find a record, understand its state, and take a safe action. Visual restraint is not a preference here; it is the safety model. Every destructive action is gated and audited.

## Anatomy

1. **Shell** — sidebar: Members, Roles & permissions, Billing, Integrations, Audit log, Security, API keys. Nothing else competes.
2. **Members table** — identity, role, status (active/invited/suspended), last active, actions. Bulk: change role, suspend, resend invite. Role change via dialog with permission summary.
3. **Roles & permissions** — roles list + permission matrix (checkboxes grouped by area), effective-permission preview before save. Changes show a diff summary and require explicit save.
4. **Billing** — plan card (current plan, seats used vs included, renewal date), invoice table (date, amount, status, PDF), payment method. Seat changes preview proration.
5. **Integrations** — card grid (logo, status, last sync, scope), connect/disconnect with OAuth readiness, API keys with reveal-once + copy + rotate flows.
6. **Audit log** — virtualized table: actor, action, target, IP, timestamp, metadata. Filters by actor/action/date. Read-only, exportable.
7. **Security** — SSO/SCIM status, session policy, 2FA enforcement, IP allowlist. Each setting explains effect and scope.
8. **Danger zone** — workspace deletion/transfer, separated visually, type-to-confirm, consequence stated.
9. **Optional Rare UI accents** — Notification Bell (header alert state), Delete Button (one-off row deletes with inline confirm). Optional: bulk deletes keep the bulk bar and its dialog; never duplicate an existing bell.

## Build plan

```json
{
  "recipe": "admin",
  "pattern": "user-management",
  "archetype": "workspace",
  "density": "compact",
  "intensity_budget": 1,
  "data_models": [
    {"name": "Member", "fields": ["id", "name", "email", "role", "status", "last_active_at", "mfa"]},
    {"name": "Role", "fields": ["id", "name", "description", "permissions[]", "member_count"]},
    {"name": "AuditEvent", "fields": ["id", "actor", "action", "target", "ip", "metadata", "created_at"]},
    {"name": "Invoice", "fields": ["id", "date", "amount", "currency", "status", "url"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "members-table", "capabilities": ["data-table", "selectable", "bulk-actions", "filterable", "pagination"], "required": true},
    {"slot": "role-controls", "capabilities": ["select", "dialog", "badge"], "required": true},
    {"slot": "permission-matrix", "capabilities": ["checkbox", "form", "form-validation"], "required": false},
    {"slot": "billing", "capabilities": ["container", "data-table", "badge", "action"], "required": false},
    {"slot": "integrations", "capabilities": ["file-upload", "status", "action"], "required": false},
    {"slot": "audit-log", "capabilities": ["data-table", "filterable", "sortable", "pagination"], "required": true},
    {"slot": "header-notifications", "capabilities": ["unread-indicator", "navigation-feedback"], "required": false, "notes": "Rare UI Notification Bell in the app header when alert state is meaningful; never duplicate an existing bell or the toast system."},
    {"slot": "row-delete", "capabilities": ["destructive-action", "confirmation"], "required": false, "notes": "Rare UI Delete Button for one-off row deletes where inline confirmation improves flow; bulk deletes keep the bulk bar."},
    {"slot": "danger-zone", "capabilities": ["alert", "dialog", "approval"], "required": true},
    {"slot": "feedback", "capabilities": ["toast", "empty-state", "skeleton", "alert"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "permission", "read-only", "pending-invite", "saving"],
  "responsive": {
    "1280+": "full tables and matrix; side nav persistent",
    "1024": "matrix scrolls horizontally with sticky first column; tables drop metadata columns",
    "768": "tables priority columns; role editor in sheet; billing cards stack",
    "390": "member rows as cards with role menu; matrix becomes per-role accordions"
  },
  "qa": [
    "Destructive verbs are named precisely ('Suspend access', not 'Remove') and confirmed with the target named",
    "Permissions matrix changes never save silently; a diff/preview exists before commit",
    "Audit log is append-only in the UI and exportable; timestamps absolute with relative on hover",
    "API keys: reveal-once pattern, copy affordance, rotation path; never rendered in full by default",
    "Read-only/permission states disable controls with an explanation, not silently"
  ]
}
```
