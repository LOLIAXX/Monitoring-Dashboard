"""Phase A — monitoring dashboard service tests.

These verify that the dashboard query/service functions:
* never crash when the telemetry DB is unavailable / not the real schema,
* return safe empty / zero / data_available=False responses with no data,
* contain no write SQL (no INSERT/UPDATE/DELETE/DDL), and
* expose correct pure-helper behavior (unit mapping, imbalance math).

They run against the shared in-memory SQLite test DB (conftest), which is not
the real PostgreSQL/TimescaleDB telemetry schema, so every function exercises
its safe fallback path.
"""
import inspect
import re
from contextlib import contextmanager
from datetime import datetime, timezone

import pytest

from app.schemas.monitoring import (
    FactoryOverviewSummary,
    PhaseCurrentResult,
    PhaseVoltageResult,
    PhaseImbalanceResult,
    SiteDashboardSummary,
)
from app.services import monitoring_dashboard as md
from conftest import _Session


@pytest.fixture()
def db():
    session = _Session()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def unavailable(db, monkeypatch):
    """Force the telemetry-unavailable fallback path deterministically.

    A real ``MONITORING_DATABASE_URL`` may be configured in some environments;
    patching ``_has_real_monitoring_schema`` to ``False`` lets us assert the
    safe fallback contract regardless of DB connectivity.
    """
    monkeypatch.setattr(md, "_has_real_monitoring_schema", lambda _q: False)
    return db


def _real_monitoring_available() -> bool:
    """True only when a real telemetry schema is reachable (smoke-test gate)."""
    try:
        from app.db.monitoring_database import monitoring_db_session
        from app.services.monitoring import _has_real_monitoring_schema

        with monitoring_db_session() as mdb:
            return mdb is not None and _has_real_monitoring_schema(mdb)
    except Exception:
        return False


# --- safety: no write SQL anywhere in the dashboard service ----------------

_FORBIDDEN_SQL = [
    r"insert\s+into",
    r"update\s+[\w.\"]+\s+set",
    r"delete\s+from",
    r"drop\s+(table|view|database|schema|index|materialized)",
    r"alter\s+(table|view|materialized)",
    r"truncate\s+",
    r"create\s+(table|view|index|database|schema|materialized)",
]


def test_dashboard_service_has_no_write_sql():
    source = inspect.getsource(md).lower()
    for pattern in _FORBIDDEN_SQL:
        assert re.search(pattern, source) is None, f"forbidden SQL pattern found: {pattern}"


# --- pure helpers ----------------------------------------------------------


def test_bucket_interval_mapping():
    assert md._bucket_interval("1h") == "1 hour"
    assert md._bucket_interval("15m") == "15 minutes"
    assert md._bucket_interval("1d") == "1 day"
    assert md._bucket_interval("unknown") == "1 hour"  # safe default


def test_power_trend_view_mapping():
    assert md._power_trend_view("1m") == "public.readings_1min_view"
    assert md._power_trend_view("1h") == "public.readings_1hour_view"
    assert md._power_trend_view("1d") == "public.readings_1day_view"
    assert md._power_trend_view("bogus") == "public.readings_1hour_view"  # safe default


def test_imbalance_pct_math():
    assert md._imbalance_pct([]) is None
    assert md._imbalance_pct([0.0, 0.0, 0.0]) is None  # avg <= 0 -> undefined
    assert md._imbalance_pct([100.0, 100.0, 100.0]) == 0.0
    # spread 20 around mean 100 -> 100*(20)/(2*100) = 10%
    assert md._imbalance_pct([90.0, 100.0, 110.0]) == pytest.approx(10.0)


# --- factory functions: safe fallback when telemetry unavailable -----------


def test_factory_overview_summary_safe_when_unavailable(unavailable):
    summary = md.get_factory_overview_summary(unavailable)
    assert isinstance(summary, FactoryOverviewSummary)
    assert summary.data_available is False
    assert summary.factory_active_power_kw == 0.0
    assert summary.total_energy_kwh == 0.0
    assert summary.month_to_date_energy_kwh == 0.0
    assert summary.peak_demand_kw == 0.0
    assert summary.peak_demand_at is None
    assert summary.as_of is None


