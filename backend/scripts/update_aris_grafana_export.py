"""Add factory-parity KPI panels to the exported Aris Grafana dashboard."""

from __future__ import annotations

import argparse
import copy
import json
from pathlib import Path


MONTH_TO_DATE_SQL = """
with anchor as (
  select max(bucket) as latest_bucket from readings_1hour
), per_opc as (
  select r.opc_id, max(r.max_value) - min(r.min_value) as energy_kwh
  from readings_1hour r
  join opc_tags ot on ot.id = r.opc_id
  join circuits c on c.id = ot.circuit_id
  join sites s on s.id = c.site_id
  cross join anchor a
  where s.site_code = '19'
    and ot.tag_name = 'Active_Energy'
    and r.bucket >= date_trunc('month', a.latest_bucket)
    and r.bucket <= a.latest_bucket
  group by r.opc_id
)
select now() as "time", coalesce(sum(energy_kwh), 0) as value
from per_opc;
""".strip()

PEAK_DEMAND_SQL = """
with per_bucket as (
  select r.bucket, sum(r.sum_value / nullif(r.sample_count, 0)) as demand_kw
  from readings_1min r
  join opc_tags ot on ot.id = r.opc_id
  join circuits c on c.id = ot.circuit_id
  join sites s on s.id = c.site_id
  where s.site_code = '19'
    and ot.tag_name = 'Active_Power_III'
    and $__timeFilter(r.bucket)
  group by r.bucket
)
select bucket as "time", demand_kw as value
from per_bucket
order by demand_kw desc, bucket asc
limit 1;
""".strip()

LOAD_FACTOR_SQL = """
select r.bucket as "time",
       100.0 * sum(r.sum_value / nullif(r.sample_count, 0))
       / nullif(sum(r.max_value), 0) as value
from readings_1hour r
join opc_tags ot on ot.id = r.opc_id
join circuits c on c.id = ot.circuit_id
join sites s on s.id = c.site_id
where s.site_code = '19'
  and ot.tag_name = 'Active_Power_III'
  and $__timeFilter(r.bucket)
group by r.bucket
order by r.bucket;
""".strip()


def set_target_sql(panel: dict, sql: str) -> None:
    targets = panel.get("targets", [])
    if not targets:
        raise RuntimeError(f"Panel {panel.get('id')} has no SQL target to clone")
    targets[0]["rawSql"] = sql
    targets[0]["rawQuery"] = True
    targets[0]["refId"] = "A"


def update_dashboard(path: Path) -> None:
    payload = json.loads(path.read_text(encoding="utf-8"))
    spec = payload.get("spec")
    if not isinstance(spec, dict) or spec.get("title") != "Aris":
        raise RuntimeError("Expected an exported Aris dashboard resource")
    panels = spec.get("panels")
    if not isinstance(panels, list):
        raise RuntimeError("Aris dashboard has no panel list")

    by_id = {panel.get("id"): panel for panel in panels if isinstance(panel, dict)}
    if 2 not in by_id or 6 not in by_id:
        raise RuntimeError("Expected Aris reference panels 2 and 6")

    for panel in panels:
        if isinstance(panel, dict) and isinstance(panel.get("title"), str):
            panel["title"] = " ".join(panel["title"].split())

    by_id[1]["gridPos"] = {"h": 5, "w": 6, "x": 12, "y": 0}
    by_id[2]["gridPos"] = {"h": 5, "w": 6, "x": 18, "y": 0}
    by_id[6]["gridPos"] = {"h": 8, "w": 12, "x": 12, "y": 10}
    by_id[8]["gridPos"] = {"h": 12, "w": 12, "x": 12, "y": 18}

    month_panel = copy.deepcopy(by_id[2])
    month_panel.update(
        {
            "id": 9,
            "title": "Aris Energy Used This Month",
            "description": "Month-to-date energy within the Aris site boundary.",
            "gridPos": {"h": 5, "w": 6, "x": 12, "y": 5},
        }
    )
    set_target_sql(month_panel, MONTH_TO_DATE_SQL)

    peak_panel = copy.deepcopy(by_id[2])
    peak_panel.update(
        {
            "id": 10,
            "title": "Aris Peak Demand",
            "description": "Highest coincident Aris active-power demand in the selected range.",
            "gridPos": {"h": 5, "w": 6, "x": 18, "y": 5},
        }
    )
    peak_panel.setdefault("fieldConfig", {}).setdefault("defaults", {})["unit"] = "kwatt"
    set_target_sql(peak_panel, PEAK_DEMAND_SQL)

    load_factor_panel = copy.deepcopy(by_id[6])
    load_factor_panel.update(
        {
            "id": 11,
            "title": "Aris Load Factor",
            "description": "Average-to-peak utilization for Aris by hour.",
            "gridPos": {"h": 8, "w": 12, "x": 0, "y": 22},
        }
    )
    defaults = load_factor_panel.setdefault("fieldConfig", {}).setdefault("defaults", {})
    defaults["unit"] = "percent"
    defaults["min"] = 0
    defaults["max"] = 100
    set_target_sql(load_factor_panel, LOAD_FACTOR_SQL)

    panels[:] = [panel for panel in panels if panel.get("id") not in {9, 10, 11}]
    panels.extend([month_panel, peak_panel, load_factor_panel])
    panels.sort(key=lambda panel: (panel.get("gridPos", {}).get("y", 0), panel.get("gridPos", {}).get("x", 0)))
    spec["tags"] = sorted(set([*spec.get("tags", []), "Aris", "site-scoped", "kpi-parity"]))
    spec["description"] = "Aris-only energy monitoring dashboard for the Kalleh Amol Dairy Factory."
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print({"uid": "adddncv", "title": spec["title"], "panels": len(panels), "path": str(path)})


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("path", type=Path)
    args = parser.parse_args()
    update_dashboard(args.path)


if __name__ == "__main__":
    main()
