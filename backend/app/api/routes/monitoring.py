import csv
from datetime import datetime
from io import StringIO

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import require_any_permission, require_permission
from app.db.database import get_db
from app.models.user import User
from app.schemas.monitoring import (
    BaselineAnalysisResponse,
    DashboardTrendResponse,
    DataFreshnessResponse,
    FactoryOverviewSummary,
    GrafanaDashboardDirectoryResponse,
    GrafanaDashboardResolutionResponse,
    GrafanaDashboardTestResponse,
    MonitoringKpiResponse,
    MonitoringLatestResponse,
    MonitoringMetricTypeListResponse,
    MonitoringOverviewResponse,
    MonitoringReportSummaryResponse,
    MonitoringSiteListResponse,
    MonitoringTargetListResponse,
    MonitoringTrendResponse,
    PhaseCurrentResult,
    PhaseVoltageResult,
    SiteDashboardSummary,
    SiteEnergyShareListResponse,
    SiteImbalanceResponse,
    SitePowerListResponse,
    StabilityResponse,
)
from app.services.baseline_analysis import get_baseline_analysis
from app.services.grafana import (
    DEFAULT_GRAFANA_TEST_DASHBOARD_UID,
    get_grafana_dashboard_directory,
    get_grafana_dashboard_metadata,
)
from app.services.grafana_dashboard_matcher import resolve_dashboard
from app.services.monitoring import (
    get_overview_summary,
    get_report_summary,
    list_kpis,
    list_latest_measurements,
    list_monitoring_metric_types,
    list_monitoring_sites,
    list_monitoring_targets,
    list_trend_points,
)
from app.services.monitoring_dashboard import (
    get_data_freshness_by_site,
    get_factory_energy_trend,
    get_factory_overview_summary,
    get_factory_power_trend,
    get_site_load_factor,
    get_site_current_imbalance,
    get_site_dashboard_summary,
    get_site_energy_shares,
    get_site_energy_trend,
    get_site_period_energy,
    get_site_phase_current_latest,
    get_site_phase_voltage_latest,
    get_site_power_comparison,
    get_site_power_trend,
    get_site_voltage_imbalance,
    get_top_consuming_sites,
)
from app.services.monitoring_access import (
    get_allowed_monitoring_site_ids,
    list_user_monitoring_site_access,
    require_monitoring_site_access,
    restrict_requested_site_ids,
)

router = APIRouter(prefix="/monitoring", tags=["monitoring"])

MONITORING_READ_PERMISSIONS = (
    "energy:read",
    "monitoring.overview.read",
    "monitoring.trends.read",
    "monitoring.reports.read",
)


def _assert_target_access(
    db: Session, user: User, target_id: int | None
) -> set[int] | None:
    allowed = get_allowed_monitoring_site_ids(db, user)
    if target_id is None or allowed is None:
        return allowed
    if not any(
        target.id == target_id
        for target in list_monitoring_targets(db, site_ids=allowed)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Monitoring target access denied",
        )
    return allowed


def _scope_summary(
    db: Session,
    site_ids: set[int] | None,
    start_ts: datetime | None,
    end_ts: datetime | None,
) -> FactoryOverviewSummary:
    if site_ids is None:
        return get_factory_overview_summary(db, from_dt=start_ts, to_dt=end_ts)
    if not site_ids:
        return FactoryOverviewSummary(data_available=False)
    summaries = [
        get_site_dashboard_summary(
            db,
            site_id=site_id,
            from_dt=start_ts,
            to_dt=end_ts,
            include_period_energy=False,
        )
        for site_id in sorted(site_ids)
    ]
    available = [summary for summary in summaries if summary.data_available]
    if not available:
        return FactoryOverviewSummary(data_available=False)
    as_of_values = [summary.as_of for summary in available if summary.as_of is not None]
    as_of = max(as_of_values) if as_of_values else None
    peak_summary = max(available, key=lambda summary: summary.peak_demand_kw)
    month_start = (
        as_of.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if as_of is not None
        else None
    )
    month_energy = sum(
        get_site_period_energy(db, site_id, month_start, as_of)
        for site_id in site_ids
    )
    return FactoryOverviewSummary(
        data_available=True,
        factory_active_power_kw=sum(item.active_power_kw for item in available),
        factory_power_source="site_scope",
        total_energy_kwh=month_energy,
        month_to_date_energy_kwh=month_energy,
        daily_energy_kwh=sum(item.daily_energy_kwh for item in available),
        daily_energy_source="site_scope",
        peak_demand_kw=sum(item.peak_demand_kw for item in available),
        peak_demand_at=peak_summary.peak_demand_at,
        as_of=as_of,
    )


