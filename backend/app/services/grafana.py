from typing import Any

import httpx

from app.core.config import settings

DEFAULT_GRAFANA_TEST_DASHBOARD_UID = "webapp-api-test-mock"
GRAFANA_TIMEOUT_SECONDS = 5.0


def get_grafana_dashboard_metadata(uid: str) -> dict[str, Any]:
    grafana_url = (settings.GRAFANA_URL or "").rstrip("/")
    grafana_token = settings.GRAFANA_TOKEN

    if not grafana_url or not grafana_token:
        return {
            "configured": False,
            "reachable": False,
            "dashboard": None,
            "message": "Grafana URL or token is not configured",
        }

    try:
        with httpx.Client(timeout=GRAFANA_TIMEOUT_SECONDS) as client:
            response = client.get(
                f"{grafana_url}/api/dashboards/uid/{uid}",
                headers={"Authorization": f"Bearer {grafana_token}"},
            )
    except httpx.RequestError:
        return {
            "configured": True,
            "reachable": False,
            "dashboard": None,
            "message": "Grafana API could not be reached",
        }

    if response.status_code in {401, 403}:
        return {
            "configured": True,
            "reachable": True,
            "dashboard": None,
            "message": "Grafana API returned unauthorized or forbidden",
        }

    if response.status_code == 404:
        return {
            "configured": True,
            "reachable": True,
            "dashboard": None,
            "message": f"Grafana dashboard not found for uid: {uid}",
        }

    try:
        response.raise_for_status()
        payload = response.json()
    except (httpx.HTTPStatusError, ValueError):
        return {
            "configured": True,
            "reachable": True,
            "dashboard": None,
            "message": f"Grafana API returned HTTP {response.status_code}",
        }

    return {
        "configured": True,
        "reachable": True,
        "dashboard": _summarize_dashboard(payload),
        "message": "Grafana dashboard metadata loaded",
    }


def _summarize_dashboard(payload: dict[str, Any]) -> dict[str, Any]:
    dashboard = payload.get("dashboard") if isinstance(payload.get("dashboard"), dict) else {}
    meta = payload.get("meta") if isinstance(payload.get("meta"), dict) else {}
    panels = _flatten_panels(dashboard.get("panels"))

    return {
        "uid": _string_or_none(dashboard.get("uid")),
        "title": _string_or_none(dashboard.get("title")),
        "url": _string_or_none(meta.get("url")),
        "time": dashboard.get("time") if isinstance(dashboard.get("time"), dict) else None,
        "timezone": _string_or_none(dashboard.get("timezone")),
        "panel_count": len(panels),
        "panels": [_summarize_panel(panel) for panel in panels],
    }


def _flatten_panels(value: Any) -> list[dict[str, Any]]:
    if not isinstance(value, list):
        return []

    panels: list[dict[str, Any]] = []
    for item in value:
        if not isinstance(item, dict):
            continue
        nested = item.get("panels")
        if isinstance(nested, list):
            panels.extend(_flatten_panels(nested))
        else:
            panels.append(item)
    return panels


def _summarize_panel(panel: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": panel.get("id") if isinstance(panel.get("id"), int) else None,
        "title": _string_or_none(panel.get("title")),
        "type": _string_or_none(panel.get("type")),
        "gridPos": _grid_pos(panel.get("gridPos")),
        "datasource": _datasource_label(panel.get("datasource")),
        "targets": panel.get("targets", []),
        "fieldConfig": panel.get("fieldConfig") if isinstance(panel.get("fieldConfig"), dict) else None,
        "options": panel.get("options") if isinstance(panel.get("options"), dict) else None,
    }


def _grid_pos(value: Any) -> dict[str, int] | None:
    if not isinstance(value, dict):
        return None

    result: dict[str, int] = {}
    for key in ("x", "y", "w", "h"):
        field_value = value.get(key)
        if isinstance(field_value, int):
            result[key] = field_value
    return result or None


def _datasource_label(value: Any) -> str | None:
    if isinstance(value, str):
        return value
    if not isinstance(value, dict):
        return None

    for key in ("name", "uid", "type"):
        label = _string_or_none(value.get(key))
        if label:
            return label
    return None


def _string_or_none(value: Any) -> str | None:
    return value if isinstance(value, str) else None


def query_grafana_raw(payload: dict[str, Any]) -> dict[str, Any]:
    grafana_url = (settings.GRAFANA_URL or "").rstrip("/")
    grafana_token = settings.GRAFANA_TOKEN

    if not grafana_url or not grafana_token:
        raise ValueError("Grafana URL or token is not configured")

    with httpx.Client(timeout=10.0) as client:
        response = client.post(
            f"{grafana_url}/api/ds/query",
            json=payload,
            headers={"Authorization": f"Bearer {grafana_token}"},
        )
        response.raise_for_status()
        return response.json()
