# Recipe: Search results

**Pattern**: `search` · **Archetype**: search · **Density**: default · **Intensity**: 10/6 · **Context**: default-saas

A results page, not a landing page: query echo, facets, grouped results, honest relevance. The reader arrives with intent and should leave with the right record or a better query.

## Anatomy

1. **Header** — large search input (query echoed, clear affordance, `/` to focus), result count, search-scope select (Everything / Companies / Deals…).
2. **Facets rail** — type, owner, status, date range; counts per facet; multi-select; "Clear all". Collapses to a popover/sheet on smaller screens.
3. **Result groups** — grouped by entity type with a visible group header and per-group "View all N". Rows: icon/thumbnail, title with match highlighting, snippet with highlighted terms, badges (status/type), metadata line.
4. **Relevance controls** — sort (relevance / newest / name), toggle "include archived".
5. **Empty states** — no query (recent searches + suggestions), no results (query echo, spelling tips, broaden-filters action).
6. **Keyboard** — ↑/↓ through results, Enter opens, Cmd+Enter opens in new tab, Esc clears.

## Build plan

```json
{
  "recipe": "search",
  "pattern": "search",
  "archetype": "search",
  "density": "default",
  "intensity_budget": 1,
  "data_models": [
    {"name": "SearchResult", "fields": ["id", "type", "title", "snippet", "highlights", "metadata", "url"]},
    {"name": "Facet", "fields": ["id", "label", "values", "counts", "selected"]},
    {"name": "RecentQuery", "fields": ["query", "searched_at", "result_count"]}
  ],
  "requires": [
    {"slot": "search-bar", "capabilities": ["search", "input", "keyboard-first", "command-menu"], "required": true},
    {"slot": "facets", "capabilities": ["filterable", "multi-select", "date-range"], "required": true},
    {"slot": "results", "capabilities": ["data-table", "selectable", "sortable", "status"], "required": true},
    {"slot": "empty", "capabilities": ["empty-state"], "required": true},
    {"slot": "feedback", "capabilities": ["skeleton", "loading"], "required": true}
  ],
  "states": ["default", "loading", "empty", "no-results", "error"],
  "responsive": {
    "1280+": "facets rail + grouped results",
    "1024": "facets popover",
    "768": "single column, group headers sticky",
    "390": "full-width rows, metadata condensed"
  },
  "qa": [
    "Query visible in input + URL; back button restores prior queries",
    "Match highlighting uses weight, not just color",
    "Result count announced (aria-live) after each query",
    "Recent searches appear for empty queries"
  ]
}
```
