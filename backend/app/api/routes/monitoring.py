from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_any_permission, require_permission
from app.db.database import get_db
from app.models.user import User
from app.schemas.monitoring import (
    DashboardTrendResponse,
    DataFreshnessResponse,
    FactoryOverviewSummary,
    GrafanaDashboardTestResponse,
    MonitoringKpiResponse,
    MonitoringLatestResponse,
    MonitoringOverviewResponse,
    MonitoringReportSummaryResponse,
    MonitoringSiteListResponse,
    MonitoringTargetListResponse,
    MonitoringTrendResponse,
    PhaseCurrentResult,
    SiteDashboardSummary,
    SiteEnergyShareListResponse,
    SiteImbalanceResponse,
    SitePowerListResponse,
)
from app.services.grafana import (
    DEFAULT_GRAFANA_TEST_DASHBOARD_UID,
    get_grafana_dashboard_metadata,
)
from app.services.monitoring import (
    get_overview_summary,
    get_report_summary,
    list_kpis,
    list_latest_measurements,
    list_monitoring_sites,
    list_monitoring_targets,
    list_trend_points,
)
from app.services.monitoring_dashboard import (
    get_data_freshness_by_site,
    get_factory_energy_trend,
    get_factory_overview_summary,
    get_factory_power_trend,
    get_site_current_imbalance,
    get_site_dashboard_summary,
    get_site_energy_shares,
    get_site_energy_trend,
    get_site_phase_current_latest,
    get_site_power_comparison,
    get_site_power_trend,
    get_site_voltage_imbalance,
    get_top_consuming_sites,
)

router = APIRouter(prefix="/monitoring", tags=["monitoring"])


