# Frontend Phase D — Production Site Dashboard

## Files Changed

| File | Type | Change |
|---|---|---|
| `frontend/lib/monitoringDashboardApi.ts` | modified | Added 5 types + 5 fetcher functions |
| `frontend/app/(monitoring)/monitoring/page.tsx` | modified | Added ModeTabBar, dashMode/siteId/siteName state, localStorage read, conditional render |
| `frontend/components/monitoring/site-dashboard/SiteDashboardSection.tsx` | new | Full site dashboard component |

## Components Added

### SiteDashboardSection (self-contained)
Internal sub-components: TrendChart (SVG line+area), KpiTile (4 KPIs), PhaseCurrentMeters (L1/L2/L3), SiteImbalanceCard, ImbalanceRow.

### ModeTabBar (in page.tsx)
Segmented tab: Factory Overview | Production Site. Production Site disabled when no specific site selected.

## API Endpoints Used

| Endpoint | Fetcher | Params |
|---|---|---|
| GET /monitoring/dashboard/sites/{id}/summary | fetchSiteDashboardSummary | start_ts, end_ts |
| GET /monitoring/dashboard/sites/{id}/phase-current | fetchSitePhaseCurrentLatest | none |
| GET /monitoring/dashboard/sites/{id}/power-trend | fetchSitePowerTrend | start_ts, end_ts, bucket_interval |
| GET /monitoring/dashboard/sites/{id}/energy-trend | fetchSiteEnergyTrend | start_ts, end_ts, bucket_interval |
| GET /monitoring/dashboard/sites/{id}/imbalance | fetchSiteImbalance | none |

## Controls Added

- Mode tabs: Factory Overview / Production Site
- Time range: Today / Last 24h / Last 7d / Last 30d
- Bucket: Today/24h=1h, 7d=1h, 30d=1d
- Refresh with spinning icon
- Last updated + as_of timestamp

## Data Display

| Tile | Field | Unit |
|---|---|---|
| Active Power | summary.active_power_kw | auto kW/MW |
| Daily Energy | summary.daily_energy_kwh | auto kWh/MWh/GWh |
| Period Energy | summary.period_energy_kwh | auto kWh/MWh/GWh |
| Peak Demand | summary.peak_demand_kw | auto kW/MW |
| Load Factor | active_power_kw/peak_demand_kw | % (computed) |
| L1/L2/L3 | phase_current.items[].value_a | auto A/kA |
| Phase imbalance | phase_current.imbalance_pct | % red when >5% |
| Power trend | power_trend.points[].value | SVG chart |
| Energy trend | energy_trend.points[].value | SVG chart |
| Current/Voltage imbalance | imbalance.current/voltage | min/avg/max/% table |

## Empty / Error Behavior

- Loading: skeletons on all tiles and charts
- data_available=false: KPI tiles show dash
- No phase current tags: explicit message
- No trend points: empty state with SVG icon
- Endpoint rejected: non-blocking error banner; other panels still render

## Validation

```
tsc --noEmit  ->  zero errors
next build    ->  compiled successfully; 31+ pages all passed
/monitoring   ->  21.1 kB (123 kB first load JS)
```

## No Fake Data Confirmed

No hardcoded KPI values, current values, chart points, or mock fallbacks anywhere.

## Backend Note

phase-current uses available (not data_available) on the outer response — interface matches backend PhaseCurrentResult exactly. Sites with no L1/L2/L3 measurement tags will show the "no tags" empty state; this is correct behavior.

## Constraints Confirmed

- No database schema changes, no migrations
- No .env files changed
- No packages installed
- Nothing staged or committed
- Start-Solico*.ps1 not touched
- frontend_review_report.md not touched
