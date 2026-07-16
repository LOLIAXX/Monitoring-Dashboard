import re
import unicodedata
from typing import Any, Literal

ScopeType = Literal["factory", "site", "substation", "main_substation"]

MAIN_SUBSTATION_DASHBOARD_ALIASES = {
    "sub main": "Substation_main",
    "substation main": "Substation_main",
}


def normalize_dashboard_name(value: str) -> str:
    normalized = unicodedata.normalize("NFKC", value).casefold().strip()
    normalized = re.sub(r"[_-]+", " ", normalized)
    return re.sub(r"\s+", " ", normalized)


def expected_dashboard_title(scope_name: str, scope_type: ScopeType) -> str:
    if scope_type == "factory":
        return "Factory Overview"
    if scope_type == "site":
        return "Production Site"
    if scope_type == "substation":
        return re.sub(r"^\s*post\b", "Substation", scope_name, flags=re.IGNORECASE).strip()
    if scope_type == "main_substation":
        alias = MAIN_SUBSTATION_DASHBOARD_ALIASES.get(normalize_dashboard_name(scope_name))
        if alias is not None:
            return alias
    return scope_name.strip()


def resolve_dashboard(
    scope_name: str,
    scope_type: ScopeType,
    dashboards: list[dict[str, Any]],
) -> dict[str, Any]:
    expected_title = expected_dashboard_title(scope_name, scope_type)
    expected_key = normalize_dashboard_name(expected_title)

    matches = [
        dashboard
        for dashboard in dashboards
        if normalize_dashboard_name(str(dashboard.get("title") or "")) == expected_key
    ]

    if len(matches) == 1:
        return {
            "scope_name": scope_name,
            "scope_type": scope_type,
            "status": "matched",
            "expected_title": expected_title,
            "dashboard": matches[0],
            "candidates": [],
        }
    if len(matches) > 1:
        return {
            "scope_name": scope_name,
            "scope_type": scope_type,
            "status": "ambiguous",
            "expected_title": expected_title,
            "dashboard": None,
            "candidates": matches,
        }
    return {
        "scope_name": scope_name,
        "scope_type": scope_type,
        "status": "unmapped",
        "expected_title": expected_title,
        "dashboard": None,
        "candidates": [],
    }
