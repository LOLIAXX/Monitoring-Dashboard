# Factory Overview CEO Rework Report

Date: 2026-07-01

## 1. Files Changed

| File | Change |
|------|--------|
| `frontend/app/(monitoring)/monitoring/page.tsx` | Full rewrite — CEO executive dashboard |
| `frontend/lib/monitoringMockDashboardData.ts` | Added `mockFactoryOverviewExecutiveData`, `MockFactoryOverviewExecutiveData`, `ExecutiveProductionPeriod` |
| `frontend/components/monitoring/dashboard-builder/MonitoringDashboardStyles.tsx` | Appended CEO CSS block (~300 lines, all `ceo-*` prefixed) |
| `monitoring_dashboard_card_query_specs.md` | Restructured: CEO cards at top, old technical cards moved to "Later Technical Dashboard" section |
| `frontend_factory_overview_ceo_rework_report.md` | Created (this file) |

### Files NOT touched

- All `dashboard-builder/` components (Gauge, KPI, Bar, Line, Donut, Health, Table cards) — kept intact, just not rendered on the overview page
- All backend files
- All database / schema / migration files
- All `.env` files
- `next.config.ts`, `tailwind.config.ts`, `package.json`

## 2. Cards Removed from Factory Overview

All the following were removed from `/monitoring` (the Factory Overview page). Their components and mock data are preserved.

| Removed card | Former component |
|---|---|
| Factory Active Power Trend (bar chart) | `MonitoringBarTrendCard` |
| Factory Energy Trend (dotted line) | `MonitoringLineTrendCard` |
| Sites Energy Shares (donut) | `MonitoringDonutShareCard` |
| Top Consumers (ranked table) | `MonitoringRankedTableCard` |
| Sites Active Power Comparison (multi-line) | `MonitoringLineTrendCard` |
| Factory MtM / Load Factor | `MonitoringLineTrendCard` |
| Data Freshness / Telemetry Health | `MonitoringHealthCard` |
| Time range / Resolution / Aggregation controls | `DashboardControlBar` + `SegmentedControl` |
| Site scope chip | (inline) |
| Refresh button | (inline) |

## 3. New CEO Cards Implemented

### Row 1 — KPI Grid (4-column layout, hero spans 2)

| Card | Business label | Mock value | Visual |
|---|---|---|---|
| Active Power | Current factory demand | 18.9 MW | SVG gauge arc with emerald glow |
| Daily Energy | Energy consumed today | 257 MWh | Large KPI number |
| Monthly Energy | Month-to-date consumption | 5.8 GWh | Large KPI number |

### Row 2 — Energy Production

Full-width card with three production items:

| Item | Mock (Today) | Mock (This Week) | Mock (This Month) |
|---|---|---|---|
| PV Generation | 42 MWh | 286 MWh | 1.18 GWh |
| Generator (DG) | 18 MWh | 112 MWh | 0.43 GWh |
| Total Production | 60 MWh | 398 MWh | 1.61 GWh |

Unit auto-switches to GWh when value >= 1000 MWh.

## 4. Layout Summary

```
+--------------------------------------------------------------+
|  Header: Factory Overview                                    |
|  Subtitle: Executive energy snapshot                         |
|  [Mock data mode]  [Last updated Jul 01, 08:45]  [HH:MM:SS] |
+--------------------------------------------------------------+

+---------------------------+  +--------------+  +--------------+
|                           |  | Energy       |  | Month-to-    |
|  * Current factory demand |  | consumed     |  | date         |
|                           |  | today        |  | consumption  |
|       .-------.           |  |              |  |              |
|      /  18.9   \          |  |   257        |  |   5.8        |
|     |    MW     |         |  |   MWh        |  |   GWh        |
|      \  63%   /           |  |              |  |              |
|       '-------'           |  | Today 00:00  |  | 1st -> now   |
+---------------------------+  +--------------+  +--------------+

+--------------------------------------------------------------+
|  On-site Generation                  [Today][This Week]      |
|  PV solar + diesel generator         [This Month]            |
|                                                              |
|  +--------------+  +--------------+  +------------------+   |
|  | PV           |  | Generator    |  | Total Production |   |
|  |              |  |              |  |                  |   |
|  |  42 MWh      |  |  18 MWh      |  |  60 MWh          |   |
|  +--------------+  +--------------+  +------------------+   |
+--------------------------------------------------------------+
```

## 5. Mock Data Summary

New export in `monitoringMockDashboardData.ts`:

```ts
mockFactoryOverviewExecutiveData = {
  lastUpdated: '2026-07-01T08:45:00+03:30',
  activePowerMw: 18.9,
  dailyEnergyMwh: 257,
  monthlyEnergyGwh: 5.8,
  production: {
    today:     { pvMwh: 42,   generatorMwh: 18,  totalMwh: 60   },
    thisWeek:  { pvMwh: 286,  generatorMwh: 112, totalMwh: 398  },
    thisMonth: { pvMwh: 1180, generatorMwh: 430, totalMwh: 1610 },
  },
}
```

All values are stable. No random generation. No intervals. No live data.

## 6. Future Real Query / API Summary

| Card | Future endpoint | Refresh | Key formula |
|---|---|---|---|
| Active Power | `GET /monitoring/dashboard/cards/factory-active-power` | Every 5 s | Latest `Total_KW_63` reading / 1000 -> MW |
| Daily Energy | `GET /monitoring/dashboard/cards/factory-daily-energy` | On load + refresh | `max - min` of `Active_Energy` from today 00:00 |
| Monthly Energy | `GET /monitoring/dashboard/cards/factory-monthly-energy` | On load + refresh | `max - min` of `Active_Energy` from 1st of month |
| PV Generation | `GET /monitoring/dashboard/cards/factory-production` | On period change | Sum from PV table (TBD) |
| DG Generation | (same endpoint, breakdown) | On period change | Sum from DG/generator table (TBD) |

PV and DG database tables are **to be defined later**.

## 7. Build Result

```
  Compiled successfully in 3.4s
  Linting and checking validity of types
  Generating static pages (31/31)

Route: /monitoring    7.19 kB    110 kB First Load JS
```

No TypeScript errors. No lint errors. All 31 pages generated successfully.

## 8. Confirmation: No Backend / Database / Env Changes

- No backend Python files modified
- No database schema or migration files modified
- No `.env` files modified
- No `package.json` or `package-lock.json` modified
- No new npm packages installed

## 9. Confirmation: Nothing Staged / Committed / Pushed

- No `git add` was run
- No `git commit` was run
- No `git push` was run
- Changes exist only as working tree modifications, ready for visual review and approval
