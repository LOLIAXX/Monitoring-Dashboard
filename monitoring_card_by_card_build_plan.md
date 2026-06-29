# Monitoring Card-by-Card Build Plan

## Goal

Build dashboard one card at a time with explicit approval.

## Card Types Available

* KPI card
* Gauge card
* Line chart
* Bar chart
* Donut/pie chart
* Ranked table
* Data freshness card
* Phase current meter card

## Build Workflow

For each card:

1. Owner chooses card type
2. Owner chooses data source/query
3. Owner chooses filters/parameters
4. Claude implements only that card
5. Run build
6. Visual approval
7. Commit
8. Next card

## First Proposed Cards

1. Factory Total Active Power KPI / Gauge
2. Factory Active Power Trend
3. Daily Energy KPI
4. Site Energy Share
5. Top Consumers Table
6. Site Power Comparison
7. Data Freshness

## Required Decisions Per Card

* title
* chart/card type
* SQL/backend endpoint/Grafana query
* filters
* time range
* unit
* threshold
* placement
* empty state

## Do Not Do

* no big dashboard integration
* no fake values
* no hidden fallback mock data
* no multiple cards in one step
* no committing without approval

## Current Shell State

The Factory Overview page (`frontend/app/(monitoring)/monitoring/page.tsx`) is a
clean scaffold with eight empty slots, each rendering the shared
"Not configured" placeholder ("Choose query and visualization to activate this card."):

| Placement      | Slot          | Kind  |
| -------------- | ------------- | ----- |
| Top row        | KPI Slot 1–4  | KPI   |
| Main row 1     | Chart Slot 1  | Chart |
| Main row 1     | Chart Slot 2  | Chart |
| Main row 2     | Table Slot 1  | Table |
| Main row 2     | Gauge Slot 1  | Gauge |

### Reusable building blocks (UI-only, no backend yet)

`frontend/components/monitoring/dashboard-builder/`

* `DashboardEmptySlot.tsx` — shared "Not configured" placeholder
* `DashboardKpiCard.tsx`
* `DashboardChartCard.tsx`
* `DashboardTableCard.tsx`
* `DashboardGaugeCard.tsx`
* `DashboardControlBar.tsx`

Each card wrapper renders `DashboardEmptySlot` until a query + visualization is
chosen; passing `children` later swaps in the real card content.
