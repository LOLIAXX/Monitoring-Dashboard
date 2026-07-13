# Monitoring Dashboard Card Query Specs

Scope: Factory Overview dashboard. These are future real-data specs only. Do not execute these SQL sketches during the mock dashboard phase.

Shared assumptions:

- Join path: `readings.opc_id -> opc_tags.id -> circuits.id -> sites.id`.
- Power values are treated as kW unless proven otherwise.
- `Active_Energy` is cumulative; period energy is `max(value) - min(value)`.
- Duplicate `opc_tags` rows are valid.
- Do not assume `node_id` is unique.
- Do not assume `(circuit_id, tag_name)` is unique.
- Possible factory total source: site `120`, circuit label `Sub_main`, circuit `340`, tag `Total_KW_63`.
- Use aggregate tables later if raw readings retention is short.

---

## CEO Factory Overview — Executive KPI Cards

These four cards power the minimal CEO executive dashboard at `/monitoring`.

---

### 1. Real-time Active Power

- **Business label:** Current factory demand
- **Card type:** Hero gauge KPI
- **Mock value:** 18.9 MW
- **Future refresh:** Every 5 seconds (live telemetry, real-time)
- **Future source:** Latest reading from factory total active power tag
  - Likely: site `120`, circuit `340`, tag `Total_KW_63` — to be confirmed
- **Unit:** kW from DB → display as MW (divide by 1000)
- **Future endpoint:** `GET /monitoring/dashboard/cards/factory-active-power`
- **Parameters:** `as_of`, optional `source_site_id`, `source_circuit_id`, `source_tag_name`

SQL sketch:

```sql
select
  r.ts as as_of,
  r.value as active_power_kw
from readings r
join opc_tags t on t.id = r.opc_id
join circuits c on c.id = t.circuit_id
join sites s on s.id = c.site_id
where s.id = :factory_site_id
  and c.id = :factory_circuit_id
  and t.tag_name = :factory_total_kw_tag
  and r.ts <= :as_of
order by r.ts desc
limit 1;
```

---

### 2. Daily Energy Consumption

- **Business label:** Energy consumed today
- **Card type:** KPI card
- **Mock value:** 257 MWh
- **Future source:** `Active_Energy` cumulative tag, factory scope
- **Formula:** `max(value) - min(value)` from today `00:00` (plant timezone) until now
- **Unit:** raw kWh from DB → display as MWh (divide by 1000)
- **Future endpoint:** `GET /monitoring/dashboard/cards/factory-daily-energy`
- **Parameters:** `day_start_ts` (today 00:00 in plant timezone), `end_ts` (now), `site_scope`, `energy_tag_name`
- **Refresh:** On dashboard load and on manual refresh

SQL sketch:

```sql
select
  (max(r.value) - min(r.value)) as today_energy_raw,
  min(r.ts) as first_ts,
  max(r.ts) as last_ts
from readings r
join opc_tags t on t.id = r.opc_id
join circuits c on c.id = t.circuit_id
join sites s on s.id = c.site_id
where t.tag_name = :active_energy_tag
  and s.id = any(:site_ids)
  and r.ts >= :day_start_ts
  and r.ts <= :end_ts;
```

---

### 3. Monthly Energy Consumption

- **Business label:** Month-to-date consumption
- **Card type:** KPI card
- **Mock value:** 5.8 GWh
- **Future source:** `Active_Energy` cumulative tag, factory scope
- **Formula:** `max(value) - min(value)` from first day of current month (plant timezone) until now
- **Unit:** raw kWh from DB → display as MWh or GWh (>= 1000 MWh → show GWh)
- **Future endpoint:** `GET /monitoring/dashboard/cards/factory-monthly-energy`
- **Parameters:** `month_start_ts` (1st of month 00:00 in plant timezone), `end_ts` (now), `site_scope`, `energy_tag_name`
- **Refresh:** On dashboard load and on manual refresh

SQL sketch:

