# Factory Overview — Sticky Bar + Square Production Chart Report

Date: 2026-07-01
Branch: `feature/monitoring-card-shell`

## 1. Files Changed

| File | Type | Change |
|------|------|--------|
| `frontend/lib/monitoringMockDashboardData.ts` | Update | Added `productionSeries` (today/thisWeek/thisMonth stable points) + `ProductionSeriesPoint` type |
| `frontend/components/monitoring/dashboard-builder/StickyDashboardTopBar.tsx` | New | Sticky bar: date, live clock, period selector, status badge, reload button |
| `frontend/components/monitoring/dashboard-builder/ConnectionStatusBadge.tsx` | New | Mock/connected/disconnected status badge |
| `frontend/components/monitoring/dashboard-builder/ExecutiveProductionLineCard.tsx` | New | Square SVG line chart (Total/PV/Generator) replacing the old bar-breakdown card |
| `frontend/components/monitoring/dashboard-builder/MonitoringDashboardStyles.tsx` | Update | Sticky-bar CSS, 12-col main grid, dark industrial theme scoped to `.exec-dashboard`, new card/badge/chart styles, responsive breakpoints |
| `frontend/app/(monitoring)/monitoring/page.tsx` | Rewrite | Wires sticky bar + 3 KPI cards + production line card into the new layout |
| `monitoring_dashboard_card_query_specs.md` | Update | Section 4 rewritten for the line-chart card, new endpoint path, refresh cadence, mock-only note |

### Files NOT touched
- `frontend/components/monitoring/dashboard-builder/ExecutiveKpiCard.tsx` — reused unchanged (props already fit; only the CSS driving its dark-theme colors changed)
- `frontend/components/monitoring/dashboard-builder/ExecutiveProductionCard.tsx` — left on disk, no longer imported by this page (old bar-breakdown card; not deleted, since deleting files needs explicit permission)
- Everything under `real-project/backend/`
- All `.env*` files
- `package.json`, `package-lock.json`, `next.config.ts`, `tailwind.config.ts` — no packages installed
- Other monitoring pages (`/monitoring/trends`, `/monitoring/reports`) and the in-progress dashboard-builder components there (`DashboardPanel`, `FactoryTotalPowerCard`, `MonitoringBarTrendCard`, etc.)

## 2. Sticky Top Bar

- `position: sticky; top: 0; z-index: 30` inside the page's scroll container, so it stays visible while the rest of the dashboard scrolls beneath it
- Blur/glass effect (`backdrop-filter: blur(16px) saturate(150%)`), 1px bottom border, drop shadow — reads as a distinct "status bar" above the dark content
- Contains, left to right: **Date** ("Today, Jul 1, 2026" style, via `Intl.DateTimeFormat`) + **live Clock** (reuses existing `components/monitoring/Clock.tsx` unmodified) → **period selector** (Today / This Week / This Month only) → **connection status badge** (Mock Mode / Live DB disconnected) → **last-refreshed timestamp** + **Reload button**
- Removed permanently: no resolution/aggregation/site-scope/technical time-range controls existed on this page's inline header before this change either (the earlier "reset to card builder shell" commit had already stripped those from the overview page specifically) — confirmed via review, so nothing extra needed removing here
- Reload button only calls `setLastRefreshed(new Date())` locally — no `fetch`, no API call

## 3. KPI Sizing / Layout Changes

