import json

def fix_sql_order_asc(panel):
    title = panel.get("title", "")
    if "Sites Active Power Comparison" in title:
        sql = panel["targets"][0]["rawSql"]
        sql = sql.replace("ORDER BY 1, p.total_power DESC;", "ORDER BY 1, p.total_power ASC;")
        panel["targets"][0]["rawSql"] = sql
    return panel

with open("grafana_exports/factory-overview.json", "r") as f:
    dash = json.load(f)

for i, panel in enumerate(dash.get("panels", [])):
    dash["panels"][i] = fix_sql_order_asc(panel)

with open("grafana_exports/factory-overview.json", "w") as f:
    json.dump(dash, f, indent=2)
