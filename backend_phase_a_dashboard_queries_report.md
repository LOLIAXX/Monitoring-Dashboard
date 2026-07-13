# Backend Phase A — Real Dashboard Query Functions

> Scope: **service/query layer only.** No endpoints wired, no frontend, no DB schema/migrations, no env changes, nothing staged or committed. Implements Phase A of `monitoring_real_dashboard_query_plan.md`.

## 1. Files changed

| File | Type | Notes |
| --- | --- | --- |
| `backend/app/services/monitoring_dashboard.py` | **new** | All Phase A read-only dashboard query functions. |
| `backend/app/schemas/monitoring.py` | **modified (additive only, +95 lines)** | New typed result models appended after `MonitoringKpiResponse`. No existing model changed. |
| `backend/tests/test_monitoring_dashboard.py` | **new** | Fallback-safety, no-write-SQL, helper-math, and live-schema smoke tests. |

No other files touched (verified with `git diff --stat` / `git status`). `app/services/monitoring.py`, the routers, and existing tests are unchanged.

## 2. Service / query functions added (`monitoring_dashboard.py`)

**Factory overview**
- `get_factory_total_power_latest(db) -> (kw, source, as_of)` — latest total factory power.
- `get_latest_active_power_by_site(db) -> [SitePowerItem]`
- `get_factory_today_energy(db) -> (kwh, source)`
- `get_factory_period_energy(db, from_dt, to_dt) -> float`
- `get_factory_peak_demand(db, from_dt, to_dt) -> float`
- `get_factory_overview_summary(db, from_dt, to_dt) -> FactoryOverviewSummary`
- `get_factory_power_trend(db, from_dt, to_dt, resolution) -> [DashboardTrendPoint]`
- `get_factory_energy_trend(db, from_dt, to_dt, resolution) -> [DashboardTrendPoint]`
- `get_site_energy_shares(db, from_dt, to_dt) -> [SiteEnergyShareItem]`
- `get_top_consuming_sites(db, from_dt, to_dt, limit) -> [SiteEnergyShareItem]`
- `get_site_power_comparison(db, from_dt, to_dt, limit) -> [SitePowerItem]`
- `get_data_freshness_by_site(db) -> [DataFreshnessItem]`

**Production site**
- `get_site_latest_active_power(db, site_id) -> float`
- `get_site_today_energy(db, site_id) -> float`
- `get_site_period_energy(db, site_id, from_dt, to_dt) -> float`
- `get_site_peak_demand(db, site_id, from_dt, to_dt) -> float`
- `get_site_dashboard_summary(db, site_id, from_dt, to_dt) -> SiteDashboardSummary`
- `get_site_power_trend(db, site_id, from_dt, to_dt, resolution) -> [DashboardTrendPoint]`
- `get_site_energy_trend(db, site_id, from_dt, to_dt, resolution) -> [DashboardTrendPoint]`
- `get_site_phase_current_latest(db, site_id) -> PhaseCurrentResult` (L1/L2/L3, if tags exist)
- `get_site_current_imbalance(db, site_id) -> PhaseImbalanceResult` (if phase-current tags exist)
- `get_site_voltage_imbalance(db, site_id) -> PhaseImbalanceResult` (if phase-voltage tags exist)
- `get_site_load_factor(db, site_id|None, from_dt, to_dt, resolution) -> [StabilityPoint]` — **MtM / "Min To Max" replacement** (avg/peak load factor + min/max ratio; `site_id=None` => factory).

**New schemas:** `DashboardTrendPoint`, `FactoryOverviewSummary`, `SiteEnergyShareItem`, `SitePowerItem`, `DataFreshnessItem`, `SiteDashboardSummary`, `PhaseCurrentItem`, `PhaseCurrentResult`, `PhaseImbalanceResult`, `StabilityPoint`.

## 3. SQL / query strategy

- **Read-only only.** Every statement is `SELECT` / `WITH`. No `INSERT/UPDATE/DELETE/DDL`. Enforced by a test that scans the module source.
- **Bound parameters only.** All caller input (`site_id`, `from`, `to`, `limit`, interval) is passed via SQLAlchemy bound params. The only f-string interpolation is a **fixed site-exclusion clause constant** and a **whitelisted view name** (`resolution -> view` lookup with a safe default) — never raw user input.
- **Confirmed join path** used everywhere: `readings.opc_id -> opc_tags.id -> opc_tags.circuit_id -> circuits.id -> circuits.site_id -> sites.id`.
- **"Now" from data:** windows resolve against `MAX(readings.ts)` (not wall clock), so queries work on the backup/sample telemetry window. Default window = last 7 days of available data (2 days for load-factor).
- **Power = kW**; **energy = cumulative** `MAX(value) - MIN(value)` per opc, never `SUM` of the counter.
- **Site classification:** the "Sites" group excludes `Post` / `JK` / `sub_main` rows (so substation + feeder energy is not double-counted at site level).
- **Phase tags** matched via expanding bound param `IN :phase_tags`.
- **Bug caught & fixed during the live smoke test:** Postgres has no `round(double precision, int)`; the energy-share percentage now casts to `numeric` before `round(..., 1)`.

