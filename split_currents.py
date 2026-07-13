import json
import copy

COLORS = {
    "l1": "#F59E0B", # Amber
    "l2": "#F43F5E", # Rose
    "l3": "#8B5CF6", # Violet
}

with open("grafana_exports/production-site.json", "r") as f:
    dash = json.load(f)

new_panels = []
current_panel = None

for p in dash["panels"]:
    if "L1/L2/L3" in p.get("title", ""):
        current_panel = p
    elif p["id"] == 2:
        # Active Power Gauge
        p["gridPos"] = {"h": 8, "w": 6, "x": 12, "y": 0}
        new_panels.append(p)
    elif p["id"] == 3:
        # Daily Energy KPI
        p["gridPos"] = {"h": 8, "w": 6, "x": 18, "y": 0}
        new_panels.append(p)
    else:
        new_panels.append(p)

if current_panel:
    # Create 3 new gauge panels
    for i, phase in enumerate(["l1", "l2", "l3"]):
        new_p = copy.deepcopy(current_panel)
        new_p["id"] = 101 + i
        new_p["title"] = f"Current {phase.upper()}"
        new_p["type"] = "gauge"
        new_p["gridPos"] = {"h": 8, "w": 4, "x": i * 4, "y": 0}

        # Style as gauge
        new_p["fieldConfig"]["defaults"]["color"] = {"mode": "fixed", "fixedColor": COLORS[phase]}
        if "options" not in new_p:
            new_p["options"] = {}
        new_p["options"]["showThresholdLabels"] = False
        new_p["options"]["showThresholdMarkers"] = True

        # Clean up bargauge specific options
        for k in ["orientation", "displayMode", "showUnfilled"]:
            if k in new_p["options"]:
                del new_p["options"][k]

        # Update SQL
        sql = """SELECT r.ts AS "time", r.value AS "current_{phase}_a"
FROM public.opc_tags t
JOIN public.circuits c ON c.id = t.circuit_id
JOIN LATERAL (SELECT last_value AS value, bucket AS ts FROM public.readings_1hour_view
             WHERE opc_id = t.id AND $__timeFilter(bucket) ORDER BY bucket DESC LIMIT 1) r ON true
WHERE c.site_id = $site_id
  AND lower(t.tag_name) = 'current_{phase}'
ORDER BY r.ts DESC LIMIT 1;"""
        new_p["targets"][0]["rawSql"] = sql.format(phase=phase)

        new_panels.append(new_p)

dash["panels"] = new_panels

with open("grafana_exports/production-site.json", "w") as f:
    json.dump(dash, f, indent=2)
