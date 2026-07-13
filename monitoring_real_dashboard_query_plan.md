# Monitoring Real Dashboard Query Plan

> Status: **Analysis & planning only.** No backend, database, env, or migration changes were made to produce this document. All SQL below is read-only and parameterized.
> Source references: `Database_structure.md`, `Database_structure_SCAN_REPORT.md`, `site_connection_map.md` / `.json`, `database_improvements/`, existing backend `app/services/monitoring.py` + `app/api/routes/monitoring.py`, existing frontend `app/(monitoring)/monitoring/*`, and the three Grafana screenshots in `D:\Solico\Dashboard photos`.
> Telemetry DB (`Kalleh_Amol_DB`) is **read-only**. Power is **kW**. `Active_Energy` is **cumulative** (period energy = `MAX(value) - MIN(value)`). Duplicate `opc_tags` are allowed and must not be double-counted.

---

## 1. Executive Summary

The current monitoring app ships **mock data** on the overview and manager dashboards (`overviewMockData.ts`, `ManagerDashboardSection`, hotspots, renewables, alerts), while the **Trends** page is already wired to real endpoints (`/monitoring/sites`, `/targets`, `/latest`, `/trends`) with a mock fallback. The goal is to replace the mock KPI cards and charts with real telemetry built on the confirmed join path:

```
readings.opc_id -> opc_tags.id -> opc_tags.circuit_id -> circuits.id -> circuits.site_id -> sites.id
```

Replacement strategy:

1. **Add bounded, aggregate-first backend query functions** for the panels the Grafana dashboards show (factory total power, factory power/energy trend, site shares, per-site power/energy/current/peak, data freshness). Keep them read-only.
2. **Add new REST endpoints** under `/monitoring/overview/*` and `/monitoring/sites/{site_id}/*` returning small, chart-ready JSON shapes. Preserve existing endpoint contracts.
3. **Swap the mock imports** in the overview and a new production-site page for live data, keeping the existing premium UI shell and the existing fallback/"sample" pattern already used by Trends.
4. **Two pre-computed factory totals already exist in the DB** and dramatically simplify the headline KPIs — see §2.4.

Key correctness rules baked into every query: bound by time/target/limit; compute energy as cumulative delta, never `SUM` of raw cumulative values; deduplicate tags so the same physical measurement is not counted twice; treat power as kW and auto-scale display units in the frontend, not the DB.

---

## 2. Database Understanding

### 2.1 Tables and roles (from `Database_structure.md` §3)

| Object | Type | Rows | Use for dashboards |
| --- | --- | ---: | --- |
| `public.sites` | table | 83 | Business object. Site/substation/JK classification by `site_name`. |
| `public.circuits` | table | 298 | Join/filter only. Holds `site_id`, `circuit_type`, `circuit_code`, `sub_name`. |
| `public.opc_tags` | table | 4,920 | Parameter catalog. `tag_name`, `circuit_id`, `is_active`. **Duplicates allowed.** |
| `public.readings` | hypertable | ~31.8M | Latest value + cumulative-energy delta + narrow raw windows. |
| `public.readings_1min(_view)` | cont. aggregate | ~3.1M | Minute charts. |
| `public.readings_1hour(_view)` | cont. aggregate | ~67K | **Default** trend resolution. |
| `public.readings_1day(_view)` | cont. aggregate | ~4.6K | Long-range / reports. |

### 2.2 Aggregate view columns (verify before relying on min/max)

Confirmed in use by the backend today: aggregate views expose `bucket`, `opc_id`, `avg_value`, `good_sample_count` (1-hour view) and `sample_count` (1-day, used in reports). **`min_value` / `max_value` / `first_value` / `last_value` column names are NOT yet confirmed** in the scan report. This matters because cumulative-energy delta needs per-bucket MIN/MAX. → See Open Question OQ-3. Until confirmed, energy-by-bucket queries below default to bounded **raw `readings`** with `time_bucket()`, and a faster aggregate variant is provided as a commented alternative.

### 2.3 Tag / unit dictionary (from `Database_structure.md` §7, scan report §)

| Parameter | Tag pattern | Unit (stored) | Display |
| --- | --- | --- | --- |
| Active power (3-phase) | `Active_Power_III` (+ `_L1/_L2/_L3`) | kW | kW / MW / scale |
| Energy (cumulative) | `Active_Energy` | kWh (counter) | kWh / MWh / GWh |
| Phase current | `Current_L1`, `Current_L2`, `Current_L3` | A | A / kA |
| Phase voltage | `Voltage_Phase_L1/L2/L3` | V | V / kV |
| Power factor | `Power_Factor_III` (+ phases) | ratio | ratio / % |
| Reactive power | `Reactive_Power_L1/L2/L3` | kVAr | kVAr |
| Frequency | `Frequency` | Hz | Hz |

**Validated against Grafana:** Yogurt ≈ 1.12 MW at 400 V, pf ≈ 0.9 → line current ≈ `1.12e6 / (√3·400·0.9)` ≈ **1.8 kA**, matching the screenshot's "Current L1 = 1.81 kA". So `Current_Lx` is amps, shown as kA. Phase color convention L1=red, L2=green, L3=blue is consistent with the screenshot.

### 2.4 The two pre-computed factory totals (major finding)

`site_connection_map.md` rows 160–161 show two special circuits on site **120 `Sub_main`** at the 63 kV post:

| Circuit ID | `circuit_code` | `circuit_name` (FA) | Meaning |
| ---: | --- | --- | --- |
| 340 | `Total_KW_63` | توان کل پست ۶۳ | **Total active power of the 63 kV main post (kW)** |
| 341 | `Total_Daily_MWh` | انرژی مصرفی روزانه | **Daily consumed energy (MWh)** |