```sql
select
  (max(r.value) - min(r.value)) as month_energy_raw,
  min(r.ts) as first_ts,
  max(r.ts) as last_ts
from readings r
join opc_tags t on t.id = r.opc_id
join circuits c on c.id = t.circuit_id
join sites s on s.id = c.site_id
where t.tag_name = :active_energy_tag
  and s.id = any(:site_ids)
  and r.ts >= :month_start_ts
  and r.ts <= :end_ts;
```

---

### 4. Energy Production (PV + Generator)

- **Business label:** Energy Production
- **Card type:** Compact square line chart — Total / PV / Generator lines, with the Total Production line primary (thicker, brighter) and a subtle translucent area fill beneath it; PV and Generator render as thinner secondary lines. Replaces the earlier wide horizontal-bar breakdown card.
- **Period selector:** now lives in the sticky dashboard top bar (Today / This Week / This Month) rather than inside the card itself — it drives this card's chart series and totals only.
- **Mock series (current implementation, mock-only):** stable, hand-authored points — hourly for Today, daily for This Week, weekly for This Month — defined in `frontend/lib/monitoringMockDashboardData.ts` as `productionSeries`. Each period's `pvMwh`/`generatorMwh`/`totalMwh` sums match the flat period totals below (displayed as the card's Total/PV/Generator readouts):
  - Today: PV 42 MWh, Generator 18 MWh, Total 60 MWh
  - This Week: PV 286 MWh, Generator 112 MWh, Total 398 MWh
  - This Month: PV 1,180 MWh (1.18 GWh), Generator 430 MWh, Total 1,610 MWh (1.61 GWh)
- **Future source:**
  - **PV generation:** dedicated PV generation table — **to be defined later**
  - **Generator (DG) generation:** dedicated DG/generator generation table — **to be defined later**
  - Both tables need definition of schema, tag mapping, and unit conventions
- **Unit:** MWh per period; display as GWh when >= 1000 MWh
- **Future endpoint:** `GET /monitoring/dashboard/cards/energy-production?period=today|this_week|this_month`
- **Parameters:** `period` (today | this_week | this_month), `start_ts`, `end_ts`
- **Future refresh cadence:** once live data exists, periodic refresh — likely every 5 seconds or aligned to the dashboard's overall refresh cycle (Active Power is the other 5-second-cadence card; Energy Production doesn't need sub-5s freshness but should stay on the same refresh tick).
- **Current status:** **mock-only.** No live endpoint is called; the card renders `productionSeries` from static mock data with no polling, no interval timers, and no network requests. The sticky top bar's Reload button only updates a local "last refreshed" display timestamp — it does not fetch anything.

SQL sketch (placeholder — final query depends on PV/DG table design):

```sql
-- PV production (schema TBD)
select sum(pv_energy_kwh) as pv_energy_raw
from pv_generation   -- table TBD
where ts >= :start_ts and ts < :end_ts;

-- Generator production (schema TBD)
select sum(gen_energy_kwh) as gen_energy_raw
from dg_generation   -- table TBD
where ts >= :start_ts and ts < :end_ts;
```

> **Note:** PV and DG database tables and tag-to-energy mapping are **to be defined later**. Design will follow the same cumulative-delta pattern used for consumption (`Active_Energy`) once source tags are confirmed.

---

## Later Technical Dashboard — Archived Card Specs

The cards below were removed from the CEO Factory Overview. They are preserved here for a future technical/engineer dashboard.

---

### T1. Factory Active Power Trend (bar chart)

- **Former card type:** Vertical bar time-series chart
- **Former component:** `MonitoringBarTrendCard`
- **Former mock source:** `mockFactoryOverviewData.mockPowerTrend`
- **Future endpoint:** `GET /monitoring/dashboard/charts/factory-power-trend`
- **Parameters:** `start_ts`, `end_ts`, `resolution`, `aggregation`, `site_scope`, `power_tag_name`
- **Unit:** MW in UI, kW from DB

SQL sketch:

```sql
select
  date_bin(:bucket_interval, r.ts, :bucket_origin) as bucket_ts,
  case
    when :aggregation = 'MIN' then min(r.value)
    when :aggregation = 'MAX' then max(r.value)
    else avg(r.value)
  end as active_power_kw
from readings r
join opc_tags t on t.id = r.opc_id
join circuits c on c.id = t.circuit_id
join sites s on s.id = c.site_id
where t.tag_name = :power_tag_name
  and s.id = any(:site_ids)
  and r.ts >= :start_ts
  and r.ts < :end_ts
group by bucket_ts
order by bucket_ts;
```

