import json

def style_lcd(panel):
    title = panel.get("title", "")
    if "Current L" in title:
        panel["type"] = "bargauge"
        if "options" not in panel:
            panel["options"] = {}
        panel["options"]["displayMode"] = "lcd"
        panel["options"]["orientation"] = "horizontal"
        panel["options"]["showUnfilled"] = True

        # Remove standard gauge options that don't apply to bargauge
        panel["options"].pop("showThresholdLabels", None)
        panel["options"].pop("showThresholdMarkers", None)

    return panel

with open("grafana_exports/production-site.json", "r") as f:
    dash = json.load(f)

for i, panel in enumerate(dash.get("panels", [])):
    dash["panels"][i] = style_lcd(panel)

with open("grafana_exports/production-site.json", "w") as f:
    json.dump(dash, f, indent=2)
