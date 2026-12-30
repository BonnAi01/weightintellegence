# Recipe: User & role management

**Pattern**: `user-management` · **Archetype**: workspace · **Density**: compact · **Intensity**: 10/6 · **Context**: dense-enterprise

Access control is a safety surface: every change is explicit, reversible where possible, and auditable. Bulk operations state exactly who is affected.

## Anatomy

1. **Shell** — sidebar: Members, Invitations, Roles, Permissions, Teams, SSO, Audit log.
2. **Header** — title + seat usage summary ("42 of 50 seats") + primary action (Invite).
3. **Toolbar** — search (name/email), role filter, status filter (active/invited/suspended), saved views.
4. **Members table** — avatar+name+email, role (inline select with permission summary on change), status badge, MFA badge, last active, row menu (edit, suspend, resend invite, remove).
5. **Selection bulk bar** — "N selected · Change role · Suspend · Remove"; confirmation lists affected users by name/email.
6. **Invite dialog** — emails (multi, validated), role preset with capability summary, personal message, expiry shown.
7. **Role editor** — role list + permission matrix grouped by area; effective-access preview; save shows a diff summary.
8. **Pending invitations panel** — email, role, sent, expires, resend/revoke.

## Build plan

```json
{
  "recipe": "user-management",
  "pattern": "user-management",
  "archetype": "workspace",
  "density": "compact",
  "intensity_budget": 1,
  "data_models": [
    {"name": "Member", "fields": ["id", "name", "email", "role", "status", "mfa", "last_active_at", "joined_at"]},
    {"name": "Invitation", "fields": ["id", "email", "role", "sent_at", "expires_at", "invited_by"]},
    {"name": "Role", "fields": ["id", "name", "description", "permissions", "member_count"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "members", "capabilities": ["data-table", "selectable", "bulk-actions", "filterable", "pagination"], "required": true},
    {"slot": "role-controls", "capabilities": ["select", "dialog", "badge", "approval"], "required": true},
    {"slot": "matrix", "capabilities": ["checkbox", "form", "form-validation"], "required": false},
    {"slot": "invites", "capabilities": ["container", "status", "action"], "required": true},
    {"slot": "feedback", "capabilities": ["toast", "empty-state", "skeleton"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "permission", "read-only"],
  "responsive": {
    "1280+": "full table + matrix editor panel",
    "1024": "drop last-active column; matrix scrolls with sticky first column",
    "768": "member cards with role menu; invites collapsible",
    "390": "member rows with avatar, role, status; actions in row menu"
  },
  "qa": [
    "Role changes preview effective access before saving",
    "Bulk actions confirm with the affected list (names, not counts only)",
    "Seat limit states block invites with an explanation + upgrade path",
    "Suspend/remove are distinct verbs with distinct consequences"
  ]
}
```