## 4. Duplicate-tag handling (no blind double-counting)

Duplicate `opc_tags` are valid and expected, so:
- **Latest values:** `DISTINCT ON (circuit_id, tag_name) ... ORDER BY ..., r.ts DESC` keeps one freshest row per logical tag before summing.
- **Energy:** compute `MAX-MIN` per `opc_id`, then collapse to one value per `(circuit_id, tag_name)` via `DISTINCT ON` before summing per site/factory.
- **Pre-computed totals** (`Total_KW_63`, `Total_Daily_MWh`) are read on their own circuit and **never** added into site-level sums.
- No `UNIQUE` assumptions on `node_id` or `(circuit_id, tag_name)`.

## 5. Aggregate-table usage

- **Power trends** (`get_*_power_trend`) and **peak demand** read the continuous-aggregate views (`readings_1min_view` / `readings_1hour_view` / `readings_1day_view`, default 1-hour) using `avg_value` — never raw readings for these.
- **Energy by bucket** (`get_*_energy_trend`) uses bounded raw `readings` with `time_bucket(:interval, ts)` for a reset-robust per-bucket `MAX-MIN` (continuous-aggregate min/max columns are still unconfirmed — see plan OQ-3).
- **Latest values / cumulative deltas / phase currents** use indexed latest-row `LATERAL` lookups or bounded raw scans, always filtered by tag + time/site.

## 6. Fallback behavior

When the telemetry DB is unavailable or the real schema is not detected (`_has_real_monitoring_schema` is `False`, e.g. SQLite test DB or unset `MONITORING_DATABASE_URL`), every function returns a **safe default and never raises**:
- summaries → `data_available=False` with zeroed fields,
- list functions → `[]`,
- scalar functions → `0.0`,
- phase/imbalance → `available=False`.

This mirrors the existing service's fallback pattern and lets the future Phase B endpoints degrade gracefully.

## 7. Test results

Command: `./.venv/Scripts/python.exe -m pytest tests` (project venv).

- **`tests/test_monitoring_dashboard.py`: 23 passed** — fallback safety (forced via monkeypatch for determinism), no-write-SQL scan, helper math (`_imbalance_pct`, `_bucket_interval`, `_power_trend_view`), and a **live-schema smoke test** that executes every dashboard query against the real telemetry DB present in this environment with **no SQL errors**.
- **Full suite: 206 passed, 1 skipped, 1 failed, 1 collection error.**
  - The **1 failed** (`test_monitoring_api.py::test_monitoring_latest_supports_optional_target_id`) and the **1 collection error** (`test_seed.py`: `ImportError: cannot import name 'PERMISSIONS'`) are **pre-existing and unrelated to Phase A**. `git diff --stat` confirms this change set touches only `schemas/monitoring.py` (additive), the new `monitoring_dashboard.py`, and the new test file — none of which touch `seed.py`, the `/monitoring/latest` path, or `services/monitoring.py`.
  - The latest-endpoint failure is **environment-dependent**: this machine has a live `MONITORING_DATABASE_URL` (PostgreSQL), so `/monitoring/latest` reads real telemetry instead of the SQLite-seeded device the test expects. It is a property of the running environment, not of this change.

## 8. What should happen in Phase B

- Add request/response wiring (or reuse these models) and expose endpoints from the plan §8: `GET /monitoring/overview/{summary,power-trend,energy-trend,energy-share,site-power,health}` and `GET /monitoring/sites/{site_id}/{summary,phase-current,power-trend,energy-trend,stability}`, all behind `require_permission("energy:read")`.
- Add `data_available` flags to list endpoints and short-TTL caching (5–10 s) per the plan §10.
- Confirm open questions before UI: factory-power source canonicalization (`Total_KW_63` vs JK-sum vs site-sum), `Total_Daily_MWh` unit (currently assumed MWh → ×1000 kWh), aggregate min/max columns (OQ-3), and L1/L2/L3 semantics (OQ-6).
- Phase C wires the frontend overview to the new endpoints; Phase D the production-site page.
- Separately (not Phase A/B): the pre-existing `test_seed.py` import error and the env-sensitive latest-endpoint test deserve a fix/markers, but are out of this scope.
