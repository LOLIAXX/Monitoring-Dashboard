"""End-to-end authorization check against the configured local Aris account."""

from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.main import app


def main() -> None:
    token = create_access_token("Aris@solico-group.ir")
    headers = {"Authorization": f"Bearer {token}"}
    with TestClient(app) as client:
        me = client.get("/auth/me", headers=headers)
        sites = client.get("/monitoring/sites", headers=headers)
        targets = client.get("/monitoring/targets", headers=headers)
        summary = client.get("/monitoring/dashboard/overview/summary", headers=headers)
        denied_site = client.get(
            "/monitoring/dashboard/sites/48/summary", headers=headers
        )
        export_ok = client.get("/monitoring/export?site_id=47", headers=headers)
        export_denied = client.get("/monitoring/export?site_id=48", headers=headers)
        raw_grafana = client.post(
            "/monitoring/grafana/query", headers=headers, json={"queries": []}
        )

    site_items = sites.json().get("items", []) if sites.status_code == 200 else []
    target_items = targets.json().get("items", []) if targets.status_code == 200 else []
    checks = {
        "auth_me": me.status_code == 200
        and me.json().get("site_scoped") is True
        and [item.get("monitoring_site_id") for item in me.json().get("monitoring_sites", [])]
        == [47],
        "sites_only_aris": sites.status_code == 200
        and [(item.get("id"), item.get("name")) for item in site_items] == [(47, "Aris")],
        "targets_only_aris": targets.status_code == 200
        and bool(target_items)
        and {item.get("site_id") for item in target_items} == {47},
        "overview_available": summary.status_code == 200,
        "other_site_denied": denied_site.status_code == 403,
        "export_allowed": export_ok.status_code == 200
        and export_ok.headers.get("content-type", "").startswith("text/csv"),
        "other_site_export_denied": export_denied.status_code == 403,
        "raw_grafana_denied": raw_grafana.status_code == 403,
    }
    print(checks)
    if not all(checks.values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
