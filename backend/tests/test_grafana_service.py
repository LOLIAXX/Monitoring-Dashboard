import httpx

from app.core.config import settings
from app.services import grafana


class _FakeClient:
    def __init__(self, response: httpx.Response | None = None, error: Exception | None = None):
        self.response = response
        self.error = error
        self.request_headers: dict[str, str] | None = None

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def get(self, url: str, headers: dict[str, str]):
        self.request_headers = headers
        if self.error:
            raise self.error
        return self.response


def test_grafana_service_sanitizes_dashboard_metadata(monkeypatch):
    fake_client = _FakeClient(
        httpx.Response(
            200,
            request=httpx.Request("GET", "https://grafana.example.test/api/dashboards/uid/webapp-api-test-mock"),
            json={
                "dashboard": {
                    "uid": "webapp-api-test-mock",
                    "title": "WebApp API Test - Mock Charts",
                    "panels": [
                        {
                            "id": 1,
                            "title": "Mock Active Power Trend",
                            "type": "timeseries",
                            "gridPos": {"x": 0, "y": 0, "w": 12, "h": 8, "extra": "ignored"},
                            "datasource": {"uid": "mock-ds", "type": "testdata"},
                            "targets": [{"expr": "hidden"}],
                        }
                    ],
                },
                "meta": {"url": "/d/webapp-api-test-mock/webapp-api-test-mock-charts"},
            },
        )
    )
    monkeypatch.setattr(settings, "GRAFANA_URL", "https://grafana.example.test")
    monkeypatch.setattr(settings, "GRAFANA_TOKEN", "server-only-token")
    monkeypatch.setattr(grafana.httpx, "Client", lambda timeout: fake_client)

    result = grafana.get_grafana_dashboard_metadata("webapp-api-test-mock")

    assert fake_client.request_headers == {"Authorization": "Bearer server-only-token"}
    assert result == {
        "configured": True,
        "reachable": True,
        "dashboard": {
            "uid": "webapp-api-test-mock",
            "title": "WebApp API Test - Mock Charts",
            "url": "/d/webapp-api-test-mock/webapp-api-test-mock-charts",
            "time": None,
            "timezone": None,
            "panel_count": 1,
            "panels": [
                {
                    "id": 1,
                    "title": "Mock Active Power Trend",
                    "type": "timeseries",
                    "gridPos": {"x": 0, "y": 0, "w": 12, "h": 8},
                    "datasource": "mock-ds",
                    "targets": [{"expr": "hidden"}],
                    "fieldConfig": None,
                    "options": None,
                }
            ],
        },
        "message": "Grafana dashboard metadata loaded",
    }
    assert "server-only-token" not in str(result)


def test_grafana_service_reports_not_found(monkeypatch):
    monkeypatch.setattr(settings, "GRAFANA_URL", "https://grafana.example.test")
    monkeypatch.setattr(settings, "GRAFANA_TOKEN", "server-only-token")
    monkeypatch.setattr(grafana.httpx, "Client", lambda timeout: _FakeClient(httpx.Response(404)))

    result = grafana.get_grafana_dashboard_metadata("missing-dashboard")

    assert result == {
        "configured": True,
        "reachable": True,
        "dashboard": None,
        "message": "Grafana dashboard not found for uid: missing-dashboard",
    }


def test_grafana_service_reports_connection_error(monkeypatch):
    monkeypatch.setattr(settings, "GRAFANA_URL", "https://grafana.example.test")
    monkeypatch.setattr(settings, "GRAFANA_TOKEN", "server-only-token")
    monkeypatch.setattr(
        grafana.httpx,
        "Client",
        lambda timeout: _FakeClient(error=httpx.ConnectError("connect failed")),
    )

    result = grafana.get_grafana_dashboard_metadata("webapp-api-test-mock")

    assert result == {
        "configured": True,
        "reachable": False,
        "dashboard": None,
        "message": "Grafana API could not be reached",
    }