These map *directly* to Grafana's **"Factory Active Power" gauge (18.9 MW)** and the **"Daily Energy" KPI (257 MWh)**. They likely resolve the long-standing "plant demand formula" decision (`Database_structure.md` §Decision Needed). The 10 JK feeders (circuits 330–339, `JK 11`…`JK 25`) are the per-feeder breakdown of the same 63 kV post. → Confirm with owner whether headline factory power should read `Total_KW_63` directly, or be summed from JK feeders (OQ-2).

### 2.5 Site classification (from `site_connection_map.md`)

- **Sites (49):** `site_name` excludes `Post`, `JK`, `sub_main`/`sub main` → production/area sites (Yogurt, UHT, Ice Cream, Ammonia 1–4, …).
- **Substations (23):** name contains `Post`, excludes `JK`.
- **Main Substation (10):** name contains `JK` (JK 11–25).
- **Excluded:** `Sub_main` (holds the `Total_*` aggregates).
- Frontend already implements this via `siteClassification.ts` / `classifyMonitoringSites`.

### 2.6 Double-counting hazards (must handle)

1. **Duplicate `opc_tags`** — 217 duplicate `node_id` groups, 20 duplicate `(circuit_id, tag_name)` groups, all *allowed* (`25_duplicate_tags_allowed_decision.md`). Dedup by collapsing to one value per `(circuit_id, tag_name)` (or per physical `node_id`) before summing.
2. **Multi-site circuits** — 19 `circuit_code` values containing `_` (e.g. `CB13A-01_2`) are shared-feeder candidates pointing at a second site. Not confirmed; for site energy share, treat per `circuit_id` and flag (OQ-4).
3. **`Total_*` aggregates** — already factory-wide; never add them into a site-level `SUM`.
4. **`Active_Energy` is a counter** — never `SUM(value)`; always `MAX-MIN` per opc within the window.

### 2.7 Data window

Sample/backup DB covers `readings` ≈ 2026-05-14 → 2026-05-19 (production ingests every 5 s). Grafana screenshots show 05/17–05/24. Queries must derive "now" from `MAX(ts)` (as the backend already does), not `now()`, so dashboards work against the backup window.

---

## 3. Grafana Screenshot Interpretation

### Dashboard 1 & 2 — Factory Overview (`IMG_...3625`, `...3629`)

| Panel | Business meaning | DB fields/tags | Viz | Backend query |
| --- | --- | --- | --- | --- |
| **Factory Active Power** gauge (18.9 MW) | Current total plant load | `Total_KW_63` (circuit 340) latest, or Σ JK feeders | Radial gauge | latest factory power (§7.2) |
| **Total Energy** (1.89 GWh) | Energy over selected range | `Active_Energy` Σ(MAX−MIN) across sites | Big KPI, auto-scale | total period energy (§7.6) |
| **Daily Energy** (257 MWh) | Today's energy | `Total_Daily_MWh` latest, or Σ site daily delta | Big KPI | today energy (§7.8) |
| **Sites Energy Shares** (pie + ranked %) | Each site's share of period energy | site-grouped `Active_Energy` delta | Donut + ranked list | period energy by site (§7.5) |
| **Factory Total Active Power Trend** (bars, ~18 MW) | Plant power over time | `Total_KW_63` or Σ site `Active_Power_III` by bucket | Bar/line | factory power trend (§7.3) |
| **Factory Energy Trend** (≤500 MWh, dotted) | Energy per bucket | `Active_Energy` delta per bucket | Line/area | energy trend by bucket (§7.9) |
| **Factory MtM** (0.7–1.0) | Min-to-max / load-stability ratio | min/max of `Active_Power_III` per bucket | Line | §6 (uncertain — OQ-1) |
| Top-of-screen multi-line (per site, MW) | Per-site active power comparison | site `Active_Power_III` trend | Multi-line / top-N | sites power comparison (§7.4) |

### Dashboard 3 — Production Site "Yogurt" (`IMG_...3631`)

| Panel | Business meaning | DB fields/tags | Viz | Backend query |
| --- | --- | --- | --- | --- |
| **Current L1 / Line 2 / Line 3** (1.81 / 1.90 / 1.87 kA) | Latest phase currents | `Current_L1/L2/L3` latest for site | Horizontal bar meters (R/G/B) | phase current latest (§7.12) |
| **Yogurt Real Time Active Power** (1.12 MW) | Site current load | site `Active_Power_III` latest | Gauge | site latest power (§5) |
| **Yogurt Daily Active Energy** (804 kWh) | Site energy today | site `Active_Energy` (MAX−MIN) since 00:00 | Big KPI | site daily energy (§7.7) |
| **Yogurt Active Power Trend** (≤1.5 MW) | Site power over time | site `Active_Power_III` by bucket | Line | site power trend (§7.3) |
| **Yogurt Energy Trend** (≤30 kWh) | Site energy per bucket | site `Active_Energy` delta per bucket | Line | energy trend by bucket (§7.9) |
| **Yogurt Min To Max** (0–1 gradient) | Site load-stability ratio | min/max site power per bucket | Heat/line | §6 (uncertain — OQ-1) |

---

## 4. Factory Overview Dashboard Specification

> All "now" = `(SELECT MAX(ts) FROM public.readings)`. All site-energy aggregations dedup tags and exclude `Sub_main`/JK/Post from the "Sites" set unless noted. Power is kW in the DB; the frontend auto-scales to MW/GWh.

