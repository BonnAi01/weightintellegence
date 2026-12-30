# Rare UI — Usage Rules

Role: **specialized interaction & motion layer**. Rare UI is a source-owned shadcn-compatible registry of animated components. It sits *above* the application foundation — never replaces it — and is selected only when a specific interaction or state genuinely benefits from motion.

```
project components → foundation (shadcn/Radix/Base) → Rare UI enhancement → optional other motion libraries
```

Rare UI is **not** the default application foundation and must never be used "because it exists".

## Classification (not all items are equal)

| Tier | Items | Behavior |
|---|---|---|
| **Utility** (dashboard-safe) | Animated Counter, Notification Bell, Task List, Step Player, Delete Button, OTP Input | Function first; can live in dense products inside the intensity budget |
| **Specialized** (context-dependent) | Grid Reveal, GitHub Activity, Folder, Code Block, Scroll Progress, Duration Picker, Family Drawer | Use where the surface genuinely has that object/state (AI generation, dev activity, files, docs) |
| **Decorative** (selective only) | Fluid Orb, Matrix Orb, Gravity Letters, Gooey Nav, Bounce/Hook/Proximity Sidebars, Emoji Reaction | One per viewport at most; never in dense analytics/monitoring/CRM |

Verified intensity defaults live in `catalog.json`; treat `visual_intensity` / `motion_intensity` as the contract, not this table.

## When Rare UI wins

- **Animated metrics**: one or two headline KPIs per page (`Animated Counter`) — never every metric, never fast-updating cells inside tables.
- **Meaningful notification state**: app header / sidebar bell with an unread count that actually changes (`Notification Bell`).
- **Workflow & onboarding progress**: setup steps, agent run steps, sequence playback (`Step Player`), lightweight checklists (`Task List`).
- **Developer activity**: contribution heatmaps in developer/engineering dashboards (`GitHub Activity`, `Code Block`).
- **AI generation states**: image/asset generation loading that resolves into the result (`Grid Reveal`) — a real state pattern, not decoration.
- **AI presence/state**: voice/assistant focus moments (`Fluid Orb`, `Matrix Orb`) on AI landing or focused experiences only.
- **Inline destructive confirmation**: one-off row/entity deletes where an inline confirm improves flow (`Delete Button`).
- **Selective accents**: playful/experimental surfaces where the brand allows motion 4–5 (`Gravity Letters`, `Gooey Nav`).

## When Rare UI loses (project-first, hard)

If the project already has an equivalent, reuse it and extend its variants:

- existing `AnimatedCounter` / `MetricCard` with number animation → **do not** add `Animated Counter`;
- existing `NotificationBell` or a notification dropdown → **do not** duplicate it;
- existing `Stepper`/wizard → evaluate it first; only Rare UI's Step Player if playback behavior is the actual requirement;
- existing table row-action / confirm pattern → **do not** swap in `Delete Button` wholesale;
- existing sidebar/navigation → **never** replace it just to add motion.

Also skip Rare UI when: the surface is a dense data table, a monitoring wall, a financial table, or anything keyboard-primary with no time budget for motion; the motion budget is already spent; or the component cannot be adapted to tokens/density.

## Selection checklist (all must hold)

