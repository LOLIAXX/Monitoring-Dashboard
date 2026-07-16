from app.services.grafana_dashboard_matcher import (
    expected_dashboard_title,
    normalize_dashboard_name,
    resolve_dashboard,
)


def test_normalize_dashboard_name_handles_case_separators_and_spacing():
    assert normalize_dashboard_name("  Substation_10-A  ") == "substation 10 a"


def test_post_alias_preserves_letter_suffix():
    assert expected_dashboard_title("Post 10a", "substation") == "Substation 10a"
    result = resolve_dashboard(
        "Post 10a",
        "substation",
        [{"uid": "substation-10a", "title": "Substation 10A", "url": "/d/substation-10a"}],
    )
    assert result["status"] == "matched"
    assert result["dashboard"]["uid"] == "substation-10a"


def test_production_site_uses_shared_dashboard():
    result = resolve_dashboard(
        "UHT",
        "site",
        [{"uid": "production-site", "title": "Production Site"}],
    )
    assert result["status"] == "matched"


def test_sub_main_uses_explicit_grafana_dashboard_alias():
    assert expected_dashboard_title("Sub_main", "main_substation") == "Substation_main"
    result = resolve_dashboard(
        "Sub_main",
        "main_substation",
        [{"uid": "substation-main", "title": "substation_main"}],
    )
    assert result["status"] == "matched"
    assert result["dashboard"]["uid"] == "substation-main"


def test_duplicate_normalized_titles_are_ambiguous():
    result = resolve_dashboard(
        "Post 1",
        "substation",
        [
            {"uid": "a", "title": "Substation 1"},
            {"uid": "b", "title": "substation_1"},
        ],
    )
    assert result["status"] == "ambiguous"
    assert len(result["candidates"]) == 2


def test_unmapped_dashboard_does_not_guess():
    result = resolve_dashboard(
        "JK 22",
        "main_substation",
        [{"uid": "unrelated", "title": "Main feeder"}],
    )
    assert result["status"] == "unmapped"
    assert result["dashboard"] is None
