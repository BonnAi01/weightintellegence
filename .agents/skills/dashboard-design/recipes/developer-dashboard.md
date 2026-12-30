# Recipe: Developer dashboard

**Pattern**: `analytics-overview` (+ `entity-list`) · **Archetype**: dashboard · **Density**: compact · **Intensity**: 18/8 · **Context**: dense-enterprise

The daily landing page for engineers: what shipped, what is broken, what needs review. Speed of comprehension beats completeness.

## Anatomy

1. **Shell** — sidebar: Repositories, Deployments, Pull requests, Pipelines, Incidents, Settings.
2. **Header** — environment selector (production/staging), time window, "system status" badge.
3. **KPI row** — deploy frequency, lead time for changes, change failure rate, mean time to recovery (the DORA four, if the product tracks them).
4. **Deployments chart** — daily deploys, colored by outcome; failure annotation markers.
5. **Pipelines / builds table** — repo, branch, commit, status, duration, author, started. Failed builds sorted first when a failure filter is active.
6. **Open PRs panel** — age-ranked list with review state, author avatars, size (+/-), stale markers.
7. **Incidents strip** — active incidents with severity, duration and owner.
8. **Logs/console** — recent CI output in a monospace disclosure per failed build.
9. **Optional Rare UI accents** — GitHub Activity (repo/commit history), Animated Counter (one DORA metric), Code Block (short excerpts). Optional: each spends motion budget; keep the virtualized log viewer for volume.

## Build plan

```json
{
  "recipe": "developer-dashboard",
  "pattern": "analytics-overview",
  "archetype": "dashboard",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "Build", "fields": ["id", "repo", "branch", "commit", "status", "duration_s", "author", "started_at"]},
    {"name": "Deployment", "fields": ["id", "environment", "version", "status", "deployed_by", "deployed_at", "duration_s"]},
    {"name": "PullRequest", "fields": ["id", "title", "repo", "author", "reviewers", "additions", "deletions", "age_days", "ci_status"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "header", "capabilities": ["select", "status", "action"], "required": true},
    {"slot": "kpis", "capabilities": ["kpi", "metric-card", "metric-delta"], "required": true},
    {"slot": "deploys-chart", "capabilities": ["bar-chart", "chart"], "required": true},
    {"slot": "builds-table", "capabilities": ["data-table", "sortable", "filterable", "status"], "required": true},
    {"slot": "prs", "capabilities": ["data-table", "avatar", "badge"], "required": true},
    {"slot": "contribution-activity", "capabilities": ["contribution-history", "activity"], "required": false, "notes": "Rare UI GitHub Activity when the product tracks repo/commit activity; skip for generic infra dashboards."},
    {"slot": "metric-accent", "capabilities": ["animated-number", "metric"], "required": false, "notes": "One animated KPI accent at most (e.g. deploy frequency)."},
    {"slot": "incidents", "capabilities": ["banner", "status", "activity-feed"], "required": false},
    {"slot": "console", "capabilities": ["code-block", "terminal", "scroll-area"], "required": false},
    {"slot": "code-panel", "capabilities": ["code-block"], "required": false, "notes": "Rare UI Code Block for short log/commit excerpts; keep the virtualized log viewer for volume."},
    {"slot": "feedback", "capabilities": ["toast", "empty-state", "skeleton"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "partial", "stale"],
  "responsive": {
    "1280+": "KPI 4-up, chart + PR rail, tables full",
    "1024": "KPI 3-up, rail below",
    "768": "KPI 2-up, builds priority columns",
    "390": "KPI list, builds as rows with status first"
  },
  "qa": [
    "Status colors: success/failure/neutral only, with text labels",
    "Durations and timestamps tabular; relative age for PRs",
    "Failed items reachable in one click (filter chip or sorted first)",
    "Monospace for commit/console content"
  ]
}
```