---

### T2. Total Energy (7-day KPI)

- **Former component:** `MonitoringKpiCard`
- **Former mock source:** `mockFactoryOverviewData.kpis.totalEnergy`
- **Future endpoint:** `GET /monitoring/dashboard/cards/factory-total-energy`
- **Parameters:** `start_ts`, `end_ts`, `site_scope`, `energy_tag_name`
- **Unit:** GWh in UI

---

### T3. Peak Demand

- **Former component:** `MonitoringKpiCard`
- **Former mock source:** `mockFactoryOverviewData.kpis.peakDemand`
- **Future endpoint:** `GET /monitoring/dashboard/cards/factory-peak-demand`
- **Parameters:** `start_ts`, `end_ts`, `site_scope`, `power_tag_name`, `aggregation`
- **Unit:** MW in UI

SQL sketch:

```sql
with bucketed as (
  select
    date_bin(:bucket_interval, r.ts, :bucket_origin) as bucket_ts,
    avg(r.value) as power_kw
  from readings r
  join opc_tags t on t.id = r.opc_id
  join circuits c on c.id = t.circuit_id
  join sites s on s.id = c.site_id
  where t.tag_name = :power_tag_name
    and s.id = any(:site_ids)
    and r.ts >= :start_ts
    and r.ts < :end_ts
  group by bucket_ts
)
select max(power_kw) as peak_power_kw from bucketed;
```

---

### T4. Sites Energy Shares (donut)

- **Former component:** `MonitoringDonutShareCard`
- **Former mock source:** `mockFactoryOverviewData.mockEnergyShares`
- **Future endpoint:** `GET /monitoring/dashboard/charts/sites-energy-shares`

SQL sketch:

```sql
with site_energy as (
  select
    s.id as site_id,
    s.name as site_name,
    max(r.value) - min(r.value) as energy_raw
  from readings r
  join opc_tags t on t.id = r.opc_id
  join circuits c on c.id = t.circuit_id
  join sites s on s.id = c.site_id
  where t.tag_name = :active_energy_tag
    and s.id = any(:site_ids)
    and r.ts >= :start_ts
    and r.ts < :end_ts
  group by s.id, s.name
)
select
  site_id,
  site_name,
  energy_raw,
  energy_raw / nullif(sum(energy_raw) over (), 0) * 100 as share_pct
from site_energy
order by energy_raw desc;
```

---

### T5. Top Consumers (ranked table)

- **Former component:** `MonitoringRankedTableCard`
- **Former mock source:** `mockFactoryOverviewData.mockTopConsumers`
- **Future endpoint:** `GET /monitoring/dashboard/tables/top-consumers`
- **Parameters:** `start_ts`, `end_ts`, `site_scope`, `energy_tag_name`, `limit`

---

### T6. Sites Active Power Comparison (multi-line)

- **Former component:** `MonitoringLineTrendCard`
- **Former mock source:** `mockFactoryOverviewData.mockSiteComparison`
- **Future endpoint:** `GET /monitoring/dashboard/charts/sites-power-comparison`
- **Parameters:** `start_ts`, `end_ts`, `resolution`, `aggregation`, `site_scope`, `power_tag_name`, `limit`

SQL sketch:

```sql
with top_sites as (
  select s.id
  from readings r
  join opc_tags t on t.id = r.opc_id
  join circuits c on c.id = t.circuit_id
  join sites s on s.id = c.site_id
  where t.tag_name = :active_energy_tag
    and s.id = any(:site_ids)
    and r.ts >= :start_ts
    and r.ts < :end_ts
  group by s.id
  order by max(r.value) - min(r.value) desc
  limit :limit
)
select
  date_bin(:bucket_interval, r.ts, :bucket_origin) as bucket_ts,
  s.id as site_id,
  s.name as site_name,
  case
    when :aggregation = 'MIN' then min(r.value)
    when :aggregation = 'MAX' then max(r.value)
    else avg(r.value)
  end as active_power_kw
from readings r
join opc_tags t on t.id = r.opc_id
join circuits c on c.id = t.circuit_id
join sites s on s.id = c.site_id
join top_sites ts on ts.id = s.id
where t.tag_name = :power_tag_name
  and r.ts >= :start_ts
  and r.ts < :end_ts
group by bucket_ts, s.id, s.name
order by bucket_ts, site_name;
```

