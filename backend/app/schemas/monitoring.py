from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class MonitoringSiteRead(BaseModel):
    id: int
    company_id: int | None = None
    name: str
    description: str | None = None
    location: str | None = None
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


class MonitoringTargetRead(BaseModel):
    id: int
    site_id: int
    name: str
    description: str | None = None
    target_type: str | None = None
    serial_number: str | None = None
    is_active: bool


class MonitoringSiteListResponse(BaseModel):
    items: list[MonitoringSiteRead]


class MonitoringTargetListResponse(BaseModel):
    items: list[MonitoringTargetRead]


class MonitoringLatestItem(BaseModel):
    target_id: int
    target_name: str
    parameter: str
    value: float
    unit: str | None = None
    timestamp: datetime
    quality: str | None = None


class MonitoringLatestResponse(BaseModel):
    data_available: bool
    items: list[MonitoringLatestItem]


class MonitoringTrendPoint(BaseModel):
    timestamp: datetime
    value: float
    unit: str | None = None
    parameter: str
    quality: str | None = None


class MonitoringTrendResponse(BaseModel):
    target_id: int | None = None
    parameter: str | None = None
    resolution: str
    points: list[MonitoringTrendPoint]


class MonitoringOverviewSummary(BaseModel):
    total_energy_kwh: float
    peak_demand_kw: float
    power_factor: float | None = None
    active_alerts: int


class MonitoringOverviewResponse(BaseModel):
    data_available: bool
    summary: MonitoringOverviewSummary


class MonitoringReportSummary(BaseModel):
    site_count: int
    target_count: int
    measurement_count: int
    active_alerts: int


class MonitoringReportSummaryResponse(BaseModel):
    data_available: bool
    summary: MonitoringReportSummary


class MonitoringKpiItem(BaseModel):
    key: str
    label: str
    value: float | int | None
    unit: str | None = None


class MonitoringKpiResponse(BaseModel):
    data_available: bool
    items: list[MonitoringKpiItem]


# ---------------------------------------------------------------------------
# Phase A — real dashboard query result models
#
# These models are consumed by app/services/monitoring_dashboard.py. They are
# typed, read-only result containers for the Grafana-reference dashboards.
# Endpoints are intentionally NOT wired here (that is Phase B).
# ---------------------------------------------------------------------------


class DashboardTrendPoint(BaseModel):
    """A single bucketed point on a power or energy trend line."""

    bucket: datetime
    value: float


class FactoryOverviewSummary(BaseModel):
    """Headline factory KPIs for the overview dashboard top row."""

    data_available: bool
    factory_active_power_kw: float = 0.0
    # 'total_kw_63' (circuit 340) | 'jk_sum' | 'site_sum' | None
    factory_power_source: str | None = None
    total_energy_kwh: float = 0.0
    daily_energy_kwh: float = 0.0
    # 'total_daily_mwh' (circuit 341) | 'site_sum' | None
    daily_energy_source: str | None = None
    peak_demand_kw: float = 0.0
    as_of: datetime | None = None


class SiteEnergyShareItem(BaseModel):
    site_id: int
    site_name: str
    energy_kwh: float
    pct: float


class SitePowerItem(BaseModel):
    site_id: int
    site_name: str
    value_kw: float


class DataFreshnessItem(BaseModel):
    site_id: int
    site_name: str
    last_ts: datetime | None = None
    age_seconds: float | None = None
    stale: bool = True


class SiteDashboardSummary(BaseModel):
    """Headline KPIs for one production-site dashboard."""

    data_available: bool
    site_id: int
    active_power_kw: float = 0.0
    daily_energy_kwh: float = 0.0
    period_energy_kwh: float = 0.0
    peak_demand_kw: float = 0.0
    as_of: datetime | None = None


class PhaseCurrentItem(BaseModel):
    phase: str  # 'l1' | 'l2' | 'l3'
    value_a: float
    timestamp: datetime


class PhaseCurrentResult(BaseModel):
    available: bool
    items: list[PhaseCurrentItem] = []
    imbalance_pct: float | None = None


class PhaseImbalanceResult(BaseModel):
    available: bool
    minimum: float | None = None
    maximum: float | None = None
    average: float | None = None
    imbalance_pct: float | None = None


class StabilityPoint(BaseModel):
    """Load-factor / min-to-max ("MtM") stability point for one bucket."""

    bucket: datetime
    avg_power_kw: float
    min_power_kw: float
    max_power_kw: float
    load_factor: float | None = None
    min_to_max: float | None = None


# ---------------------------------------------------------------------------
# Phase B — API response wrappers (consumed by dashboard router endpoints)
# ---------------------------------------------------------------------------


class DashboardTrendResponse(BaseModel):
    data_available: bool
    resolution: str
    points: list[DashboardTrendPoint]


class SiteEnergyShareListResponse(BaseModel):
    data_available: bool
    items: list[SiteEnergyShareItem]


class SitePowerListResponse(BaseModel):
    data_available: bool
    items: list[SitePowerItem]


class DataFreshnessResponse(BaseModel):
    data_available: bool
    items: list[DataFreshnessItem]


class SiteImbalanceResponse(BaseModel):
    data_available: bool
    current: PhaseImbalanceResult
    voltage: PhaseImbalanceResult


class GrafanaPanelSummary(BaseModel):
    id: int | None = None
    title: str | None = None
    type: str | None = None
    gridPos: dict[str, int] | None = None
    datasource: str | None = None
    targets: list[Any] | None = Field(default_factory=list)
    fieldConfig: dict[str, Any] | None = None
    options: dict[str, Any] | None = None


class GrafanaDashboardSummary(BaseModel):
    uid: str | None = None
    title: str | None = None
    url: str | None = None
    time: dict[str, Any] | None = None
    timezone: str | None = None
    panel_count: int
    panels: list[GrafanaPanelSummary]


class GrafanaDashboardTestResponse(BaseModel):
    configured: bool
    reachable: bool
    dashboard: GrafanaDashboardSummary | None = None
    message: str