- KPI row cut from 4 cards to 3: **Real-time Active Power**, **Daily Energy Consumption**, **Monthly Energy Consumption** (the old 4th "Production total" KPI now lives inside the production chart card's stat readouts instead)
- New `.exec-main-grid`: 12-column grid, KPI area `grid-column: span 8` (three cards stacked vertically), production card `grid-column: span 4`
- KPI card `min-height` reduced from 158px to 140px (within the requested 130–170px band); value font kept at a controlled 36px (text-3xl/4xl range)
- Because the KPI stack's total height (3 × ~140px + 2 × 14px gaps ≈ 448px) and the 4-of-12-column width land close to equal at the page's working width, the production card naturally stretches to a square-ish footprint via CSS grid's default row-stretch behavior — no fixed aspect-ratio hack needed
- Responsive: ≤1180px the grid collapses to one column, the KPI area becomes a 2-column mini-grid, and the production card drops to full width below it; ≤760px everything is single-column and the sticky bar's controls wrap

## 4. Energy Production Line-Chart Changes

- `ExecutiveProductionLineCard` replaces `ExecutiveProductionCard` on this page
- Title "Energy Production", subtitle "PV + Generator", small period chip (no duplicate full period control — period comes from the sticky bar)
- Hand-rolled responsive SVG line chart (no charting library added), following the same path/scale pattern already used by `MonitoringLineTrendCard.tsx` elsewhere in this codebase
- Three lines: **Total Production** (primary — 2.75px stroke, full-opacity sky-blue, drop-shadow glow, small dots at each point) over **PV** and **Generator** (secondary — 1.6px stroke, reduced opacity, amber and violet respectively)
- Subtle translucent gradient fill (`linearGradient`, 30%→0% opacity) under the Total line only, per spec
- Below the chart: three compact stat rows — Total / PV / Generator — each with a color dot, label, and value formatted in MWh or GWh (GWh once ≥1000 MWh), matching the existing `fmtEnergy` convention used elsewhere in this dashboard

## 5. Mock Data Changes

- Added `productionSeries: { today, thisWeek, thisMonth }` to `mockFactoryOverviewExecutiveData` in `monitoringMockDashboardData.ts`
- Stable, hand-authored points only — no `Math.random()`, no intervals/timers:
  - **today**: 6 hourly points (00:00 → 20:00), using the exact example values given in the task spec
  - **thisWeek**: 7 daily points (Mon–Sun)
  - **thisMonth**: 4 weekly points (Week 1–4)
- Each period's `pvMwh`/`generatorMwh`/`totalMwh` sums were engineered to exactly match the pre-existing flat `production.{period}` totals (e.g. thisWeek series sums to PV 286 / Generator 112 / Total 398 MWh), so the chart and the stat readouts never disagree with the numbers already used elsewhere in this mock dataset

## 6. Query Spec Updates

`monitoring_dashboard_card_query_specs.md`, section 4 ("Energy Production"):
- Business label renamed "On-site Generation" → "Energy Production"
- Card type updated to describe the new square line chart (Total primary + area fill, PV/Generator secondary) instead of the old bar breakdown
- Future endpoint changed to `GET /monitoring/dashboard/cards/energy-production?period=today|this_week|this_month` (was `factory-production`)
- Added a refresh-cadence note (Active Power: 5s; Energy Production: periodic, likely 5s or aligned to the dashboard's overall refresh cycle once live)
- Added an explicit "**Current status: mock-only**" line — no live endpoint, no polling, no network calls
- PV/DG "table TBD" framing and SQL sketch placeholders kept as-is (unchanged decision, still accurate)

## 7. Build Result

```
✓ Compiled successfully in 6.8s
Linting and checking validity of types ...
✓ Generating static pages (31/31)

Route (app)                                 Size  First Load JS
├ ○ /monitoring                          8.88 kB         111 kB
```

No TypeScript errors, no lint errors, all 31 routes generated successfully. `next build`'s lint step did not open an interactive prompt.

## 8. Visual Inspection Result

- Started a dev server on a scratch port and confirmed the app itself boots cleanly (login page renders correctly, no console/build errors).
- **The `/monitoring` route is behind an authenticated route guard** (`useAuthGuard` → `/auth/me` against the real backend on `:8000`). Per this session's safety rules, I do not enter credentials/passwords into any form, including local dev/seed accounts, so I could not log in to view the authenticated dashboard directly in a browser this session.
- As a substitute check, I cross-referenced every `className` used in the four changed/new component files against the class selectors actually defined in `MonitoringDashboardStyles.tsx` — no orphaned/mismatched class names found (one apparent mismatch, `exec-status-badge--`, was a regex artifact of a template-literal className, not a real gap; `--mock`/`--connected`/`--disconnected` modifiers are all defined).
- The clean production build (which fails on JSX/type errors) plus this class-name audit give good confidence the markup and styling are wired correctly, but **this has not been visually confirmed in an authenticated browser session** — please check `http://localhost:3000/monitoring` yourself (sticky bar on scroll, square chart placement, dark theme, KPI sizing) before approving.

## 9. Confirmation: No Backend / Database / Env / Package Changes

- No backend Python files modified
- No database schema, migration, or seed files modified
- No `.env*` files modified
- No `package.json` / `package-lock.json` modified — no new npm packages installed
- `next.config.ts` / `tailwind.config.ts` untouched

## 10. Confirmation: Nothing Staged / Committed / Pushed

- All work was done in an isolated git worktree, mirrored from (and eventually synced back into) the working checkout as plain file edits
- No `git add`, `git commit`, or `git push` was run
- Changes exist only as working-tree modifications in `real-project/frontend` (+ the two root-level `.md` docs), ready for visual review and approval