### 4.1 Factory Total Active Power (KPI gauge)
- **Purpose:** headline current plant demand (~18.9 MW).
- **Type:** radial gauge + numeric.
- **Endpoint:** `GET /monitoring/overview/summary` (field `factory_active_power_kw`).
- **SQL:** §7.2 (primary: `Total_KW_63` latest; fallback: Σ JK feeders).
- **Params:** none (uses latest).
- **Output:** `{ value_kw: number, ts: string, source: "total_kw_63" | "jk_sum" }`.
- **Units:** kW → display MW.
- **Placement:** overview top row, card 1.

### 4.2 Factory Total Active Power Trend
- **Purpose:** plant power over the selected range.
- **Type:** bar (default) / line toggle.
- **Endpoint:** `GET /monitoring/overview/power-trend?from&to&resolution`.
- **SQL:** §7.3 (factory variant).
- **Params:** `:start_ts`, `:end_ts`, `:bucket_interval` (15m/1h/1d).
- **Output:** `[{ bucket, value_kw }]`.
- **Units:** kW → MW.
- **Placement:** second row, full width.

### 4.3 Factory Energy Trend
- **Purpose:** energy consumed per bucket.
- **Type:** line/area.
- **Endpoint:** `GET /monitoring/overview/energy-trend?from&to&resolution`.
- **SQL:** §7.9 (factory variant — Σ of per-site per-bucket `MAX−MIN`).
- **Output:** `[{ bucket, energy_kwh }]`.
- **Units:** kWh → MWh/GWh auto-scale.
- **Placement:** third/fourth row.

### 4.4 Total Energy KPI (selected period)
- **Purpose:** total energy across sites for the range (~1.89 GWh).
- **Type:** large KPI, auto-scaled unit.
- **Endpoint:** `GET /monitoring/overview/summary` (`total_energy_kwh`).
- **SQL:** §7.6.
- **Placement:** top row, card 3.

### 4.5 Daily Energy KPI (today)
- **Purpose:** today's plant energy (~257 MWh).
- **Type:** large KPI.
- **Endpoint:** `GET /monitoring/overview/summary` (`daily_energy_kwh`).
- **SQL:** §7.8 (primary: `Total_Daily_MWh` latest; fallback: Σ site daily delta).
- **Placement:** top row, card 2.

### 4.6 Sites Energy Shares
- **Purpose:** each site's % of period energy.
- **Type:** donut + ranked list (top-N + "Others"); avoid an unreadable 40-slice pie.
- **Endpoint:** `GET /monitoring/overview/energy-share?from&to&limit`.
- **SQL:** §7.5.
- **Output:** `[{ site_id, site_name, energy_kwh, pct }]` (+ aggregated `Others`).
- **Placement:** third row left.

### 4.7 Sites Active Power Comparison
- **Purpose:** per-site power, many series.
- **Type:** ranked horizontal bars (default) + optional multi-line for top-N selected sites; searchable selector, "Others" grouping, scrollable legend.
- **Endpoint:** `GET /monitoring/overview/site-power?at|from&to&limit` (ranking) and reuse §7.3 per site for lines.
- **SQL:** §7.4.
- **Placement:** fourth row.

### 4.8 Factory MtM (uncertain)
- **Purpose:** Grafana "Factory MtM" 0.7–1.0 — most likely a **min-to-max (valley/peak) ratio** of active power per bucket, i.e. a load-stability indicator.
- **Type:** line.
- **Recommendation:** ship as **Load Factor** (avg/peak) which is the standard, well-defined metric and visually equivalent; expose MtM ratio as a secondary option. See §6 + OQ-1.
- **SQL:** §6.
- **Placement:** alongside power trend or in a "stability" strip.

---

## 5. Production Site Dashboard Specification

Selected site by `:site_id` (e.g. Yogurt). All queries filter `circuits.site_id = :site_id`, dedup tags, derive "now" from `MAX(ts)`.

### 5.1 Site Real-Time Active Power (gauge, 1.12 MW)
- **Endpoint:** `GET /monitoring/sites/{site_id}/summary` → `active_power_kw`.
- **SQL:** latest `Active_Power_III` summed over the site's circuits (dedup):
```sql
WITH latest AS (
  SELECT DISTINCT ON (t.circuit_id, t.tag_name)
         t.circuit_id, t.tag_name, r.value
  FROM public.opc_tags t
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN LATERAL (
    SELECT value, ts FROM public.readings
    WHERE opc_id = t.id ORDER BY ts DESC LIMIT 1
  ) r ON true
  WHERE t.is_active = true
    AND c.site_id = :site_id
    AND lower(t.tag_name) = 'active_power_iii'
  ORDER BY t.circuit_id, t.tag_name, r.value
)
SELECT COALESCE(SUM(value), 0) AS active_power_kw FROM latest;
```
- **Units:** kW → MW. **Type:** gauge. **Placement:** site top row.

### 5.2 Site Daily Active Energy (804 kWh)
- **Endpoint:** `GET /monitoring/sites/{site_id}/summary` → `daily_energy_kwh`.
- **SQL:** §7.7. **Units:** kWh/MWh. **Placement:** top row.

### 5.3 Site Active Power Trend
- **Endpoint:** `GET /monitoring/sites/{site_id}/power-trend?from&to&resolution`.
- **SQL:** §7.3 (site variant). **Type:** line. **Placement:** second row right.

### 5.4 Site Energy Trend
- **Endpoint:** `GET /monitoring/sites/{site_id}/energy-trend?from&to&resolution`.
- **SQL:** §7.9 (site variant). **Type:** line. **Placement:** third row.

### 5.5 Current Line 1/2/3 (phase currents, kA)
- **Endpoint:** `GET /monitoring/sites/{site_id}/phase-current`.
- **SQL:** §7.12. **Type:** 3 horizontal bar meters, L1 red / L2 green / L3 blue. **Placement:** second row left.

