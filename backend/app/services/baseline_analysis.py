"""Read-only baseline KPI calculations for Analysis & Reports.

Factory demand comes from the authoritative ``Total_KW_63`` meter. Site
allocations use the median site/factory contribution observed during the top
10 percent of factory-demand hours in the trailing 30-day reference window.
This makes the allocation resistant to isolated spikes while keeping it tied
to the grid-capacity baseline supplied by the operator.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy import bindparam, text
from sqlalchemy.orm import Session

from app.schemas.monitoring import (
    BaselineAllocationItem,
    BaselineAnalysisResponse,
    BaselineTrendPoint,
)
from app.services.monitoring import _has_real_monitoring_schema, _monitoring_query_db
from app.services.monitoring_dashboard import (
    CIRCUIT_TOTAL_POWER_CODE,
    TAG_ACTIVE_POWER,
    _SITE_EXCLUDE_CLAUSE,
    _resolve_window,
)

_SERIES_SOURCES = {
    "15m": ("public.readings_1min_view", "time_bucket(interval '15 minutes', a.bucket)"),
    "1h": ("public.readings_1hour_view", "a.bucket"),
    "1d": ("public.readings_1day_view", "a.bucket"),
}


def _series_source(resolution: str) -> tuple[str, str]:
    return _SERIES_SOURCES.get((resolution or "").lower(), _SERIES_SOURCES["1h"])


def _safe_summary(points: list[BaselineTrendPoint]) -> tuple[float | None, float | None, float | None]:
    if not points:
        return None, None, None
    values = [point.actual_kw for point in points]
    return values[-1], sum(values) / len(values), max(values)


def get_baseline_analysis(
    db: Session,
    *,
    factory_baseline_kw: float | None,
    scope: str,
    site_ids: list[int],
    from_dt: datetime | None,
    to_dt: datetime | None,
    resolution: str,
    baseline_mode: str = "calculated",
    custom_baseline_kw: float | None = None,
) -> BaselineAnalysisResponse:
    """Return the measured power series and allocated baseline for one scope."""
    normalized_scope = scope.lower()
    normalized_mode = baseline_mode.lower()
    unique_site_ids = sorted(set(site_ids))
    factory_baseline = float(factory_baseline_kw or 0.0)
    manual_baseline = float(custom_baseline_kw or 0.0)
    fallback_baseline = (
        manual_baseline
        if normalized_scope == "custom" and normalized_mode == "manual"
        else factory_baseline if normalized_scope in {"factory", "all"} else 0.0
    )

    with _monitoring_query_db(db) as query_db:
        if not _has_real_monitoring_schema(query_db):
            return BaselineAnalysisResponse(
                data_available=False,
                scope=normalized_scope,
                scope_label="Total factory" if normalized_scope == "factory" else "Selected sites",
                factory_baseline_kw=factory_baseline_kw,
                allocated_baseline_kw=fallback_baseline,
                allocation_method="manual" if normalized_mode == "manual" else "coincident_peak_contribution",
            )

        start, end = _resolve_window(query_db, from_dt, to_dt, default_days=1)
        if start is None or end is None:
            return BaselineAnalysisResponse(
                data_available=False,
                scope=normalized_scope,
                scope_label="Total factory" if normalized_scope == "factory" else "Selected sites",
                factory_baseline_kw=factory_baseline_kw,
                allocated_baseline_kw=fallback_baseline,
                allocation_method="manual" if normalized_mode == "manual" else "coincident_peak_contribution",
            )

        source, bucket_expression = _series_source(resolution)

        if normalized_scope == "factory":
            series_rows = query_db.execute(
                text(
                    f"""
                    select {bucket_expression} as bucket, avg(a.avg_value) as actual_kw
                    from {source} a
                    join public.opc_tags t on t.id = a.opc_id
                    join public.circuits c on c.id = t.circuit_id
                    where c.circuit_code = :factory_code
                      and a.bucket >= :start
                      and a.bucket <= :end
                    group by 1
                    order by 1
                    """
                ),
                {"factory_code": CIRCUIT_TOTAL_POWER_CODE, "start": start, "end": end},
            ).fetchall()
            points = [
                BaselineTrendPoint(timestamp=row.bucket, actual_kw=float(row.actual_kw))
                for row in series_rows
                if row.actual_kw is not None
            ]
            current, average, peak = _safe_summary(points)
            return BaselineAnalysisResponse(
                data_available=bool(points),
                scope="factory",
                scope_label="Total factory",
                factory_baseline_kw=factory_baseline_kw,
                allocated_baseline_kw=factory_baseline,
                allocation_method="factory",
                allocation_coverage_pct=100.0,
                current_kw=current,
                average_kw=average,
                peak_kw=peak,
                points=points,
            )

        if normalized_scope == "all":
            selected_clause = ""
            selected_params: dict[str, object] = {}
        else:
            selected_clause = "and c.site_id in :site_ids"
            selected_params = {"site_ids": unique_site_ids}

        series_sql = text(
            f"""
            with per_circuit as (
                select {bucket_expression} as bucket,
                       c.site_id, t.circuit_id, lower(t.tag_name) as tag_name,
                       avg(a.avg_value) as value_kw
                from {source} a
                join public.opc_tags t on t.id = a.opc_id
                join public.circuits c on c.id = t.circuit_id
                join public.sites s on s.id = c.site_id
                where lower(t.tag_name) = :power_tag
                  and a.bucket >= :start
                  and a.bucket <= :end
                  and {_SITE_EXCLUDE_CLAUSE}
                  {selected_clause}
                group by 1, c.site_id, t.circuit_id, lower(t.tag_name)
            )
            select bucket, sum(value_kw) as actual_kw
            from per_circuit
            group by bucket
            order by bucket
            """
        )
        if normalized_scope == "custom":
            series_sql = series_sql.bindparams(bindparam("site_ids", expanding=True))
        series_rows = query_db.execute(
            series_sql,
            {"power_tag": TAG_ACTIVE_POWER, "start": start, "end": end, **selected_params},
        ).fetchall()

        points = [
            BaselineTrendPoint(timestamp=row.bucket, actual_kw=float(row.actual_kw))
            for row in series_rows
            if row.actual_kw is not None
        ]
        current, average, peak = _safe_summary(points)

        if normalized_scope == "custom" and normalized_mode == "manual":
            site_name_sql = text(
                """
                select id, site_name
                from public.sites
                where id in :site_ids
                order by site_name
                """
            ).bindparams(bindparam("site_ids", expanding=True))
            selected_sites = query_db.execute(site_name_sql, {"site_ids": unique_site_ids}).fetchall()
            scope_label = (
                selected_sites[0].site_name
                if len(selected_sites) == 1
                else f"{len(unique_site_ids)} selected sites"
            )
            return BaselineAnalysisResponse(
                data_available=bool(points),
                scope="custom",
                scope_label=scope_label,
                factory_baseline_kw=None,
                allocated_baseline_kw=manual_baseline,
                allocation_method="manual",
                allocation_coverage_pct=100.0,
                current_kw=current,
                average_kw=average,
                peak_kw=peak,
                points=points,
            )

        reference_start = end - timedelta(days=30)
        allocation_sql = text(
            f"""
            with factory_hourly as (
                select a.bucket, avg(a.avg_value) as factory_kw
                from public.readings_1hour_view a
                join public.opc_tags t on t.id = a.opc_id
                join public.circuits c on c.id = t.circuit_id
                where c.circuit_code = :factory_code
                  and a.bucket >= :reference_start
                  and a.bucket <= :end
                group by a.bucket
            ),
            demand_threshold as (
                select percentile_cont(0.9) within group (order by factory_kw) as threshold_kw
                from factory_hourly
                where factory_kw > 0
            ),
            per_circuit as (
                select a.bucket, c.site_id, t.circuit_id, lower(t.tag_name) as tag_name,
                       avg(a.avg_value) as value_kw
                from public.readings_1hour_view a
                join public.opc_tags t on t.id = a.opc_id
                join public.circuits c on c.id = t.circuit_id
                join public.sites s on s.id = c.site_id
                where lower(t.tag_name) = :power_tag
                  and a.bucket >= :reference_start
                  and a.bucket <= :end
                  and {_SITE_EXCLUDE_CLAUSE}
                group by a.bucket, c.site_id, t.circuit_id, lower(t.tag_name)
            ),
            site_hourly as (
                select bucket, site_id, sum(value_kw) as site_kw
                from per_circuit
                group by bucket, site_id
            )
            select sh.site_id, s.site_name,
                   percentile_cont(0.5) within group (
                       order by greatest(sh.site_kw, 0) / nullif(f.factory_kw, 0)
                   ) as share
            from site_hourly sh
            join factory_hourly f on f.bucket = sh.bucket
            join demand_threshold d on f.factory_kw >= d.threshold_kw
            join public.sites s on s.id = sh.site_id
            where f.factory_kw > 0
            group by sh.site_id, s.site_name
            order by s.site_name
            """
        )
        allocation_rows = query_db.execute(
            allocation_sql,
            {
                "factory_code": CIRCUIT_TOTAL_POWER_CODE,
                "power_tag": TAG_ACTIVE_POWER,
                "reference_start": reference_start,
                "end": end,
            },
        ).fetchall()

        all_allocations = [
            BaselineAllocationItem(
                site_id=row.site_id,
                site_name=row.site_name,
                share=max(0.0, min(float(row.share or 0.0), 1.0)),
            )
            for row in allocation_rows
        ]
        selected_allocations = (
            all_allocations
            if normalized_scope == "all"
            else [item for item in all_allocations if item.site_id in unique_site_ids]
        )
        measured_share = min(sum(item.share for item in all_allocations), 1.0)
        selected_share = min(sum(item.share for item in selected_allocations), 1.0)
        allocated_baseline = (
            factory_baseline
            if normalized_scope == "all"
            else factory_baseline * selected_share
        )
        scope_label = "All sites" if normalized_scope == "all" else (
            selected_allocations[0].site_name
            if len(selected_allocations) == 1
            else f"{len(unique_site_ids)} selected sites"
        )
        return BaselineAnalysisResponse(
            data_available=bool(points),
            scope=normalized_scope,
            scope_label=scope_label,
            factory_baseline_kw=factory_baseline_kw,
            allocated_baseline_kw=allocated_baseline,
            allocation_coverage_pct=measured_share * 100.0,
            current_kw=current,
            average_kw=average,
            peak_kw=peak,
            points=points,
            allocations=selected_allocations,
        )
