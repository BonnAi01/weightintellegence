# Worked Examples, Realistic Data & Code Patterns

Read when you need a concrete reference for decisions, formatting, or seeds.

## 1. Worked example — CRM "Companies" list (dense dark shell)

**Brief**: B2B sales CRM · AE/manager scanning accounts daily · workflow: find account → review context → log activity / update stage · entities: Company, Deal, Contact, Activity · accent indigo · density compact · dark mode.

**Structure decision**: the list *is* the page — one table dominates; KPIs would distract, so they're omitted (density over decoration). Page header + toolbar + table + bulk bar.

```
Companies                                             [+ Add company]
342 accounts · updated 2m ago        ← description carries a live fact
─────────────────────────────────────────────────────────────────────
[Search companies…   ] [Filter 2] [Owner] [Stage] [Last activity ▾]  [⋯]
Active: Segment: Enterprise ×  Owner: Dana Whitfield ×   Clear all
─────────────────────────────────────────────────────────────────────
□  COMPANY            SEGMENT      OWNER       OPEN DEALS  PIPELINE  PROB  LAST
□  ▦ Northwind Cloud  ●Enterprise  ◉ D.Whit…   4          $412,000  ▓▓▓░ 72%  2d ago
□  ▦ Vertice Analytics ●Mid-market  ◉ J.Li      2          $96,400   ▓▓░░ 41%  5d ago
□  ▦ Harborline Group  ●SMB         ◉ R.Okafor  1          $18,200   ▓░░░ 22%  Yesterday
...
─────────────────────────────────────────────────────────────────────
□ select all        1–25 of 342            [25 ▾]        ‹  1 / 14  ›
```

Column decisions (7 visible — the ceiling):

| Column | Type | Width | Why it earns a slot |
|---|---|---|---|
| Company | Identity | 240 min | Primary scan target; logo+name |
| Segment | Status | 130 | Filtered by constantly; drives playbooks |
| Owner | Owner | 150 | Accountability; avatar+name |
| Open deals | Metric | 90 right | Workload signal |
| Pipeline | Currency | 120 right | The money question |
| Probability | Stage/prob | 120 | Health at a glance (bar+%) |
| Last activity | Temporal | 120 | Recency = priority |

Left out: industry, location, created date, contacts count, tags → detail page. That is a deliberate decision, not an omission.

Behaviors: default sort `-last_activity`; row hover reveals `⋯`; row click → company drawer (context preserved) with "Open full page"; selecting rows swaps toolbar for `3 selected · $526,600 pipeline · [Assign owner] [Log activity] [Export] · Clear`.

States: loading = 7 skeleton rows incl. logo circles; empty = "No companies yet — add your first company or import a CSV"; no-results = chips + "Clear filters"; error = in-table retry. Mobile: Name+Segment+Owner+Pipeline visible, others scroll horizontally; actions pinned right.

## 2. Worked example — Analytics page (decision notes)

Brief: growth analytics for a SaaS; the question from leadership is "is revenue growth healthy and where does it come from". Assembly: date range (`Last 30 days`, vs prev period) → KPI row: MRR ($124.2k, +18.4%), Net revenue retention (112%, +2.1pt), Active accounts (1,284, +6.2%), Churn rate (1.8%, -0.3pt); primary chart: MRR by week (area, single accent series, goal line as dashed muted); secondary: revenue by plan (stacked bar, 3 series) + signups by channel (horizontal bar, share %); breakdown table: top 10 accounts by expansion with share bars. Every card states its comparison; the date control scopes the page; charts would be replaced by numbers if only one value mattered — they aren't here because trend + attribution are the questions.

## 3. Realistic seed data

**CRM companies (12 rows — enough for density patterns):**

| Company | Segment | Owner | Open | Pipeline | Prob | Last activity | Logo bg seed |
|---|---|---|---|---|---|---|---|
| Northwind Cloud | Enterprise | Dana Whitfield | 4 | $412,000 | 72% | 2d ago | N |
| Vertice Analytics | Mid-market | Jordan Li | 2 | $96,400 | 41% | 5d ago | V |
| Harborline Group | SMB | Ravi Okafor | 1 | $18,200 | 22% | Yesterday | H |
| Meridian Labs | Enterprise | Dana Whitfield | 3 | $288,500 | 85% | 4h ago | M |
| Pinewood Health | Mid-market | Sofia Almeida | 2 | $74,900 | 55% | 1w ago | P |
| Kestrel Logistics | Enterprise | Jordan Li | 5 | $531,700 | 63% | 3d ago | K |
| Auric Payments | Mid-market | Ravi Okafor | 1 | $42,000 | 30% | 2w ago | A |
| Braddock & Co. | SMB | Sofia Almeida | 0 | $0 | — | 1mo ago | B |
| Solstice Energy | Enterprise | Jordan Li | 2 | $196,300 | 48% | 6d ago | S |
| Lantern Retail | Mid-market | Dana Whitfield | 3 | $118,750 | 67% | Today | L |
| Copperfield Media | SMB | Ravi Okafor | 1 | $12,400 | 15% | 9d ago | C |
| Ironvale Manufacturing | Enterprise | Sofia Almeida | 4 | $356,900 | 90% | Yesterday | I |