### 5.6 Site Min-to-Max / status trend (uncertain)
- **Purpose:** Grafana "Yogurt Min To Max" 0–1 gradient — same family as Factory MtM.
- **Recommendation:** ship **Load Factor** (avg/peak per bucket) as the primary "demand stability" metric; keep min-to-max ratio as alternative. See §6 + OQ-1.
- **Placement:** third row right.

---

## 6. Additional Recommended KPIs (data-available only)

| KPI | Why useful | SQL ref | Endpoint | Placement |
| --- | --- | --- | --- | --- |
| **Peak demand (period)** | Demand management, billing prep | §7.10 | overview/site summary | top row card 4 |
| **Average demand** | Baseline vs peak | avg of §7.3 series | summary | summary strip |
| **Load factor** (avg/peak) | Standard replacement for MtM | §6 SQL below | summary / stability | stability strip |
| **Top-N consuming sites** | Focus attention | §7.5 ordered | overview/energy-share | third row |
| **Top-N peak-demand sites** | Capacity risk | §7.11 | overview/site-power | fourth row |
| **Main substation vs site totals** | Reconciliation / losses | `Total_KW_63` vs Σ sites | summary | diagnostics |
| **Data freshness / last reading age** | Trust & telemetry health | §7.13 | overview/health | bottom row |
| **Current imbalance** | Load balance / fault flag | §7.14 (if phases exist) | site detail | site bottom |
| **Voltage imbalance** | Power quality (if `Voltage_Phase_Lx` exist) | §7.14 variant | site detail | site bottom |
| **Power factor trend** | Reactive/efficiency (`Power_Factor_III`) | §7.3 with PF tag | site detail | site bottom |
| **Meter/tag coverage by site** | Onboarding completeness | count active tags per site | reports | reports |

**Load Factor / MtM SQL (per bucket, factory or site):**
```sql
-- Load factor = avg(power)/max(power); MtM = min(power)/max(power)
SELECT
  time_bucket(:bucket_interval, r.ts)            AS bucket,
  AVG(r.value)                                   AS avg_power_kw,
  MIN(r.value)                                   AS min_power_kw,
  MAX(r.value)                                   AS max_power_kw,
  CASE WHEN MAX(r.value) > 0 THEN AVG(r.value)/MAX(r.value) END AS load_factor,
  CASE WHEN MAX(r.value) > 0 THEN MIN(r.value)/MAX(r.value) END AS min_to_max
FROM public.readings r
JOIN public.opc_tags t ON t.id = r.opc_id
JOIN public.circuits c ON c.id = t.circuit_id
WHERE r.ts BETWEEN :start_ts AND :end_ts
  AND lower(t.tag_name) = 'active_power_iii'
  AND (:site_id IS NULL OR c.site_id = :site_id)
GROUP BY 1
ORDER BY 1;
```

> Do **not** add: production efficiency / energy intensity / real cost / tariffs / renewable split — no source data (`SAP` empty, no tariff rules). Keep those mock or hidden per `Database_structure.md` §Known Gaps.

---

## 7. SQL Query Library (PostgreSQL / TimescaleDB, read-only)

Placeholders: `:site_id`, `:site_ids`, `:start_ts`, `:end_ts`, `:bucket_interval`, `:limit`.
Dedup pattern: collapse to one value per `(circuit_id, tag_name)` via `DISTINCT ON` before summing, so allowed duplicate tags don't double-count.

### 7.1 Latest active power by site
```sql
WITH latest AS (
  SELECT DISTINCT ON (t.circuit_id, t.tag_name)
         c.site_id, t.circuit_id, t.tag_name, r.value
  FROM public.opc_tags t
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN LATERAL (
    SELECT value FROM public.readings
    WHERE opc_id = t.id ORDER BY ts DESC LIMIT 1
  ) r ON true
  WHERE t.is_active = true
    AND lower(t.tag_name) = 'active_power_iii'
    AND t.circuit_id IS NOT NULL
  ORDER BY t.circuit_id, t.tag_name, r.value
)
SELECT s.id AS site_id, s.site_name,
       COALESCE(SUM(latest.value), 0) AS active_power_kw
FROM public.sites s
LEFT JOIN latest ON latest.site_id = s.id
WHERE s.site_name NOT ILIKE '%post%'
  AND s.site_name NOT ILIKE '%jk%'
  AND s.site_name NOT ILIKE '%sub_main%'
  AND s.site_name NOT ILIKE '%sub main%'
GROUP BY s.id, s.site_name
ORDER BY active_power_kw DESC;
```

### 7.2 Total factory active power (latest)
```sql
-- Primary: pre-computed total on the 63 kV main post (circuit 340 / Total_KW_63)
SELECT r.value AS factory_active_power_kw, r.ts
FROM public.opc_tags t
JOIN public.circuits c ON c.id = t.circuit_id
JOIN LATERAL (
  SELECT value, ts FROM public.readings
  WHERE opc_id = t.id ORDER BY ts DESC LIMIT 1
) r ON true
WHERE c.circuit_code = 'Total_KW_63'
ORDER BY r.ts DESC
LIMIT 1;

-- Fallback: sum of the 10 JK feeders' latest Active_Power_III (dedup)
WITH jk AS (
  SELECT DISTINCT ON (t.circuit_id, t.tag_name) r.value
  FROM public.opc_tags t
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN LATERAL (SELECT value, ts FROM public.readings
               WHERE opc_id = t.id ORDER BY ts DESC LIMIT 1) r ON true
  WHERE c.circuit_name ILIKE '%JK%'
    AND lower(t.tag_name) = 'active_power_iii'
  ORDER BY t.circuit_id, t.tag_name, r.value
)
SELECT COALESCE(SUM(value),0) AS factory_active_power_kw FROM jk;
```

