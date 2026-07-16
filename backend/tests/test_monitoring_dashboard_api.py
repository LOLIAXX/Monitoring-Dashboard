"""Phase B — monitoring dashboard API endpoint tests.

Verifies that all 12 new /monitoring/dashboard/* endpoints:
* require authentication (401 without token)
* require energy:read permission (403 for an unpermissioned user)
* return HTTP 200 + correct JSON shape for an authorised user
* degrade gracefully when the telemetry DB is unavailable (safe empty fallback)

These tests run against the shared in-memory SQLite DB (conftest.py).
SQLite does not have the real TimescaleDB monitoring schema, so every
dashboard service function exercises its safe fallback path:
data_available=False, empty lists, available=False.  This validates the
endpoint contract without requiring a live telemetry DB.

The existing /monitoring/* endpoints are also checked as a regression guard.
"""
import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.permission import Permission, RolePermission
from app.models.role import Role, UserRole
from app.models.user import User
from conftest import _Session


# ---------------------------------------------------------------------------
# Seed helpers
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module", autouse=True)
def seed_dashboard_api_users():
    """Idempotent seed: dashboard_reader (energy:read) and dashboard_none."""
    db = _Session()

    permission = db.query(Permission).filter_by(name="energy:read").first()
    if permission is None:
        permission = Permission(name="energy:read", description="View energy data")
        db.add(permission)
        db.flush()

    role = db.query(Role).filter_by(name="dashboard_api_reader").first()
    if role is None:
        role = Role(name="dashboard_api_reader", is_system=False)
        db.add(role)
        db.flush()

    if db.query(RolePermission).filter_by(role_id=role.id, permission_id=permission.id).first() is None:
        db.add(RolePermission(role_id=role.id, permission_id=permission.id))
        db.flush()

    reader = db.query(User).filter_by(email="dashboard_reader@dashboard.test").first()
    if reader is None:
        reader = User(
            email="dashboard_reader@dashboard.test",
            hashed_password=get_password_hash("pw"),
            is_active=True,
            is_superuser=False,
        )
        db.add(reader)
        db.flush()
    if db.query(UserRole).filter_by(user_id=reader.id, role_id=role.id).first() is None:
        db.add(UserRole(user_id=reader.id, role_id=role.id))
        db.flush()

    noperm = db.query(User).filter_by(email="dashboard_none@dashboard.test").first()
    if noperm is None:
        noperm = User(
            email="dashboard_none@dashboard.test",
            hashed_password=get_password_hash("pw"),
            is_active=True,
            is_superuser=False,
        )
        db.add(noperm)
        db.flush()

    db.commit()
    db.close()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _auth(email: str = "dashboard_reader@dashboard.test") -> dict:
    return {"Authorization": f"Bearer {create_access_token(subject=email)}"}


# ---------------------------------------------------------------------------
# Endpoint registry
# ---------------------------------------------------------------------------

_OVERVIEW_PATHS = [
    "/monitoring/dashboard/overview/summary",
    "/monitoring/dashboard/overview/power-trend",
    "/monitoring/dashboard/overview/energy-trend",
    "/monitoring/dashboard/overview/stability",
    "/monitoring/dashboard/overview/energy-shares",
    "/monitoring/dashboard/overview/top-consumers",
    "/monitoring/dashboard/overview/site-power-comparison",
    "/monitoring/dashboard/overview/data-freshness",
]

_SITE_PATHS = [
    "/monitoring/dashboard/sites/1/summary",
    "/monitoring/dashboard/sites/1/phase-current",
    "/monitoring/dashboard/sites/1/phase-voltage",
    "/monitoring/dashboard/sites/1/power-trend",
    "/monitoring/dashboard/sites/1/energy-trend",
    "/monitoring/dashboard/sites/1/imbalance",
]

_BASELINE_PATH = "/monitoring/analysis/baseline?factory_baseline_kw=25000"

_ALL_DASHBOARD_PATHS = _OVERVIEW_PATHS + _SITE_PATHS + [_BASELINE_PATH]


