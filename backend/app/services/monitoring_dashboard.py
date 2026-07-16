"""Phase A — real monitoring dashboard query/service layer.

These functions produce the data behind the Grafana-reference dashboards
(factory overview + production-site). They are **read-only**: every statement
is a ``SELECT`` / ``WITH`` against the telemetry database, executed through
SQLAlchemy ``text()`` with **bound parameters only** (no string interpolation
of caller input).

Architecture / safety rules baked in here:

* Telemetry DB is read-only. No ``INSERT``/``UPDATE``/``DELETE``/``DDL``.
* Confirmed join path:
  ``readings.opc_id -> opc_tags.id -> opc_tags.circuit_id -> circuits.id
  -> circuits.site_id -> sites.id``.
* Power is ``kW``. ``Active_Energy`` is cumulative; period energy is
  ``MAX(value) - MIN(value)`` over the window.
* Duplicate ``opc_tags`` are allowed and expected. We never sum duplicate tag
  rows blindly:
    - latest values: ``DISTINCT ON (circuit_id, tag_name)`` keep one row;
    - energy: aggregate per ``(circuit_id, tag_name)`` before summing per site.
* Pre-computed factory totals (when present) are preferred for headline KPIs:
    - circuit ``Total_KW_63``  (circuit 340 on site 120 ``Sub_main``) -> factory kW
    - circuit ``Total_Daily_MWh`` (circuit 341) -> factory daily energy
  Both have summed-from-sites fallbacks when the tags are missing.
* "Now" is derived from ``MAX(readings.ts)`` so dashboards work against the
  backup/sample telemetry window, not wall-clock ``now()``.

When the telemetry DB is unavailable or the real schema is not detected, every
function returns a safe empty/zero result (never raises). Endpoints are wired
in Phase B; this module exposes service functions only.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import bindparam, text
from sqlalchemy.orm import Session

from app.schemas.monitoring import (
    DashboardTrendPoint,
    DataFreshnessItem,
    FactoryOverviewSummary,
    PhaseCurrentItem,
    PhaseCurrentResult,
    PhaseVoltageItem,
    PhaseVoltageResult,
    PhaseImbalanceResult,
    SiteDashboardSummary,
    SiteEnergyShareItem,
    SitePowerItem,
    StabilityPoint,
)
from app.services.monitoring import _has_real_monitoring_schema, _monitoring_query_db

# --- tag names (lowercased for comparison) ---------------------------------
TAG_ACTIVE_POWER = "active_power_iii"
TAG_ACTIVE_ENERGY = "active_energy"
PHASE_CURRENT_TAGS = ("current_l1", "current_l2", "current_l3")
PHASE_VOLTAGE_TAGS = ("voltage_phase_l1", "voltage_phase_l2", "voltage_phase_l3")

# Pre-computed factory total circuits (see Database_structure / site map).
CIRCUIT_TOTAL_POWER_CODE = "Total_KW_63"
CIRCUIT_TOTAL_DAILY_ENERGY_CODE = "Total_Daily_MWh"
TEHRAN_TIMEZONE = timezone(timedelta(hours=3, minutes=30))

# Site-name classification: the "Sites" group excludes substations / JK /
# sub_main rows so we never double-count feeder + post level energy.
_SITE_EXCLUDE_CLAUSE = (
    "s.site_name NOT ILIKE '%post%' "
    "AND s.site_name NOT ILIKE '%jk%' "
    "AND s.site_name NOT ILIKE '%sub_main%' "
    "AND s.site_name NOT ILIKE '%sub main%'"
)

# Whitelisted resolution -> aggregate view (for power trends / avg power).
_POWER_TREND_VIEW = {
    "1m": "public.readings_1min_view",
    "1min": "public.readings_1min_view",
    "1h": "public.readings_1hour_view",
    "1hour": "public.readings_1hour_view",
    "1d": "public.readings_1day_view",
    "1day": "public.readings_1day_view",
}

# Whitelisted resolution -> bound interval text for raw time_bucket() energy.
_BUCKET_INTERVAL = {
    "1m": "1 minute",
    "1min": "1 minute",
    "15m": "15 minutes",
    "1h": "1 hour",
    "1hour": "1 hour",
    "1d": "1 day",
    "1day": "1 day",
}


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _max_ts(query_db: Session) -> datetime | None:
    return query_db.execute(text("select max(ts) from public.readings")).scalar()


def _resolve_window(
    query_db: Session,
    from_dt: datetime | None,
    to_dt: datetime | None,
    default_days: int = 7,
) -> tuple[datetime | None, datetime | None]:
    """Resolve an open-ended window using the latest reading as 'now'."""
    if from_dt is not None and to_dt is not None:
        return from_dt, to_dt
    latest = _max_ts(query_db)
    if latest is None:
        return from_dt, to_dt
    resolved_to = to_dt or latest
    resolved_from = from_dt or (resolved_to - timedelta(days=default_days))
    return resolved_from, resolved_to


def _power_trend_view(resolution: str) -> str:
    return _POWER_TREND_VIEW.get((resolution or "").lower(), "public.readings_1hour_view")


def _bucket_interval(resolution: str) -> str:
    return _BUCKET_INTERVAL.get((resolution or "").lower(), "1 hour")


def _imbalance_pct(values: list[float]) -> float | None:
    """NEMA-style imbalance: max deviation spread / mean, as a percentage."""
    if not values:
        return None
    avg = sum(values) / len(values)
    if avg <= 0:
        return None
    return 100.0 * (max(values) - min(values)) / (2 * avg)


# ---------------------------------------------------------------------------
# Factory overview
# ---------------------------------------------------------------------------


def get_factory_total_power_latest(db: Session) -> tuple[float, str | None, datetime | None]:
    """Latest total factory active power (kW).

    Prefers the pre-computed ``Total_KW_63`` circuit; falls back to the sum of
    the 10 JK feeders' latest ``Active_Power_III``; then to the sum of all
    production-site latest active power.
    """
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return 0.0, None, None

        # Primary: pre-computed Total_KW_63 circuit — raw readings first.
        row = query_db.execute(
            text(
                """
                select r.value as value, r.ts as ts
                from public.opc_tags t
                join public.circuits c on c.id = t.circuit_id
                join lateral (
                    select value, ts from public.readings
                    where opc_id = t.id order by ts desc limit 1
                ) r on true
                where c.circuit_code = :code
                order by r.ts desc
                limit 1
                """
            ),
            {"code": CIRCUIT_TOTAL_POWER_CODE},
        ).fetchone()
        if row is not None and row.value is not None:
            return float(row.value), "total_kw_63", row.ts

        # Primary fallback: hourly then daily aggregate (last_value / last_ts).
        for agg_table in ("readings_1hour", "readings_1day"):
            agg = query_db.execute(
                text(
                    f"""
                    select a.last_value as value, a.last_ts as ts
                    from public.opc_tags t
                    join public.circuits c on c.id = t.circuit_id
                    join public.{agg_table} a on a.opc_id = t.id
                    where c.circuit_code = :code
                      and a.last_value is not null
                    order by a.last_ts desc
                    limit 1
                    """
                ),
                {"code": CIRCUIT_TOTAL_POWER_CODE},
            ).fetchone()
            if agg is not None and agg.value is not None:
                return float(agg.value), f"total_kw_63/{agg_table}", agg.ts

        # Fallback 1: sum of JK feeders' latest Active_Power_III (dedup).
        jk = query_db.execute(
            text(
                """
                with jk as (
                    select distinct on (t.circuit_id, t.tag_name) r.value as value, r.ts as ts
                    from public.opc_tags t
                    join public.circuits c on c.id = t.circuit_id
                    join lateral (
                        select value, ts from public.readings
                        where opc_id = t.id order by ts desc limit 1
                    ) r on true
                    where c.circuit_name ilike '%jk%'
                      and lower(t.tag_name) = :power_tag
                    order by t.circuit_id, t.tag_name, r.ts desc
                )
                select coalesce(sum(value), 0) as total_kw, max(ts) as as_of from jk
                """
            ),
            {"power_tag": TAG_ACTIVE_POWER},
        ).fetchone()
        if jk is not None and jk.total_kw:
            return float(jk.total_kw), "jk_sum", jk.as_of

        # Fallback 2: sum of production-site latest active power.
        # Only use if at least one site has a non-zero reading (LEFT JOIN returns
        # zero-value rows for all sites when readings table is empty).
        items = get_latest_active_power_by_site(db)
        if items and any(i.value_kw > 0 for i in items):
            total = float(sum(i.value_kw for i in items))
            return total, "site_sum", _max_ts(query_db)

        return 0.0, None, _max_ts(query_db)


def get_latest_active_power_by_site(db: Session) -> list[SitePowerItem]:
    """Latest summed ``Active_Power_III`` (kW) per production site (dedup)."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return []
        rows = query_db.execute(
            text(
                f"""
                with latest as (
                    select distinct on (t.circuit_id, t.tag_name)
                           c.site_id, t.circuit_id, t.tag_name, r.value
                    from public.opc_tags t
                    join public.circuits c on c.id = t.circuit_id
                    join lateral (
                        select value, ts from public.readings
                        where opc_id = t.id order by ts desc limit 1
                    ) r on true
                    where t.is_active = true
                      and t.circuit_id is not null
                      and lower(t.tag_name) = :power_tag
                    order by t.circuit_id, t.tag_name, r.ts desc
                )
                select s.id as site_id, s.site_name,
                       coalesce(sum(latest.value), 0) as active_power_kw
                from public.sites s
                left join latest on latest.site_id = s.id
                where {_SITE_EXCLUDE_CLAUSE}
                group by s.id, s.site_name
                order by active_power_kw desc
                """
            ),
            {"power_tag": TAG_ACTIVE_POWER},
        ).fetchall()
        return [
            SitePowerItem(site_id=r.site_id, site_name=r.site_name, value_kw=float(r.active_power_kw or 0.0))
            for r in rows
        ]


