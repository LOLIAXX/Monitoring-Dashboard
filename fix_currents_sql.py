import json

def fix_current_sql(panel):
    title = panel.get("title", "")
    if "Current L1" in title or "Current L2" in title or "Current L3" in title:
        phase = title.split(" ")[1].lower()
        sql = f"""WITH latest AS (
  SELECT DISTINCT ON (t.circuit_id, t.tag_name)
         c.site_id, t.circuit_id, t.tag_name, r.value
  FROM public.opc_tags t
  JOIN public.circuits c ON c.id = t.circuit_id
  JOIN LATERAL (
    SELECT last_value AS value FROM public.readings_1hour_view
    WHERE opc_id = t.id AND $__timeFilter(bucket) ORDER BY bucket DESC LIMIT 1
  ) r ON true
  WHERE t.is_active = true
    AND lower(t.tag_name) = 'current_{phase}'
    AND c.site_id = $site_id
  ORDER BY t.circuit_id, t.tag_name, r.value
)
SELECT COALESCE(SUM(latest.value), 0) AS "current_{phase}_a" FROM latest;"""
        panel["targets"][0]["rawSql"] = sql
    return panel

with open("grafana_exports/production-site.json", "r") as f:
    dash = json.load(f)

for i, panel in enumerate(dash.get("panels", [])):
    dash["panels"][i] = fix_current_sql(panel)

with open("grafana_exports/production-site.json", "w") as f:
    json.dump(dash, f, indent=2)
