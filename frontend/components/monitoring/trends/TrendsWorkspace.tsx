'use client'

import dynamic from 'next/dynamic'
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'

import StickyDashboardTopBar from '@/components/monitoring/dashboard-builder/StickyDashboardTopBar'
import { classifyMonitoringSites, selectPrimaryMonitoringTarget } from '@/components/monitoring/siteClassification'
import { useMonitoringScope } from '@/components/monitoring/MonitoringScopeContext'
import { getToken } from '@/lib/auth'
import {
  fetchMonitoringMetricTypes,
  fetchMonitoringSites,
  fetchMonitoringTargets,
  fetchMonitoringTrends,
  type MonitoringMetricType,
  type MonitoringSite,
  type MonitoringTarget,
  type MonitoringTrendAggregation,
  type MonitoringTrendPoint,
} from '@/lib/monitoringApi'

import styles from './TrendsWorkspace.module.css'
import type { BrushSelection, ChartTimezone, TrendChartSeries } from './TrendsChart'

const TrendsChart = dynamic(() => import('./TrendsChart'), {
  ssr: false,
  loading: () => <div className={styles.chartLoading}><div className={styles.skeleton} /></div>,
})

type Mode = 'dashboard' | 'compare'
type ScopeType = 'site' | 'substation' | 'main_substation'
type ScopeCategory = 'all' | ScopeType
type Phase = 'l1' | 'l2' | 'l3'

interface ScopeItem {
  key: string
  id: number
  siteId: number
  targetId?: number
  type: ScopeType
  name: string
  location?: string | null
}

interface TimeRange { from: Date; to: Date; label: string }
interface SeriesResult { scope: ScopeItem; points: MonitoringTrendPoint[]; error?: string }
interface DisplaySeries extends SeriesResult {
  key: string
  dataKey: string
  name: string
  color: string
  phase?: Phase
  strokeDasharray?: string
}
interface SeriesStats {
  current: number | null
  average: number | null
  peak: number | null
  minimum: number | null
  change: number | null
  unit: string
  sampleCount: number
  coverage: number
  firstTimestamp: string | null
  lastTimestamp: string | null
}

const TIMEZONE: ChartTimezone = 'Asia/Tehran'
const TEHRAN_OFFSET = '+03:30'
const SERIES_COLORS = ['#2563EB', '#0F3D91', '#F97316', '#06B6D4', '#7C3AED'] as const
const PHASES: Phase[] = ['l1', 'l2', 'l3']
const PHASE_COLORS: Record<Phase, string> = { l1: '#0891B2', l2: '#D97706', l3: '#7C3AED' }
const PHASE_DASHES: Record<Phase, string | undefined> = { l1: undefined, l2: '8 4', l3: '3 4' }
const AGGREGATION_OPTIONS: Array<{ value: MonitoringTrendAggregation; label: string }> = [
  { value: 'average', label: 'Average' },
  { value: 'min', label: 'Minimum' },
  { value: 'max', label: 'Maximum' },
]
const FALLBACK_METRICS: MonitoringMetricType[] = [
  { label: 'Active Power', parameter: 'active_power', unit: 'kW', tag_count: 0 },
  { label: 'Current', parameter: 'current', unit: 'A', tag_count: 0 },
  { label: 'Voltage', parameter: 'voltage', unit: 'V', tag_count: 0 },
  { label: 'Active Energy', parameter: 'active_energy', unit: 'kWh', tag_count: 0 },
  { label: 'Reactive Energy', parameter: 'reactive_energy', unit: 'kVArh', tag_count: 0 },
  { label: 'Inductive Power', parameter: 'inductive_power', unit: 'kVAr', tag_count: 0 },
  { label: 'Power Factor', parameter: 'power_factor', unit: '', tag_count: 0 },
]
const QUICK_RANGES = [
  { label: 'Last 15 minutes', milliseconds: 15 * 60_000 },
  { label: 'Last 30 minutes', milliseconds: 30 * 60_000 },
  { label: 'Last 1 hour', milliseconds: 60 * 60_000 },
  { label: 'Last 3 hours', milliseconds: 3 * 60 * 60_000 },
  { label: 'Last 6 hours', milliseconds: 6 * 60 * 60_000 },
  { label: 'Last 12 hours', milliseconds: 12 * 60 * 60_000 },
  { label: 'Last 24 hours', milliseconds: 24 * 60 * 60_000 },
  { label: 'Last 7 days', milliseconds: 7 * 24 * 60 * 60_000 },
  { label: 'Last 30 days', milliseconds: 30 * 24 * 60 * 60_000 },
  { label: 'Last 90 days', milliseconds: 90 * 24 * 60 * 60_000 },
] as const
const REFRESH_OPTIONS = [
  { label: 'Off', seconds: 0 },
  { label: '5 seconds', seconds: 5 },
  { label: '10 seconds', seconds: 10 },
  { label: '30 seconds', seconds: 30 },
  { label: '1 minute', seconds: 60 },
  { label: '5 minutes', seconds: 300 },
  { label: '15 minutes', seconds: 900 },
  { label: '30 minutes', seconds: 1800 },
  { label: '1 hour', seconds: 3600 },
] as const
const INTERVAL_MS: Record<string, number> = { '1m': 60_000, '1h': 3_600_000, '1d': 86_400_000 }

function scopeTypeLabel(type: ScopeType): string {
  if (type === 'site') return 'Site'
  if (type === 'substation') return 'Substation'
  return 'Main Substation CB (JK)'
}

function isPhaseMetric(parameter: string): boolean {
  return ['current', 'current_a', 'voltage', 'voltage_v'].includes(parameter.toLowerCase())
}

function phaseFromParameter(parameter: string | null | undefined): Phase | null {
  const match = (parameter ?? '').toLowerCase().match(/(?:^|_)l([123])(?:_|$)/)
  return match ? `l${match[1]}` as Phase : null
}

function phaseLabel(phase: Phase): string {
  return phase.toUpperCase()
}