def get_factory_today_energy(db: Session) -> tuple[float, str | None]:
    """Today's factory energy (kWh).

    Prefers the ``Total_Daily_MWh`` circuit (value assumed in MWh per the tag
    name -> converted to kWh); falls back to the summed per-site daily delta.
    """
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return 0.0, None

        row = query_db.execute(
            text(
                """
                select r.value as value
                from public.opc_tags t
                join public.circuits c on c.id = t.circuit_id
                join lateral (
                    select value, ts from public.readings
                    where opc_id = t.id order by ts desc limit 1
                ) r on true
                where c.circuit_code = :code
                order by r.ts desc
                limit 1
                """
            ),
            {"code": CIRCUIT_TOTAL_DAILY_ENERGY_CODE},
        ).fetchone()
        if row is not None and row.value is not None:
            # Tag name says MWh; convert to kWh. See report OQ on energy units.
            return float(row.value) * 1000.0, "total_daily_mwh"

        # Fallback: sum today's per-site cumulative delta.
        delta = query_db.execute(
            text(
                f"""
                with bounds as (
                    select date_trunc('day', max(ts)) as day_start, max(ts) as now_ts
                    from public.readings
                ),
                per_opc as (
                    select t.circuit_id, t.tag_name,
                           max(r.value) - min(r.value) as energy_kwh
                    from public.opc_tags t
                    join public.circuits c on c.id = t.circuit_id
                    join public.sites s on s.id = c.site_id
                    join public.readings r on r.opc_id = t.id
                    cross join bounds b
                    where lower(t.tag_name) = :energy_tag
                      and r.ts between b.day_start and b.now_ts
                      and {_SITE_EXCLUDE_CLAUSE}
                    group by t.id, t.circuit_id, t.tag_name
                ),
                dedup as (
                    select distinct on (circuit_id, tag_name) energy_kwh
                    from per_opc order by circuit_id, tag_name, energy_kwh desc
                )
                select coalesce(sum(energy_kwh), 0) as total from dedup
                """
            ),
            {"energy_tag": TAG_ACTIVE_ENERGY},
        ).scalar()
        return float(delta or 0.0), "site_sum"


