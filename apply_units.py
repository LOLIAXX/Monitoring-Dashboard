import json

def apply_units(panel):
    title = panel.get("title", "").lower()

    if "fieldConfig" not in panel:
        panel["fieldConfig"] = {"defaults": {}, "overrides": []}
    defaults = panel["fieldConfig"]["defaults"]

    if "active power" in title:
        defaults["unit"] = "kwatt"
    elif "energy" in title:
        if "daily" in title:
            defaults["unit"] = "mwatth"
            # Update SQL for daily energy to divide by 1000
            for target in panel.get("targets", []):
                sql = target.get("rawSql", "")
                # factory overview daily energy
                if "SELECT SUM(energy_kwh) AS \"daily_energy_kwh\" FROM dedup;" in sql:
                    sql = sql.replace("SELECT SUM(energy_kwh) AS \"daily_energy_kwh\" FROM dedup;",
                                      "SELECT SUM(energy_kwh) / 1000.0 AS \"daily_energy_mwh\" FROM dedup;")
                # production site daily energy
                elif "SELECT SUM(energy_kwh) AS \"daily_energy_kwh\" FROM dedup;" in sql:
                    sql = sql.replace("SELECT SUM(energy_kwh) AS \"daily_energy_kwh\" FROM dedup;",
                                      "SELECT SUM(energy_kwh) / 1000.0 AS \"daily_energy_mwh\" FROM dedup;")
                target["rawSql"] = sql
        else:
            defaults["unit"] = "kwatth"
    elif "current" in title:
        defaults["unit"] = "amp"
    elif "load factor" in title or "mtm" in title or "min-to-max" in title:
        defaults["unit"] = "percentunit"

    return panel

for filename in ["grafana_exports/factory-overview.json", "grafana_exports/production-site.json"]:
    with open(filename, "r") as f:
        dash = json.load(f)

    for i, panel in enumerate(dash.get("panels", [])):
        dash["panels"][i] = apply_units(panel)

    with open(filename, "w") as f:
        json.dump(dash, f, indent=2)
