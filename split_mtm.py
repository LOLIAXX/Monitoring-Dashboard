import json
import copy
import re

COLORS = {
    "rose": "#F43F5E",
    "amber": "#F59E0B"
}

def split_panels(filename):
    with open(filename, "r") as f:
        dash = json.load(f)

    new_panels = []
    max_id = max(p["id"] for p in dash["panels"])

    for panel in dash["panels"]:
        title = panel.get("title", "")
        if "MtM / Load Factor" in title or "Min-to-Max / Load Factor" in title:
            # 1. Create Load Factor panel
            p_lf = copy.deepcopy(panel)
            if "Factory" in title:
                p_lf["title"] = "Factory Load Factor"
                p_lf["gridPos"] = {"h": 8, "w": 12, "x": 0, "y": 24}
            else:
                p_lf["title"] = "Production Site: Load Factor"
                p_lf["gridPos"] = {"h": 8, "w": 12, "x": 0, "y": 16}

            p_lf["fieldConfig"]["defaults"]["color"] = {"mode": "fixed", "fixedColor": COLORS["rose"]}

            sql = p_lf["targets"][0]["rawSql"]
            sql_lf = re.sub(r',\s*CASE WHEN MAX\(a\.max_value\) > 0 THEN GREATEST\(0, MIN\(a\.min_value\)\)/MAX\(a\.max_value\) END AS "min_to_max"', "", sql)
            p_lf["targets"][0]["rawSql"] = sql_lf

            new_panels.append(p_lf)

            # 2. Create Min-to-Max panel
            p_mtm = copy.deepcopy(panel)
            max_id += 1
            p_mtm["id"] = max_id

            if "Factory" in title:
                p_mtm["title"] = "Factory Min-to-Max"
                p_mtm["gridPos"] = {"h": 8, "w": 12, "x": 12, "y": 24}
            else:
                p_mtm["title"] = "Production Site: Min-to-Max"
                p_mtm["gridPos"] = {"h": 8, "w": 12, "x": 12, "y": 16}

            p_mtm["fieldConfig"]["defaults"]["color"] = {"mode": "fixed", "fixedColor": COLORS["amber"]}

            sql_mtm = re.sub(r'CASE WHEN MAX\(a\.max_value\) > 0 THEN GREATEST\(0, AVG\(a\.avg_value\)\)/MAX\(a\.max_value\) END AS "load_factor",\s*', "", sql)
            p_mtm["targets"][0]["rawSql"] = sql_mtm

            new_panels.append(p_mtm)

        else:
            new_panels.append(panel)

    dash["panels"] = new_panels

    with open(filename, "w") as f:
        json.dump(dash, f, indent=2)

split_panels("grafana_exports/factory-overview.json")
split_panels("grafana_exports/production-site.json")
