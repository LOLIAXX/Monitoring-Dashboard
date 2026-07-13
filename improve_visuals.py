import json

def improve_visuals(panel):
    title = panel.get("title", "")
    if "Sites Active Power Comparison" in title:
        defaults = panel["fieldConfig"]["defaults"]

        # Better, more saturated colors
        defaults["color"] = {"mode": "palette-saturated"}

        # Add hue gradient, smooth lines, and adjust opacity for a "glow" effect
        defaults["custom"].update({
            "gradientMode": "hue",
            "fillOpacity": 65,
            "lineWidth": 2,
            "lineStyle": {"fill": "solid"}
        })

    return panel

with open("grafana_exports/factory-overview.json", "r") as f:
    dash = json.load(f)

for i, panel in enumerate(dash.get("panels", [])):
    dash["panels"][i] = improve_visuals(panel)

with open("grafana_exports/factory-overview.json", "w") as f:
    json.dump(dash, f, indent=2)