def get_factory_period_energy(
    db: Session, from_dt: datetime | None = None, to_dt: datetime | None = None
) -> float:
    """Total factory energy (kWh) over the window, summed-from-sites (dedup)."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return 0.0
        start, end = _resolve_window(query_db, from_dt, to_dt)
        value = query_db.execute(
            text(
                f"""
                with per_opc as (
                    select t.circuit_id, t.tag_name,
                           max(r.value) - min(r.value) as energy_kwh
                    from public.opc_tags t
                    join public.circuits c on c.id = t.circuit_id
                    join public.sites s on s.id = c.site_id
                    join public.readings r on r.opc_id = t.id
                    where lower(t.tag_name) = :energy_tag
                      and (:start is null or r.ts >= :start)
                      and (:end is null or r.ts <= :end)
                      and {_SITE_EXCLUDE_CLAUSE}
                    group by t.id, t.circuit_id, t.tag_name
                ),
                dedup as (
                    select distinct on (circuit_id, tag_name) energy_kwh
                    from per_opc order by circuit_id, tag_name, energy_kwh desc
                )
                select coalesce(sum(energy_kwh), 0) as total from dedup
                """
            ),
            {"energy_tag": TAG_ACTIVE_ENERGY, "start": start, "end": end},
        ).scalar()
        return float(value or 0.0)


def get_factory_month_to_date_energy(db: Session) -> float:
    """Factory energy for the Tehran calendar month containing latest telemetry.

    The selected dashboard range must never affect this KPI. Using the latest
    telemetry timestamp as the anchor also keeps restored/sample databases
    internally consistent when their data is not at wall-clock ``now``.
    """
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return 0.0
        latest = _max_ts(query_db)
    if latest is None:
        return 0.0
    latest_tehran = latest.replace(tzinfo=TEHRAN_TIMEZONE) if latest.tzinfo is None else latest.astimezone(TEHRAN_TIMEZONE)
    month_start = latest_tehran.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return get_factory_period_energy(db, month_start, latest_tehran)


def get_factory_peak_demand_with_time(
    db: Session, from_dt: datetime | None = None, to_dt: datetime | None = None
) -> tuple[float, datetime | None]:
    """Peak factory demand (kW) over the window at one-minute resolution.

    The ``Total_KW_63`` meter is the authoritative factory demand source.
    Reading its one-minute maxima lets a fresh peak appear as soon as that
    minute is aggregated, instead of waiting for the hourly roll-up and
    avoids summing overlapping site and feeder measurements.
    """
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return 0.0, None
        start, end = _resolve_window(query_db, from_dt, to_dt)
        row = query_db.execute(
            text(
                """
                select a.max_value as peak_kw, a.bucket as peak_at
                from public.readings_1min_view a
                join public.opc_tags t on t.id = a.opc_id
                join public.circuits c on c.id = t.circuit_id
                where c.circuit_code = :factory_total_code
                  and (:start is null or a.bucket >= :start)
                  and (:end is null or a.bucket <= :end)
                order by a.max_value desc, a.bucket asc
                limit 1
                """
            ),
            {"factory_total_code": CIRCUIT_TOTAL_POWER_CODE, "start": start, "end": end},
        ).fetchone()
        if row is not None and row.peak_kw is not None:
            return float(row.peak_kw), row.peak_at

        # Fresh installs may not have the 1-minute continuous aggregate yet.
        # Preserve a useful result until it has caught up.
        fallback = query_db.execute(
            text(
                """
                select r.value as peak_kw, r.ts as peak_at
                from public.readings r
                join public.opc_tags t on t.id = r.opc_id
                join public.circuits c on c.id = t.circuit_id
                where c.circuit_code = :factory_total_code
                  and (:start is null or r.ts >= :start)
                  and (:end is null or r.ts <= :end)
                order by r.value desc, r.ts asc
                limit 1
                """
            ),
            {"factory_total_code": CIRCUIT_TOTAL_POWER_CODE, "start": start, "end": end},
        ).fetchone()
        if fallback is None or fallback.peak_kw is None:
            return 0.0, None
        return float(fallback.peak_kw), fallback.peak_at


def get_factory_peak_demand(
    db: Session, from_dt: datetime | None = None, to_dt: datetime | None = None
) -> float:
    """Backward-compatible value-only peak-demand helper."""
    peak_kw, _ = get_factory_peak_demand_with_time(db, from_dt, to_dt)
    return peak_kw


def get_factory_overview_summary(
    db: Session, from_dt: datetime | None = None, to_dt: datetime | None = None
) -> FactoryOverviewSummary:
    """Headline factory KPIs for the overview top row (safe when unavailable)."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return FactoryOverviewSummary(data_available=False)
        as_of = _max_ts(query_db)

    power_kw, power_source, power_ts = get_factory_total_power_latest(db)
    daily_kwh, daily_source = get_factory_today_energy(db)
    month_to_date_kwh = get_factory_month_to_date_energy(db)
    peak_kw, peak_at = get_factory_peak_demand_with_time(db, from_dt, to_dt)

    return FactoryOverviewSummary(
        data_available=True,
        factory_active_power_kw=power_kw,
        factory_power_source=power_source,
        total_energy_kwh=month_to_date_kwh,
        month_to_date_energy_kwh=month_to_date_kwh,
        daily_energy_kwh=daily_kwh,
        daily_energy_source=daily_source,
        peak_demand_kw=peak_kw,
        peak_demand_at=peak_at,
        as_of=power_ts or as_of,
    )


