# Backend Phase B — Real Dashboard API Endpoints

> Scope: **API wiring only.** No frontend, no DB schema/migrations, no env changes, no packages installed, nothing staged or committed. Implements Phase B of `monitoring_real_dashboard_query_plan.md` on top of the Phase A commit `9dba658`.

---

## 1. Files Changed

| File | Type | Notes |
|---|---|---|
| `backend/app/schemas/monitoring.py` | **modified (additive, +32 lines)** | 5 new Phase B response wrapper schemas appended after `StabilityPoint`. No existing schema changed. |
| `backend/app/api/routes/monitoring.py` | **modified (+100 lines)** | 12 new endpoint functions added; import block extended. All 7 existing endpoints unchanged. |
| `backend/tests/test_monitoring_dashboard_api.py` | **new** | 71 API-layer tests for all 12 new endpoints (auth, shape, param validation, regression). |

No other files were touched. `monitoring_dashboard.py`, `monitoring.py` (service), `monitoring_database.py`, seed files, env files, and all frontend files are unchanged.

---

## 2. Endpoints Added

All endpoints are under the `/monitoring` router prefix (same router as existing endpoints), protected with `require_permission("energy:read")`, and call Phase A service functions only — no SQL in the router.

### Factory Overview

| # | Method & Path | Service Function | Key Query Params |
|---|---|---|---|
| 1 | `GET /monitoring/dashboard/overview/summary` | `get_factory_overview_summary()` | `start_ts`, `end_ts` |
| 2 | `GET /monitoring/dashboard/overview/power-trend` | `get_factory_power_trend()` | `start_ts`, `end_ts`, `bucket_interval` (default `1h`) |
| 3 | `GET /monitoring/dashboard/overview/energy-trend` | `get_factory_energy_trend()` | `start_ts`, `end_ts`, `bucket_interval` (default `1h`) |
| 4 | `GET /monitoring/dashboard/overview/energy-shares` | `get_site_energy_shares()` | `start_ts`, `end_ts`, `limit` (1–100, default 10) |
| 5 | `GET /monitoring/dashboard/overview/top-consumers` | `get_top_consuming_sites()` | `start_ts`, `end_ts`, `limit` (1–100, default 10) |
| 6 | `GET /monitoring/dashboard/overview/site-power-comparison` | `get_site_power_comparison()` | `start_ts`, `end_ts`, `limit` (1–100, default 15) |
| 7 | `GET /monitoring/dashboard/overview/data-freshness` | `get_data_freshness_by_site()` | none |

### Production Site

| # | Method & Path | Service Function | Key Query Params |
|---|---|---|---|
| 8 | `GET /monitoring/dashboard/sites/{site_id}/summary` | `get_site_dashboard_summary()` | `start_ts`, `end_ts` |
| 9 | `GET /monitoring/dashboard/sites/{site_id}/phase-current` | `get_site_phase_current_latest()` | none |
| 10 | `GET /monitoring/dashboard/sites/{site_id}/power-trend` | `get_site_power_trend()` | `start_ts`, `end_ts`, `bucket_interval` (default `1h`) |
| 11 | `GET /monitoring/dashboard/sites/{site_id}/energy-trend` | `get_site_energy_trend()` | `start_ts`, `end_ts`, `bucket_interval` (default `1h`) |
| 12 | `GET /monitoring/dashboard/sites/{site_id}/imbalance` | `get_site_current_imbalance()` + `get_site_voltage_imbalance()` | none |

---

## 3. Auth / Permission Behaviour

Every endpoint uses `Depends(require_permission("energy:read"))`, identical to all existing `/monitoring/*` endpoints:

| Request | Status |
|---|---|
| No `Authorization` header | `401 Unauthorized` |
| Valid token, user has no `energy:read` permission | `403 Forbidden` |
| Valid token with `energy:read` permission | `200 OK` |
| Superuser token | `200 OK` (bypasses permission check) |

---

## 4. Response Schemas Used

### Direct (existing Phase A schemas)
- `FactoryOverviewSummary` → `/dashboard/overview/summary`
- `SiteDashboardSummary` → `/dashboard/sites/{site_id}/summary`
- `PhaseCurrentResult` → `/dashboard/sites/{site_id}/phase-current`

### New wrappers (Phase B, appended to `schemas/monitoring.py`)
- `DashboardTrendResponse` — `{data_available, resolution, points: [{bucket, value}]}`
- `SiteEnergyShareListResponse` — `{data_available, items: [{site_id, site_name, energy_kwh, pct}]}`
- `SitePowerListResponse` — `{data_available, items: [{site_id, site_name, value_kw}]}`
- `DataFreshnessResponse` — `{data_available, items: [{site_id, site_name, last_ts, age_seconds, stale}]}`
- `SiteImbalanceResponse` — `{data_available, current: PhaseImbalanceResult, voltage: PhaseImbalanceResult}`

All schemas include a `data_available: bool` flag (or `available: bool` for `PhaseCurrentResult`) so the future frontend can fall back to sample/mock mode gracefully.

---

## 5. Fallback / Safe Response Behaviour

When the telemetry DB is unavailable (no `MONITORING_DATABASE_URL`, or non-TimescaleDB schema), every endpoint returns a valid JSON response with:
- `data_available: False` on summary/trend/list endpoints
- `available: False` on `PhaseCurrentResult`
- Empty `items`/`points` lists

