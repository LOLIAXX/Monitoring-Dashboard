"""Baseline KPI service behavior tests."""

from contextlib import contextmanager

import pytest

from app.schemas.monitoring import BaselineAnalysisResponse, BaselineTrendPoint
from app.services import baseline_analysis as baseline
from conftest import _Session


@pytest.fixture()
def db():
    session = _Session()
    try:
        yield session
    finally:
        session.close()


def test_series_source_is_whitelisted():
    assert baseline._series_source("15m")[0] == "public.readings_1min_view"
    assert baseline._series_source("1h")[0] == "public.readings_1hour_view"
    assert baseline._series_source("1d")[0] == "public.readings_1day_view"
    assert baseline._series_source("unsupported")[0] == "public.readings_1hour_view"


def test_safe_summary():
    assert baseline._safe_summary([]) == (None, None, None)
    points = [
        BaselineTrendPoint(timestamp="2026-07-15T00:00:00Z", actual_kw=100.0),
        BaselineTrendPoint(timestamp="2026-07-15T01:00:00Z", actual_kw=140.0),
    ]
    assert baseline._safe_summary(points) == (140.0, 120.0, 140.0)


def test_baseline_service_safe_when_telemetry_unavailable(monkeypatch, db):
    @contextmanager
    def unavailable_query_db(_db):
        yield object()

    monkeypatch.setattr(baseline, "_monitoring_query_db", unavailable_query_db)
    monkeypatch.setattr(baseline, "_has_real_monitoring_schema", lambda _db: False)

    result = baseline.get_baseline_analysis(
        db,
        factory_baseline_kw=25_000,
        scope="factory",
        site_ids=[],
        from_dt=None,
        to_dt=None,
        resolution="15m",
    )

    assert isinstance(result, BaselineAnalysisResponse)
    assert result.data_available is False
    assert result.allocated_baseline_kw == 25_000
    assert result.points == []


def test_manual_custom_baseline_is_preserved_when_telemetry_unavailable(monkeypatch, db):
    @contextmanager
    def unavailable_query_db(_db):
        yield object()

    monkeypatch.setattr(baseline, "_monitoring_query_db", unavailable_query_db)
    monkeypatch.setattr(baseline, "_has_real_monitoring_schema", lambda _db: False)

    result = baseline.get_baseline_analysis(
        db,
        factory_baseline_kw=None,
        scope="custom",
        site_ids=[7, 8],
        from_dt=None,
        to_dt=None,
        resolution="1h",
        baseline_mode="manual",
        custom_baseline_kw=4_500,
    )

    assert result.allocation_method == "manual"
    assert result.factory_baseline_kw is None
    assert result.allocated_baseline_kw == 4_500
