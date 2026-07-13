import json

def fix_comparison(panel):
    title = panel.get("title", "")
    if "Sites Active Power Comparison" in title:
        panel["type"] = "timeseries"

        sql = """WITH per_opc AS (
  SELECT $__timeGroup(a.bucket, $__interval) AS "time",
         c.site_id, t.circuit_id, t.tag_name, AVG(a.avg_value) AS avg_kw
  FROM public.readings_1hour_view a
  JOIN public.opc_tags t ON t.id = a.opc_id
  JOIN public.circuits c ON c.id = t.circuit_id
  WHERE $__timeFilter(a.bucket)
    AND lower(t.tag_name) = 'active_power_iii'
  GROUP BY 1, c.site_id, t.circuit_id, t.tag_name
)
SELECT "time", COALESCE(SUM(p.avg_kw),0) AS "value", s.site_name AS "metric"
FROM per_opc p
JOIN public.sites s ON s.id = p.site_id
WHERE s.site_name NOT ILIKE '%post%' AND s.site_name NOT ILIKE '%jk%'
  AND s.site_name NOT ILIKE '%sub_main%' AND s.site_name NOT ILIKE '%sub main%'
GROUP BY 1, s.site_name
ORDER BY 1, 3;"""

        panel["targets"][0]["rawSql"] = sql
        panel["targets"][0]["format"] = "time_series"

        if "fieldConfig" not in panel:
            panel["fieldConfig"] = {"defaults": {}, "overrides": []}
        defaults = panel["fieldConfig"]["defaults"]

        defaults["color"] = {"mode": "palette-classic"}
        defaults["custom"] = {
            "drawStyle": "line",
            "lineInterpolation": "smooth",
            "lineWidth": 1,
            "fillOpacity": 60,
            "stacking": {
                "mode": "normal",
                "group": "A"
            },
            "axisPlacement": "auto",
            "showPoints": "never"
        }

        if "options" not in panel:
            panel["options"] = {}
        panel["options"]["legend"] = {"displayMode": "list", "placement": "right", "calcs": ["lastNotNull", "max"]}
        panel["options"]["tooltip"] = {"mode": "multi", "sort": "desc"}

    return panel

with open("grafana_exports/factory-overview.json", "r") as f:
    dash = json.load(f)

for i, panel in enumerate(dash.get("panels", [])):
    dash["panels"][i] = fix_comparison(panel)

with open("grafana_exports/factory-overview.json", "w") as f:
    json.dump(dash, f, indent=2)
