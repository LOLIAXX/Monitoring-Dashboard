import json

# Vibrant color palette
COLORS = {
    "emerald": "#10B981",
    "blue": "#3B82F6",
    "violet": "#8B5CF6",
    "cyan": "#06B6D4",
    "rose": "#F43F5E",
    "amber": "#F59E0B",
    "indigo": "#6366F1",
    "orange": "#F97316"
}

def style_panel(panel):
    p_type = panel.get("type", "")
    title = panel.get("title", "").lower()

    # Initialize fieldConfig if missing
    if "fieldConfig" not in panel:
        panel["fieldConfig"] = {"defaults": {}, "overrides": []}
    if "defaults" not in panel["fieldConfig"]:
        panel["fieldConfig"]["defaults"] = {}

    defaults = panel["fieldConfig"]["defaults"]

    # ---------------- TIMESERIES / BARCHART ----------------
    if p_type in ["timeseries", "barchart"]:
        defaults["color"] = {"mode": "palette-classic"}
        defaults["custom"] = {
            "drawStyle": "line",
            "lineInterpolation": "smooth",
            "lineWidth": 3,
            "fillOpacity": 25,
            "gradientMode": "opacity",
            "axisPlacement": "auto",
            "showPoints": "never"
        }

        # Override for specific charts to give unique vibrant colors
        if "energy trend" in title:
            defaults["color"] = {"mode": "fixed", "fixedColor": COLORS["violet"]}
        elif "active power trend" in title:
            defaults["color"] = {"mode": "fixed", "fixedColor": COLORS["cyan"]}
        elif "load factor" in title or "mtm" in title:
            defaults["color"] = {"mode": "fixed", "fixedColor": COLORS["rose"]}

        if "options" not in panel:
            panel["options"] = {}
        panel["options"]["legend"] = {"displayMode": "list", "placement": "bottom", "calcs": ["lastNotNull", "max"]}
        panel["options"]["tooltip"] = {"mode": "multi", "sort": "desc"}

    # ---------------- PIECHART ----------------
    elif p_type == "piechart":
        defaults["color"] = {"mode": "palette-classic"}
        if "options" not in panel:
            panel["options"] = {}
        panel["options"]["pieType"] = "donut"
        panel["options"]["legend"] = {"displayMode": "table", "placement": "right", "values": ["percent", "value"]}
        panel["options"]["displayLabels"] = ["name", "percent"]

    # ---------------- STAT / GAUGE / BARGAUGE ----------------
    elif p_type in ["stat", "gauge", "bargauge"]:
        defaults["color"] = {"mode": "fixed"}

        if "daily energy" in title:
            defaults["color"]["fixedColor"] = COLORS["blue"]
        elif "total energy" in title:
            defaults["color"]["fixedColor"] = COLORS["indigo"]
        elif "active power" in title:
            defaults["color"]["fixedColor"] = COLORS["emerald"]
        elif "current" in title:
            defaults["color"]["fixedColor"] = COLORS["amber"]
        else:
            defaults["color"]["fixedColor"] = COLORS["cyan"]

        defaults["thresholds"] = {
            "mode": "absolute",
            "steps": [
                {"color": "transparent", "value": None}
            ]
        }

        if p_type == "stat":
            if "options" not in panel:
                panel["options"] = {}
            panel["options"]["graphMode"] = "area"
            panel["options"]["colorMode"] = "value"
            panel["options"]["justifyMode"] = "auto"

        elif p_type == "gauge":
            if "options" not in panel:
                panel["options"] = {}
            panel["options"]["showThresholdLabels"] = False
            panel["options"]["showThresholdMarkers"] = False

        elif p_type == "bargauge":
            if "options" not in panel:
                panel["options"] = {}
            panel["options"]["orientation"] = "horizontal"
            panel["options"]["displayMode"] = "gradient"
            panel["options"]["showUnfilled"] = True
            defaults["color"] = {"mode": "palette-classic"}

    return panel

for filename in ["grafana_exports/factory-overview.json", "grafana_exports/production-site.json"]:
    with open(filename, "r") as f:
        dash = json.load(f)

    for i, panel in enumerate(dash.get("panels", [])):
        dash["panels"][i] = style_panel(panel)

    with open(filename, "w") as f:
        json.dump(dash, f, indent=2)