---

### T7. Factory Energy Trend (dotted line)

- **Former component:** `MonitoringLineTrendCard`
- **Former mock source:** `mockFactoryOverviewData.mockEnergyTrend`
- **Future endpoint:** `GET /monitoring/dashboard/charts/factory-energy-trend`
- **Parameters:** `start_ts`, `end_ts`, `resolution`, `site_scope`, `energy_tag_name`

SQL sketch:

```sql
select
  bucket_ts,
  sum(bucket_energy_raw) as energy_raw
from (
  select
    date_bin(:bucket_interval, r.ts, :bucket_origin) as bucket_ts,
    s.id as site_id,
    max(r.value) - min(r.value) as bucket_energy_raw
  from readings r
  join opc_tags t on t.id = r.opc_id
  join circuits c on c.id = t.circuit_id
  join sites s on s.id = c.site_id
  where t.tag_name = :active_energy_tag
    and s.id = any(:site_ids)
    and r.ts >= :start_ts
    and r.ts < :end_ts
  group by bucket_ts, s.id
) bucketed
group by bucket_ts
order by bucket_ts;
```

---

### T8. Factory MtM / Load Factor

- **Former component:** `MonitoringLineTrendCard`
- **Former mock source:** `mockFactoryOverviewData.mockLoadFactorTrend`
- **Future endpoint:** `GET /monitoring/dashboard/charts/factory-load-factor`
- **Parameters:** `start_ts`, `end_ts`, `resolution`, `site_scope`, `power_tag_name`, `capacity_kw`
- **Note:** exact MtM definition must be finalized from the Grafana query.

SQL sketch:

```sql
with bucketed as (
  select
    date_bin(:bucket_interval, r.ts, :bucket_origin) as bucket_ts,
    avg(r.value) as avg_power_kw,
    max(r.value) as peak_power_kw
  from readings r
  join opc_tags t on t.id = r.opc_id
  join circuits c on c.id = t.circuit_id
  join sites s on s.id = c.site_id
  where t.tag_name = :power_tag_name
    and s.id = any(:site_ids)
    and r.ts >= :start_ts
    and r.ts < :end_ts
  group by bucket_ts
)
select
  bucket_ts,
  avg_power_kw / nullif(:capacity_kw, 0) as load_factor,
  avg_power_kw,
  peak_power_kw
from bucketed
order by bucket_ts;
```

---

### T9. Data Freshness / Telemetry Health

- **Former component:** `MonitoringHealthCard`
- **Former mock source:** `mockFactoryOverviewData.mockTelemetryHealth`
- **Future endpoint:** `GET /monitoring/dashboard/tables/telemetry-health`
- **Parameters:** `site_scope`, `as_of`, `freshness_warn_minutes`, `freshness_bad_minutes`
- **Refresh:** Every 30-60 seconds

SQL sketch:

```sql
with tag_latest as (
  select
    s.id as site_id,
    s.name as site_name,
    t.id as opc_tag_id,
    max(r.ts) as last_reading_ts
  from opc_tags t
  join circuits c on c.id = t.circuit_id
  join sites s on s.id = c.site_id
  left join readings r on r.opc_id = t.id and r.ts <= :as_of
  where s.id = any(:site_ids)
  group by s.id, s.name, t.id
)
select
  site_id,
  site_name,
  extract(epoch from (:as_of - max(last_reading_ts))) / 60 as minutes_since_last_reading,
  count(*) filter (where last_reading_ts >= :as_of - (:freshness_warn_minutes || ' minutes')::interval) as active_tags,
  count(*) as expected_tags
from tag_latest
group by site_id, site_name
order by minutes_since_last_reading desc;
```
