import json

def disable_stacking(panel):
    title = panel.get("title", "")
    if "Sites Active Power Comparison" in title:
        defaults = panel["fieldConfig"]["defaults"]
        if "custom" in defaults and "stacking" in defaults["custom"]:
            defaults["custom"]["stacking"]["mode"] = "none"

        # Also drop the opacity a bit so overlapping lines don't become totally opaque
        defaults["custom"]["fillOpacity"] = 10
        defaults["custom"]["lineWidth"] = 2
    return panel

with open("grafana_exports/factory-overview.json", "r") as f:
    dash = json.load(f)

for i, panel in enumerate(dash.get("panels", [])):
    dash["panels"][i] = disable_stacking(panel)

with open("grafana_exports/factory-overview.json", "w") as f:
    json.dump(dash, f, indent=2)
