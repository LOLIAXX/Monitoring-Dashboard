import json

def fix_order(panel):
    title = panel.get("title", "")
    if "Sites Active Power Comparison" in title:
        sql = """WITH top_sites AS (
  SELECT c.site_id, SUM(a.avg_value) AS total_power
  FROM public.readings_1hour_view a
  JOIN public.opc_tags t ON t.id = a.opc_id
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN public.sites s ON s.id = c.site_id
  WHERE $__timeFilter(a.bucket)
    AND lower(t.tag_name) = 'active_power_iii'
    AND s.site_name NOT ILIKE '%post%' AND s.site_name NOT ILIKE '%jk%'
    AND s.site_name NOT ILIKE '%sub_main%' AND s.site_name NOT ILIKE '%sub main%'
  GROUP BY c.site_id
  ORDER BY total_power DESC
  LIMIT 12
),
per_opc AS (
  SELECT $__timeGroup(a.bucket, $__interval) AS "time",
         c.site_id, ts.total_power, t.circuit_id, t.tag_name, AVG(a.avg_value) AS avg_kw
  FROM public.readings_1hour_view a
  JOIN public.opc_tags t ON t.id = a.opc_id
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN top_sites ts ON ts.site_id = c.site_id
  WHERE $__timeFilter(a.bucket)
    AND lower(t.tag_name) = 'active_power_iii'
  GROUP BY 1, c.site_id, ts.total_power, t.circuit_id, t.tag_name
)
SELECT p."time", COALESCE(SUM(p.avg_kw),0) AS "value", s.site_name AS "metric"
FROM per_opc p
JOIN public.sites s ON s.id = p.site_id
GROUP BY 1, s.site_name, p.total_power
ORDER BY p.total_power DESC, 1;"""
        panel["targets"][0]["rawSql"] = sql

        # Also explicitly set Grafana's legend sort just in case it overrides
        if "options" not in panel:
            panel["options"] = {}
        if "legend" not in panel["options"]:
            panel["options"]["legend"] = {}
        panel["options"]["legend"]["sortBy"] = "Max"
        panel["options"]["legend"]["sortDesc"] = True

    return panel

with open("grafana_exports/factory-overview.json", "r") as f:
    dash = json.load(f)

for i, panel in enumerate(dash.get("panels", [])):
    dash["panels"][i] = fix_order(panel)

with open("grafana_exports/factory-overview.json", "w") as f:
    json.dump(dash, f, indent=2)