### 7.3 Active power trend (factory or site) — aggregate-first
```sql
-- Default: 1-hour continuous aggregate (avg power per bucket), site-summed.
-- Swap public.readings_1hour_view -> _1min_view / _1day_view by resolution.
WITH per_opc AS (
  SELECT a.bucket, t.circuit_id, t.tag_name, AVG(a.avg_value) AS value
  FROM public.readings_1hour_view a
  JOIN public.opc_tags t ON t.id = a.opc_id
  JOIN public.circuits c ON c.id = t.circuit_id
  WHERE a.bucket BETWEEN :start_ts AND :end_ts
    AND lower(t.tag_name) = 'active_power_iii'
    AND (:site_id IS NULL OR c.site_id = :site_id)
  GROUP BY a.bucket, t.circuit_id, t.tag_name   -- dedup duplicate tags
)
SELECT bucket, SUM(value) AS value_kw
FROM per_opc
GROUP BY bucket
ORDER BY bucket;
```
*(Raw variant for sub-minute ranges: same shape against `public.readings` with `time_bucket(:bucket_interval, ts)` and a strict time bound.)*

### 7.4 Site active power comparison (ranked, latest or period-avg)
```sql
-- Ranked by latest power (reuse 7.1) OR by period-average:
WITH per_opc AS (
  SELECT c.site_id, t.circuit_id, t.tag_name, AVG(a.avg_value) AS avg_kw
  FROM public.readings_1hour_view a
  JOIN public.opc_tags t ON t.id = a.opc_id
  JOIN public.circuits c ON c.id = t.circuit_id
  WHERE a.bucket BETWEEN :start_ts AND :end_ts
    AND lower(t.tag_name) = 'active_power_iii'
  GROUP BY c.site_id, t.circuit_id, t.tag_name
)
SELECT s.id AS site_id, s.site_name, COALESCE(SUM(p.avg_kw),0) AS avg_power_kw
FROM public.sites s
LEFT JOIN per_opc p ON p.site_id = s.id
WHERE s.site_name NOT ILIKE '%post%' AND s.site_name NOT ILIKE '%jk%'
  AND s.site_name NOT ILIKE '%sub_main%' AND s.site_name NOT ILIKE '%sub main%'
GROUP BY s.id, s.site_name
ORDER BY avg_power_kw DESC
LIMIT :limit;
```

### 7.5 Period energy by site (for shares + ranking)
```sql
-- Energy = MAX(value)-MIN(value) of Active_Energy per opc over the window,
-- summed per site. Dedup by (circuit_id, tag_name).
WITH per_opc AS (
  SELECT c.site_id, t.circuit_id, t.tag_name, t.id AS opc_id,
         MAX(r.value) - MIN(r.value) AS energy_kwh
  FROM public.opc_tags t
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN public.readings r ON r.opc_id = t.id
  WHERE lower(t.tag_name) = 'active_energy'
    AND r.ts BETWEEN :start_ts AND :end_ts
  GROUP BY c.site_id, t.circuit_id, t.tag_name, t.id
),
per_circuit_tag AS (   -- collapse allowed duplicate tags to one value
  SELECT DISTINCT ON (circuit_id, tag_name) site_id, energy_kwh
  FROM per_opc
  ORDER BY circuit_id, tag_name, energy_kwh DESC
),
site_energy AS (
  SELECT s.id AS site_id, s.site_name, COALESCE(SUM(p.energy_kwh),0) AS energy_kwh
  FROM public.sites s
  LEFT JOIN per_circuit_tag p ON p.site_id = s.id
  WHERE s.site_name NOT ILIKE '%post%' AND s.site_name NOT ILIKE '%jk%'
    AND s.site_name NOT ILIKE '%sub_main%' AND s.site_name NOT ILIKE '%sub main%'
  GROUP BY s.id, s.site_name
)
SELECT site_id, site_name, energy_kwh,
       ROUND(100 * energy_kwh / NULLIF(SUM(energy_kwh) OVER (),0), 1) AS pct
FROM site_energy
ORDER BY energy_kwh DESC;
```
> Note: `MAX-MIN` over a window can be skewed by counter resets/rollovers. Defensive option: sum positive per-reading deltas instead (OQ-5). For long ranges, prefer a per-bucket sum of deltas (§7.9) which is reset-robust per bucket.

### 7.6 Total period energy (factory)
```sql
WITH per_opc AS (
  SELECT t.id AS opc_id, t.circuit_id, t.tag_name,
         MAX(r.value) - MIN(r.value) AS energy_kwh
  FROM public.opc_tags t
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN public.sites s ON s.id = c.site_id
  JOIN public.readings r ON r.opc_id = t.id
  WHERE lower(t.tag_name) = 'active_energy'
    AND r.ts BETWEEN :start_ts AND :end_ts
    AND s.site_name NOT ILIKE '%post%' AND s.site_name NOT ILIKE '%jk%'
    AND s.site_name NOT ILIKE '%sub_main%' AND s.site_name NOT ILIKE '%sub main%'
  GROUP BY t.id, t.circuit_id, t.tag_name
),
dedup AS (
  SELECT DISTINCT ON (circuit_id, tag_name) energy_kwh
  FROM per_opc ORDER BY circuit_id, tag_name, energy_kwh DESC
)
SELECT COALESCE(SUM(energy_kwh),0) AS total_energy_kwh FROM dedup;
```

