"""Safe read-only Grafana API test endpoint coverage."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.permission import Permission, RolePermission
from app.models.role import Role, UserRole
from app.models.user import User
from conftest import _Session


@pytest.fixture(scope="module", autouse=True)
def seed_grafana_test_users():
    db = _Session()

    permission = db.query(Permission).filter_by(name="energy:read").first()
    if permission is None:
        permission = Permission(name="energy:read", description="View energy data")
        db.add(permission)
        db.flush()

    role = db.query(Role).filter_by(name="grafana_test_reader").first()
    if role is None:
        role = Role(name="grafana_test_reader", is_system=False)
        db.add(role)
        db.flush()

    if db.query(RolePermission).filter_by(role_id=role.id, permission_id=permission.id).first() is None:
        db.add(RolePermission(role_id=role.id, permission_id=permission.id))
        db.flush()

    for email, assigned_role in [
        ("grafana_reader@grafana.test", role),
        ("grafana_none@grafana.test", None),
    ]:
        user = db.query(User).filter_by(email=email).first()
        if user is None:
            user = User(
                email=email,
                hashed_password=get_password_hash("pw"),
                is_active=True,
                is_superuser=False,
            )
            db.add(user)
            db.flush()
        if assigned_role is not None:
            exists = db.query(UserRole).filter_by(user_id=user.id, role_id=assigned_role.id).first()
            if exists is None:
                db.add(UserRole(user_id=user.id, role_id=assigned_role.id))
                db.flush()

    db.commit()
    db.close()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _auth(email: str = "grafana_reader@grafana.test") -> dict:
    return {"Authorization": f"Bearer {create_access_token(subject=email)}"}


def test_grafana_test_dashboard_requires_auth(client):
    response = client.get("/monitoring/grafana/test-dashboard")
    assert response.status_code == 401


def test_grafana_test_dashboard_requires_energy_read(client):
    response = client.get(
        "/monitoring/grafana/test-dashboard",
        headers=_auth("grafana_none@grafana.test"),
    )
    assert response.status_code == 403


def test_grafana_test_dashboard_reports_missing_config(client, monkeypatch):
    monkeypatch.setattr(settings, "GRAFANA_URL", None, raising=False)
    monkeypatch.setattr(settings, "GRAFANA_TOKEN", None, raising=False)

    response = client.get("/monitoring/grafana/test-dashboard", headers=_auth())

    assert response.status_code == 200
    assert response.json() == {
        "configured": False,
        "reachable": False,
        "message": "Grafana URL or token is not configured",
    }


def test_grafana_test_dashboard_returns_sanitized_metadata(client, monkeypatch):
    from app.api.routes import monitoring as monitoring_routes

    monkeypatch.setattr(settings, "GRAFANA_URL", "https://grafana.example.test", raising=False)
    monkeypatch.setattr(settings, "GRAFANA_TOKEN", "server-only-token", raising=False)
    monkeypatch.setattr(
        monitoring_routes,
        "get_grafana_dashboard_metadata",
        lambda uid: {
            "configured": True,
            "reachable": True,
            "dashboard": {
                "uid": uid,
                "title": "WebApp API Test - Mock Charts",
                "url": "/d/webapp-api-test-mock/webapp-api-test-mock-charts",
                "panel_count": 2,
                "panels": [
                    {
                        "id": 1,
                        "title": "Mock Active Power Trend",
                        "type": "timeseries",
                        "gridPos": {"x": 0, "y": 0, "w": 12, "h": 8},
                        "datasource": "Mock datasource",
                    },
                    {
                        "id": 2,
                        "title": "Mock Energy Consumption",
                        "type": "barchart",
                        "gridPos": {"x": 12, "y": 0, "w": 12, "h": 8},
                        "datasource": "Mock datasource",
                    },
                ],
            },
            "message": "Grafana dashboard metadata loaded",
        },
        raising=False,
    )

    response = client.get(
        "/monitoring/grafana/test-dashboard",
        params={"uid": "webapp-api-test-mock"},
        headers=_auth(),
    )

    assert response.status_code == 200
    data = response.json()
    assert data["configured"] is True
    assert data["reachable"] is True
    assert data["dashboard"]["uid"] == "webapp-api-test-mock"
    assert data["dashboard"]["panel_count"] == 2
    assert data["dashboard"]["panels"][0] == {
        "id": 1,
        "title": "Mock Active Power Trend",
        "type": "timeseries",
        "gridPos": {"x": 0, "y": 0, "w": 12, "h": 8},
        "datasource": "Mock datasource",
        "targets": [],
    }
    assert "server-only-token" not in response.text


def test_grafana_test_dashboard_returns_not_found_state(client, monkeypatch):
    from app.api.routes import monitoring as monitoring_routes

    monkeypatch.setattr(settings, "GRAFANA_URL", "https://grafana.example.test", raising=False)
    monkeypatch.setattr(settings, "GRAFANA_TOKEN", "server-only-token", raising=False)
    monkeypatch.setattr(
        monitoring_routes,
        "get_grafana_dashboard_metadata",
        lambda uid: {
            "configured": True,
            "reachable": True,
            "dashboard": None,
            "message": f"Grafana dashboard not found for uid: {uid}",
        },
        raising=False,
    )

    response = client.get(
        "/monitoring/grafana/test-dashboard",
        params={"uid": "missing-dashboard"},
        headers=_auth(),
    )

    assert response.status_code == 200
    assert response.json() == {
        "configured": True,
        "reachable": True,
        "message": "Grafana dashboard not found for uid: missing-dashboard",
    }