This mirrors the pattern already used by existing `/monitoring/overview`, `/monitoring/kpis`, and `/monitoring/health` endpoints.

---

## 6. Query Parameter Validation

| Parameter | Constraint | Behaviour on violation |
|---|---|---|
| `limit` | `ge=1`, `le=100` | FastAPI returns `422 Unprocessable Entity` |
| `start_ts` / `end_ts` | Valid ISO 8601 datetime | FastAPI returns `422` on parse failure |
| `bucket_interval` | No enum enforcement (string) | Service `_BUCKET_INTERVAL` dict whitelists values; invalid defaults to `"1 hour"` safely |
| `site_id` | Path param, `int` | FastAPI returns `422` on non-integer |

---

## 7. Test Results

### Phase B test file only

```
tests/test_monitoring_dashboard_api.py — 71 passed, 0 failed  (1.35 s)
```

Coverage across all 12 endpoints:
- `test_dashboard_endpoint_requires_auth` — 12 parametrised cases (401 check)
- `test_dashboard_endpoint_requires_energy_read` — 12 parametrised cases (403 check)
- `test_dashboard_endpoint_returns_200` — 12 parametrised cases (200 check)
- `test_dashboard_endpoint_has_data_available_bool` — 9 parametrised cases (field present + is bool)
- `test_trend_endpoints_have_resolution_and_points` — 4 parametrised cases
- Shape/field checks per endpoint type: items list, imbalance structure, KPI fields
- Query param acceptance: `bucket_interval`, date range, `limit` valid
- Query param rejection: `limit=0` → 422, `limit=200` → 422
- Regression guard: all 8 existing `/monitoring/*` endpoints still return 200

### Full suite (excluding pre-existing `test_seed.py` collection error)

```
tests/ --ignore=tests/test_seed.py
277 passed, 1 failed (pre-existing), 1 skipped  (12.72 s)
```

---

## 8. Known Unrelated Failures (Pre-existing, Not Caused by Phase B)

These failures existed before Phase B and are confirmed unchanged:

| Failure | Type | Root cause | Phase B impact |
|---|---|---|---|
| `tests/test_seed.py` — `ImportError: cannot import name 'PERMISSIONS'` | Collection error | `test_seed.py` imports a `PERMISSIONS` symbol that was removed or renamed from `app/db/seed.py`. Pre-existing since before Phase A. | None |
| `tests/test_monitoring_api.py::test_monitoring_latest_supports_optional_target_id` | Test failure | Test seeds measurements into SQLite and expects `/monitoring/latest` to read them. On this machine `MONITORING_DATABASE_URL` points to a live PostgreSQL/TimescaleDB, so the service reads real telemetry instead. Env-dependent, not a code bug. | None — endpoint and test unchanged |

---

## 9. Constraints Confirmed

- No frontend files changed.
- No database schema changes or migrations.
- No `.env` files changed.
- No packages installed.
- No SQL in the router — all queries remain in `monitoring_dashboard.py`.
- No `INSERT`/`UPDATE`/`DELETE`/`DDL` anywhere in the new code (confirmed by Phase A's `test_dashboard_service_has_no_write_sql` test, which still passes).
- Nothing staged or committed.

---

## 10. Phase C Recommendation — Frontend Integration

Phase C should wire the overview page and production-site page to these endpoints.

### Suggested approach

1. **Add fetcher functions** in `lib/monitoringApi.ts` for each of the 12 endpoints (mirroring the existing `fetchMonitoringTrends()` style). Accept `start_ts`/`end_ts`/`bucket_interval`/`limit` as optional params; default to no params (backend uses last-7-days window).

2. **Overview page** (`app/(monitoring)/monitoring/page.tsx`):
   - Replace mock KPI cards with `GET /monitoring/dashboard/overview/summary` → factory active power, today energy, period energy, peak demand.
   - Replace the power trend chart with `GET /monitoring/dashboard/overview/power-trend`.
   - Replace the energy trend with `GET /monitoring/dashboard/overview/energy-trend`.
   - Replace the pie/donut with `GET /monitoring/dashboard/overview/energy-shares`.
   - Replace the ranked bars with `GET /monitoring/dashboard/overview/top-consumers` + `site-power-comparison`.
   - Add a freshness/health strip from `GET /monitoring/dashboard/overview/data-freshness`.
   - Keep the existing "Sample / Fallback" pill pattern: show it when `data_available === false`.

3. **New production-site page** (`app/(monitoring)/monitoring/sites/[siteId]/page.tsx`):
   - Top row from `GET /monitoring/dashboard/sites/{siteId}/summary`.
   - Phase current meters from `GET /monitoring/dashboard/sites/{siteId}/phase-current` (hide row if `available === false`).
   - Power/energy trends from the respective site trend endpoints.
   - Imbalance strip from `GET /monitoring/dashboard/sites/{siteId}/imbalance` (hide if both `available === false`).

4. **Open questions to confirm before Phase C**:
   - OQ-2: canonicalise factory power source — the API already exposes `factory_power_source` to indicate which source was used.
   - OQ-6: L1/L2/L3 semantics (phases vs production lines) — confirm with plant operator before labelling phase-current meters.
   - OQ-3: aggregate min/max columns — if confirmed, energy trend can switch to the faster aggregate path without a router change.

5. **No mock data after swap**: delete the per-panel mock import once the live endpoint is wired, keeping mock only behind the `data_available === false` fallback path.
