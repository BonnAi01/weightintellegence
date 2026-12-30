# Recipe: Log explorer

**Pattern**: `logs` · **Archetype**: monitoring · **Density**: compact · **Intensity**: 8/8 · **Context**: dense-enterprise

Query-driven, high-volume, read-only. The reader is debugging under time pressure: query fast, scan fast, open context, get out.

## Anatomy

1. **Header** — query bar (monospace, syntax hints), time range with quick presets (15m/1h/24h/7d + custom + relative), live-tail toggle.
2. **Facets** — level (error/warn/info/debug), service, host/region, trace ID. Multi-select with counts; applied facets as chips.
3. **Log stream** — virtualized monospace rows: timestamp (ms), level badge, service tag, message, trace link. Follow-tail pauses on manual scroll with a "Jump to live" pill.
4. **Row detail** — drawer: full message, structured fields (JSON viewer), trace spans, related logs (same trace), copy permalink.
5. **Empty/error states** — "No logs in range" with query echo; parse errors highlight the query position.
6. **Performance discipline** — windowed rendering (10k+ rows), no layout shift on append, stable line height.

## Build plan

```json
{
  "recipe": "logs",
  "pattern": "logs",
  "archetype": "monitoring",
  "density": "compact",
  "intensity_budget": 2,
  "data_models": [
    {"name": "LogLine", "fields": ["id", "timestamp", "level", "service", "host", "message", "trace_id", "fields"]},
    {"name": "LogQuery", "fields": ["query", "range", "facets", "live_tail"]},
    {"name": "Trace", "fields": ["id", "root_service", "duration_ms", "spans"]}
  ],
  "requires": [
    {"slot": "query-bar", "capabilities": ["search", "input", "code-block"], "required": true},
    {"slot": "time-range", "capabilities": ["date-range", "filterable"], "required": true},
    {"slot": "facets", "capabilities": ["filterable", "multi-select", "badge"], "required": true},
    {"slot": "stream", "capabilities": ["virtualized-table", "data-table", "scroll-area", "status"], "required": true},
    {"slot": "detail", "capabilities": ["drawer", "code-block", "diff"], "required": true},
    {"slot": "tail", "capabilities": ["loading", "streaming"], "required": false},
    {"slot": "feedback", "capabilities": ["loading", "empty-state", "banner"], "required": true}
  ],
  "states": ["loading", "empty", "no-results", "error", "streaming", "paused"],
  "responsive": {
    "1280+": "facets left + stream + detail drawer",
    "1024": "facets popover, wider stream",
    "768": "stream only + filter sheet",
    "390": "compact rows, tap expands detail sheet"
  },
  "qa": [
    "Fixed line height; appends never shift scroll position",
    "Level conveyed by text/icon, color secondary",
    "Follow-tail state obvious (live vs paused) and resumable",
    "Query persists in URL; copy permalink works per line"
  ]
}
```