def _scope_trend(
    db: Session,
    site_ids: set[int] | None,
    *,
    start_ts: datetime | None,
    end_ts: datetime | None,
    resolution: str,
    energy: bool,
):
    if site_ids is None:
        fetcher = get_factory_energy_trend if energy else get_factory_power_trend
        return fetcher(db, from_dt=start_ts, to_dt=end_ts, resolution=resolution)
    totals: dict[datetime, float] = {}
    fetcher = get_site_energy_trend if energy else get_site_power_trend
    for site_id in site_ids:
        for point in fetcher(
            db,
            site_id=site_id,
            from_dt=start_ts,
            to_dt=end_ts,
            resolution=resolution,
        ):
            totals[point.bucket] = totals.get(point.bucket, 0.0) + point.value
    from app.schemas.monitoring import DashboardTrendPoint
    return [
        DashboardTrendPoint(bucket=bucket, value=value)
        for bucket, value in sorted(totals.items())
    ]


@router.get("/sites", response_model=MonitoringSiteListResponse)
def read_monitoring_sites(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*MONITORING_READ_PERMISSIONS)),
) -> MonitoringSiteListResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    return MonitoringSiteListResponse(items=list_monitoring_sites(db, site_ids=allowed))


@router.get("/targets", response_model=MonitoringTargetListResponse)
def read_monitoring_targets(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.trends.read", "monitoring.reports.read")
    ),
) -> MonitoringTargetListResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    return MonitoringTargetListResponse(items=list_monitoring_targets(db, site_ids=allowed))


@router.get("/metric-types", response_model=MonitoringMetricTypeListResponse)
def read_monitoring_metric_types(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.trends.read", "monitoring.reports.read")
    ),
) -> MonitoringMetricTypeListResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    return MonitoringMetricTypeListResponse(items=list_monitoring_metric_types(db, site_ids=allowed))


@router.get("/latest", response_model=MonitoringLatestResponse)
def read_monitoring_latest(
    target_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.trends.read")
    ),
) -> MonitoringLatestResponse:
    allowed = _assert_target_access(db, current_user, target_id)
    items = list_latest_measurements(db, target_id=target_id, site_ids=allowed)
    return MonitoringLatestResponse(data_available=bool(items), items=items)


@router.get("/trends", response_model=MonitoringTrendResponse)
def read_monitoring_trends(
    target_id: int | None = Query(default=None),
    parameter: str | None = Query(default=None),
    from_dt: datetime | None = Query(default=None, alias="from"),
    to_dt: datetime | None = Query(default=None, alias="to"),
    resolution: str = Query(default="raw"),
    aggregation: str = Query(default="average", pattern="^(average|min|max)$"),
    limit: int = Query(default=500, ge=1, le=6000),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.trends.read")
    ),
) -> MonitoringTrendResponse:
    allowed = _assert_target_access(db, current_user, target_id)
    points = list_trend_points(
        db,
        target_id=target_id,
        parameter=parameter,
        from_dt=from_dt,
        to_dt=to_dt,
        resolution=resolution,
        aggregation=aggregation,
        limit=limit,
        site_ids=allowed,
    )
    return MonitoringTrendResponse(
        target_id=target_id,
        parameter=parameter,
        resolution=resolution,
        aggregation=aggregation,
        points=points,
    )


@router.get("/overview", response_model=MonitoringOverviewResponse)
def read_monitoring_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.overview.read")
    ),
) -> MonitoringOverviewResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    if allowed is not None:
        scoped = _scope_summary(db, allowed, None, None)
        return MonitoringOverviewResponse(
            data_available=scoped.data_available,
            summary={
                "total_energy_kwh": scoped.total_energy_kwh,
                "peak_demand_kw": scoped.peak_demand_kw,
                "power_factor": None,
                "active_alerts": 0,
            },
        )
    data_available, summary = get_overview_summary(db)
    return MonitoringOverviewResponse(data_available=data_available, summary=summary)


