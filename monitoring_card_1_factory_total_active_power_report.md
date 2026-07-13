# Card 1 — Factory Total Active Power: Implementation Report

## Method chosen

**Option A — existing summary endpoint.**

`GET /monitoring/dashboard/overview/summary` already calls
`get_factory_total_power_latest()` which returns the correct field, source
label, and timestamp. No new endpoint needed.

## Backend files changed

None. The existing route, service, and schema are used unchanged.

## Frontend files changed

| File | Change |
|---|---|
| `frontend/lib/overviewSummaryApi.ts` | New — minimal typed wrapper for the summary endpoint (18 lines) |
| `frontend/components/monitoring/dashboard-builder/FactoryTotalPowerCard.tsx` | New — gauge KPI card component |
| `frontend/app/(monitoring)/monitoring/page.tsx` | Modified — imports card, replaces KPI Slot 1 |

## Exact query / source

Primary query in `backend/app/services/monitoring_dashboard.py` →
`get_factory_total_power_latest()`:

```sql
SELECT r.value AS value, r.ts AS ts
FROM public.opc_tags t
JOIN public.circuits c ON c.id = t.circuit_id
JOIN LATERAL (
    SELECT value, ts FROM public.readings
    WHERE opc_id = t.id ORDER BY ts DESC LIMIT 1
) r ON TRUE
WHERE c.circuit_code = 'Total_KW_63'
ORDER BY r.ts DESC
LIMIT 1
```

Source priority:
1. `total_kw_63` — circuit 340 on site 120 (Sub_main) ← Grafana primary
2. `jk_sum` — sum of JK feeder circuits latest active_power_iii
3. `site_sum` — sum of production-site latest active power (excludes post/jk/sub_main)

## Endpoint response (live test — local dev DB)

```
GET /monitoring/dashboard/overview/summary
Authorization: Bearer <admin token>
```

```json
{
  "data_available": true,
  "factory_active_power_kw": 0.0,
  "factory_power_source": "site_sum",
  "total_energy_kwh": 0.0,
  "daily_energy_kwh": 0.0,
  "daily_energy_source": "site_sum",
  "peak_demand_kw": 0.0,
  "as_of": null
}
```

**Interpretation:** Monitoring DB is connected. Circuit 340 (Total_KW_63) and
JK feeders have no latest readings in local dev DB, so it fell through to
site_sum which also sums to 0. as_of is null because no timestamp is available.
This is real data — no fake values injected.

## Frontend display behavior

| State | What renders |
|---|---|
| Loading | Three CSS skeleton bars |
| data_available: false | Gauge icon + "No active power reading found" |
| source: null AND value === 0 | Same empty state |
| Network / HTTP error | Error icon + message text in rose, non-blocking |
| Live data (source present OR value > 0) | Semicircle SVG gauge + big number + unit |

**With current dev response (source: site_sum, value: 0.0):**
- Value: `0.0 kW`
- Gauge fill: ~0% (emerald track)
- Subtitle: `Factory latest demand`
- Source line: `Source: SITE_SUM`
- Updated line: hidden (as_of is null)

**With live production telemetry (expected):**
- Value: e.g. `18.9 MW`
- Gauge color: emerald → amber >80% → rose >95% of 30 MW cap
- Source: `Source: TOTAL_KW_63`
- Updated: `Updated: Jun 29, 14:32`

## Nodata condition

```ts
!data.data_available
  || (data.factory_power_source === null && data.factory_active_power_kw === 0)
```

A 0.0 kW reading with a known source (site_sum) displays as real data —
the factory may genuinely be idle. Only shows empty state when there is truly
no reading at all (source is null and value is 0).

## Validation result

`npm run build` → Compiled successfully — type-check passed, all 31 routes.
No backend files changed so no backend tests needed.

## Risks / uncertainties

- Local dev DB has no recent readings for circuit 340, so the card shows 0.0 kW
  via site_sum fallback. Production TimescaleDB will return the real total_kw_63 value.
- as_of is null in local dev; the Updated line is correctly hidden when null.
- If the factory genuinely produces 0 kW with site_sum as source, the card
  shows 0.0 kW / Source: SITE_SUM — this is honest behavior.

## Confirmation

- No database schema changed.
- No env files changed.
- No packages installed.
- Nothing committed or pushed. All changes are in the working tree for review.
