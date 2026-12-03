# Design System — db-studio Inspired Developer Workspace

## 1. Visual Philosophy

Minimalist, high-density, dark developer-tool aesthetic modeled on `db-studio.sh`:
- Near-black canvas with subtle surface steps, never generic colorful SaaS cards.
- 1px structural borders (`#292A30`) as the primary hierarchy mechanism.
- Compact rows, crisp tabular alignment, restrained blue accent (`#5278E8`).
- Monospace for technical metadata, IDs, metrics, timestamps, and table headers; clean sans-serif for prose, comments, and AI insights.

## 2. Color Tokens

| Role | Token | Hex |
|---|---|---|
| Canvas background | `--bg-canvas` | `#08090B` |
| Primary surface | `--bg-surface` | `#101114` |
| Secondary surface | `--bg-subtle` | `#15161A` |
| Elevated surface / hover | `--bg-elevated` | `#1B1C20` |
| Primary border | `--border-default` | `#292A30` |
| Subtle divider | `--border-subtle` | `#1E1F25` |
| Primary text | `--text-primary` | `#F4F4F5` |
| Secondary text | `--text-secondary` | `#A1A1AA` |
| Muted text | `--text-muted` | `#71717A` |
| Primary accent | `--accent-primary` | `#5278E8` |
| Accent hover | `--accent-hover` | `#6387EE` |

### Semantic Status Colors (Muted, Low-Saturation)

| State | Text / Dot | Subtle Background | Border |
|---|---|---|---|
| Solved / Accepted | `#4ADE80` (muted `#34D399`) | `rgba(52, 211, 153, 0.08)` | `rgba(52, 211, 153, 0.22)` |
| In Progress | `#60A5FA` | `rgba(82, 120, 232, 0.10)` | `rgba(82, 120, 232, 0.28)` |
| Needs Review | `#FBBF24` | `rgba(251, 191, 36, 0.08)` | `rgba(251, 191, 36, 0.24)` |
| Failed / WA / CS | `#F87171` | `rgba(248, 113, 113, 0.08)` | `rgba(248, 113, 113, 0.24)` |
| Not Started | `#71717A` | `rgba(113, 113, 122, 0.08)` | `rgba(113, 113, 122, 0.22)` |

### Difficulty Indicators (Restrained)
- `EASY`: `#34D399`
- `MEDIUM`: `#FBBF24`
- `HARD`: `#F87171`

## 3. Typography

- **Monospace:** `'JetBrains Mono', 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace`
  - Used for: problem numbers (`#560`), table headers, numeric metrics, time breakdowns (`4m / 15m / 5m / 3m`), dates, badges, graph labels, code/complexity (`O(n log n)`).
- **Sans-serif:** `'Inter', -apple-system, BlinkMacSystemFont, sans-serif`
  - Used for: problem titles, user comments, attempt lessons, AI insight descriptions, modal copy.
- **Scale:** Compact developer scale (`11px` metadata labels, `12px` table cells, `13px` body/controls, `15px` section headers, `18px` page titles).

## 4. Layout & Surface Rules

- **App Shell:** Fixed collapsible left sidebar (`220px` expanded / `52px` collapsed) + compact top header bar (`44px`) with breadcrumb/page title, global search (`⌘K` / `Ctrl+K`), quick actions, and AI status pill.
- **Borders over shadows:** Zero heavy drop shadows; use `border-b border-[#292A30]` and `border-r border-[#292A30]` to create a crisp IDE/database-browser grid.
- **Corner radius:** Sharp to subtle (`2px`–`6px` max; never `rounded-2xl` bubbly cards).
- **Table Density:** `34px`–`38px` row height, sticky header (`32px`), subtle `#15161A` hover, `#5278E8/12` selected row highlight with left accent bar.

## 5. Motion Guidelines

- Powered by `motion/react` with `<MotionConfig reducedMotion="user">`.
- Fast, crisp durations (`120ms`–`180ms`, ease-out `[0.16, 1, 0.3, 1]`).
- Used for sidebar width transition, detail drawer slide-in, dialog entrance, and subtle filter/tab transitions.