@router.get("/reports/summary", response_model=MonitoringReportSummaryResponse)
def read_monitoring_report_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.reports.read")
    ),
) -> MonitoringReportSummaryResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    if allowed is not None:
        targets = list_monitoring_targets(db, site_ids=allowed)
        return MonitoringReportSummaryResponse(
            data_available=bool(allowed),
            summary={
                "site_count": len(allowed),
                "target_count": len(targets),
                "measurement_count": 0,
                "active_alerts": 0,
            },
        )
    data_available, summary = get_report_summary(db)
    return MonitoringReportSummaryResponse(data_available=data_available, summary=summary)


@router.get("/kpis", response_model=MonitoringKpiResponse)
def read_monitoring_kpis(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.overview.read")
    ),
) -> MonitoringKpiResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    if allowed is not None:
        summary = _scope_summary(db, allowed, None, None)
        return MonitoringKpiResponse(
            data_available=summary.data_available,
            items=[
                {"key": "total_energy_kwh", "label": "Total energy", "value": summary.total_energy_kwh, "unit": "kWh"},
                {"key": "peak_demand_kw", "label": "Peak demand", "value": summary.peak_demand_kw, "unit": "kW"},
            ],
        )
    data_available, items = list_kpis(db)
    return MonitoringKpiResponse(data_available=data_available, items=items)


@router.get("/analysis/baseline", response_model=BaselineAnalysisResponse)
def read_baseline_analysis(
    factory_baseline_kw: float | None = Query(default=None, gt=0),
    baseline_mode: str = Query(default="calculated", pattern="^(calculated|manual)$"),
    custom_baseline_kw: float | None = Query(default=None, gt=0),
    scope: str = Query(default="factory", pattern="^(factory|all|custom)$"),
    site_ids: list[int] = Query(default=[]),
    from_dt: datetime | None = Query(default=None, alias="from"),
    to_dt: datetime | None = Query(default=None, alias="to"),
    resolution: str = Query(default="15m", pattern="^(15m|1h|1d)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.reports.read")
    ),
) -> BaselineAnalysisResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    if allowed is not None:
        selected = restrict_requested_site_ids(db, current_user, site_ids)
        site_ids = selected
        if scope in {"factory", "all"}:
            scope = "custom"
    if from_dt is not None and to_dt is not None and from_dt >= to_dt:
        raise HTTPException(status_code=422, detail="The start time must be before the end time.")
    if scope == "custom" and not site_ids:
        raise HTTPException(status_code=422, detail="Choose at least one site for a custom scope.")
    if scope in {"factory", "all"} and factory_baseline_kw is None:
        raise HTTPException(status_code=422, detail="Enter the factory baseline.")
    if scope == "custom" and baseline_mode == "calculated" and factory_baseline_kw is None:
        raise HTTPException(status_code=422, detail="Enter the factory baseline to calculate the selected scope baseline.")
    if scope == "custom" and baseline_mode == "manual" and custom_baseline_kw is None:
        raise HTTPException(status_code=422, detail="Enter a baseline for the selected sites.")
    return get_baseline_analysis(
        db,
        factory_baseline_kw=factory_baseline_kw,
        scope=scope,
        site_ids=site_ids,
        from_dt=from_dt,
        to_dt=to_dt,
        resolution=resolution,
        baseline_mode=baseline_mode,
        custom_baseline_kw=custom_baseline_kw,
    )


@router.get("/health")
def monitoring_health(
    _: User = Depends(require_any_permission(*MONITORING_READ_PERMISSIONS)),
) -> dict:
    from app.db.monitoring_database import monitoring_db_session
    from app.services.monitoring import _has_real_monitoring_schema
    connected = False
    schema_detected = False
    try:
        with monitoring_db_session() as mdb:
            if mdb is not None:
                connected = True
                schema_detected = _has_real_monitoring_schema(mdb)
    except Exception:
        connected = False
    return {
        "connected": connected,
        "schema_detected": schema_detected,
        "fallback_active": not schema_detected,
    }


