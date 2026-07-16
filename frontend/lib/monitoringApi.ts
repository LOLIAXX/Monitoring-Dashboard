import { apiFetch } from './api'

export interface MonitoringSite {
  id: number
  company_id?: number | null
  name: string
  description?: string | null
  location?: string | null
  is_active: boolean
}

export interface MonitoringTarget {
  id: number
  site_id: number
  name: string
  description?: string | null
  target_type?: string | null
  serial_number?: string | null
  is_active: boolean
}

export interface MonitoringLatestItem {
  target_id: number
  target_name: string
  parameter: string
  value: number
  unit?: string | null
  timestamp: string
  quality?: string | null
}

export interface MonitoringTrendPoint {
  timestamp: string
  value: number
  unit?: string | null
  parameter?: string | null
  quality?: string | null
}

export type MonitoringTrendAggregation = 'average' | 'min' | 'max'

export interface MonitoringMetricType {
  parameter: string
  label: string
  unit?: string | null
  tag_count: number
}

export type BaselineScope = 'factory' | 'all' | 'custom'
export type BaselineResolution = '15m' | '1h' | '1d'
export type BaselineMode = 'calculated' | 'manual'

export interface BaselineTrendPoint {
  timestamp: string
  actual_kw: number
}

export interface BaselineAllocationItem {
  site_id: number
  site_name: string
  share: number
}

export interface BaselineAnalysisResponse {
  data_available: boolean
  scope: BaselineScope
  scope_label: string
  factory_baseline_kw?: number | null
  allocated_baseline_kw: number
  allocation_method: string
  allocation_coverage_pct: number
  current_kw?: number | null
  average_kw?: number | null
  peak_kw?: number | null
  points: BaselineTrendPoint[]
  allocations: BaselineAllocationItem[]
}

export interface GrafanaPanelSummary {
  id?: number | null
  title?: string | null
  type?: string | null
  gridPos?: {
    x?: number
    y?: number
    w?: number
    h?: number
  } | null
  datasource?: string | null
  targets?: any[]
  fieldConfig?: {
    defaults?: {
      color?: { fixedColor?: string; mode?: string }
      unit?: string
      min?: number
      max?: number
      thresholds?: { steps?: Array<{ color?: string; value?: number | null }> }
    }
  } | null
  options?: Record<string, unknown> | null
}

export interface GrafanaDashboardSummary {
  uid?: string | null
  title?: string | null
  url?: string | null
  time?: { from?: string; to?: string } | null
  timezone?: string | null
  panel_count: number
  panels: GrafanaPanelSummary[]
}

export interface GrafanaDashboardTestResponse {
  configured: boolean
  reachable: boolean
  dashboard?: GrafanaDashboardSummary | null
  message: string
}

export type GrafanaMappingStatus = 'matched' | 'ambiguous' | 'unmapped'

export interface GrafanaDirectoryItem {
  uid: string
  title: string
  url?: string | null
  tags: string[]
}

export interface GrafanaDashboardResolution {
  scope_name: string
  scope_type: 'factory' | 'site' | 'substation' | 'main_substation'
  status: GrafanaMappingStatus
  expected_title: string
  dashboard?: GrafanaDirectoryItem | null
  candidates: GrafanaDirectoryItem[]
  configured: boolean
  reachable: boolean
  message: string
}

function hasItems<T>(value: unknown): value is { items: T[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { items?: unknown }).items)
  )
}

function hasPoints(value: unknown): value is { points: MonitoringTrendPoint[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { points?: unknown }).points)
  )
}

export async function fetchMonitoringSites(token: string | null): Promise<MonitoringSite[]> {
  const response = await apiFetch<unknown>('/monitoring/sites', {}, token)
  return hasItems<MonitoringSite>(response) ? response.items : []
}

export async function fetchMonitoringTargets(token: string | null): Promise<MonitoringTarget[]> {
  const response = await apiFetch<unknown>('/monitoring/targets', {}, token)
  return hasItems<MonitoringTarget>(response) ? response.items : []
}

export async function fetchMonitoringMetricTypes(token: string | null): Promise<MonitoringMetricType[]> {
  const response = await apiFetch<unknown>('/monitoring/metric-types', {}, token)
  return hasItems<MonitoringMetricType>(response) ? response.items : []
}

export async function fetchMonitoringLatest(
  token: string | null,
  targetId: number,
): Promise<MonitoringLatestItem[]> {
  const response = await apiFetch<unknown>(`/monitoring/latest?target_id=${targetId}`, {}, token)
  return hasItems<MonitoringLatestItem>(response) ? response.items : []
}

export async function fetchMonitoringTrends(
  token: string | null,
  params: {
    targetId: number
    parameter: string
    resolution: string
    aggregation: MonitoringTrendAggregation
    limit: number
    from?: string
    to?: string
    signal?: AbortSignal
  },
): Promise<MonitoringTrendPoint[]> {
  const query = new URLSearchParams({
    target_id: String(params.targetId),
    parameter: params.parameter,
    resolution: params.resolution,
    aggregation: params.aggregation,
    limit: String(params.limit),
  })
  if (params.from) query.set('from', params.from)
  if (params.to) query.set('to', params.to)
  const response = await apiFetch<unknown>(
    `/monitoring/trends?${query.toString()}`,
    { signal: params.signal },
    token,
  )
  return hasPoints(response) ? response.points : []
}

export async function fetchBaselineAnalysis(
  token: string | null,
  params: {
    factoryBaselineKw?: number
    baselineMode?: BaselineMode
    customBaselineKw?: number
    scope: BaselineScope
    siteIds?: number[]
    from: string
    to: string
    resolution: BaselineResolution
    signal?: AbortSignal
  },
): Promise<BaselineAnalysisResponse> {
  const query = new URLSearchParams({
    scope: params.scope,
    baseline_mode: params.baselineMode ?? 'calculated',
    from: params.from,
    to: params.to,
    resolution: params.resolution,
  })
  if (params.factoryBaselineKw != null) query.set('factory_baseline_kw', String(params.factoryBaselineKw))
  if (params.customBaselineKw != null) query.set('custom_baseline_kw', String(params.customBaselineKw))
  for (const siteId of params.siteIds ?? []) query.append('site_ids', String(siteId))
  return apiFetch<BaselineAnalysisResponse>(
    `/monitoring/analysis/baseline?${query.toString()}`,
    { signal: params.signal },
    token,
  )
}

export async function fetchGrafanaDashboardResolution(
  token: string | null,
  params: {
    scopeName: string
    scopeType: GrafanaDashboardResolution['scope_type']
    signal?: AbortSignal
  },
): Promise<GrafanaDashboardResolution> {
  const query = new URLSearchParams({
    scope_name: params.scopeName,
    scope_type: params.scopeType,
  })
  return apiFetch<GrafanaDashboardResolution>(
    `/monitoring/grafana/resolve-dashboard?${query.toString()}`,
    { signal: params.signal },
    token,
  )
}

export async function fetchGrafanaDashboardTest(
  token: string | null,
  uid: string,
): Promise<GrafanaDashboardTestResponse> {
  const query = new URLSearchParams({ uid })
  return apiFetch<GrafanaDashboardTestResponse>(
    `/monitoring/grafana/test-dashboard?${query.toString()}`,
    {},
    token,
  )
}

export async function fetchGrafanaQuery(
  token: string | null,
  payload: any,
): Promise<any> {
  return apiFetch<any>('/monitoring/grafana/query', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, token)
}
