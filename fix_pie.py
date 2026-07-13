import json

def fix_pie(panel):
    p_type = panel.get("type", "")
    if p_type == "piechart":
        if "options" not in panel:
            panel["options"] = {}
        panel["options"]["reduceOptions"] = {
            "calcs": ["lastNotNull"],
            "fields": "",
            "values": True
        }
    return panel

for filename in ["grafana_exports/factory-overview.json", "grafana_exports/production-site.json"]:
    with open(filename, "r") as f:
        dash = json.load(f)

    for i, panel in enumerate(dash.get("panels", [])):
        dash["panels"][i] = fix_pie(panel)

    with open(filename, "w") as f:
        json.dump(dash, f, indent=2)
