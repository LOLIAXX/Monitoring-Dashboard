import json

def fix_mtm(panel):
    for target in panel.get("targets", []):
        if "rawSql" in target:
            sql = target["rawSql"]
            if "load_factor" in sql and "min_to_max" in sql:
                sql = sql.replace("AVG(a.avg_value)/MAX(a.max_value)", "GREATEST(0, AVG(a.avg_value))/MAX(a.max_value)")
                sql = sql.replace("MIN(a.min_value)/MAX(a.max_value)", "GREATEST(0, MIN(a.min_value))/MAX(a.max_value)")
                target["rawSql"] = sql

            # Also fix the panel settings to ensure max is 1, min is 0
            if "fieldConfig" in panel:
                defaults = panel["fieldConfig"]["defaults"]
                defaults["min"] = 0
                defaults["max"] = 1

    return panel

for filename in ["grafana_exports/factory-overview.json", "grafana_exports/production-site.json"]:
    with open(filename, "r") as f:
        dash = json.load(f)

    for i, panel in enumerate(dash.get("panels", [])):
        dash["panels"][i] = fix_mtm(panel)

    with open(filename, "w") as f:
        json.dump(dash, f, indent=2)