def get_factory_power_trend(
    db: Session,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
    resolution: str = "1h",
) -> list[DashboardTrendPoint]:
    """Factory active power per bucket (kW).

    ``Total_KW_63`` is the plant's authoritative import meter.  Summing every
    ``Active_Power_III`` tag at factory scope double-counts nested feeds
    (site, JK, and substation measurements), so use that total-meter history
    whenever it is present.  The historical aggregate sum remains a safe
    fallback for installations that have not configured the total meter.
    """
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return []
        start, end = _resolve_window(query_db, from_dt, to_dt)
        view = _power_trend_view(resolution)
        rows = query_db.execute(
            text(
                f"""
                select a.bucket, avg(a.avg_value) as value_kw
                from {view} a
                join public.opc_tags t on t.id = a.opc_id
                join public.circuits c on c.id = t.circuit_id
                where c.circuit_code = :code
                  and (:start is null or a.bucket >= :start)
                  and (:end is null or a.bucket <= :end)
                group by a.bucket
                order by a.bucket
                """
            ),
            {"code": CIRCUIT_TOTAL_POWER_CODE, "start": start, "end": end},
        ).fetchall()
        if rows:
            return [
                DashboardTrendPoint(bucket=r.bucket, value=float(r.value_kw or 0.0))
                for r in rows
            ]

    return _power_trend(db, None, from_dt, to_dt, resolution)


def get_factory_energy_trend(
    db: Session,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
    resolution: str = "1h",
) -> list[DashboardTrendPoint]:
    """Factory interval energy matching the Factory Energy Grafana panel.

    Grafana derives this series from the hourly aggregate's extrema, then
    sums each OPC's ``MAX-MIN`` delta.  Doing the calculation from raw
    readings changes both bucket boundaries and values when data arrives late,
    so the overview uses the same aggregate-query semantics here.
    """
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return []
        start, end = _resolve_window(query_db, from_dt, to_dt)
        interval = _bucket_interval(resolution)
        rows = query_db.execute(
            text(
                """
                with per_opc_bucket as (
                    select time_bucket(cast(:interval as interval), a.bucket) as bucket,
                           t.id as opc_id,
                           max(a.max_value) - min(a.min_value) as energy_kwh
                    from public.readings_1hour_view a
                    join public.opc_tags t on t.id = a.opc_id
                    where lower(t.tag_name) = :energy_tag
                      and (:start is null or a.bucket >= :start)
                      and (:end is null or a.bucket <= :end)
                    group by 1, t.id
                )
                select bucket, sum(energy_kwh) as energy_kwh
                from per_opc_bucket
                group by bucket
                order by bucket
                """
            ),
            {"interval": interval, "energy_tag": TAG_ACTIVE_ENERGY, "start": start, "end": end},
        ).fetchall()
        return [
            DashboardTrendPoint(bucket=r.bucket, value=float(r.energy_kwh or 0.0))
            for r in rows
        ]


