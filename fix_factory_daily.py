import json

def fix_factory_daily(panel):
    title = panel.get("title", "")
    if "Daily Energy KPI" in title:
        sql = """WITH bounds AS (
  SELECT date_trunc('day', MAX(bucket)) AS day_start, MAX(bucket) AS now_ts
  FROM public.readings_1hour_view WHERE $__timeFilter(bucket)
),
per_opc AS (
  SELECT t.circuit_id, t.tag_name, MAX(a.max_value) - MIN(a.min_value) AS energy_kwh
  FROM public.opc_tags t
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN public.sites s ON s.id = c.site_id
  JOIN public.readings_1hour_view a ON a.opc_id = t.id
  CROSS JOIN bounds b
  WHERE lower(t.tag_name) = 'active_energy'
    AND a.bucket BETWEEN b.day_start AND b.now_ts
    AND s.site_name NOT ILIKE '%post%' AND s.site_name NOT ILIKE '%jk%'
    AND s.site_name NOT ILIKE '%sub_main%' AND s.site_name NOT ILIKE '%sub main%'
  GROUP BY t.id, t.circuit_id, t.tag_name
),
dedup AS (
  SELECT DISTINCT ON (circuit_id, tag_name) energy_kwh
  FROM per_opc ORDER BY circuit_id, tag_name, energy_kwh DESC
)
SELECT SUM(energy_kwh) AS "daily_energy_kwh" FROM dedup;"""
        panel["targets"][0]["rawSql"] = sql
    return panel

with open("grafana_exports/factory-overview.json", "r") as f:
    dash = json.load(f)

for i, panel in enumerate(dash.get("panels", [])):
    dash["panels"][i] = fix_factory_daily(panel)

with open("grafana_exports/factory-overview.json", "w") as f:
    json.dump(dash, f, indent=2)