def test_factory_overview_month_energy_is_independent_of_selected_range(monkeypatch, db):
    latest = datetime(2026, 7, 15, 6, 30, tzinfo=timezone.utc)

    @contextmanager
    def available_query_db(_db):
        yield object()

    monkeypatch.setattr(md, "_monitoring_query_db", available_query_db)
    monkeypatch.setattr(md, "_has_real_monitoring_schema", lambda _db: True)
    monkeypatch.setattr(md, "_max_ts", lambda _db: latest)
    monkeypatch.setattr(md, "get_factory_total_power_latest", lambda _db: (1200.0, "total_kw_63", latest))
    monkeypatch.setattr(md, "get_factory_today_energy", lambda _db: (500.0, "total_daily_mwh"))
    monkeypatch.setattr(md, "get_factory_month_to_date_energy", lambda _db: 12_345.0)
    monkeypatch.setattr(md, "get_factory_peak_demand_with_time", lambda _db, _start, _end: (1500.0, latest))

    summary = md.get_factory_overview_summary(
        db,
        from_dt=datetime(2026, 7, 14, tzinfo=timezone.utc),
        to_dt=latest,
    )

    assert summary.month_to_date_energy_kwh == 12_345.0
    assert summary.total_energy_kwh == 12_345.0
    assert summary.peak_demand_at == latest


def test_factory_total_power_latest_safe(unavailable):
    value, source, as_of = md.get_factory_total_power_latest(unavailable)
    assert value == 0.0
    assert source is None
    assert as_of is None


def test_factory_today_energy_safe(unavailable):
    value, source = md.get_factory_today_energy(unavailable)
    assert value == 0.0
    assert source is None


@pytest.mark.parametrize(
    "func",
    [
        md.get_latest_active_power_by_site,
        md.get_site_energy_shares,
        md.get_top_consuming_sites,
        md.get_site_power_comparison,
        md.get_data_freshness_by_site,
        md.get_factory_power_trend,
        md.get_factory_energy_trend,
    ],
)
def test_factory_list_functions_return_empty_list(unavailable, func):
    result = func(unavailable)
    assert result == []


def test_factory_scalar_functions_return_zero(unavailable):
    assert md.get_factory_period_energy(unavailable) == 0.0
    assert md.get_factory_month_to_date_energy(unavailable) == 0.0
    assert md.get_factory_peak_demand(unavailable) == 0.0
    assert md.get_factory_peak_demand_with_time(unavailable) == (0.0, None)


# --- site functions: safe fallback when telemetry unavailable --------------


def test_site_dashboard_summary_safe_when_unavailable(unavailable):
    summary = md.get_site_dashboard_summary(unavailable, site_id=3)
    assert isinstance(summary, SiteDashboardSummary)
    assert summary.data_available is False
    assert summary.site_id == 3
    assert summary.active_power_kw == 0.0
    assert summary.daily_energy_kwh == 0.0


def test_site_scalar_functions_return_zero(unavailable):
    assert md.get_site_latest_active_power(unavailable, site_id=3) == 0.0
    assert md.get_site_today_energy(unavailable, site_id=3) == 0.0
    assert md.get_site_period_energy(unavailable, site_id=3) == 0.0
    assert md.get_site_peak_demand(unavailable, site_id=3) == 0.0
    assert md.get_site_peak_demand_with_time(unavailable, site_id=3) == (0.0, None)