def get_site_energy_shares(
    db: Session,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
    site_ids: set[int] | None = None,
) -> list[SiteEnergyShareItem]:
    """Each production site's share (%) of period energy (dedup, ranked)."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return []
        start, end = _resolve_window(query_db, from_dt, to_dt)
        site_clause = "and s.id in :site_ids" if site_ids is not None else ""
        statement = text(
                f"""
                with per_opc as (
                    select c.site_id, t.circuit_id, t.tag_name,
                           max(r.value) - min(r.value) as energy_kwh
                    from public.opc_tags t
                    join public.circuits c on c.id = t.circuit_id
                    join public.readings r on r.opc_id = t.id
                    where lower(t.tag_name) = :energy_tag
                      and (:start is null or r.ts >= :start)
                      and (:end is null or r.ts <= :end)
                    group by c.site_id, t.circuit_id, t.tag_name, t.id
                ),
                per_circuit_tag as (
                    select distinct on (circuit_id, tag_name) site_id, energy_kwh
                    from per_opc
                    order by circuit_id, tag_name, energy_kwh desc
                ),
                site_energy as (
                    select s.id as site_id, s.site_name,
                           coalesce(sum(p.energy_kwh), 0) as energy_kwh
                    from public.sites s
                    left join per_circuit_tag p on p.site_id = s.id
                    where {_SITE_EXCLUDE_CLAUSE}
                      {site_clause}
                    group by s.id, s.site_name
                )
                select site_id, site_name, energy_kwh,
                       round((100 * energy_kwh / nullif(sum(energy_kwh) over (), 0))::numeric, 1) as pct
                from site_energy
                order by energy_kwh desc
                """
            )
        if site_ids is not None:
            statement = statement.bindparams(bindparam("site_ids", expanding=True))
        rows = query_db.execute(
            statement,
            {
                "energy_tag": TAG_ACTIVE_ENERGY,
                "start": start,
                "end": end,
                "site_ids": sorted(site_ids or set()),
            },
        ).fetchall()
        return [
            SiteEnergyShareItem(
                site_id=r.site_id,
                site_name=r.site_name,
                energy_kwh=float(r.energy_kwh or 0.0),
                pct=float(r.pct or 0.0),
            )
            for r in rows
        ]


def get_top_consuming_sites(
    db: Session,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
    limit: int = 10,
    site_ids: set[int] | None = None,
) -> list[SiteEnergyShareItem]:
    """Top-N consuming production sites by period energy."""
    shares = get_site_energy_shares(db, from_dt, to_dt, site_ids=site_ids)
    capped = max(1, min(int(limit), 100))
    return shares[:capped]


def get_site_power_comparison(
    db: Session,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
    limit: int = 15,
    site_ids: set[int] | None = None,
) -> list[SitePowerItem]:
    """Per-site average active power (kW) over the window, ranked (dedup)."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return []
        start, end = _resolve_window(query_db, from_dt, to_dt)
        capped = max(1, min(int(limit), 200))
        site_clause = "and s.id in :site_ids" if site_ids is not None else ""
        statement = text(
                f"""
                with per_opc as (
                    select c.site_id, t.circuit_id, t.tag_name, avg(a.avg_value) as avg_kw
                    from public.readings_1hour_view a
                    join public.opc_tags t on t.id = a.opc_id
                    join public.circuits c on c.id = t.circuit_id
                    where lower(t.tag_name) = :power_tag
                      and (:start is null or a.bucket >= :start)
                      and (:end is null or a.bucket <= :end)
                    group by c.site_id, t.circuit_id, t.tag_name
                )
                select s.id as site_id, s.site_name,
                       coalesce(sum(p.avg_kw), 0) as avg_power_kw
                from public.sites s
                left join per_opc p on p.site_id = s.id
                where {_SITE_EXCLUDE_CLAUSE}
                  {site_clause}
                group by s.id, s.site_name
                order by avg_power_kw desc
                limit :limit
                """
            )
        if site_ids is not None:
            statement = statement.bindparams(bindparam("site_ids", expanding=True))
        rows = query_db.execute(
            statement,
            {
                "power_tag": TAG_ACTIVE_POWER,
                "start": start,
                "end": end,
                "limit": capped,
                "site_ids": sorted(site_ids or set()),
            },
        ).fetchall()
        return [
            SitePowerItem(site_id=r.site_id, site_name=r.site_name, value_kw=float(r.avg_power_kw or 0.0))
            for r in rows
        ]


def get_data_freshness_by_site(
    db: Session, site_ids: set[int] | None = None
) -> list[DataFreshnessItem]:
    """Last reading age per site from the compact hourly aggregate.

    ``readings_1hour`` keeps the original reading timestamp in ``last_ts`` and
    is dramatically smaller than the raw telemetry table.  Freshness is a
    dashboard guardrail, so scanning millions of raw readings on every refresh
    is unnecessary and makes the whole management view wait.
    """
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return []
        site_clause = "where s.id in :site_ids" if site_ids is not None else ""
        statement = text(
                f"""
                with now_ref as (
                    select max(last_ts) as now_ts from public.readings_1hour
                ),
                last_seen as (
                    select c.site_id, max(r.last_ts) as last_ts
                    from public.readings_1hour r
                    join public.opc_tags t on t.id = r.opc_id
                    join public.circuits c on c.id = t.circuit_id
                    cross join now_ref n
                    where r.last_ts > n.now_ts - interval '2 days'
                    group by c.site_id
                )
                select s.id as site_id, s.site_name, ls.last_ts,
                       extract(epoch from ((select now_ts from now_ref) - ls.last_ts)) as age_seconds
                from public.sites s
                left join last_seen ls on ls.site_id = s.id
                {site_clause}
                order by age_seconds desc nulls first
                """
            )
        if site_ids is not None:
            statement = statement.bindparams(bindparam("site_ids", expanding=True))
        rows = query_db.execute(
            statement, {"site_ids": sorted(site_ids or set())}
        ).fetchall()
        items: list[DataFreshnessItem] = []
        for r in rows:
            age = float(r.age_seconds) if r.age_seconds is not None else None
            items.append(
                DataFreshnessItem(
                    site_id=r.site_id,
                    site_name=r.site_name,
                    last_ts=r.last_ts,
                    age_seconds=age,
                    # Stale if no recent reading or older than 5 minutes.
                    stale=(age is None or age > 300),
                )
            )
        return items


# ---------------------------------------------------------------------------
# Production site
# ---------------------------------------------------------------------------