@router.get("/sites", response_model=MonitoringSiteListResponse)
def read_monitoring_sites(
    db: Session = Depends(get_db),
    _: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> MonitoringSiteListResponse:
    return MonitoringSiteListResponse(items=list_monitoring_sites(db))


@router.get("/targets", response_model=MonitoringTargetListResponse)
def read_monitoring_targets(
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> MonitoringTargetListResponse:
    return MonitoringTargetListResponse(items=list_monitoring_targets(db))


@router.get("/latest", response_model=MonitoringLatestResponse)
def read_monitoring_latest(
    target_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> MonitoringLatestResponse:
    items = list_latest_measurements(db, target_id=target_id)
    return MonitoringLatestResponse(data_available=bool(items), items=items)


@router.get("/trends", response_model=MonitoringTrendResponse)
def read_monitoring_trends(
    target_id: int | None = Query(default=None),
    parameter: str | None = Query(default=None),
    from_dt: datetime | None = Query(default=None, alias="from"),
    to_dt: datetime | None = Query(default=None, alias="to"),
    resolution: str = Query(default="raw"),
    limit: int = Query(default=500, ge=1, le=2000),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> MonitoringTrendResponse:
    points = list_trend_points(
        db,
        target_id=target_id,
        parameter=parameter,
        from_dt=from_dt,
        to_dt=to_dt,
        resolution=resolution,
        limit=limit,
    )
    return MonitoringTrendResponse(
        target_id=target_id,
        parameter=parameter,
        resolution=resolution,
        points=points,
    )


@router.get("/overview", response_model=MonitoringOverviewResponse)
def read_monitoring_overview(
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> MonitoringOverviewResponse:
    data_available, summary = get_overview_summary(db)
    return MonitoringOverviewResponse(data_available=data_available, summary=summary)


@router.get("/reports/summary", response_model=MonitoringReportSummaryResponse)
def read_monitoring_report_summary(
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> MonitoringReportSummaryResponse:
    data_available, summary = get_report_summary(db)
    return MonitoringReportSummaryResponse(data_available=data_available, summary=summary)


@router.get("/kpis", response_model=MonitoringKpiResponse)
def read_monitoring_kpis(
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> MonitoringKpiResponse:
    data_available, items = list_kpis(db)
    return MonitoringKpiResponse(data_available=data_available, items=items)


@router.get("/health")
def monitoring_health(
    _: User = Depends(require_permission("energy:read")),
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
    _: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> GrafanaDashboardTestResponse:
    return GrafanaDashboardTestResponse(**get_grafana_dashboard_metadata(uid))


@router.post("/grafana/query")
def proxy_grafana_query(
    payload: dict,
    _: User = Depends(require_any_permission("energy:read", "monitoring.overview.read")),
) -> dict:
    from app.services.grafana import query_grafana_raw
    from fastapi import HTTPException
    import httpx
    try:
        return query_grafana_raw(payload)
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=f"Grafana error: {e.response.text}")
    except httpx.RequestError as e:
        raise HTTPException(status_code=502, detail=f"Grafana proxy error: {str(e)}")


# ---------------------------------------------------------------------------
# Dashboard — Factory Overview
# ---------------------------------------------------------------------------


@router.get("/dashboard/overview/summary", response_model=FactoryOverviewSummary)
def dashboard_overview_summary(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> FactoryOverviewSummary:
    return get_factory_overview_summary(db, from_dt=start_ts, to_dt=end_ts)


@router.get("/dashboard/overview/power-trend", response_model=DashboardTrendResponse)
def dashboard_overview_power_trend(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    bucket_interval: str = Query(default="1h"),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> DashboardTrendResponse:
    points = get_factory_power_trend(db, from_dt=start_ts, to_dt=end_ts, resolution=bucket_interval)
    return DashboardTrendResponse(data_available=bool(points), resolution=bucket_interval, points=points)


@router.get("/dashboard/overview/energy-trend", response_model=DashboardTrendResponse)
def dashboard_overview_energy_trend(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    bucket_interval: str = Query(default="1h"),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> DashboardTrendResponse:
    points = get_factory_energy_trend(db, from_dt=start_ts, to_dt=end_ts, resolution=bucket_interval)
    return DashboardTrendResponse(data_available=bool(points), resolution=bucket_interval, points=points)


@router.get("/dashboard/overview/energy-shares", response_model=SiteEnergyShareListResponse)
def dashboard_overview_energy_shares(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> SiteEnergyShareListResponse:
    items = get_site_energy_shares(db, from_dt=start_ts, to_dt=end_ts)
    return SiteEnergyShareListResponse(data_available=bool(items), items=items[:limit])


@router.get("/dashboard/overview/top-consumers", response_model=SiteEnergyShareListResponse)
def dashboard_overview_top_consumers(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> SiteEnergyShareListResponse:
    items = get_top_consuming_sites(db, from_dt=start_ts, to_dt=end_ts, limit=limit)
    return SiteEnergyShareListResponse(data_available=bool(items), items=items)


@router.get("/dashboard/overview/site-power-comparison", response_model=SitePowerListResponse)
def dashboard_overview_site_power_comparison(
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    limit: int = Query(default=15, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> SitePowerListResponse:
    items = get_site_power_comparison(db, from_dt=start_ts, to_dt=end_ts, limit=limit)
    return SitePowerListResponse(data_available=bool(items), items=items)


@router.get("/dashboard/overview/data-freshness", response_model=DataFreshnessResponse)
def dashboard_overview_data_freshness(
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> DataFreshnessResponse:
    items = get_data_freshness_by_site(db)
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
    _: User = Depends(require_permission("energy:read")),
) -> SiteDashboardSummary:
    return get_site_dashboard_summary(db, site_id=site_id, from_dt=start_ts, to_dt=end_ts)


@router.get("/dashboard/sites/{site_id}/phase-current", response_model=PhaseCurrentResult)
def dashboard_site_phase_current(
    site_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> PhaseCurrentResult:
    return get_site_phase_current_latest(db, site_id=site_id)


@router.get("/dashboard/sites/{site_id}/power-trend", response_model=DashboardTrendResponse)
def dashboard_site_power_trend(
    site_id: int,
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    bucket_interval: str = Query(default="1h"),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> DashboardTrendResponse:
    points = get_site_power_trend(db, site_id=site_id, from_dt=start_ts, to_dt=end_ts, resolution=bucket_interval)
    return DashboardTrendResponse(data_available=bool(points), resolution=bucket_interval, points=points)


@router.get("/dashboard/sites/{site_id}/energy-trend", response_model=DashboardTrendResponse)
def dashboard_site_energy_trend(
    site_id: int,
    start_ts: datetime | None = Query(default=None),
    end_ts: datetime | None = Query(default=None),
    bucket_interval: str = Query(default="1h"),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> DashboardTrendResponse:
    points = get_site_energy_trend(db, site_id=site_id, from_dt=start_ts, to_dt=end_ts, resolution=bucket_interval)
    return DashboardTrendResponse(data_available=bool(points), resolution=bucket_interval, points=points)


@router.get("/dashboard/sites/{site_id}/imbalance", response_model=SiteImbalanceResponse)
def dashboard_site_imbalance(
    site_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("energy:read")),
) -> SiteImbalanceResponse:
    current = get_site_current_imbalance(db, site_id=site_id)
    voltage = get_site_voltage_imbalance(db, site_id=site_id)
    return SiteImbalanceResponse(
        data_available=current.available or voltage.available,
        current=current,
        voltage=voltage,
    )