# ---------------------------------------------------------------------------
# Auth / permission guards
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("path", _ALL_DASHBOARD_PATHS)
def test_dashboard_endpoint_requires_auth(client, path):
    r = client.get(path)
    assert r.status_code == 401, f"{path}: expected 401, got {r.status_code}"


@pytest.mark.parametrize("path", _ALL_DASHBOARD_PATHS)
def test_dashboard_endpoint_requires_energy_read(client, path):
    r = client.get(path, headers=_auth("dashboard_none@dashboard.test"))
    assert r.status_code == 403, f"{path}: expected 403, got {r.status_code}"


# ---------------------------------------------------------------------------
# HTTP 200 for every endpoint (authorised user)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("path", _ALL_DASHBOARD_PATHS)
def test_dashboard_endpoint_returns_200(client, path):
    r = client.get(path, headers=_auth())
    assert r.status_code == 200, f"{path}: expected 200, got {r.status_code}: {r.text}"


# ---------------------------------------------------------------------------
# JSON shape / safe fallback assertions
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("path", [
    "/monitoring/dashboard/overview/summary",
    "/monitoring/dashboard/overview/energy-shares",
    "/monitoring/dashboard/overview/top-consumers",
    "/monitoring/dashboard/overview/site-power-comparison",
    "/monitoring/dashboard/overview/data-freshness",
    "/monitoring/dashboard/overview/stability",
    "/monitoring/dashboard/sites/1/summary",
    "/monitoring/dashboard/sites/1/power-trend",
    "/monitoring/dashboard/sites/1/energy-trend",
    "/monitoring/dashboard/sites/1/imbalance",
])
def test_dashboard_endpoint_has_data_available_bool(client, path):
    """data_available must be present and be a bool (True when real DB, False on fallback)."""
    r = client.get(path, headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "data_available" in data, f"{path}: missing data_available"
    assert isinstance(data["data_available"], bool), f"{path}: data_available must be bool"


@pytest.mark.parametrize("path", [
    "/monitoring/dashboard/overview/power-trend",
    "/monitoring/dashboard/overview/energy-trend",
    "/monitoring/dashboard/sites/1/power-trend",
    "/monitoring/dashboard/sites/1/energy-trend",
])
def test_trend_endpoints_have_resolution_and_points(client, path):
    r = client.get(path, headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "data_available" in data
    assert "resolution" in data
    assert "points" in data
    assert isinstance(data["points"], list)


def test_stability_endpoint_has_resolution_and_points(client):
    r = client.get("/monitoring/dashboard/overview/stability", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data["data_available"], bool)
    assert data["resolution"] == "1h"
    assert isinstance(data["points"], list)


def test_energy_shares_has_items_list(client):
    r = client.get("/monitoring/dashboard/overview/energy-shares", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "items" in data
    assert isinstance(data["items"], list)


def test_top_consumers_has_items_list(client):
    r = client.get("/monitoring/dashboard/overview/top-consumers", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "items" in data
    assert isinstance(data["items"], list)


def test_site_power_comparison_has_items_list(client):
    r = client.get("/monitoring/dashboard/overview/site-power-comparison", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "items" in data
    assert isinstance(data["items"], list)


def test_data_freshness_has_items_list(client):
    r = client.get("/monitoring/dashboard/overview/data-freshness", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "items" in data
    assert isinstance(data["items"], list)


def test_phase_current_has_available_and_items(client):
    r = client.get("/monitoring/dashboard/sites/1/phase-current", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "available" in data
    assert isinstance(data["available"], bool)
    assert "items" in data
    assert isinstance(data["items"], list)


def test_phase_voltage_has_available_and_items(client):
    r = client.get("/monitoring/dashboard/sites/1/phase-voltage", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data["available"], bool)
    assert isinstance(data["items"], list)


def test_imbalance_has_current_voltage_and_data_available(client):
    r = client.get("/monitoring/dashboard/sites/1/imbalance", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "data_available" in data
    assert isinstance(data["data_available"], bool)
    assert "current" in data
    assert "voltage" in data
    assert isinstance(data["current"]["available"], bool)
    assert isinstance(data["voltage"]["available"], bool)


def test_site_summary_has_required_kpi_fields(client):
    r = client.get("/monitoring/dashboard/sites/1/summary", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "data_available" in data
    assert "site_id" in data
    assert "active_power_kw" in data
    assert "daily_energy_kwh" in data
    assert "peak_demand_kw" in data


def test_overview_summary_has_required_kpi_fields(client):
    r = client.get("/monitoring/dashboard/overview/summary", headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert "data_available" in data
    assert "factory_active_power_kw" in data
    assert "total_energy_kwh" in data
    assert "month_to_date_energy_kwh" in data
    assert "daily_energy_kwh" in data
    assert "peak_demand_kw" in data
    assert "peak_demand_at" in data


def test_baseline_analysis_has_required_fields(client):
    r = client.get(_BASELINE_PATH, headers=_auth())
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data["data_available"], bool)
    assert data["scope"] == "factory"
    assert data["factory_baseline_kw"] == 25000
    assert data["allocated_baseline_kw"] == 25000
    assert isinstance(data["points"], list)


def test_custom_baseline_scope_requires_sites(client):
    r = client.get(
        "/monitoring/analysis/baseline",
        params={"factory_baseline_kw": 25000, "scope": "custom"},
        headers=_auth(),
    )
    assert r.status_code == 422


def test_custom_scope_accepts_manual_baseline_without_factory_baseline(client):
    r = client.get(
        "/monitoring/analysis/baseline",
        params={
            "scope": "custom",
            "site_ids": 7,
            "baseline_mode": "manual",
            "custom_baseline_kw": 4500,
        },
        headers=_auth(),
    )
    assert r.status_code == 200
    data = r.json()
    assert data["allocation_method"] == "manual"
    assert data["factory_baseline_kw"] is None
    assert data["allocated_baseline_kw"] == 4500


# ---------------------------------------------------------------------------
# Query parameter acceptance (no 4xx on valid params)
# ---------------------------------------------------------------------------


def test_power_trend_accepts_bucket_interval_and_date_range(client):
    r = client.get(
        "/monitoring/dashboard/overview/power-trend",
        params={
            "bucket_interval": "1h",
            "start_ts": "2026-05-14T00:00:00",
            "end_ts": "2026-05-19T00:00:00",
        },
        headers=_auth(),
    )
    assert r.status_code == 200
    assert r.json()["resolution"] == "1h"


def test_energy_trend_accepts_1d_bucket(client):
    r = client.get(
        "/monitoring/dashboard/overview/energy-trend",
        params={"bucket_interval": "1d"},
        headers=_auth(),
    )
    assert r.status_code == 200


def test_top_consumers_accepts_limit(client):
    r = client.get(
        "/monitoring/dashboard/overview/top-consumers",
        params={"limit": 5},
        headers=_auth(),
    )
    assert r.status_code == 200
    assert len(r.json()["items"]) <= 5


def test_limit_above_max_rejected(client):
    r = client.get(
        "/monitoring/dashboard/overview/top-consumers",
        params={"limit": 200},
        headers=_auth(),
    )
    assert r.status_code == 422


def test_limit_below_min_rejected(client):
    r = client.get(
        "/monitoring/dashboard/overview/energy-shares",
        params={"limit": 0},
        headers=_auth(),
    )
    assert r.status_code == 422


def test_site_power_trend_accepts_params(client):
    r = client.get(
        "/monitoring/dashboard/sites/1/power-trend",
        params={"bucket_interval": "1h", "start_ts": "2026-05-14T00:00:00"},
        headers=_auth(),
    )
    assert r.status_code == 200


# ---------------------------------------------------------------------------
# Regression: existing /monitoring/* endpoints still return 200
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("path", [
    "/monitoring/sites",
    "/monitoring/targets",
    "/monitoring/latest",
    "/monitoring/trends",
    "/monitoring/overview",
    "/monitoring/reports/summary",
    "/monitoring/kpis",
    "/monitoring/health",
])
def test_existing_monitoring_endpoints_still_work(client, path):
    r = client.get(path, headers=_auth())
    assert r.status_code == 200, f"Regression: {path} returned {r.status_code}"