def get_site_latest_active_power(db: Session, site_id: int) -> float:
    """Latest summed ``Active_Power_III`` (kW) for one site (dedup)."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return 0.0
        value = query_db.execute(
            text(
                """
                with latest as (
                    select distinct on (t.circuit_id, t.tag_name) r.value
                    from public.opc_tags t
                    join public.circuits c on c.id = t.circuit_id
                    join lateral (
                        select value, ts from public.readings
                        where opc_id = t.id order by ts desc limit 1
                    ) r on true
                    where t.is_active = true
                      and c.site_id = :site_id
                      and lower(t.tag_name) = :power_tag
                    order by t.circuit_id, t.tag_name, r.ts desc
                )
                select coalesce(sum(value), 0) as active_power_kw from latest
                """
            ),
            {"site_id": site_id, "power_tag": TAG_ACTIVE_POWER},
        ).scalar()
        return float(value or 0.0)


def get_site_today_energy(db: Session, site_id: int) -> float:
    """Today's energy (kWh), anchored to the latest telemetry timestamp."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return 0.0
        latest = _max_ts(query_db)
    if latest is None:
        return 0.0
    latest_tehran = latest.replace(tzinfo=TEHRAN_TIMEZONE) if latest.tzinfo is None else latest.astimezone(TEHRAN_TIMEZONE)
    day_start = latest_tehran.replace(hour=0, minute=0, second=0, microsecond=0)
    return get_site_period_energy(db, site_id, day_start, latest_tehran)


def get_site_period_energy(
    db: Session, site_id: int, from_dt: datetime | None = None, to_dt: datetime | None = None
) -> float:
    """Energy (kWh) for one site over the window via cumulative delta (dedup)."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return 0.0
        start, end = _resolve_window(query_db, from_dt, to_dt)
        value = query_db.execute(
            text(
                """
                with per_opc as (
                    select t.circuit_id, t.tag_name,
                           max(r.value) - min(r.value) as energy_kwh
                    from public.opc_tags t
                    join public.circuits c on c.id = t.circuit_id
                    join public.readings r on r.opc_id = t.id
                    where lower(t.tag_name) = :energy_tag
                      and c.site_id = :site_id
                      and (:start is null or r.ts >= :start)
                      and (:end is null or r.ts <= :end)
                    group by t.id, t.circuit_id, t.tag_name
                ),
                dedup as (
                    select distinct on (circuit_id, tag_name) energy_kwh
                    from per_opc order by circuit_id, tag_name, energy_kwh desc
                )
                select coalesce(sum(energy_kwh), 0) as total from dedup
                """
            ),
            {"site_id": site_id, "energy_tag": TAG_ACTIVE_ENERGY, "start": start, "end": end},
        ).scalar()
        return float(value or 0.0)


def get_site_peak_demand_with_time(
    db: Session, site_id: int, from_dt: datetime | None = None, to_dt: datetime | None = None
) -> tuple[float, datetime | None]:
    """Peak site demand and occurrence time over the selected window.

    Completed minutes come from the one-minute aggregate. Raw samples newer
    than its latest bucket are grouped per meter and minute so a manual or
    automatic refresh can include the current minute immediately.
    """
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return 0.0, None
        start, end = _resolve_window(query_db, from_dt, to_dt)
        aggregate_row = query_db.execute(
            text(
                """
                with aggregate_buckets as (
                    select a.bucket,
                           sum(a.sum_value / nullif(a.sample_count, 0)) as demand_kw
                    from public.readings_1min a
                    join public.opc_tags t on t.id = a.opc_id
                    join public.circuits c on c.id = t.circuit_id
                    where lower(t.tag_name) = :power_tag
                      and c.site_id = :site_id
                      and (:start is null or a.bucket >= :start)
                      and (:end is null or a.bucket <= :end)
                    group by a.bucket
                )
                select demand_kw as peak_kw,
                       bucket as peak_at,
                       max(bucket) over () as latest_bucket
                from aggregate_buckets
                order by demand_kw desc, bucket asc
                limit 1
                """
            ),
            {"site_id": site_id, "power_tag": TAG_ACTIVE_POWER, "start": start, "end": end},
        ).fetchone()

        aggregate_peak = (
            (float(aggregate_row.peak_kw), aggregate_row.peak_at)
            if aggregate_row is not None and aggregate_row.peak_kw is not None
            else (0.0, None)
        )
        latest_bucket = aggregate_row.latest_bucket if aggregate_row is not None else None
        raw_start = start
        if latest_bucket is not None:
            after_aggregate = latest_bucket + timedelta(minutes=1)
            raw_start = max(start, after_aggregate) if start is not None else after_aggregate
        if end is not None and raw_start is not None and raw_start > end:
            return aggregate_peak

        raw_row = query_db.execute(
            text(
                """
                with raw_per_meter as (
                    select date_trunc('minute', r.ts) as bucket,
                           r.opc_id,
                           avg(r.value) as meter_kw
                    from public.readings r
                    join public.opc_tags t on t.id = r.opc_id
                    join public.circuits c on c.id = t.circuit_id
                    where lower(t.tag_name) = :power_tag
                      and c.site_id = :site_id
                      and (:start is null or r.ts >= :start)
                      and (:end is null or r.ts <= :end)
                    group by date_trunc('minute', r.ts), r.opc_id
                ), raw_buckets as (
                    select bucket, sum(meter_kw) as demand_kw
                    from raw_per_meter
                    group by bucket
                )
                select demand_kw as peak_kw, bucket as peak_at
                from raw_buckets
                order by demand_kw desc, bucket asc
                limit 1
                """
            ),
            {"site_id": site_id, "power_tag": TAG_ACTIVE_POWER, "start": raw_start, "end": end},
        ).fetchone()
        raw_peak = (
            (float(raw_row.peak_kw), raw_row.peak_at)
            if raw_row is not None and raw_row.peak_kw is not None
            else (0.0, None)
        )
        return raw_peak if raw_peak[0] > aggregate_peak[0] else aggregate_peak


def get_site_peak_demand(
    db: Session, site_id: int, from_dt: datetime | None = None, to_dt: datetime | None = None
) -> float:
    """Backward-compatible value-only site peak-demand helper."""
    peak_kw, _ = get_site_peak_demand_with_time(db, site_id, from_dt, to_dt)
    return peak_kw


def get_site_dashboard_summary(
    db: Session,
    site_id: int,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
    *,
    include_period_energy: bool = True,
) -> SiteDashboardSummary:
    """Headline KPIs for one production-site dashboard (safe when unavailable)."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return SiteDashboardSummary(data_available=False, site_id=site_id)
        as_of = _max_ts(query_db)

    peak_kw, peak_at = get_site_peak_demand_with_time(db, site_id, from_dt, to_dt)
    return SiteDashboardSummary(
        data_available=True,
        site_id=site_id,
        active_power_kw=get_site_latest_active_power(db, site_id),
        daily_energy_kwh=get_site_today_energy(db, site_id),
        period_energy_kwh=(
            get_site_period_energy(db, site_id, from_dt, to_dt)
            if include_period_energy
            else 0.0
        ),
        peak_demand_kw=peak_kw,
        peak_demand_at=peak_at,
        as_of=as_of,
    )