### 7.7 Site daily active energy (today)
```sql
-- "today" = from start of current day (Asia/Tehran) up to latest reading.
WITH bounds AS (
  SELECT date_trunc('day', MAX(ts)) AS day_start, MAX(ts) AS now_ts
  FROM public.readings
),
per_opc AS (
  SELECT t.circuit_id, t.tag_name, MAX(r.value) - MIN(r.value) AS energy_kwh
  FROM public.opc_tags t
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN public.readings r ON r.opc_id = t.id
  CROSS JOIN bounds b
  WHERE lower(t.tag_name) = 'active_energy'
    AND c.site_id = :site_id
    AND r.ts BETWEEN b.day_start AND b.now_ts
  GROUP BY t.id, t.circuit_id, t.tag_name
),
dedup AS (
  SELECT DISTINCT ON (circuit_id, tag_name) energy_kwh
  FROM per_opc ORDER BY circuit_id, tag_name, energy_kwh DESC
)
SELECT COALESCE(SUM(energy_kwh),0) AS daily_energy_kwh FROM dedup;
```

### 7.8 Today energy (factory)
```sql
-- Primary: Total_Daily_MWh counter latest (already daily); else §7.7 summed over sites.
SELECT r.value AS daily_energy_mwh, r.ts
FROM public.opc_tags t
JOIN public.circuits c ON c.id = t.circuit_id
JOIN LATERAL (SELECT value, ts FROM public.readings
             WHERE opc_id = t.id ORDER BY ts DESC LIMIT 1) r ON true
WHERE c.circuit_code = 'Total_Daily_MWh'
ORDER BY r.ts DESC LIMIT 1;
```

### 7.9 Energy trend by bucket (factory or site) — reset-robust
```sql
-- Per bucket: MAX-MIN of cumulative Active_Energy per opc, then sum across opcs.
WITH per_opc_bucket AS (
  SELECT time_bucket(:bucket_interval, r.ts) AS bucket,
         t.id AS opc_id,
         MAX(r.value) - MIN(r.value) AS energy_kwh
  FROM public.readings r
  JOIN public.opc_tags t ON t.id = r.opc_id
  JOIN public.circuits c ON c.id = t.circuit_id
  WHERE lower(t.tag_name) = 'active_energy'
    AND r.ts BETWEEN :start_ts AND :end_ts
    AND (:site_id IS NULL OR c.site_id = :site_id)
  GROUP BY 1, t.id
)
SELECT bucket, SUM(energy_kwh) AS energy_kwh
FROM per_opc_bucket
GROUP BY bucket
ORDER BY bucket;
```
> If `readings_1day_view` exposes confirmed `min_value`/`max_value` columns, replace the raw scan for long ranges (OQ-3).

### 7.10 Peak demand by site (period)
```sql
SELECT c.site_id, s.site_name, MAX(a.avg_value) AS peak_demand_kw
FROM public.readings_1hour_view a
JOIN public.opc_tags t ON t.id = a.opc_id
JOIN public.circuits c ON c.id = t.circuit_id
JOIN public.sites s ON s.id = c.site_id
WHERE a.bucket BETWEEN :start_ts AND :end_ts
  AND lower(t.tag_name) = 'active_power_iii'
GROUP BY c.site_id, s.site_name
ORDER BY peak_demand_kw DESC
LIMIT :limit;
```
*(For true instantaneous peak, run against raw `public.readings` with a bounded window.)*

### 7.11 Top peak-demand sites — = §7.10 ordered DESC with `:limit`.

### 7.12 Phase current latest for selected site (L1/L2/L3)
```sql
SELECT DISTINCT ON (t.tag_name)
       t.tag_name,                 -- current_l1 / current_l2 / current_l3
       r.value AS current_a,       -- amps; frontend shows kA
       r.ts
FROM public.opc_tags t
JOIN public.circuits c ON c.id = t.circuit_id
JOIN LATERAL (SELECT value, ts FROM public.readings
             WHERE opc_id = t.id ORDER BY ts DESC LIMIT 1) r ON true
WHERE c.site_id = :site_id
  AND lower(t.tag_name) IN ('current_l1','current_l2','current_l3')
ORDER BY t.tag_name, r.ts DESC;
```
> If a site has many feeders each with L1/L2/L3, decide whether "Line 1/2/3" means **phase L1/L2/L3 of one main feeder** or **three production lines** (OQ-6). Query above returns per-phase; selecting the main feeder may need a circuit filter.

### 7.13 Data freshness by site
```sql
WITH last_seen AS (
  SELECT c.site_id, MAX(r.ts) AS last_ts
  FROM public.readings r
  JOIN public.opc_tags t ON t.id = r.opc_id
  JOIN public.circuits c ON c.id = t.circuit_id
  WHERE r.ts > (SELECT MAX(ts) FROM public.readings) - INTERVAL '2 days'
  GROUP BY c.site_id
)
SELECT s.id AS site_id, s.site_name, ls.last_ts,
       EXTRACT(EPOCH FROM ((SELECT MAX(ts) FROM public.readings) - ls.last_ts)) AS age_seconds
FROM public.sites s
LEFT JOIN last_seen ls ON ls.site_id = s.id
ORDER BY age_seconds DESC NULLS FIRST;
```
*(The 2-day prefilter keeps this off a full hypertable scan; widen only if needed.)*

### 7.14 Current imbalance (if phase current tags exist)
```sql
WITH ph AS (
  SELECT DISTINCT ON (t.tag_name) t.tag_name, r.value
  FROM public.opc_tags t
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN LATERAL (SELECT value, ts FROM public.readings
               WHERE opc_id = t.id ORDER BY ts DESC LIMIT 1) r ON true
  WHERE c.site_id = :site_id
    AND lower(t.tag_name) IN ('current_l1','current_l2','current_l3')
  ORDER BY t.tag_name, r.ts DESC
)
SELECT MAX(value) AS i_max, MIN(value) AS i_min, AVG(value) AS i_avg,
       CASE WHEN AVG(value) > 0
            THEN 100.0 * (MAX(value)-MIN(value)) / (2*AVG(value)) END AS imbalance_pct
FROM ph;
```
*(Voltage imbalance: same shape on `voltage_phase_l1/l2/l3` if present.)*