@router.get(
    "/grafana/test-dashboard",
    response_model=GrafanaDashboardTestResponse,
    response_model_exclude_none=True,
)
def read_grafana_test_dashboard(
    uid: str = Query(default=DEFAULT_GRAFANA_TEST_DASHBOARD_UID),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
    db: Session = Depends(get_db),
) -> GrafanaDashboardTestResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    if allowed is not None:
        allowed_names = {entry.site_name.casefold() for entry in list_user_monitoring_site_access(db, current_user.id)}
        directory = get_grafana_dashboard_directory()
        allowed_uids = {item.get("uid") for item in directory.get("items", []) if str(item.get("title", "")).casefold() in allowed_names}
        if uid not in allowed_uids:
            raise HTTPException(status_code=403, detail="Grafana dashboard access denied")
    return GrafanaDashboardTestResponse(**get_grafana_dashboard_metadata(uid))


@router.get(
    "/grafana/dashboard-directory",
    response_model=GrafanaDashboardDirectoryResponse,
)
def read_grafana_dashboard_directory(
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
    db: Session = Depends(get_db),
) -> GrafanaDashboardDirectoryResponse:
    directory = get_grafana_dashboard_directory()
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    if allowed is not None:
        allowed_names = {entry.site_name.casefold() for entry in list_user_monitoring_site_access(db, current_user.id)}
        directory = {
            **directory,
            "items": [item for item in directory.get("items", []) if str(item.get("title", "")).casefold() in allowed_names],
        }
    return GrafanaDashboardDirectoryResponse(**directory)


@router.get(
    "/grafana/resolve-dashboard",
    response_model=GrafanaDashboardResolutionResponse,
)
def read_grafana_dashboard_resolution(
    scope_name: str = Query(min_length=1, max_length=200),
    scope_type: str = Query(pattern="^(factory|site|substation|main_substation)$"),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
    db: Session = Depends(get_db),
) -> GrafanaDashboardResolutionResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    if allowed is not None:
        allowed_names = {entry.site_name.casefold() for entry in list_user_monitoring_site_access(db, current_user.id)}
        if scope_type != "site" or scope_name.casefold() not in allowed_names:
            raise HTTPException(status_code=403, detail="Grafana scope access denied")
    directory = get_grafana_dashboard_directory()
    resolution = resolve_dashboard(scope_name, scope_type, directory.get("items", []))
    return GrafanaDashboardResolutionResponse(
        **resolution,
        configured=bool(directory.get("configured")),
        reachable=bool(directory.get("reachable")),
        message=str(directory.get("message") or "Grafana dashboard resolution complete"),
    )


@router.post("/grafana/query")
def proxy_grafana_query(
    payload: dict,
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
    db: Session = Depends(get_db),
) -> dict:
    from app.services.grafana import query_grafana_raw
    from fastapi import HTTPException
    import httpx
    if get_allowed_monitoring_site_ids(db, current_user) is not None:
        raise HTTPException(
            status_code=403,
            detail="Raw Grafana queries are disabled for site-scoped users",
        )
    try:
        return query_grafana_raw(payload)
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=f"Grafana error: {e.response.text}")
    except httpx.RequestError as e:
        raise HTTPException(status_code=502, detail=f"Grafana proxy error: {str(e)}")


