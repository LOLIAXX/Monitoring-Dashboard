"""Safely update the existing Aris dashboard through Grafana's HTTP API.

Requires GRAFANA_TOKEN and optionally GRAFANA_URL (defaults to localhost:3000).
The token is read from the environment and is never accepted on the command line.
"""

from __future__ import annotations

import argparse
import json
import os
import re
from pathlib import Path

import httpx


EXPECTED_UID = "adddncv"
EXPECTED_TITLE = "Aris"
EXPECTED_SITE_CODE = "19"


def _validate_dashboard(payload: dict) -> tuple[str, str, dict]:
    metadata = payload.get("metadata")
    spec = payload.get("spec")
    if not isinstance(metadata, dict) or not isinstance(spec, dict):
        raise RuntimeError("Expected a Grafana dashboard resource with metadata and spec")

    uid = str(metadata.get("name", ""))
    namespace = str(metadata.get("namespace", "default"))
    if uid != EXPECTED_UID or spec.get("title") != EXPECTED_TITLE:
        raise RuntimeError("Refusing to update anything except the existing Aris dashboard")
    queries = [
        target.get("rawSql", "")
        for panel in spec.get("panels", [])
        for target in panel.get("targets", [])
        if target.get("rawSql")
    ]
    site_codes = {
        code
        for query in queries
        for code in re.findall(
            r"site_code\s*(?:=|in)\s*\(?['\"](\d+)", query, flags=re.IGNORECASE
        )
    }
    if not queries or any("site_code" not in query for query in queries):
        raise RuntimeError("Every Aris dashboard SQL query must include an explicit site_code scope")
    if site_codes != {EXPECTED_SITE_CODE}:
        raise RuntimeError(
            f"Aris dashboard SQL must reference only site_code {EXPECTED_SITE_CODE}; found {sorted(site_codes)}"
        )
    if len(spec.get("panels", [])) < 11:
        raise RuntimeError("Expected the KPI-parity Aris dashboard with at least 11 panels")
    return uid, namespace, spec


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("path", type=Path)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    payload = json.loads(args.path.read_text(encoding="utf-8"))
    uid, namespace, spec = _validate_dashboard(payload)
    if args.dry_run:
        print({"valid": True, "uid": uid, "title": spec["title"], "panels": len(spec["panels"])})
        return

    token = os.getenv("GRAFANA_TOKEN", "").strip()
    if not token:
        raise SystemExit("GRAFANA_TOKEN is required; create a Grafana service-account token with dashboard write access")
    base_url = os.getenv("GRAFANA_URL", "http://127.0.0.1:3000").rstrip("/")
    endpoint = f"/apis/dashboard.grafana.app/v1/namespaces/{namespace}/dashboards/{uid}"
    update_payload = {
        "metadata": {
            "name": uid,
            "annotations": {"grafana.app/message": "Add Aris factory-parity KPIs"},
        },
        "spec": spec,
    }

    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
    with httpx.Client(base_url=base_url, headers=headers, timeout=30) as client:
        current = client.get(endpoint)
        current.raise_for_status()
        current_payload = current.json()
        if current_payload.get("spec", {}).get("title") != EXPECTED_TITLE:
            raise RuntimeError("Remote dashboard no longer has the expected Aris title")

        response = client.put(endpoint, json=update_payload)
        response.raise_for_status()
        verified = client.get(endpoint)
        verified.raise_for_status()

    verified_payload = verified.json()
    _, _, verified_spec = _validate_dashboard(verified_payload)
    print(
        {
            "updated": True,
            "uid": uid,
            "title": verified_spec["title"],
            "panels": len(verified_spec["panels"]),
        }
    )


if __name__ == "__main__":
    main()