---

## 8. Backend API Plan

New read-only endpoints (auth via existing `require_permission("energy:read")`, served from `MONITORING_DATABASE_URL`). Keep `/sites`, `/targets`, `/latest`, `/trends`, `/overview`, `/reports/summary`, `/kpis` contracts unchanged; add the following.

| Endpoint | Query | Params | Response (shape) | Perf notes |
| --- | --- | --- | --- | --- |
| `GET /monitoring/overview/summary` | §7.2, §7.6, §7.8, §7.10 | `from`, `to` | `{ factory_active_power_kw, total_energy_kwh, daily_energy_kwh, peak_demand_kw, sources{}, as_of }` | latest + one ranged scan; cache 5–10 s |
| `GET /monitoring/overview/power-trend` | §7.3 (factory) | `from`,`to`,`resolution` | `{ resolution, points:[{bucket,value_kw}] }` | aggregate view; default 1h, limit 48 |
| `GET /monitoring/overview/energy-trend` | §7.9 (factory) | `from`,`to`,`resolution` | `{ points:[{bucket,energy_kwh}] }` | raw bounded or 1day agg |
| `GET /monitoring/overview/energy-share` | §7.5 | `from`,`to`,`limit` | `{ total_kwh, items:[{site_id,site_name,energy_kwh,pct}], others:{energy_kwh,pct} }` | top-N + Others server-side |
| `GET /monitoring/overview/site-power` | §7.4 | `from`,`to`,`limit` | `{ items:[{site_id,site_name,avg_power_kw}] }` | aggregate view |
| `GET /monitoring/overview/health` | §7.13 | — | `{ sites:[{site_id,site_name,age_seconds,stale}] }` | bounded 2-day prefilter |
| `GET /monitoring/sites/{site_id}/summary` | §5.1, §7.7, §7.10 | `from`,`to` | `{ active_power_kw, daily_energy_kwh, peak_demand_kw, as_of }` | latest + ranged |
| `GET /monitoring/sites/{site_id}/phase-current` | §7.12 | — | `{ l1_a, l2_a, l3_a, imbalance_pct, as_of }` | 3 latest lookups |
| `GET /monitoring/sites/{site_id}/power-trend` | §7.3 (site) | `from`,`to`,`resolution` | `{ points:[{bucket,value_kw}] }` | aggregate view |
| `GET /monitoring/sites/{site_id}/energy-trend` | §7.9 (site) | `from`,`to`,`resolution` | `{ points:[{bucket,energy_kwh}] }` | bounded |
| `GET /monitoring/sites/{site_id}/stability` | §6 | `from`,`to`,`resolution` | `{ points:[{bucket,load_factor,min_to_max}] }` | raw bounded |

Conventions: every endpoint returns `data_available: bool` (mirroring existing pattern) so the frontend can fall back to "sample" mode; "now" derived from `MAX(ts)`; default range = last 7 days of available data; default `resolution=1h`, `limit=48`.

---

## 9. Frontend UI/UX Plan

Use Grafana as *data* reference only; keep the existing premium light theme (`OverviewShared`, `monitoringColors.ts`), card system, and the "Fallback/sample" badge pattern already in the overview and Trends pages.

**Overview page layout** (replaces mock cards in `app/(monitoring)/monitoring/page.tsx`):
- **Top row (4 KPI cards):** Total Active Power (gauge, MW) · Today Energy (MWh) · Selected-Period Energy (auto GWh/MWh) · Peak Demand (MW). Each shows `as_of` + Live/Sample pill.
- **Second row:** Factory Active Power Trend — wide bar/line with line/bar toggle and resolution segmented control (15m/1h/1d), reusing the existing `Segmented` + `TrendChart` components.
- **Third row:** Sites Energy Share (donut + ranked list, top-8 + "Others") | Top Consumers ranked bars.
- **Fourth row:** Site Active Power Comparison / Demand Ranking (ranked bars by default; optional multi-line for up to ~6 user-selected sites via searchable selector).
- **Bottom row:** Data Freshness / Telemetry Health table (+ Alerts kept clearly labelled non-final per business rule).