1. Functionality matches (capability, not vibes).
2. Project architecture permits it (React + Tailwind + shadcn-compatible setup, or a consciously adapted copy).
3. Visual language is compatible (adapt to the product's tokens, radius, density).
4. Motion budget permits it (`engine/capability-map.json` intensity contexts; Rare UI participates like any other source).
5. Density permits it (utility items pass; decorative items do not).
6. Accessibility is acceptable (keyboard path exists or can be added; reduced-motion fallback present).
7. It adds meaningful interaction value (an animation that communicates something).

Decorative motion is never a reason to select a component.

## Surface guidance

| Surface | Good candidates | Avoid |
|---|---|---|
| Analytics dashboard | Animated Counter, Notification Bell; Step Player only if a process is shown | Gravity Letters, Fluid Orb, Gooey Nav |
| AI dashboard | Fluid Orb, Matrix Orb, Grid Reveal, Step Player, Animated Counter, Notification Bell (within budget) | more than one orb at once |
| Developer dashboard | GitHub Activity, Animated Counter, Notification Bell, Step Player, Task List; Code Block | decorative motion |
| Project management | Task List, Step Player, Animated Counter, Notification Bell, Delete Button | orbs/gravity letters |
| Admin | Delete Button, Notification Bell, Animated Counter (sparingly) | all decorative items |
| File manager | Folder, Task List; Animated Counter as storage/usage accent | orbs, gooey nav |
| AI image generation | Grid Reveal (state pattern), Fluid Orb for the generate moment | decorative spam |

Rare UI count targets (guidance, not limits): dense enterprise 0–3 · polished SaaS 1–5 · AI experience 2–6 · marketing/experimental — higher is acceptable.

## Reference-based design

When the user supplies a screenshot of a polished dashboard: analyze the visual direction and interaction patterns first, then decide whether Rare UI can reproduce or enhance one of those patterns. The reference remains the source of visual direction; never inject Rare UI by default.

## Mixing rule

Rare UI is layered *above* the foundation, not beside it:

- project components → foundation → shadcn/Radix/Base → Rare UI → optional other motion libraries;
- a Rare UI utility component may coexist with one effect library, but **decorative** Rare UI + another effect library on the same surface is a mixing violation (`rare-ui-library-mixing`);
- more than one decorative Rare UI component on one surface = `rare-ui-decoration-spam` (error); several high-motion items at once = `rare-ui-motion-overload`;
- when a project already has an effect layer, prefer the calmest option; do not stack Rare UI orbs/nav on top of beUI/Aceternity/React Bits animations.

## Retrieval (never guess APIs)

1. List: fetch `https://www.rareui.com/r/registry.json` or browse `https://www.rareui.com/components`.
2. Inspect: `npx shadcn@latest view swamimalode07/rare-ui/<name>` or fetch `https://www.rareui.com/r/<name>.json`; read the component page for props, interaction and credits.
3. Install: `npx shadcn@latest add swamimalode07/rare-ui/<name>`.
4. Read the returned source; only then write JSX against the real API.

Verified prop highlights (catalog `props` field): Animated Counter (`value`, `decimals`, `duration`, `padStart`, `separator`, `decimalSeparator`, `grouping`, `prefix`, `suffix`), Notification Bell (`count`, `max`, `variant`, `size`, `color`, `asChild`), Step Player (`steps`, `value`, `playing`, `duration`, `loop`, `size`, `showControl`, `seekable`), Task List (`tasks`, `defaultTasks`, `onTasksChange`, `size`, `accent`), Grid Reveal (`src`, `alt`, `progress`, `aspect`, `caption`, `onError`), GitHub Activity (`username`, `contributions`, `repos`, `year`, `accent`, `cellSize`, `months`), Fluid Orb (`color`, `size`), Matrix Orb (`state`, `level`, `size`, `color`, `dots`, `labels`), Delete Button (`onConfirm`, `onCancel`).

## Adaptation (mandatory)

- Recolor to semantic tokens (components accept `accent`/`color` props and Tailwind classes; remove foreign palette values).
- Match radius, border, shadow and density to the product scale; utility items should read as product controls, not demos.
- Add missing states and a reduced-motion fallback for anything animated (Grid Reveal and Fluid Orb ship still-frame behavior; others need it added).
- Keep exactly one animation dependency (Motion). Do not add a second motion library to modify a Rare UI component.
- Prune demo content/props; keep the component source-owned and typecheck it.

## Attribution & license

MIT (repository LICENSE). The license covers the component source only — the Rare UI brand, logo and site design are not part of the component license. Attribution is appreciated; components must not be resold as a kit. Record credits when a component page lists them (e.g. Fluid Orb is inspired by chatgpt.com).

## Anti-patterns

| Id | Pattern | Fix |
|---|---|---|
| `RARE_UI_DECORATION_SPAM` | Multiple decorative Rare UI components on one dashboard | Keep at most one; demote the rest |
| `RARE_UI_SIDEBAR_REPLACEMENT` | Replacing the project's sidebar merely for animation | Keep the existing navigation architecture |
| `RARE_UI_MOTION_OVERLOAD` | Several high-motion components animating simultaneously | Budget motion; stagger or cut |
| `RARE_UI_ANALYTICS_NOISE` | Decorative animation inside dense analytics | Utility items only |
| `RARE_UI_LIBRARY_MIXING` | Rare UI + Aceternity/React Bits/beUI effects without hierarchy | One effect layer; Rare UI utility accents only |
| `RARE_UI_COMPONENT_DUPLICATION` | Adding Rare UI when the project already has an equivalent | Reuse the project component |