function formatNumber(value: number | null, unit = ''): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const maximumFractionDigits = abs >= 100 ? 0 : abs >= 10 ? 1 : 2
  return `${value.toLocaleString(undefined, { maximumFractionDigits })}${unit ? ` ${unit}` : ''}`
}

function formatDateTime(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: TIMEZONE,
  }).format(date)
}

function formatAge(value: string): string {
  const delta = Math.max(0, Date.now() - new Date(value).getTime())
  if (delta < 60_000) return '< 1 min'
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)} min`
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)} hr`
  return `${Math.floor(delta / 86_400_000)} d`
}

function toTehranInput(date: Date): string {
  return new Date(date.getTime() + 3.5 * 60 * 60_000).toISOString().slice(0, 16)
}

function fromTehranInput(value: string): Date {
  return new Date(`${value}:00${TEHRAN_OFFSET}`)
}

function statsFor(points: MonitoringTrendPoint[], fallbackUnit: string, range: TimeRange, interval: string): SeriesStats {
  const usable = points.filter(point => Number.isFinite(point.value))
  const expected = Math.min(2000, Math.floor((range.to.getTime() - range.from.getTime()) / INTERVAL_MS[interval]) + 1)
  const coverage = expected > 0 ? Math.min(100, (usable.length / expected) * 100) : 0
  if (usable.length === 0) return { current: null, average: null, peak: null, minimum: null, change: null, unit: fallbackUnit, sampleCount: 0, coverage: 0, firstTimestamp: null, lastTimestamp: null }
  const values = usable.map(point => point.value)
  const current = values[values.length - 1]
  return {
    current,
    average: values.reduce((sum, value) => sum + value, 0) / values.length,
    peak: Math.max(...values),
    minimum: Math.min(...values),
    change: values.length > 1 ? current - values[0] : null,
    unit: usable.find(point => point.unit)?.unit ?? fallbackUnit,
    sampleCount: usable.length,
    coverage,
    firstTimestamp: usable[0].timestamp,
    lastTimestamp: usable[usable.length - 1].timestamp,
  }
}

function qualityLabel(quality: string | null | undefined): string {
  if (!quality) return 'Unknown'
  if (/^\d+$/.test(quality)) return `${quality} good samples`
  return quality
}