@router.get("/export")
def export_monitoring_data(
    site_id: int | None = Query(default=None),
    target_id: int | None = Query(default=None),
    parameter: str | None = Query(default=None),
    from_dt: datetime | None = Query(default=None, alias="from"),
    to_dt: datetime | None = Query(default=None, alias="to"),
    resolution: str = Query(default="1h"),
    limit: int = Query(default=2000, ge=1, le=10000),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("monitoring.export")),
) -> Response:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    if site_id is not None:
        require_monitoring_site_access(db, current_user, site_id)
        selected_site_ids: set[int] | None = {site_id}
    else:
        selected_site_ids = allowed

    targets = list_monitoring_targets(db, site_ids=selected_site_ids)
    target_map = {target.id: target for target in targets}
    if target_id is not None and target_id not in target_map:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Monitoring target access denied",
        )

    output = StringIO()
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(
        [
            "timestamp",
            "site_id",
            "site_name",
            "target_id",
            "target_name",
            "parameter",
            "value",
            "unit",
            "quality",
        ]
    )
    site_map = {
        site.id: site.name
        for site in list_monitoring_sites(db, site_ids=selected_site_ids)
    }
    if target_id is not None:
        target = target_map[target_id]
        points = list_trend_points(
            db,
            target_id=target_id,
            parameter=parameter,
            from_dt=from_dt,
            to_dt=to_dt,
            resolution=resolution,
            limit=limit,
            site_ids=selected_site_ids,
        )
        for point in points:
            writer.writerow(
                [
                    point.timestamp.isoformat(),
                    target.site_id,
                    site_map.get(target.site_id, ""),
                    target.id,
                    target.name,
                    point.parameter,
                    point.value,
                    point.unit or "",
                    point.quality or "",
                ]
            )
    else:
        items = list_latest_measurements(db, site_ids=selected_site_ids)
        target_site_map = {target.id: target.site_id for target in targets}
        for item in items[:limit]:
            item_site_id = target_site_map.get(item.target_id)
            writer.writerow(
                [
                    item.timestamp.isoformat(),
                    item_site_id or "",
                    site_map.get(item_site_id, "") if item_site_id else "",
                    item.target_id,
                    item.target_name,
                    item.parameter,
                    item.value,
                    item.unit or "",
                    item.quality or "",
                ]
            )

    scope_slug = (
        site_map.get(site_id, f"site-{site_id}") if site_id is not None else "monitoring"
    )
    safe_slug = "-".join(scope_slug.lower().split())
    filename = f"{safe_slug}-export-{datetime.now().date().isoformat()}.csv"
    return Response(
        content=output.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------------------
# Dashboard — Factory Overview
# ---------------------------------------------------------------------------


@router.get("/dashboard/overview/summary", response_model=FactoryOverviewSummary)
def dashboard_overview_summary(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> FactoryOverviewSummary:
    return _scope_summary(
        db, get_allowed_monitoring_site_ids(db, current_user), start_ts, end_ts
    )


@router.get("/dashboard/overview/power-trend", response_model=DashboardTrendResponse)
def dashboard_overview_power_trend(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    bucket_interval: str = Query(default="1h"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> DashboardTrendResponse:
    points = _scope_trend(
        db,
        get_allowed_monitoring_site_ids(db, current_user),
        start_ts=start_ts,
        end_ts=end_ts,
        resolution=bucket_interval,
        energy=False,
    )
    return DashboardTrendResponse(data_available=bool(points), resolution=bucket_interval, points=points)


@router.get("/dashboard/overview/energy-trend", response_model=DashboardTrendResponse)
def dashboard_overview_energy_trend(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    bucket_interval: str = Query(default="1h"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> DashboardTrendResponse:
    points = _scope_trend(
        db,
        get_allowed_monitoring_site_ids(db, current_user),
        start_ts=start_ts,
        end_ts=end_ts,
        resolution=bucket_interval,
        energy=True,
    )
    return DashboardTrendResponse(data_available=bool(points), resolution=bucket_interval, points=points)


@router.get("/dashboard/overview/stability", response_model=StabilityResponse)
def dashboard_overview_stability(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    bucket_interval: str = Query(default="1h"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> StabilityResponse:
    allowed = get_allowed_monitoring_site_ids(db, current_user)
    if allowed is not None and not allowed:
        return StabilityResponse(data_available=False, resolution=bucket_interval, points=[])
    scoped_site_id = next(iter(allowed)) if allowed is not None and len(allowed) == 1 else None
    points = get_site_load_factor(
        db,
        site_id=scoped_site_id,
        from_dt=start_ts,
        to_dt=end_ts,
        resolution=bucket_interval,
    )
    return StabilityResponse(data_available=bool(points), resolution=bucket_interval, points=points)


@router.get("/dashboard/overview/energy-shares", response_model=SiteEnergyShareListResponse)
def dashboard_overview_energy_shares(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> SiteEnergyShareListResponse:
    items = get_site_energy_shares(
        db,
        from_dt=start_ts,
        to_dt=end_ts,
        site_ids=get_allowed_monitoring_site_ids(db, current_user),
    )
    return SiteEnergyShareListResponse(data_available=bool(items), items=items[:limit])


@router.get("/dashboard/overview/top-consumers", response_model=SiteEnergyShareListResponse)
def dashboard_overview_top_consumers(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> SiteEnergyShareListResponse:
    items = get_top_consuming_sites(
        db,
        from_dt=start_ts,
        to_dt=end_ts,
        limit=limit,
        site_ids=get_allowed_monitoring_site_ids(db, current_user),
    )
    return SiteEnergyShareListResponse(data_available=bool(items), items=items)


@router.get("/dashboard/overview/site-power-comparison", response_model=SitePowerListResponse)
def dashboard_overview_site_power_comparison(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    limit: int = Query(default=15, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> SitePowerListResponse:
    items = get_site_power_comparison(
        db,
        from_dt=start_ts,
        to_dt=end_ts,
        limit=limit,
        site_ids=get_allowed_monitoring_site_ids(db, current_user),
    )
    return SitePowerListResponse(data_available=bool(items), items=items)


@router.get("/dashboard/overview/data-freshness", response_model=DataFreshnessResponse)
def dashboard_overview_data_freshness(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> DataFreshnessResponse:
    items = get_data_freshness_by_site(
        db, site_ids=get_allowed_monitoring_site_ids(db, current_user)
    )
    return DataFreshnessResponse(data_available=bool(items), items=items)


# ---------------------------------------------------------------------------
# Dashboard — Production Site
# ---------------------------------------------------------------------------


@router.get("/dashboard/sites/{site_id}/summary", response_model=SiteDashboardSummary)
def dashboard_site_summary(
    site_id: int,
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.overview.read")
    ),
) -> SiteDashboardSummary:
    require_monitoring_site_access(db, current_user, site_id)
    return get_site_dashboard_summary(db, site_id=site_id, from_dt=start_ts, to_dt=end_ts)


@router.get("/dashboard/sites/{site_id}/phase-current", response_model=PhaseCurrentResult)
def dashboard_site_phase_current(
    site_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.overview.read")
    ),
) -> PhaseCurrentResult:
    require_monitoring_site_access(db, current_user, site_id)
    return get_site_phase_current_latest(db, site_id=site_id)


@router.get("/dashboard/sites/{site_id}/phase-voltage", response_model=PhaseVoltageResult)
def dashboard_site_phase_voltage(
    site_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.overview.read")
    ),
) -> PhaseVoltageResult:
    require_monitoring_site_access(db, current_user, site_id)
    return get_site_phase_voltage_latest(db, site_id=site_id)


@router.get("/dashboard/sites/{site_id}/power-trend", response_model=DashboardTrendResponse)
def dashboard_site_power_trend(
    site_id: int,
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    bucket_interval: str = Query(default="1h"),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.trends.read")
    ),
) -> DashboardTrendResponse:
    require_monitoring_site_access(db, current_user, site_id)
    points = get_site_power_trend(db, site_id=site_id, from_dt=start_ts, to_dt=end_ts, resolution=bucket_interval)
    return DashboardTrendResponse(data_available=bool(points), resolution=bucket_interval, points=points)


@router.get("/dashboard/sites/{site_id}/energy-trend", response_model=DashboardTrendResponse)
def dashboard_site_energy_trend(
    site_id: int,
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    bucket_interval: str = Query(default="1h"),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.trends.read")
    ),
) -> DashboardTrendResponse:
    require_monitoring_site_access(db, current_user, site_id)
    points = get_site_energy_trend(db, site_id=site_id, from_dt=start_ts, to_dt=end_ts, resolution=bucket_interval)
    return DashboardTrendResponse(data_available=bool(points), resolution=bucket_interval, points=points)


@router.get("/dashboard/sites/{site_id}/imbalance", response_model=SiteImbalanceResponse)
def dashboard_site_imbalance(
    site_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("energy:read", "monitoring.overview.read")
    ),
) -> SiteImbalanceResponse:
    require_monitoring_site_access(db, current_user, site_id)
    current = get_site_current_imbalance(db, site_id=site_id)
    voltage = get_site_voltage_imbalance(db, site_id=site_id)
    return SiteImbalanceResponse(
        data_available=current.available or voltage.available,
        current=current,
        voltage=voltage,
    )