**Production site page** (new route, e.g. `app/(monitoring)/monitoring/sites/[siteId]/page.tsx`):
- **Top row:** Active Power (gauge) · Today Energy · Peak Demand · Data Freshness.
- **Second row:** Phase Current L1/L2/L3 horizontal meters (red/green/blue) | Active Power Trend.
- **Third row:** Energy Trend | Load Factor / Min-to-Max stability.
- **Bottom row:** Voltage/Current imbalance + telemetry quality (only if phase tags exist; otherwise hide, don't fake).

**Cross-cutting UX:**
- **Responsive:** existing breakpoints collapse the KPI/manager grids to 1 column at ≤1024 px; reuse them.
- **Chart placement / crowding:** never render a 40-slice pie or 40-line chart. Default to ranked bars + donut(top-N)+Others; multi-line only for a small selected set; scrollable legend; searchable site selector (already present in Trends).
- **States:** loading → skeletons (existing `.skeleton`); empty → "No telemetry for this site/period"; error → keep last good values + amber "Sample" pill (existing pattern). When a real endpoint returns data, **remove the mock import** for that panel.
- **Unit formatting:** one helper that auto-scales kW↔MW, kWh↔MWh↔GWh, A↔kA, with tabular-nums (class already defined). Power kW from DB; never reformat in SQL.
- **No mock once live:** delete/disable `overviewMockData` usage per replaced panel; keep mock only behind the fallback path.

---

## 10. Performance Plan

- **Resolution → source mapping:** ≤6 h → `readings_1min_view`; 6 h–14 d → `readings_1hour_view` (default, `limit=48`); >14 d → `readings_1day_view`. Raw `public.readings` only for: latest-value lookups (indexed `opc_id, ts DESC` via LATERAL), sub-minute windows, and cumulative-energy deltas where aggregate min/max columns are unconfirmed — always time-bounded.
- **Energy deltas:** prefer per-bucket `MAX−MIN` (reset-robust) over whole-range; if `readings_1day_view` exposes min/max, use it for long ranges (OQ-3) to avoid raw scans.
- **Dedup once:** apply `DISTINCT ON (circuit_id, tag_name)` (or per `node_id`) at the innermost CTE so duplicate tags are collapsed before any SUM.
- **Indexes/views available:** hypertable time index on `ts`; continuous aggregates `1min/1hour/1day`; query-facing `*_view` objects (use these, not internal `_timescaledb_*`). Confirm `opc_id`-leading index before scaling latest lookups (scan report §Indexes — verify).
- **Caching:** short TTL (5–10 s) cache on overview/summary and trend endpoints, since production ingests every 5 s and the Grafana gauges refresh ~5 s. Cache keyed by `(endpoint, from, to, resolution, site_id)`.
- **Avoid expensive queries:** always pass `:start_ts/:end_ts`; cap `:limit`; never `SUM` cumulative energy; never unbounded `GROUP BY` on raw readings; prefilter freshness queries to a 2-day window.
- **Avoid frontend over-render:** memoize series transforms (Trends already uses `useMemo`); throttle live refresh; render ranked bars/top-N instead of hundreds of SVG points; split panels into memoized components (already done for the manager overview).

---

## 11. Open Questions / Uncertainties

- **OQ-1 (MtM / "Min To Max"):** exact meaning unconfirmed. Best inference: min/max (valley-to-peak) ratio of active power per bucket → a load-stability indicator (Grafana range 0.7–1.0 fits). Recommend shipping **Load Factor (avg/peak)** as the primary metric and offering min-to-max as an alternative. Confirm with the Grafana panel's query if accessible.
- **OQ-2 (factory power source):** use `Total_KW_63` (circuit 340) directly, or sum the 10 JK feeders, or sum site `Active_Power_III`? They should roughly agree (~18–19 MW); pick one as canonical and use others for reconciliation.
- **OQ-3 (aggregate columns):** confirm whether `readings_1min/1hour/1day(_view)` expose `min_value`/`max_value`/`first_value`/`last_value`. Needed to compute energy deltas without scanning raw readings on long ranges.
- **OQ-4 (multi-site circuits):** 19 `circuit_code` values with `_` may belong to a second site. Confirm before finalizing site energy share, or current site attribution may be slightly off.
- **OQ-5 (counter resets):** does `Active_Energy` ever reset/rollover within a window? If yes, switch from whole-window `MAX−MIN` to summed positive per-reading deltas.
- **OQ-6 (L1/L2/L3 meaning):** Grafana labels "Current L1 / Line 2 / Line 3". Confirm these are the **three phases of one main feeder** vs **three production lines**, and which circuit is the site's main feeder. Also confirm exact tag names (`Current_L1` vs `Current_I1` etc.).
- **OQ-7 (site meter scope):** should a site's totals include **all** its circuits, or only production circuits (excluding capacitor/`Reserve`/inactive `is_active=false`)? Several `Reserve`/capacitor circuits are inactive.
- **OQ-8 (share denominator):** should "Sites Energy Shares" exclude substations and main substation (recommended, to avoid double counting the same energy at feeder + post level)? Plan assumes yes (Sites group only).
- **OQ-9 (alerts):** no real alert source (`active_alerts` not final). Keep alert panels labelled non-final/mock until rules exist.

---

## 12. Implementation Phases

- **Phase A — Backend query functions (no API yet):** add read-only functions in `app/services/monitoring.py` for §7.2–§7.13 with dedup + bounded params; unit-test against the backup DB window; verify OQ-3 aggregate columns and OQ-2 factory-power agreement with a small read-only check.
- **Phase B — API endpoints:** add the §8 endpoints with `data_available` flags; preserve existing contracts; document response shapes.
- **Phase C — Frontend overview replacement:** wire top-row KPIs, factory power trend, energy share, site comparison, freshness to the new endpoints; keep sample fallback; remove mock imports per replaced panel.
- **Phase D — Production site dashboard:** new `sites/[siteId]` route with gauge, daily energy, phase-current meters, power/energy trends, stability, imbalance.
- **Phase E — QA against Grafana:** validate factory power ≈ 18–19 MW, total energy ≈ 1.89 GWh, daily ≈ 257 MWh, Yogurt ≈ 1.12 MW / 804 kWh / ~1.8 kA per phase; reconcile `Total_KW_63` vs JK-sum vs site-sum; confirm no double counting.

---

### Appendix — current code touch-points (for implementation, not changed here)
- Backend: `app/services/monitoring.py` (extend), `app/api/routes/monitoring.py` (add routes), `app/schemas/monitoring.py` (add response models), `app/db/monitoring_database.py` (session, unchanged).
- Frontend: `app/(monitoring)/monitoring/page.tsx` (overview), new `sites/[siteId]/page.tsx`, `components/monitoring/overview/*`, `lib/monitoringApi.ts` (add fetchers), `siteClassification.ts` (reuse), `monitoringColors.ts` (reuse). Replace `overviewMockData.ts` usage panel-by-panel.