function Icon({ name, size = 18 }: { name: 'scope' | 'calendar' | 'refresh' | 'share' | 'download' | 'check'; size?: number }) {
  const paths = {
    scope: <><path d="M4 21V9l5 3V8l5 3V5l6 3v13"/><path d="M2 21h20"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
    refresh: <><path d="M20 6v5h-5"/><path d="M4 18v-5h5"/><path d="M18.7 9A7 7 0 0 0 6.1 6.1L4 8M5.3 15A7 7 0 0 0 17.9 17.9L20 16"/></>,
    share: <><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/></>,
    download: <><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

export default function TrendsWorkspace() {
  const monitoringScope = useMonitoringScope()
  const [mode, setMode] = useState<Mode>('dashboard')
  const [metrics, setMetrics] = useState<MonitoringMetricType[]>(FALLBACK_METRICS)
  const [metric, setMetric] = useState('active_power')
  const [aggregation, setAggregation] = useState<MonitoringTrendAggregation>('average')
  const [selectedPhases, setSelectedPhases] = useState<Phase[]>(PHASES)
  const [interval, setIntervalValue] = useState('1m')
  const [refreshSeconds, setRefreshSeconds] = useState(30)
  const [range, setRange] = useState<TimeRange>(() => { const to = new Date(); return { from: new Date(to.getTime() - 24 * 60 * 60_000), to, label: 'Last 24 hours' } })
  const [scopes, setScopes] = useState<ScopeItem[]>([])
  const [selectedScopes, setSelectedScopes] = useState<ScopeItem[]>([])
  const [series, setSeries] = useState<SeriesResult[]>([])
  const [directoryLoading, setDirectoryLoading] = useState(true)
  const [trendLoading, setTrendLoading] = useState(false)
  const [directoryError, setDirectoryError] = useState<string | null>(null)
  const [trendError, setTrendError] = useState<string | null>(null)
  const [scopeSearch, setScopeSearch] = useState('')
  const [scopeCategory, setScopeCategory] = useState<ScopeCategory>('all')
  const deferredScopeSearch = useDeferredValue(scopeSearch)
  const [scopeLimitMessage, setScopeLimitMessage] = useState<string | null>(null)
  const [actionNotice, setActionNotice] = useState<string | null>(null)
  const [directoryRetry, setDirectoryRetry] = useState(0)
  const [refreshNonce, setRefreshNonce] = useState(0)
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null)
  const [urlReady, setUrlReady] = useState(false)
  const [brushRange, setBrushRange] = useState<BrushSelection>({})
  const [rangeHistory, setRangeHistory] = useState<TimeRange[]>([])
  const scopeDialogRef = useRef<HTMLDialogElement>(null)
  const timeDialogRef = useRef<HTMLDialogElement>(null)
  const requestedScopeKeys = useRef<string[]>([])
  const requestActive = useRef(false)
  const requestGeneration = useRef(0)
  const actionNoticeTimer = useRef<number | null>(null)
  const [draftFrom, setDraftFrom] = useState(() => toTehranInput(range.from))
  const [draftTo, setDraftTo] = useState(() => toTehranInput(range.to))
  const [dateError, setDateError] = useState<string | null>(null)

  const selectedMetric = metrics.find(item => item.parameter === metric) ?? FALLBACK_METRICS[0]
  const selectedUnit = selectedMetric.unit ?? ''
  const phaseMetric = isPhaseMetric(metric)
  const aggregationLabel = AGGREGATION_OPTIONS.find(option => option.value === aggregation)?.label ?? 'Average'
  const queryScopes = useMemo(() => mode === 'dashboard' ? selectedScopes.slice(0, 1) : selectedScopes.filter(scope => scope.type === 'site'), [mode, selectedScopes])
  const canQuery = queryScopes.length > 0 && (mode === 'dashboard' || queryScopes.length >= 2)
  const queryScopeKey = queryScopes.map(scope => scope.key).join('|')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('mode') === 'compare') setMode('compare')
    if (params.get('metric')) setMetric(params.get('metric')!)
    const requestedAggregation = params.get('aggregation')
    if (AGGREGATION_OPTIONS.some(option => option.value === requestedAggregation)) setAggregation(requestedAggregation as MonitoringTrendAggregation)
    const requestedPhases = (params.get('lines') ?? '').split(',').filter((phase): phase is Phase => PHASES.includes(phase as Phase))
    if (requestedPhases.length > 0) setSelectedPhases(requestedPhases)
    const requestedInterval = params.get('interval')
    if (['1m', '1h', '1d'].includes(requestedInterval ?? '')) setIntervalValue(requestedInterval!)
    const requestedRefresh = Number(params.get('refresh'))
    if (REFRESH_OPTIONS.some(option => option.seconds === requestedRefresh)) setRefreshSeconds(requestedRefresh)
    const fromDate = new Date(params.get('from') ?? '')
    const toDate = new Date(params.get('to') ?? '')
    if (!Number.isNaN(fromDate.getTime()) && !Number.isNaN(toDate.getTime()) && fromDate < toDate) setRange({ from: fromDate, to: toDate, label: 'Custom range' })
    requestedScopeKeys.current = (params.get('scopes') ?? '').split(',').filter(Boolean)
    setUrlReady(true)
  }, [])

  useEffect(() => () => {
    if (actionNoticeTimer.current !== null) window.clearTimeout(actionNoticeTimer.current)
  }, [])

  useEffect(() => {
    if (!urlReady) return
    const token = getToken()
    if (!token) { setDirectoryLoading(false); setDirectoryError('Sign in to load monitoring scopes.'); return }
    let cancelled = false
    setDirectoryLoading(true)
    Promise.all([
      fetchMonitoringSites(token),
      fetchMonitoringTargets(token),
      fetchMonitoringMetricTypes(token).catch(() => FALLBACK_METRICS),
    ])
      .then(([siteItems, targetItems, metricItems]) => {
        if (cancelled) return
        const availableMetrics = metricItems.length > 0 ? metricItems : FALLBACK_METRICS
        setMetrics(availableMetrics)
        setMetric(current => availableMetrics.some(item => item.parameter === current) ? current : availableMetrics[0].parameter)
        const activeSites = siteItems.filter(item => item.is_active !== false && item.name)
        const activeTargets = targetItems.filter(item => item.is_active !== false)
        const targetsBySite = new Map<number, MonitoringTarget[]>()
        for (const target of activeTargets) {
          const siteTargets = targetsBySite.get(target.site_id) ?? []
          siteTargets.push(target)
          targetsBySite.set(target.site_id, siteTargets)
        }
        const classified = classifyMonitoringSites(activeSites)
        const buildScopes = (items: MonitoringSite[], type: ScopeType): ScopeItem[] => items.map(site => ({ key: `${type}-${site.id}`, id: site.id, siteId: site.id, targetId: selectPrimaryMonitoringTarget(site, targetsBySite.get(site.id) ?? [])?.id, type, name: site.name, location: site.location }))
        const nextScopes = [...buildScopes(classified.sites, 'site'), ...buildScopes(classified.substations, 'substation'), ...buildScopes(classified.mainSubstation, 'main_substation')]
        setScopes(nextScopes)
        const requested = requestedScopeKeys.current.map(key => nextScopes.find(scope => scope.key === key)).filter((scope): scope is ScopeItem => Boolean(scope))
        const requestedForMode = new URLSearchParams(window.location.search).get('mode') === 'compare' ? requested.filter(scope => scope.type === 'site') : requested
        const defaultScope = nextScopes.find(scope => scope.type === 'site') ?? nextScopes[0]
        setSelectedScopes(requestedForMode.length > 0 ? requestedForMode.slice(0, 5) : defaultScope ? [defaultScope] : [])
        setDirectoryError(nextScopes.length === 0 ? 'No active monitoring scopes are available.' : null)
      })
      .catch(error => { if (!cancelled) setDirectoryError(error instanceof Error ? error.message : 'Monitoring scopes could not be loaded.') })
      .finally(() => { if (!cancelled) setDirectoryLoading(false) })
    return () => { cancelled = true }
  }, [directoryRetry, urlReady])

  useEffect(() => {
    if (!urlReady || scopes.length === 0) return
    const params = new URLSearchParams(window.location.search)
    params.set('mode', mode)
    params.set('scopes', selectedScopes.map(scope => scope.key).join(','))
    params.set('metric', metric)
    params.set('aggregation', aggregation)
    params.set('lines', selectedPhases.join(','))
    params.set('from', range.from.toISOString())
    params.set('to', range.to.toISOString())
    params.set('interval', interval)
    params.set('refresh', String(refreshSeconds))
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`)
  }, [aggregation, interval, metric, mode, range, refreshSeconds, scopes.length, selectedPhases, selectedScopes, urlReady])

  useEffect(() => {
    const token = getToken()
    if (!token || !canQuery) {
      setSeries([])
      setTrendError(mode === 'compare' && queryScopes.length < 2 ? null : 'Choose a monitoring scope to load its trend.')
      return
    }
    const controller = new AbortController()
    const generation = ++requestGeneration.current
    requestActive.current = true
    setTrendLoading(true)
    setTrendError(null)
    setBrushRange({})
    Promise.all(queryScopes.map(async scope => {
      if (!scope.targetId) return { scope, points: [], error: 'No telemetry target is mapped to this scope.' }
      try {
        const points = await fetchMonitoringTrends(token, { targetId: scope.targetId, parameter: metric, resolution: interval, aggregation, limit: phaseMetric ? 6000 : 2000, from: range.from.toISOString(), to: range.to.toISOString(), signal: controller.signal })
        return { scope, points, error: points.length === 0 ? 'No samples in this time range.' : undefined }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error
        return { scope, points: [], error: error instanceof Error ? error.message : 'Trend query failed.' }
      }
    }))
      .then(results => {
        if (generation !== requestGeneration.current) return
        setSeries(results)
        if (results.every(result => result.points.length === 0)) setTrendError('No trend samples are available for the selected scope and time range.')
        setLastRefreshed(new Date())
      })
      .catch(error => {
        if (generation !== requestGeneration.current) return
        if (!(error instanceof DOMException && error.name === 'AbortError')) setTrendError(error instanceof Error ? error.message : 'Trend data could not be loaded.')
      })
      .finally(() => {
        if (generation !== requestGeneration.current) return
        requestActive.current = false
        setTrendLoading(false)
      })
    return () => controller.abort()
  }, [aggregation, canQuery, interval, metric, mode, phaseMetric, queryScopeKey, range.from.getTime(), range.to.getTime(), refreshNonce])

  useEffect(() => {
    if (refreshSeconds <= 0) return
    const refresh = () => { if (document.visibilityState === 'visible' && !requestActive.current) setRefreshNonce(value => value + 1) }
    const timer = window.setInterval(refresh, refreshSeconds * 1000)
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibilityChange) }
  }, [refreshSeconds])

  const scopeCounts = useMemo(() => ({
    site: scopes.filter(scope => scope.type === 'site').length,
    substation: scopes.filter(scope => scope.type === 'substation').length,
    main_substation: scopes.filter(scope => scope.type === 'main_substation').length,
  }), [scopes])
  const comparableSiteCount = useMemo(() => scopes.filter(scope => scope.type === 'site' && scope.targetId).length, [scopes])

  const groupedScopes = useMemo(() => {
    const query = deferredScopeSearch.trim().toLowerCase()
    const visible = scopes.filter(scope => {
      const modeMatches = mode !== 'compare' || scope.type === 'site'
      const categoryMatches = scopeCategory === 'all' || scope.type === scopeCategory
      const searchMatches = !query || `${scope.name} ${scope.location ?? ''}`.toLowerCase().includes(query)
      return modeMatches && categoryMatches && searchMatches
    })
    return [
      { type: 'site' as const, label: 'Sites', items: visible.filter(scope => scope.type === 'site') },
      { type: 'substation' as const, label: 'Substations', items: visible.filter(scope => scope.type === 'substation') },
      { type: 'main_substation' as const, label: 'Main Substation CBs (JKs)', items: visible.filter(scope => scope.type === 'main_substation') },
    ]
  }, [deferredScopeSearch, mode, scopeCategory, scopes])

  const displaySeries = useMemo<DisplaySeries[]>(() => series.flatMap<DisplaySeries>((result, scopeIndex): DisplaySeries[] => {
    if (!phaseMetric) return [{
      ...result,
      key: result.scope.key,
      dataKey: `series_${result.scope.id}`,
      name: result.scope.name,
      color: SERIES_COLORS[scopeIndex % SERIES_COLORS.length],
    }]

    return selectedPhases.map(phase => ({
      ...result,
      key: `${result.scope.key}-${phase}`,
      dataKey: `series_${result.scope.id}_${phase}`,
      name: mode === 'dashboard' ? phaseLabel(phase) : `${result.scope.name} · ${phaseLabel(phase)}`,
      color: mode === 'dashboard' ? PHASE_COLORS[phase] : SERIES_COLORS[scopeIndex % SERIES_COLORS.length],
      phase,
      strokeDasharray: mode === 'compare' ? PHASE_DASHES[phase] : undefined,
      points: result.points.filter(point => phaseFromParameter(point.parameter) === phase),
    }))
  }), [mode, phaseMetric, selectedPhases, series])

  const validSeries = useMemo(() => displaySeries.filter(result => result.points.length > 0), [displaySeries])

  const chartRows = useMemo(() => {
    const rows = new Map<number, Record<string, number | string>>()
    for (const result of validSeries) for (const point of result.points) {
      const timestamp = new Date(point.timestamp).getTime()
      if (!Number.isFinite(timestamp)) continue
      const row = rows.get(timestamp) ?? { timestamp }
      row[result.dataKey] = point.value
      rows.set(timestamp, row)
    }
    return Array.from(rows.values()).sort((a, b) => Number(a.timestamp) - Number(b.timestamp))
  }, [validSeries])

  const analytics = useMemo(() => {
    const summaries = displaySeries.map(display => ({ display, stats: statsFor(display.points, selectedUnit, range, interval) }))
    const latestValues = summaries.filter(summary => summary.stats.current !== null).map(summary => ({ display: summary.display, value: summary.stats.current as number }))
    const highest = latestValues.length > 0 ? latestValues.reduce((candidate, item) => item.value > candidate.value ? item : candidate) : null
    const lowest = latestValues.length > 0 ? latestValues.reduce((candidate, item) => item.value < candidate.value ? item : candidate) : null
    return {
      seriesSummaries: summaries,
      primaryStats: summaries.find(summary => summary.stats.sampleCount > 0)?.stats ?? statsFor([], selectedUnit, range, interval),
      primarySeriesName: summaries.find(summary => summary.stats.sampleCount > 0)?.display.name ?? null,
      highestLatest: highest,
      lowestLatest: lowest,
      averageLatest: latestValues.length > 0 ? latestValues.reduce((sum, item) => sum + item.value, 0) / latestValues.length : null,
      latestSpread: highest && lowest ? highest.value - lowest.value : null,
      averageCoverage: summaries.length > 0 ? summaries.reduce((sum, item) => sum + item.stats.coverage, 0) / summaries.length : 0,
    }
  }, [displaySeries, interval, range, selectedUnit])
  const { seriesSummaries, primaryStats, primarySeriesName, highestLatest, lowestLatest, averageLatest, latestSpread, averageCoverage } = analytics
  const spanMs = range.to.getTime() - range.from.getTime()
  const chartSeries = useMemo<TrendChartSeries[]>(() => validSeries.map(result => ({ key: result.key, dataKey: result.dataKey, name: result.name, color: result.color, strokeDasharray: result.strokeDasharray })), [validSeries])
  const latestRows = useMemo(() => series.flatMap(result => result.points.slice(-24).map(point => ({ scope: result.scope, point }))).sort((a, b) => new Date(b.point.timestamp).getTime() - new Date(a.point.timestamp).getTime()).slice(0, 24), [series])

  const selectMode = (nextMode: Mode) => {
    setMode(nextMode)
    if (nextMode === 'dashboard' && selectedScopes.length > 1) setSelectedScopes(selectedScopes.slice(0, 1))
    if (nextMode === 'compare') {
      const selectedSites = selectedScopes.filter(scope => scope.type === 'site')
      setSelectedScopes(selectedSites)
      setScopeCategory('site')
      if (selectedSites.length < 2) scopeDialogRef.current?.showModal()
    }
  }

  const togglePhase = (phase: Phase) => {
    setSelectedPhases(current => {
      if (!current.includes(phase)) return PHASES.filter(item => item === phase || current.includes(item))
      if (current.length === 1) return current
      return current.filter(item => item !== phase)
    })
  }

  const toggleScope = (scope: ScopeItem) => {
    setScopeLimitMessage(null)
    if (mode === 'dashboard') { setSelectedScopes([scope]); scopeDialogRef.current?.close(); return }
    if (scope.type !== 'site') return
    setSelectedScopes(current => {
      if (current.some(item => item.key === scope.key)) return current.filter(item => item.key !== scope.key)
      if (current.length >= 5) { setScopeLimitMessage('You can compare up to 5 scopes. Remove one before adding another.'); return current }
      return [...current, scope]
    })
  }

  const setQuickRange = (label: string, milliseconds: number) => {
    const to = new Date()
    setRangeHistory(current => [...current.slice(-4), range])
    setRange({ from: new Date(to.getTime() - milliseconds), to, label })
    timeDialogRef.current?.close()
  }
  const openTimeDialog = () => { setDraftFrom(toTehranInput(range.from)); setDraftTo(toTehranInput(range.to)); setDateError(null); timeDialogRef.current?.showModal() }
  const applyAbsoluteRange = () => {
    const from = fromTehranInput(draftFrom)
    const to = fromTehranInput(draftTo)
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) { setDateError('Choose both a start and end date.'); return }
    if (from >= to) { setDateError('The end date must be later than the start date.'); return }
    setRangeHistory(current => [...current.slice(-4), range])
    setRange({ from, to, label: 'Custom range' })
    timeDialogRef.current?.close()
  }
  const applyBrushZoom = () => {
    if (brushRange.startIndex === undefined || brushRange.endIndex === undefined || chartRows.length === 0) return
    const start = chartRows[brushRange.startIndex]
    const end = chartRows[brushRange.endIndex]
    if (!start || !end) return
    setRangeHistory(current => [...current.slice(-4), range])
    setRange({ from: new Date(Number(start.timestamp)), to: new Date(Number(end.timestamp)), label: 'Chart selection' })
    setBrushRange({})
  }
  const restoreRange = () => setRangeHistory(current => { const previous = current[current.length - 1]; if (previous) setRange(previous); return current.slice(0, -1) })

  const showActionNotice = useCallback((message: string) => {
    setActionNotice(message)
    if (actionNoticeTimer.current !== null) window.clearTimeout(actionNoticeTimer.current)
    actionNoticeTimer.current = window.setTimeout(() => setActionNotice(null), 2400)
  }, [])
  const downloadCsv = useCallback(() => {
    if (series.length === 0) return
    const rows = ['scope,asset_type,metric_type,opc_tag,interval,timestamp,value,unit,quality']
    for (const result of series) for (const point of result.points) rows.push([result.scope.name, scopeTypeLabel(result.scope.type), selectedMetric.parameter, point.parameter ?? '', interval, point.timestamp, String(point.value), point.unit ?? selectedUnit, point.quality ?? ''].map(value => `"${String(value).replaceAll('"', '""')}"`).join(','))
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `sonergy-${selectedMetric.parameter}-${range.from.toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
    showActionNotice('CSV exported')
  }, [interval, range.from, selectedMetric, selectedUnit, series, showActionNotice])
  const copyShareLink = useCallback(async () => {
    try { await navigator.clipboard.writeText(window.location.href); showActionNotice('Link copied') }
    catch { window.prompt('Copy this link', window.location.href) }
  }, [showActionNotice])

  const primaryScope = selectedScopes[0]
  const selectedLabel = selectedScopes.length === 0 ? 'Choose scope' : mode === 'dashboard' ? primaryScope.name : `${queryScopes.length} sites selected`
  const selectedType = mode === 'dashboard' && primaryScope ? scopeTypeLabel(primaryScope.type) : mode === 'compare' ? 'Production sites' : 'Site · Substation · Main CB'

  const modeTabs = <div className={styles.topBarActions}>
    {monitoringScope.siteScoped && <span className={styles.scopeLockBadge}><Icon name="scope" size={15} />Assigned sites only</span>}
    <div className={styles.modeTabs} role="tablist" aria-label="Trend workspace mode">
      <button className={styles.modeButton} data-active={mode === 'dashboard'} role="tab" aria-selected={mode === 'dashboard'} onClick={() => selectMode('dashboard')}>Trends</button>
      <button className={styles.modeButton} data-active={mode === 'compare'} role="tab" aria-selected={mode === 'compare'} disabled={!directoryLoading && comparableSiteCount < 2} title={!directoryLoading && comparableSiteCount < 2 ? 'At least two accessible sites are required' : undefined} onClick={() => selectMode('compare')}>Compare sites</button>
    </div>
  </div>

  return (
    <section className={styles.workspace} aria-labelledby="trends-title">
      <StickyDashboardTopBar title="Monitoring & Trends" factoryName={monitoringScope.siteName ? `${monitoringScope.factoryName} / ${monitoringScope.siteName}` : monitoringScope.factoryName} lastRefreshed={lastRefreshed ?? range.to} onReload={() => setRefreshNonce(value => value + 1)} showRefresh={false} actions={modeTabs} />
      <h1 className={styles.srOnly} id="trends-title">Monitoring &amp; Trends</h1>

      <div className={styles.toolbar} aria-label="Monitoring viewer options">
        <div className={styles.toolbarMain}>
          <div className={`${styles.control} ${styles.controlGrow}`}>
            <span className={styles.controlLabel}>{mode === 'dashboard' ? 'Monitoring scope' : 'Comparison scopes'}</span>
            <button className={`${styles.controlButton} ${styles.scopeTrigger}`} type="button" onClick={() => scopeDialogRef.current?.showModal()} disabled={directoryLoading}>
              <Icon name="scope"/>
              <span className={styles.scopeTriggerText}><span className={styles.controlValue}>{directoryLoading ? 'Loading scopes…' : selectedLabel}</span><span className={styles.scopeTriggerType}>{selectedType}</span></span>
              <span aria-hidden="true">⌄</span>
            </button>
          </div>
          <label className={styles.control}><span className={styles.controlLabel}>Metric</span><select className={styles.select} value={metric} onChange={event => setMetric(event.target.value)}>{metrics.map(item => <option key={item.parameter} value={item.parameter}>{item.label}{item.unit ? ` (${item.unit})` : ''}</option>)}</select></label>
          <div className={styles.control}><span className={styles.controlLabel}>Time range · Tehran</span><button className={styles.controlButton} type="button" onClick={openTimeDialog}><Icon name="calendar"/><span className={styles.controlValue}>{range.label}</span></button></div>
          <label className={styles.control}><span className={styles.controlLabel}>Interval</span><select className={styles.select} value={interval} onChange={event => setIntervalValue(event.target.value)}><option value="1m">1 minute</option><option value="1h">1 hour</option><option value="1d">1 day</option></select></label>
        </div>
        <div className={styles.toolbarActions}>
          <span className={styles.actionNotice} role="status" aria-live="polite">{actionNotice}</span>
          <label className={styles.control}><span className={styles.controlLabel}>Auto-refresh</span><select className={styles.select} value={refreshSeconds} onChange={event => setRefreshSeconds(Number(event.target.value))}>{REFRESH_OPTIONS.map(option => <option key={option.seconds} value={option.seconds}>{option.label}</option>)}</select></label>
          <button className={styles.iconButton} type="button" aria-label="Refresh trend data" title="Refresh trend data" data-loading={trendLoading} disabled={trendLoading} onClick={() => setRefreshNonce(value => value + 1)}><Icon name="refresh"/></button>
          {monitoringScope.canExport && <button className={styles.iconButton} type="button" aria-label="Download current data as CSV" title="Download CSV" disabled={series.length === 0} onClick={downloadCsv}><Icon name="download"/></button>}
          <button className={styles.iconButton} type="button" aria-label="Copy link to this view" title="Copy link" onClick={copyShareLink}><Icon name="share"/></button>
        </div>
      </div>

      <div className={styles.statusLine} aria-live="polite"><div className={styles.contextStatus}><span className={styles.statusDot} data-tone={trendError ? 'error' : trendLoading ? 'warning' : 'live'}/><strong>{queryScopes.map(scope => scope.name).join(' · ') || 'No scope selected'}</strong><span>· {formatDateTime(range.from)} – {formatDateTime(range.to)} · Tehran time</span></div><span>{lastRefreshed ? `Updated ${formatDateTime(lastRefreshed)}` : 'Waiting for data'}</span></div>
      {directoryError && <div className={styles.errorBanner} role="alert"><span>{directoryError}</span><button className={styles.bannerAction} type="button" onClick={() => setDirectoryRetry(value => value + 1)}>Retry</button></div>}
      {mode === 'compare' && queryScopes.length < 2 && <div className={styles.infoBanner}>Choose at least 2 production sites to compare their performance using the same metric and time range.</div>}
      {mode === 'compare' && <div className={styles.compareScopes} aria-label="Selected comparison sites">{queryScopes.map((scope, index) => <span className={styles.compareScope} key={scope.key}><span className={styles.compareScopeColor} style={{ background: SERIES_COLORS[index % SERIES_COLORS.length] }}/><span className={styles.compareScopeName}>{scope.name}</span><span className={styles.compareScopeType}>Site</span><button type="button" aria-label={`Remove ${scope.name} from comparison`} onClick={() => setSelectedScopes(current => current.filter(item => item.key !== scope.key))}>×</button></span>)}{queryScopes.length < 5 && <button className={styles.addComparisonButton} type="button" onClick={() => { setScopeCategory('site'); scopeDialogRef.current?.showModal() }}><span aria-hidden="true">+</span> Add site</button>}</div>}

      <section className={styles.chartPanel} aria-labelledby="primary-chart-title">
        <div className={styles.chartHeader}>
          <div>
            <h3 className={styles.chartTitle} id="primary-chart-title">{selectedMetric.label}{selectedUnit ? ` (${selectedUnit})` : ''}</h3>
            <div className={styles.chartMeta}>{mode === 'compare' ? `${queryScopes.length} aligned scopes` : primaryScope ? scopeTypeLabel(primaryScope.type) : 'No scope'} · {aggregationLabel} per {interval} interval · Tehran time</div>
          </div>
          <div className={styles.chartHeaderControls}>
            <div className={styles.plotControls} aria-label="Plot controls">
              <div className={styles.plotControlGroup}>
                <span className={styles.plotControlLabel}>Plot values</span>
                <div className={styles.segmentedControl}>
                  {AGGREGATION_OPTIONS.map(option => <button key={option.value} type="button" aria-pressed={aggregation === option.value} onClick={() => setAggregation(option.value)}>{option.label}</button>)}
                </div>
              </div>
              {phaseMetric && <div className={styles.plotControlGroup}>
                <span className={styles.plotControlLabel}>Visible lines</span>
                <div className={styles.segmentedControl}>
                  {PHASES.map(phase => { const selected = selectedPhases.includes(phase); return <button key={phase} type="button" aria-pressed={selected} aria-label={`${selected ? 'Hide' : 'Show'} ${phaseLabel(phase)} line`} disabled={selected && selectedPhases.length === 1} onClick={() => togglePhase(phase)}><i className={styles.phaseSwatch} style={{ background: PHASE_COLORS[phase] }} />{phaseLabel(phase)}</button> })}
                </div>
              </div>}
            </div>
            <div className={styles.chartActions}>{rangeHistory.length > 0 && <button className={styles.textButton} type="button" onClick={restoreRange}>Back</button>}{brushRange.startIndex !== undefined && brushRange.endIndex !== undefined && <button className={styles.textButton} type="button" onClick={applyBrushZoom}>Zoom to selection</button>}</div>
          </div>
        </div>
        {validSeries.length > 0 && <div className={styles.legend} aria-label="Chart series">{validSeries.map(result => <span className={styles.legendItem} key={result.key}><span className={styles.legendLine} style={{ background: result.color }}/>{result.name}</span>)}</div>}
        {trendLoading && chartRows.length === 0 ? <div className={styles.chartEmpty}><div className={styles.skeleton} style={{ width: '92%', height: 300 }}/></div> : chartRows.length === 0 ? <div className={styles.chartEmpty}><div className={styles.emptyInner}><h3>{canQuery ? 'No trend data in this range' : mode === 'compare' ? 'Choose sites to compare' : 'Choose a monitoring scope'}</h3><p>{trendError ?? (mode === 'compare' ? 'Select 2–5 sites, then use one shared metric and time range.' : 'Use the scope control above to load operational telemetry.')}</p></div></div> : <TrendsChart rows={chartRows} series={chartSeries} unit={selectedUnit} timezone={TIMEZONE} spanMs={spanMs} onBrushChange={setBrushRange}/>}
        {mode === 'compare' ? <div className={styles.insightsBand} aria-label="Comparison insights"><Insight label="Series" value={String(validSeries.length)} detail={`${queryScopes.length} selected`}/><Insight label="Highest latest" value={formatNumber(highestLatest?.value ?? null, selectedUnit)} detail={highestLatest?.display.name ?? 'No sample'}/><Insight label="Lowest latest" value={formatNumber(lowestLatest?.value ?? null, selectedUnit)} detail={lowestLatest?.display.name ?? 'No sample'}/><Insight label="Average latest" value={formatNumber(averageLatest, selectedUnit)} detail="Across visible series"/><Insight label="Latest spread" value={formatNumber(latestSpread, selectedUnit)} detail="Highest minus lowest" orange/><Insight label="Data coverage" value={`${averageCoverage.toFixed(0)}%`} detail="Average across series" orange={averageCoverage < 90}/></div> : <div className={styles.insightsBand} aria-label="Trend insights"><Insight label="Latest" value={formatNumber(primaryStats.current, primaryStats.unit)} detail={primarySeriesName ?? 'No sample'}/><Insight label="Range average" value={formatNumber(primaryStats.average, primaryStats.unit)} detail={primarySeriesName ?? 'Selected range'}/><Insight label="Range maximum" value={formatNumber(primaryStats.peak, primaryStats.unit)} detail={primarySeriesName ?? 'Selected range'}/><Insight label="Range minimum" value={formatNumber(primaryStats.minimum, primaryStats.unit)} detail={primarySeriesName ?? 'Selected range'}/><Insight label="Change" value={formatNumber(primaryStats.change, primaryStats.unit)} detail="First to latest" orange/><Insight label="Samples" value={primaryStats.sampleCount.toLocaleString()} detail={`${primaryStats.coverage.toFixed(0)}% range coverage`} orange={primaryStats.coverage < 90}/></div>}
      </section>

      <section className={styles.dataSection} aria-labelledby="operational-data-title">
        <div className={styles.sectionHeader}><div><h3 className={styles.sectionTitle} id="operational-data-title">{mode === 'compare' ? 'Comparison operations' : 'Operational data'}</h3><p className={styles.sectionDescription}>{mode === 'compare' ? 'Aligned performance and data coverage for every visible series.' : 'Latest underlying OPC samples with asset, tag, quality, and freshness context.'}</p></div><span className={styles.sectionMeta}>{mode === 'compare' ? `${seriesSummaries.length} series` : `Latest ${latestRows.length} samples`}</span></div>
        <div className={styles.tableWrap}>{mode === 'compare' ? <table className={styles.table}><thead><tr><th>Series</th><th>Asset type</th><th className={styles.numeric}>Samples</th><th className={styles.numeric}>Coverage</th><th className={styles.numeric}>Latest</th><th className={styles.numeric}>Average</th><th className={styles.numeric}>Maximum</th><th className={styles.numeric}>Minimum</th><th className={styles.numeric}>Change</th><th>First sample</th><th>Last sample</th><th>Status</th></tr></thead><tbody>{seriesSummaries.length > 0 ? seriesSummaries.map(({ display, stats }) => <tr key={display.key}><td className={styles.scopeCell}>{display.name}</td><td>{scopeTypeLabel(display.scope.type)}</td><td className={styles.numeric}>{stats.sampleCount.toLocaleString()}</td><td className={styles.numeric}>{stats.coverage.toFixed(0)}%</td><td className={styles.numeric}>{formatNumber(stats.current, stats.unit)}</td><td className={styles.numeric}>{formatNumber(stats.average, stats.unit)}</td><td className={styles.numeric}>{formatNumber(stats.peak, stats.unit)}</td><td className={styles.numeric}>{formatNumber(stats.minimum, stats.unit)}</td><td className={styles.numeric}>{formatNumber(stats.change, stats.unit)}</td><td>{stats.firstTimestamp ? formatDateTime(stats.firstTimestamp) : '—'}</td><td>{stats.lastTimestamp ? formatDateTime(stats.lastTimestamp) : '—'}</td><td><span className={styles.quality}><span className={styles.statusDot} data-tone={stats.sampleCount > 0 ? 'live' : 'error'}/>{stats.sampleCount > 0 ? 'Available' : display.error ?? 'No data'}</span></td></tr>) : <tr><td colSpan={12}>Choose at least two scopes to compare.</td></tr>}</tbody></table> : <table className={styles.table}><thead><tr><th>Scope</th><th>Asset type</th><th>OPC tag</th><th>Metric type</th><th>Timestamp</th><th>Age</th><th className={styles.numeric}>{aggregationLabel} value</th><th>Unit</th><th>Quality</th><th>Interval</th></tr></thead><tbody>{latestRows.length > 0 ? latestRows.map(({ scope, point }, index) => <tr key={`${scope.key}-${point.timestamp}-${index}`}><td className={styles.scopeCell}>{scope.name}</td><td>{scopeTypeLabel(scope.type)}</td><td className={styles.tagCell}>{point.parameter ?? '—'}</td><td>{selectedMetric.label}</td><td>{formatDateTime(point.timestamp)}</td><td>{formatAge(point.timestamp)}</td><td className={styles.numeric}>{formatNumber(point.value)}</td><td>{point.unit ?? (selectedUnit || '—')}</td><td><span className={styles.quality}><span className={styles.statusDot} data-tone={(point.quality ?? '').toLowerCase().includes('bad') ? 'error' : 'live'}/>{qualityLabel(point.quality)}</span></td><td>{interval}</td></tr>) : <tr><td colSpan={10}>No samples to display for this range.</td></tr>}</tbody></table>}</div>
      </section>

      <dialog ref={scopeDialogRef} className={styles.dialog} onClose={() => { setScopeSearch(''); setScopeCategory('all'); setScopeLimitMessage(null) }}>
        <div className={styles.dialogLayout}>
          <div className={styles.dialogHeader}><div><h3 className={styles.dialogTitle}>{mode === 'compare' ? 'Add sites to compare' : 'Choose monitoring scope'}</h3><p className={styles.dialogDescription}>{mode === 'compare' ? 'Select 2–5 production sites. Every site uses the same metric, aggregation, and time range.' : 'Select one site, substation, or main substation CB (JK).'}</p></div><button className={styles.dialogClose} type="button" aria-label="Close scope picker" onClick={() => scopeDialogRef.current?.close()}>×</button></div>
          {mode === 'dashboard' && <div className={styles.scopeCategoryTabs} role="tablist" aria-label="Scope type"><button type="button" data-active={scopeCategory === 'all'} onClick={() => setScopeCategory('all')}>All <span>{scopes.length}</span></button><button type="button" data-active={scopeCategory === 'site'} onClick={() => setScopeCategory('site')}>Sites <span>{scopeCounts.site}</span></button><button type="button" data-active={scopeCategory === 'substation'} onClick={() => setScopeCategory('substation')}>Substations <span>{scopeCounts.substation}</span></button><button type="button" data-active={scopeCategory === 'main_substation'} onClick={() => setScopeCategory('main_substation')}>Main CBs (JKs) <span>{scopeCounts.main_substation}</span></button></div>}
          <div className={styles.dialogBody}><label className={styles.fieldLabel}>Search selected asset type<input className={styles.searchInput} value={scopeSearch} onChange={event => setScopeSearch(event.target.value)} placeholder="Search by name or location…" autoFocus/></label>{groupedScopes.map(group => group.items.length > 0 && <div className={styles.scopeGroup} key={group.type}><div className={styles.scopeGroupTitle}><span>{group.label}</span><span>{group.items.length}</span></div><div className={styles.scopeRows}>{group.items.map(scope => { const selected = selectedScopes.some(item => item.key === scope.key); return <button className={styles.scopeRow} data-selected={selected} type="button" key={scope.key} onClick={() => toggleScope(scope)}><span className={styles.scopeCheck}><Icon name="check" size={15}/></span><span className={styles.scopeRowText}><span className={styles.scopeName}>{scope.name}</span><span className={styles.scopeType}>{scopeTypeLabel(scope.type)}{scope.location ? ` · ${scope.location}` : ''}</span></span>{scope.targetId ? null : <span className={styles.scopeType}>No telemetry target</span>}</button>})}</div></div>)}{groupedScopes.every(group => group.items.length === 0) && <div className={styles.infoBanner} style={{ marginTop: 16 }}>No scopes match this category and search.</div>}{scopeLimitMessage && <p className={styles.limitMessage}>{scopeLimitMessage}</p>}</div>
          <div className={styles.dialogFooter}><span className={styles.sectionMeta}>{mode === 'compare' ? `${queryScopes.length}/5 sites selected · minimum 2` : 'Single selection'}</span><button className={styles.primaryButton} type="button" onClick={() => scopeDialogRef.current?.close()} disabled={mode === 'compare' && queryScopes.length < 2}>{mode === 'compare' ? 'Compare selected sites' : 'Done'}</button></div>
        </div>
      </dialog>

      <dialog ref={timeDialogRef} className={styles.dialog}>
        <div className={styles.dialogLayout}><div className={styles.dialogHeader}><div><h3 className={styles.dialogTitle}>Choose time range</h3><p className={styles.dialogDescription}>Use a quick range or choose exact Tehran dates and times.</p></div><button className={styles.dialogClose} type="button" aria-label="Close time picker" onClick={() => timeDialogRef.current?.close()}>×</button></div><div className={styles.dialogBody}><div className={styles.quickRanges}>{QUICK_RANGES.map(option => <button className={styles.quickRange} type="button" key={option.label} onClick={() => setQuickRange(option.label, option.milliseconds)}>{option.label.replace('Last ', '')}</button>)}</div><div className={styles.dateGrid}><label className={styles.fieldLabel}>From<input className={styles.dateInput} type="datetime-local" value={draftFrom} onChange={event => setDraftFrom(event.target.value)}/></label><label className={styles.fieldLabel}>To<input className={styles.dateInput} type="datetime-local" value={draftTo} onChange={event => setDraftTo(event.target.value)}/></label></div>{dateError && <p className={styles.dateError} role="alert">{dateError}</p>}</div><div className={styles.dialogFooter}><span className={styles.sectionMeta}>All dates are shown in Tehran time (UTC+03:30).</span><button className={styles.primaryButton} type="button" onClick={applyAbsoluteRange}>Apply time range</button></div></div>
      </dialog>
    </section>
  )
}

function Insight({ label, value, detail, orange = false }: { label: string; value: string; detail: string; orange?: boolean }) {
  return <div className={styles.insight}><div className={styles.insightLabel}>{label}</div><div className={`${styles.insightValue} ${orange ? styles.insightValueOrange : ''}`}>{value}</div><div className={styles.insightDetail}>{detail}</div></div>
}