def test_site_dashboard_peak_uses_requested_range_and_returns_occurrence(monkeypatch, db):
    latest = datetime(2026, 7, 15, 6, 30, tzinfo=timezone.utc)
    start = datetime(2026, 7, 14, 6, 30, tzinfo=timezone.utc)

    @contextmanager
    def available_query_db(_db):
        yield object()

    monkeypatch.setattr(md, "_monitoring_query_db", available_query_db)
    monkeypatch.setattr(md, "_has_real_monitoring_schema", lambda _db: True)
    monkeypatch.setattr(md, "_max_ts", lambda _db: latest)
    monkeypatch.setattr(md, "get_site_latest_active_power", lambda _db, _site_id: 120.0)
    monkeypatch.setattr(md, "get_site_today_energy", lambda _db, _site_id: 450.0)
    monkeypatch.setattr(md, "get_site_period_energy", lambda _db, _site_id, _start, _end: 900.0)

    observed = {}

    def peak(_db, site_id, from_dt, to_dt):
        observed.update(site_id=site_id, from_dt=from_dt, to_dt=to_dt)
        return 188.5, latest

    monkeypatch.setattr(md, "get_site_peak_demand_with_time", peak)
    summary = md.get_site_dashboard_summary(db, site_id=47, from_dt=start, to_dt=latest)

    assert observed == {"site_id": 47, "from_dt": start, "to_dt": latest}
    assert summary.peak_demand_kw == 188.5
    assert summary.peak_demand_at == latest


@pytest.mark.parametrize(
    "func",
    [
        md.get_site_power_trend,
        md.get_site_energy_trend,
        md.get_site_load_factor,
    ],
)
def test_site_list_functions_return_empty_list(unavailable, func):
    assert func(unavailable, site_id=3) == []


def test_site_phase_current_safe(unavailable):
    result = md.get_site_phase_current_latest(unavailable, site_id=3)
    assert isinstance(result, PhaseCurrentResult)
    assert result.available is False
    assert result.items == []


def test_site_phase_voltage_safe(unavailable):
    result = md.get_site_phase_voltage_latest(unavailable, site_id=3)
    assert isinstance(result, PhaseVoltageResult)
    assert result.available is False
    assert result.items == []


def test_site_imbalance_safe(unavailable):
    current = md.get_site_current_imbalance(unavailable, site_id=3)
    voltage = md.get_site_voltage_imbalance(unavailable, site_id=3)
    assert isinstance(current, PhaseImbalanceResult)
    assert isinstance(voltage, PhaseImbalanceResult)
    assert current.available is False
    assert voltage.available is False


# --- real-DB smoke test: validates SQL against the live schema when present -
# Skipped automatically when no telemetry DB is configured (e.g. plain CI).


@pytest.mark.skipif(not _real_monitoring_available(), reason="no real telemetry DB")
def test_real_dashboard_queries_execute_without_sql_errors(db):
    # Types/shape only — values are not asserted (data window varies).
    summary = md.get_factory_overview_summary(db)
    assert isinstance(summary, FactoryOverviewSummary)
    assert summary.data_available is True

    site_summary = md.get_site_dashboard_summary(db, site_id=3)
    assert isinstance(site_summary, SiteDashboardSummary)

    for result in (
        md.get_latest_active_power_by_site(db),
        md.get_site_energy_shares(db),
        md.get_top_consuming_sites(db, limit=5),
        md.get_site_power_comparison(db, limit=5),
        md.get_data_freshness_by_site(db),
        md.get_factory_power_trend(db, resolution="1h"),
        md.get_factory_energy_trend(db, resolution="1h"),
        md.get_site_power_trend(db, site_id=3, resolution="1h"),
        md.get_site_energy_trend(db, site_id=3, resolution="1h"),
        md.get_site_load_factor(db, site_id=3, resolution="1h"),
    ):
        assert isinstance(result, list)

    assert isinstance(md.get_site_phase_current_latest(db, site_id=3), PhaseCurrentResult)
    assert isinstance(md.get_site_phase_voltage_latest(db, site_id=3), PhaseVoltageResult)
    assert isinstance(md.get_site_current_imbalance(db, site_id=3), PhaseImbalanceResult)
    assert isinstance(md.get_site_voltage_imbalance(db, site_id=3), PhaseImbalanceResult)
