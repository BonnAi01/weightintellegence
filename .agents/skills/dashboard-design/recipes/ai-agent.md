# Recipe: AI agent / assistant dashboard

**Archetype**: dashboard · **Density**: default/compact · **Intensity budget**: 3 · **Context**: ai-product

AI surfaces have two modes: *operating* an agent (runs, tools, approvals, cost) and *talking* to one (chat/streaming). Keep them visually distinct but on one system. Motion here communicates state (thinking, streaming, tool progress) instead of decorating; see `references/states-and-interactions.md` for the motion budget.

## Anatomy

1. **Shell** — sidebar with agent/workspace switcher, nav (Runs, Agents, Tools, Evals, Settings), usage footer.
2. **Agent header** — agent identity, status badge (idle/running/waiting-approval/failed), environment, actions (Run, Pause, Settings).
3. **Usage strip** — tokens, cost, latency p50/p95, error rate. Metric cards with comparison periods.
4. **Run timeline / activity stream** — the centerpiece: reasoning steps, tool calls with inputs/outputs (collapsible), retries, approvals, completion. Streaming additions are announced politely and never steal scroll.
5. **Conversation pane** (assistant mode) — message list with streaming responses, prompt composer with model selector and stop control; reader-aware auto-follow.
6. **Approvals** — human-in-the-loop cards: what will happen, target resource, allow-once / remember / deny. Decisions are explicit states, never color-only.
7. **Cost chart** — spend by day/model with budget line; breakdown table by agent/tool.
8. **Logs** — filterable, virtualized, monospace, with level chips and copy support.
9. **Optional Rare UI accents** — Animated Counter (one headline metric), Step Player (sequence playback), Grid Reveal (generated media). Optional opportunities, not requirements: each spends motion budget, so include at most one or two per page.

## Build plan

```json
{
  "recipe": "ai-agent",
  "pattern": "agent-console",
  "archetype": "dashboard",
  "density": "default",
  "intensity_budget": 3,
  "data_models": [
    {"name": "Agent", "fields": ["id", "name", "status", "model", "environment", "created_at"]},
    {"name": "Run", "fields": ["id", "agent", "status", "started_at", "duration_ms", "tokens_in", "tokens_out", "cost_usd", "error"]},
    {"name": "Step", "fields": ["id", "run", "type", "tool", "input", "output", "status", "started_at", "duration_ms"]},
    {"name": "Approval", "fields": ["id", "run", "action", "resource", "requested_at", "decision", "decided_by"]}
  ],
  "requires": [
    {"slot": "shell", "capabilities": ["sidebar", "navigation"], "required": true},
    {"slot": "agent-header", "capabilities": ["status", "badge", "action"], "required": true},
    {"slot": "usage-metrics", "capabilities": ["kpi", "metric-delta", "number-animation"], "required": true},
    {"slot": "run-timeline", "capabilities": ["agent-activity", "tool-call", "timeline"], "required": true},
    {"slot": "conversation", "capabilities": ["chat", "message", "streaming"], "required": false, "notes": "assistant mode only"},
    {"slot": "composer", "capabilities": ["prompt-input"], "required": false},
    {"slot": "approvals", "capabilities": ["approval", "action"], "required": true},
    {"slot": "cost-chart", "capabilities": ["bar-chart", "chart", "kpi"], "required": false},
    {"slot": "logs", "capabilities": ["logging", "code-block", "scroll-area", "filterable"], "required": false},
    {"slot": "metric-accent", "capabilities": ["animated-number", "metric"], "required": false, "notes": "Rare UI Animated Counter for one headline run metric only; never every metric."},
    {"slot": "run-steps", "capabilities": ["sequence", "process-status"], "required": false, "notes": "Rare UI Step Player for execution/setup playback — skip when the run timeline already owns the surface."},
    {"slot": "generation-state", "capabilities": ["ai-loading", "progressive-reveal"], "required": false, "notes": "Rare UI Grid Reveal only when the agent generates images or visual artifacts; text-only agents skip it."},
    {"slot": "feedback", "capabilities": ["loading", "empty-state", "toast"], "required": true}
  ],
  "states": ["loading", "empty", "running", "streaming", "waiting-approval", "error", "cancelled", "rate-limited"],
  "responsive": {
    "1280+": "3-zone: run list + step detail + inspector rail",
    "1024": "two-zone; inspector collapses into tabs",
    "768": "single column: metrics, timeline, approvals; logs behind a tab",
    "390": "chat-first: messages + composer sticky bottom; runs via sheet"
  },
  "qa": [
    "Streaming updates do not move the reader's scroll position; completion is announced once",
    "Tool calls render input vs output distinctly; long output is truncated with expand",
    "Approval decisions leave an explicit residue (who, when, decision)",
    "Cost/tokens use tabular numerals; budget line is a real value, not decoration",
    "Failed runs explain what failed and offer retry; cancelled runs are visually distinct from failed"
  ]
}
```