def get_site_power_trend(
    db: Session,
    site_id: int,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
    resolution: str = "1h",
) -> list[DashboardTrendPoint]:
    """Site active power per bucket (kW) from an aggregate view."""
    return _power_trend(db, site_id, from_dt, to_dt, resolution)


def get_site_energy_trend(
    db: Session,
    site_id: int,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
    resolution: str = "1h",
) -> list[DashboardTrendPoint]:
    """Site energy per bucket (kWh), reset-robust ``MAX-MIN`` per opc."""
    return _energy_trend(db, site_id, from_dt, to_dt, resolution)


def get_site_phase_current_latest(db: Session, site_id: int) -> PhaseCurrentResult:
    """Latest L1/L2/L3 current (A) for a site, if phase-current tags exist."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return PhaseCurrentResult(available=False)
        rows = query_db.execute(
            text(
                """
                select distinct on (lower(t.tag_name))
                       lower(t.tag_name) as phase, r.value as value, r.ts as ts
                from public.opc_tags t
                join public.circuits c on c.id = t.circuit_id
                join lateral (
                    select value, ts from public.readings
                    where opc_id = t.id order by ts desc limit 1
                ) r on true
                where c.site_id = :site_id
                  and lower(t.tag_name) in :phase_tags
                order by lower(t.tag_name), r.ts desc
                """
            ).bindparams(bindparam("phase_tags", expanding=True)),
            {"site_id": site_id, "phase_tags": list(PHASE_CURRENT_TAGS)},
        ).fetchall()
        items = [
            PhaseCurrentItem(
                phase=r.phase.replace("current_", ""),
                value_a=float(r.value),
                timestamp=r.ts,
            )
            for r in rows
            if r.value is not None
        ]
        if not items:
            return PhaseCurrentResult(available=False)
        imbalance = _imbalance_pct([i.value_a for i in items])
        return PhaseCurrentResult(available=True, items=items, imbalance_pct=imbalance)


def get_site_current_imbalance(db: Session, site_id: int) -> PhaseImbalanceResult:
    """Current imbalance (%) from latest phase currents, if tags exist."""
    result = get_site_phase_current_latest(db, site_id)
    if not result.available or not result.items:
        return PhaseImbalanceResult(available=False)
    values = [i.value_a for i in result.items]
    return PhaseImbalanceResult(
        available=True,
        minimum=min(values),
        maximum=max(values),
        average=sum(values) / len(values),
        imbalance_pct=_imbalance_pct(values),
    )


def get_site_phase_voltage_latest(db: Session, site_id: int) -> PhaseVoltageResult:
    """Latest L1/L2/L3 phase voltage (V) for one site."""
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return PhaseVoltageResult(available=False)
        rows = query_db.execute(
            text(
                """
                select distinct on (lower(t.tag_name))
                       lower(t.tag_name) as phase, r.value as value, r.ts as ts
                from public.opc_tags t
                join public.circuits c on c.id = t.circuit_id
                join lateral (
                    select value, ts from public.readings
                    where opc_id = t.id order by ts desc limit 1
                ) r on true
                where c.site_id = :site_id
                  and lower(t.tag_name) in :phase_tags
                order by lower(t.tag_name), r.ts desc
                """
            ).bindparams(bindparam("phase_tags", expanding=True)),
            {"site_id": site_id, "phase_tags": list(PHASE_VOLTAGE_TAGS)},
        ).fetchall()
        items = [
            PhaseVoltageItem(
                phase=r.phase.replace("voltage_phase_", ""),
                value_v=float(r.value),
                timestamp=r.ts,
            )
            for r in rows
            if r.value is not None
        ]
        if not items:
            return PhaseVoltageResult(available=False)
        imbalance = _imbalance_pct([item.value_v for item in items])
        return PhaseVoltageResult(available=True, items=items, imbalance_pct=imbalance)


def get_site_voltage_imbalance(db: Session, site_id: int) -> PhaseImbalanceResult:
    """Voltage imbalance (%) from latest phase voltages, if tags exist."""
    result = get_site_phase_voltage_latest(db, site_id)
    if not result.available or not result.items:
        return PhaseImbalanceResult(available=False)
    values = [item.value_v for item in result.items]
    return PhaseImbalanceResult(
        available=True,
        minimum=min(values),
        maximum=max(values),
        average=sum(values) / len(values),
        imbalance_pct=result.imbalance_pct,
    )


def get_site_load_factor(
    db: Session,
    site_id: int | None = None,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
    resolution: str = "1h",
) -> list[StabilityPoint]:
    """Per-bucket load factor (avg/peak) and min-to-max ("MtM") replacement.

    Works for a single site (``site_id``) or the whole factory (``site_id`` is
    ``None``).  Factory stability is calculated from ``Total_KW_63``—the
    authoritative factory meter—rather than mixing nested site, feeder, and
    substation tags. Uses the hourly aggregate to avoid sample-rate weighting
    differences from raw readings.
    """
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return []
        start, end = _resolve_window(query_db, from_dt, to_dt, default_days=2)
        interval = _bucket_interval(resolution)
        rows = query_db.execute(
            text(
                """
                select
                    time_bucket(cast(:interval as interval), a.bucket) as bucket,
                    greatest(0, avg(a.avg_value)) as avg_power_kw,
                    min(a.min_value) as min_power_kw,
                    max(a.max_value) as max_power_kw
                from public.readings_1hour_view a
                join public.opc_tags t on t.id = a.opc_id
                join public.circuits c on c.id = t.circuit_id
                where (:start is null or a.bucket >= :start)
                  and (:end is null or a.bucket <= :end)
                  and (
                    (:site_id is null and c.circuit_code = :factory_total_code)
                    or (
                      :site_id is not null
                      and c.site_id = :site_id
                      and lower(t.tag_name) = :power_tag
                    )
                  )
                group by 1
                order by 1
                """
            ),
            {
                "interval": interval,
                "power_tag": TAG_ACTIVE_POWER,
                "start": start,
                "end": end,
                "site_id": site_id,
                "factory_total_code": CIRCUIT_TOTAL_POWER_CODE,
            },
        ).fetchall()
        points: list[StabilityPoint] = []
        for r in rows:
            avg_v = float(r.avg_power_kw or 0.0)
            min_v = float(r.min_power_kw or 0.0)
            max_v = float(r.max_power_kw or 0.0)
            load_factor = (avg_v / max_v) if max_v > 0 else None
            min_to_max = (min_v / max_v) if max_v > 0 else None
            points.append(
                StabilityPoint(
                    bucket=r.bucket,
                    avg_power_kw=avg_v,
                    min_power_kw=min_v,
                    max_power_kw=max_v,
                    load_factor=load_factor,
                    min_to_max=min_to_max,
                )
            )
        return points


# ---------------------------------------------------------------------------
# Shared trend implementations (factory when site_id is None, else one site)
# ---------------------------------------------------------------------------


def _power_trend(
    db: Session,
    site_id: int | None,
    from_dt: datetime | None,
    to_dt: datetime | None,
    resolution: str,
) -> list[DashboardTrendPoint]:
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return []
        start, end = _resolve_window(query_db, from_dt, to_dt)
        view = _power_trend_view(resolution)
        rows = query_db.execute(
            text(
                f"""
                with per_opc as (
                    select a.bucket, t.circuit_id, t.tag_name, avg(a.avg_value) as value
                    from {view} a
                    join public.opc_tags t on t.id = a.opc_id
                    join public.circuits c on c.id = t.circuit_id
                    where lower(t.tag_name) = :power_tag
                      and (:start is null or a.bucket >= :start)
                      and (:end is null or a.bucket <= :end)
                      and (:site_id is null or c.site_id = :site_id)
                    group by a.bucket, t.circuit_id, t.tag_name
                )
                select bucket, sum(value) as value_kw
                from per_opc
                group by bucket
                order by bucket
                """
            ),
            {"power_tag": TAG_ACTIVE_POWER, "start": start, "end": end, "site_id": site_id},
        ).fetchall()
        return [
            DashboardTrendPoint(bucket=r.bucket, value=float(r.value_kw or 0.0))
            for r in rows
        ]


def _energy_trend(
    db: Session,
    site_id: int | None,
    from_dt: datetime | None,
    to_dt: datetime | None,
    resolution: str,
) -> list[DashboardTrendPoint]:
    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return []
        start, end = _resolve_window(query_db, from_dt, to_dt)
        interval = _bucket_interval(resolution)
        rows = query_db.execute(
            text(
                """
                with per_opc_bucket as (
                    select time_bucket(cast(:interval as interval), r.ts) as bucket,
                           t.id as opc_id,
                           max(r.value) - min(r.value) as energy_kwh
                    from public.readings r
                    join public.opc_tags t on t.id = r.opc_id
                    join public.circuits c on c.id = t.circuit_id
                    where lower(t.tag_name) = :energy_tag
                      and (:start is null or r.ts >= :start)
                      and (:end is null or r.ts <= :end)
                      and (:site_id is null or c.site_id = :site_id)
                    group by 1, t.id
                )
                select bucket, sum(energy_kwh) as energy_kwh
                from per_opc_bucket
                group by bucket
                order by bucket
                """
            ),
            {
                "interval": interval,
                "energy_tag": TAG_ACTIVE_ENERGY,
                "start": start,
                "end": end,
                "site_id": site_id,
            },
        ).fetchall()
        return [
            DashboardTrendPoint(bucket=r.bucket, value=float(r.energy_kwh or 0.0))
            for r in rows
        ]