People: Dana Whitfield, Jordan Li, Ravi Okafor, Sofia Almeida, Priya Raman, Marcus Chen.
Stage ↔ probability rule: Discovery 15–25 · Demo 30–45 · Proposal 50–70 · Negotiation 75–90 · Closed 100. Money correlated with segment: Enterprise $150k+, Mid-market $40–150k, SMB <$40k.

**Charts**: 12 weeks of MRR starting $105k, +1–2%/wk with a -2% dip week 5 (incident) and +4% spike week 9 (campaign); noise ±1.5%. Signups: weekday-high/weekend-low rhythm, channel split 42/27/19/12.

**Activity feed**: `Dana moved Northwind Cloud to Negotiation` · `Jordan logged a call with Solstice Energy` · `Sofia won Pinewood Health · $74,900`. Grouped Today / Yesterday / Mar 12.

Avatar fallback: hash the name → fixed surface tint + initials, deterministic across renders.

## 4. Formatting helpers

```ts
const compactUSD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }); // $1.2M
const fullUSD    = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });                    // $124,230
const pct1       = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });                                     // 18.4%
const compactNum = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });                                  // 12.4k

function relativeDate(d: Date): string {
  const mins = (Date.now() - d.getTime()) / 60000;
  if (mins < 1) return "Just now";
  if (mins < 60) return `${Math.floor(mins)}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  const days = Math.floor(mins / 1440);
  if (days < 7) return days === 1 ? "Yesterday" : `${days}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}
```

## 5. Code patterns

**Token usage (framework-agnostic):** components reference semantic tokens only.
```css
.data-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); padding: 16px; }
.kpi-value { font-size: 26px; line-height: 32px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--text-primary); }
```

**DataTable column defs (React/TS flavor):**
```tsx
const columns: Column<Company>[] = [
  { id: "name", header: "Company", minWidth: 240, priority: 0, sortable: true,
    accessor: (c) => <EntityCell name={c.name} secondary={c.domain} avatarSeed={c.name} /> },
  { id: "segment", header: "Segment", minWidth: 130, priority: 0,
    accessor: (c) => <StatusBadge tone="neutral">{c.segment}</StatusBadge> },
  { id: "owner", header: "Owner", minWidth: 150, priority: 1, accessor: (c) => <UserCell user={c.owner} /> },
  { id: "pipeline", header: "Pipeline", minWidth: 120, align: "right", priority: 1,
    accessor: (c) => <span className="tabular">{compactUSD.format(c.pipeline)}</span> },
  { id: "probability", header: "Prob.", minWidth: 120, priority: 2,
    accessor: (c) => <ProbabilityBar value={c.probability} /> },
  { id: "lastActivity", header: "Last", minWidth: 120, priority: 2, accessor: (c) => relativeDate(c.lastActivityAt) },
];
```

**KPI card markup:**
```tsx
<div className="kpi-card">
  <div className="kpi-label">MRR</div>
  <div className="kpi-value">{fullUSD.format(mrr)}</div>
  <div className="kpi-delta kpi-delta--up">▲ +18.4% <span>vs last month</span></div>
  <Sparkline data={mrrSeries} />
</div>
```

**Shell grid:**
```css
.app { display: grid; grid-template-columns: 256px 1fr; grid-template-rows: 52px 1fr; height: 100dvh; }
.app__header { grid-column: 1 / -1; border-bottom: 1px solid var(--border); background: var(--surface); }
.app__sidebar { border-right: 1px solid var(--border); background: var(--surface); overflow-y: auto; }
.app__main { overflow-y: auto; padding: 24px 32px; }
@media (max-width: 1023px) { .app { grid-template-columns: 64px 1fr; } }
@media (max-width: 767px)  { .app { grid-template-columns: 1fr; } .app__sidebar { position: fixed; inset: 52px auto 0 0; width: 260px; transform: translateX(-100%); } }
```

**Mock data module:**
```ts
// mocks/companies.ts — deterministic, typed, correlated
export const companies: Company[] = [ /* the §3 table */ ];
```

## 6. Adapting the reference screenshot language

When the user supplies a screenshot or names products (Linear/Stripe/Notion): extract **composition** (sidebar width, header height, density), **hierarchy** (what's biggest/quietest), **surface ladder**, **border treatment**, **table structure**, **component vocabulary** (badges, avatars, chips, bars). Recreate those principles with your own tokens — never copy logos, brand colors, or proprietary content. The visual DNA: near-black multi-surface shell, hairline borders, 13px UI text, dense 40–44px rows, restrained single accent, tiny status badges, right-aligned tabular numbers, and one dominant data region per screen.
