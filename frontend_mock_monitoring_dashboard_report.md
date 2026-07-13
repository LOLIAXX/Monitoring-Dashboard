# Frontend Mock Monitoring Dashboard Report

## Files changed

Created:

- `frontend/lib/monitoringMockDashboardData.ts`
- `frontend/components/monitoring/dashboard-builder/DashboardPanel.tsx`
- `frontend/components/monitoring/dashboard-builder/MonitoringGaugeCard.tsx`
- `frontend/components/monitoring/dashboard-builder/MonitoringKpiCard.tsx`
- `frontend/components/monitoring/dashboard-builder/MonitoringBarTrendCard.tsx`
- `frontend/components/monitoring/dashboard-builder/MonitoringLineTrendCard.tsx`
- `frontend/components/monitoring/dashboard-builder/MonitoringDonutShareCard.tsx`
- `frontend/components/monitoring/dashboard-builder/MonitoringRankedTableCard.tsx`
- `frontend/components/monitoring/dashboard-builder/MonitoringHealthCard.tsx`
- `monitoring_dashboard_card_query_specs.md`
- `frontend_mock_monitoring_dashboard_report.md`

Updated:

- `frontend/app/(monitoring)/monitoring/page.tsx`
- `frontend/components/monitoring/dashboard-builder/FactoryTotalPowerCard.tsx`

## Cards implemented

1. Factory Active Power
2. Total Energy
3. Daily Energy
4. Peak Demand
5. Factory Total Active Power Trend
6. Sites Energy Shares
7. Top Consumers
8. Sites Active Power Comparison
9. Factory Energy Trend
10. Factory MtM / Load Factor
11. Data Freshness / Telemetry Health

## Layout decisions and sizes

- Kept the existing monitoring auth guard, monitoring layout, feature sidebar, and Clock component.
- Replaced the placeholder card-by-card shell with a full Factory Overview dashboard.
- Top controls include time range, resolution, aggregation, site scope, refresh, last updated, and viewed clock.
- Row 1 is a four-card KPI grid.
- Row 2 is a full-width factory active power bar trend.
- Row 3 uses a two-thirds / one-third split for site shares and top consumers.
- Row 4 uses two side-by-side charts for site comparison and factory energy trend.
- Row 5 uses two side-by-side panels for load factor and telemetry health.
- Responsive breakpoints collapse KPI cards to two columns, then one column; larger chart rows collapse to one column on narrower screens.

## Mock data source

- All dashboard values come from `mockFactoryOverviewData` in `frontend/lib/monitoringMockDashboardData.ts`.
- Mock exports are clearly named, including `mockPowerTrend`, `mockEnergyTrend`, `mockLoadFactorTrend`, `mockEnergyShares`, `mockTopConsumers`, `mockSiteComparison`, and `mockTelemetryHealth`.
- Data is stable and fixed: no random generation, no intervals, no simulated live polling.
- Timestamps cover a Last 7 Days style period from June 23, 2026 through June 29, 2026.

## Query spec file

- Created `monitoring_dashboard_card_query_specs.md`.
- Each card includes title, type, frontend component, mock source, future endpoint, parameters, units, refresh behavior, notes, and SQL sketch.
- The spec documents the required join path and caveats:
  - `readings.opc_id -> opc_tags.id`
  - `opc_tags.circuit_id -> circuits.id`
  - `circuits.site_id -> sites.id`
  - power is kW unless proven otherwise
  - `Active_Energy` is cumulative
  - duplicate `opc_tags` are valid
  - do not assume `node_id` or `(circuit_id, tag_name)` uniqueness
  - possible factory total source is site 120 / Sub_main / circuit 340 / Total_KW_63

## How to switch to real DB/API later

- Keep the card components UI-only.
- Replace the page-level data binding:

```ts
const dataSource = mockFactoryOverviewData
```

with a future adapter:

```ts
const dataSource = await getFactoryOverviewData(...)
```

- Map the future API response into the same shape as `MockFactoryOverviewData` or a compatible `FactoryOverviewData` interface.
- Use the documented endpoint names and SQL sketches in `monitoring_dashboard_card_query_specs.md`.

## Validation

- `npm run build` from `frontend`: passed.
- `npm run lint` from `frontend`: skipped after it opened the interactive Next.js ESLint configuration prompt. No lint config was changed.

## Confirmations

- No database schema changes were made.
- No database data was inserted, updated, or deleted.
- No env files were changed.
- No packages were installed.
- No backend files were intentionally changed by this task. The worktree already had unrelated backend changes before this task started.
- Nothing was committed.
- Nothing was pushed.
