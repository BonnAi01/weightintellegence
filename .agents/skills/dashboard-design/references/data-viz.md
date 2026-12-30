# Data Visualization Rules

Read when building analytics pages, KPI rows, chart cards, or any metric display. The core discipline: **visualizations answer questions**. Pick the chart from the question, style it with tokens, and never use a chart where a number or table is clearer.

## 1. Selection matrix

| Question being asked | Correct form | Notes |
|---|---|---|
| How has X changed over time? | Line (1–3 series) or area (volume) | Line = comparison, area = magnitude |
| How do categories compare? | Horizontal bar (sorted desc) | Vertical bars only for time buckets |
| What is the composition over time? | Stacked bar (or 100% stacked) | Stacked area only for cumulative flows |
| What share is each part (≤4 parts)? | Donut with center total | >4 parts → sorted bar |
| When does activity happen? | Heatmap (day × hour/week) | Two dimensions required |
| Where do users drop off? | Funnel or horizontal staged bars | Show conversion % between stages |
| Exact values, many attributes | Table | Charts lose to tables for lookup |
| Single value vs target | KPI card + progress/sparkline | No chart chrome needed |
| Distribution | Histogram / box plot | Only when the distribution is the story |

Anti-selection: no pie with >4 slices, no 3D, no dual y-axes unless the correlation is the point, no radar charts in enterprise UI, no gauges unless a single capacity metric dominates the product.

## 2. Chart card anatomy

```
┌───────────────────────────────────────────┐
│ Title 13/600    [current value inline]  ⋯ │   header row 40–44px
├───────────────────────────────────────────┤
│  plot area (fills card, ~200–320px tall)  │
│  axes · gridlines · series                │
├───────────────────────────────────────────┤
│ optional legend (only if 2+ series)       │   footer row when needed
└───────────────────────────────────────────┘
```

- Card: `--surface`, 1px border, radius 10, padding 16–20. The chart never gets its own inner card.
- Title area may include: selected period, total value, delta. If the card shows one series, the "legend" is the title — don't repeat it.
- Overflow `⋯`: Export CSV/PNG, View as table, Fullscreen (only if real), Configure.
- One question per card. If you need "Revenue and churn and NPS", that's three cards.

## 3. Styling rules (override library defaults — they are never on-brand)

- Lines: 1.5–2px, no markers unless data points are sparse (<12) or hovered; smooth curves off by default (`monotone` at most — no cardinal splines that lie about data).
- Areas: fill = series color at 8–15% alpha, flat (no multi-stop gradients), area edge = 1.5px line.
- Bars: max 24–32px thick, radius 2–3 top corners only, 1–2px gap between bars, grouped bars ≤3 series, stacked bars get 1px surface-color separators.
- Gridlines: horizontal only, `--border-subtle`, dashed off (solid hairline), removed entirely for sparse/mini charts.
- Axes: labels 11px `--text-muted`; y-axis often unnecessary (values in tooltip + first/last labels) — remove it when gridlines communicate scale; x-axis shows 4–8 ticks, never rotated text (thin the ticks instead).
- Colors: `--chart-1..6` in order; single-series charts use `--accent`. Sequential intensity = accent at 15/30/50/70/90%.
- Tooltip: value (bold, tabular) + series label + comparison when useful; follows cursor with 8px offset, clamps to card bounds, `--surface-elevated` + border + shadow.
- No chartjunk: no background fills, no decorative patterns, no gradients, no animated draw-in longer than 400ms (respect reduced motion).
- Legend: only when >1 series and colors aren't directly labeled; 11.5px, 8px swatch (radius 2), right-aligned or top-right; clickable to toggle series (with dimming of toggled-off, not removal).

## 4. Number & label formatting

| Kind | Format | Example |
|---|---|---|
| Currency (table/chart axis) | compact | `$1.2M`, `$980k` |
| Currency (KPI, detail) | full, separators | `$1,240,000` |
| Large counts | compact ≥10k | `12.4k`, `1.8M` |
| Percent | 1 decimal max | `18.4%` |
| Delta | sign + 1 decimal + period | `+18.4% vs last month` |
| Duration | compact units | `2h 14m`, `1d 6h` |
| IDs, counts in tables | no separators <10k | `1842` |

Always `Intl.NumberFormat`/`Intl.DateTimeFormat` (or project helpers). Axis labels round to human-friendly values (0/25k/50k, not 23,847). Currency has one symbol convention product-wide.

## 5. Realistic chart data

- No perfect curves: add plausible noise (±3–8%), weekday/weekend rhythm for human activity, seasonality for business metrics, one believable anomaly if it aids the story.
- Trends have context: new feature launches (step up), churn events (step down), marketing spikes (needle + decay). A flat line with one spike is more believable than a smooth arc.
- Series relationships stay consistent with the domain (signups ≥ activations ≥ paid).
- Comparisons align periods (same number of days; note partial periods instead of plotting them equal).
- Seed mock data deterministically so screenshots don't shift between renders.

## 6. Chart states

- **Loading**: ghost chart at final dimensions (axes + faint 6–8% shapes), not a spinner.
- **Empty**: axis frame + centered "No data for this period" + action ("Change date range" / "Connect a source").
- **Error**: brief message + Retry inside the card.
- **Partial**: render what loaded; annotate gaps in the line (dashed segment) rather than silently bridging.
- **Too much data**: downsample to ~250 points per series; aggregate beyond (hourly → daily).
- **Day-one dashboard**: for brand-new accounts, show sample/demo data explicitly labeled ("Sample data — connect a source to see yours"), never an empty grid of gray boxes.

## 7. Accessibility & performance

- Colorblind safety: series distinction via direct labels or end-of-line labels when possible; patterns/dash styles allowed in dense scientific contexts; legend swatches have text labels.
- Don't rely on hover for critical values: show first/last/current values as text.
- Charts get an accessible alternative: "View as table" affordance or `aria-label` summary ("Revenue increased 18.4% month over month to $124,230"). If the chart is load-bearing for work, the table view is required.
- Animate only opacity/transform, ≤400ms, disabled under reduced motion.
- Memoize chart configs/options (Recharts objects re-render whole charts); lazy-load chart libraries off the initial route; avoid re-layout on resize storms (debounce ResizeObserver).
- Library discipline: use the project's installed lib (Recharts, visx, Nivo, Chart.js, ECharts). Style via tokens; never ship library default themes.

## 8. Analytics page assembly (pattern)

1. Page header: title + date range (presets + custom) + comparison toggle + export.
2. KPI row: 3–5 cards — the metrics the user is accountable for, each with comparison. Order by decision value, not alphabetical.
3. Primary chart: the trend that explains the KPIs (full width or 2/3).
4. Secondary charts: 2–4 breakdowns (channel, segment, geography) in a grid.
5. Breakdown table: top N with share-of-total column + inline bars; link to filtered list pages.
6. Every filter on the page scopes everything below it — show the active scope near the date range, and keep it URL-synced.
