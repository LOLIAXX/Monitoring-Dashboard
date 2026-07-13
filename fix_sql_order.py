import json

def fix_sql_order(panel):
    title = panel.get("title", "")
    if "Sites Active Power Comparison" in title:
        sql = panel["targets"][0]["rawSql"]
        sql = sql.replace("ORDER BY p.total_power DESC, 1;", "ORDER BY 1, p.total_power DESC;")
        panel["targets"][0]["rawSql"] = sql
    return panel

with open("grafana_exports/factory-overview.json", "r") as f:
    dash = json.load(f)

for i, panel in enumerate(dash.get("panels", [])):
    dash["panels"][i] = fix_sql_order(panel)

with open("grafana_exports/factory-overview.json", "w") as f:
    json.dump(dash, f, indent=2)
