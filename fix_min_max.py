import json

def restore_min_max(panel):
    title = panel.get("title", "").lower()
    if "fieldConfig" in panel:
        defaults = panel["fieldConfig"].get("defaults", {})

        # Remove min/max from all panels first
        if "min" in defaults:
            del defaults["min"]
        if "max" in defaults:
            del defaults["max"]

        # Re-apply ONLY to MtM / Load factor panels
        if "mtm" in title or "load factor" in title:
            defaults["min"] = 0
            defaults["max"] = 1

    return panel

for filename in ["grafana_exports/factory-overview.json", "grafana_exports/production-site.json"]:
    with open(filename, "r") as f:
        dash = json.load(f)

    for i, panel in enumerate(dash.get("panels", [])):
        dash["panels"][i] = restore_min_max(panel)

    with open(filename, "w") as f:
        json.dump(dash, f, indent=2)
