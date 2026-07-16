'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { getToken } from '@/lib/auth'
import { C } from '@/components/monitoring/monitoringColors'
import { useMonitoringScope } from '@/components/monitoring/MonitoringScopeContext'
import {
  fetchOverviewEnergyShares,
  fetchOverviewPowerTrend,
  fetchOverviewStability,
  fetchOverviewSummary,
  type DashboardTrendResponse,
  type FactoryOverviewSummary,
  type SiteEnergyShareListResponse,
  type StabilityResponse,
} from '@/lib/monitoringDashboardApi'

import styles from './FactoryPerformanceSection.module.css'

type RangeKey = '24h' | '7d' | '30d'

type DashboardData = {
  summary: FactoryOverviewSummary
  power: DashboardTrendResponse
  shares: SiteEnergyShareListResponse
  stability: StabilityResponse
}

type Props = {
  refreshKey?: number
  onRefreshed?: (timestamp: Date) => void
  onRefreshStateChange?: (refreshing: boolean) => void
}

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string; days: number; resolution: string }> = [
  { key: '24h', label: '24h', days: 1, resolution: '1h' },
  { key: '7d', label: '7d', days: 7, resolution: '1h' },
  { key: '30d', label: '30d', days: 30, resolution: '1d' },
]

const PEAK_DEMAND_WINDOW: Record<RangeKey, string> = {
  '24h': 'selected 24h range',
  '7d': 'selected 7-day range',
  '30d': 'selected 30-day range',
}

const MOCK_ENERGY_COST: Record<RangeKey, { total: string; energy: string; demand: string; rate: string }> = {
  '24h': { total: '128.4M', energy: '92.1M', demand: '36.3M', rate: '5,470' },
  '7d': { total: '894.6M', energy: '642.5M', demand: '252.1M', rate: '5,470' },
  '30d': { total: '3.83B', energy: '2.75B', demand: '1.08B', rate: '5,470' },
}

const DEFAULT_SHARE_SITES = [
  'Ammonia 1',
  'Ammonia 2',
  'Ammonia 3',
  'Ammonia 4',
  'Aris',
  'Compressed Air',
  'Ice Bank',
  'Ice Cream',
  'UHT',
  'Yogurt',
] as const

function shareColor(siteName: string): string {
  const hash = Array.from(siteName).reduce((value, character) => ((value * 31) + character.charCodeAt(0)) >>> 0, 7)
  const hue = Math.round((hash * 137.508) % 360)
  const saturation = 66 + (hash % 3) * 4
  const lightness = 43 + (hash % 4) * 3
  return `hsl(${hue} ${saturation}% ${lightness}%)`
}

function formatPower(valueKw: number): { value: string; unit: string } {
  if (Math.abs(valueKw) >= 1000) return { value: (valueKw / 1000).toFixed(1), unit: 'MW' }
  return { value: new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(valueKw), unit: 'kW' }
}

function formatEnergy(valueKwh: number): { value: string; unit: string } {
  if (Math.abs(valueKwh) >= 1_000_000) return { value: (valueKwh / 1_000_000).toFixed(2), unit: 'GWh' }
  if (Math.abs(valueKwh) >= 1000) return { value: (valueKwh / 1000).toFixed(1), unit: 'MWh' }
  return { value: new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(valueKwh), unit: 'kWh' }
}

function formatAxisDate(value: string, range: RangeKey): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, range === '24h'
    ? { hour: '2-digit', minute: '2-digit' }
    : { month: 'short', day: 'numeric' }).format(date)
}

function formatTooltipDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date)
}

function formatPeakDemandDetail(value: string | null | undefined, range: RangeKey): string {
  if (!value) return `Occurrence unavailable · ${PEAK_DEMAND_WINDOW[range]}`
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return `Occurrence unavailable · ${PEAK_DEMAND_WINDOW[range]}`
  const occurredAt = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Tehran',
  }).format(date)
  return `Occurred ${occurredAt} · ${PEAK_DEMAND_WINDOW[range]}`
}

function formatMonthEnergyDetail(value: string | null | undefined): string {
  const date = value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return 'Current Tehran calendar month'
  const month = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    timeZone: 'Asia/Tehran',
  }).format(date)
  return `${month} 1 to latest reading · Tehran time`
}

type ChartUnit = 'MW' | 'MWh' | '%'

type ChartTooltipProps = {
  active?: boolean
  label?: string
  payload?: Array<{ color?: string; name?: string; value?: number | string }>
  unit: ChartUnit
  labels?: Record<string, string>
}

function formatChartValue(value: number, unit: ChartUnit): string {
  if (unit === '%') return `${value.toFixed(1)}%`
  return `${value.toFixed(2)} ${unit}`
}

function ChartTooltip({ active, label, payload, unit, labels = {} }: ChartTooltipProps) {
  if (!active || !payload?.length) return null

  return (
    <div className={styles.chartTooltip}>
      <p>{formatTooltipDate(String(label ?? ''))}</p>
      <div>
        {payload.filter((item) => Number.isFinite(Number(item.value))).map((item) => (
          <span key={item.name ?? 'value'}>
            <i aria-hidden="true" style={{ background: item.color ?? C.blue }} />
            <b>{labels[item.name ?? ''] ?? item.name ?? 'Value'}</b>
            <strong>{formatChartValue(Number(item.value), unit)}</strong>
          </span>
        ))}
      </div>
    </div>
  )
}

function ChartReading({ value, unit, label }: { value: number | null | undefined; unit: ChartUnit; label: string }) {
  if (value == null || !Number.isFinite(value)) return null
  return (
    <div className={styles.chartReading} aria-label={`${label}: ${formatChartValue(value, unit)}`}>
      <span>{label}</span>
      <strong>{formatChartValue(value, unit)}</strong>
    </div>
  )
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className={styles.empty} role="status">
      <span aria-hidden="true" />
      <strong>No telemetry available</strong>
      <p>{message}</p>
    </div>
  )
}

function ChartSkeleton() {
  return <div className={styles.skeleton} aria-label="Loading chart data"><i /><i /><i /><i /><i /></div>
}

function KpiCard({
  label,
  metric,
  detail,
  tone,
  loading,
}: {
  label: string
  metric: { value: string; unit: string }
  detail: string
  tone: 'blue' | 'cyan' | 'violet' | 'amber'
  loading: boolean
}) {
  return (
    <article className={styles.kpiCard} data-tone={tone}>
      <header><span>{label}</span></header>
      <div className={styles.kpiValue} aria-label={`${label}: ${loading ? 'loading' : `${metric.value} ${metric.unit}`}`}>
        <strong>{loading ? '—' : metric.value}</strong>
        <em>{loading ? '' : metric.unit}</em>
      </div>
      <p>{detail}</p>
    </article>
  )
}

export default function FactoryPerformanceSection({ refreshKey = 0, onRefreshed, onRefreshStateChange }: Props) {
  const scope = useMonitoringScope()
  const [range, setRange] = useState<RangeKey>('24h')
  const [selectedShareSites, setSelectedShareSites] = useState<string[]>([])
  const [siteMenuOpen, setSiteMenuOpen] = useState(false)
  const [autoRefreshTick, setAutoRefreshTick] = useState(0)
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const requestIdRef = useRef(0)
  const sitePickerRef = useRef<HTMLDivElement>(null)
  const shareSelectionInitializedRef = useRef(false)

  useEffect(() => {
    if (!siteMenuOpen) return
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!sitePickerRef.current?.contains(event.target as Node)) setSiteMenuOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSiteMenuOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [siteMenuOpen])

  useEffect(() => {
    const timer = window.setInterval(() => setAutoRefreshTick((value) => value + 1), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let cancelled = false
    const requestId = ++requestIdRef.current
    const token = getToken()
    if (!token) {
      setError('Sign in again to load factory telemetry.')
      setLoading(false)
      onRefreshStateChange?.(false)
      return
    }

    const selected = RANGE_OPTIONS.find((item) => item.key === range) ?? RANGE_OPTIONS[0]
    const end = new Date()
    const start = new Date(end.getTime() - selected.days * 24 * 60 * 60 * 1000)
    const rangeParams = {
      start_ts: start.toISOString(),
      end_ts: end.toISOString(),
      bucket_interval: selected.resolution,
    }

    setLoading(true)
    onRefreshStateChange?.(true)
    Promise.all([
      fetchOverviewSummary(token, { start_ts: start.toISOString(), end_ts: end.toISOString() }),
      fetchOverviewPowerTrend(token, rangeParams),
      fetchOverviewEnergyShares(token, { start_ts: start.toISOString(), end_ts: end.toISOString(), limit: 100 }),
      fetchOverviewStability(token, rangeParams),
    ])
      .then(([summary, power, shares, stability]) => {
        if (cancelled || requestId !== requestIdRef.current) return
        setData({ summary, power, shares, stability })
        setError(null)
        onRefreshed?.(end)
      })
      .catch((reason) => {
        if (cancelled || requestId !== requestIdRef.current) return
        setError(reason instanceof Error ? reason.message : 'Factory telemetry could not be loaded.')
      })
      .finally(() => {
        if (!cancelled && requestId === requestIdRef.current) {
          setLoading(false)
          onRefreshStateChange?.(false)
        }
      })

    return () => { cancelled = true }
  }, [range, refreshKey, autoRefreshTick, onRefreshed, onRefreshStateChange])

  const activePower = formatPower(data?.summary.factory_active_power_kw ?? 0)
  const dailyEnergy = formatEnergy(data?.summary.daily_energy_kwh ?? 0)
  const monthlyEnergy = formatEnergy(data?.summary.month_to_date_energy_kwh ?? data?.summary.total_energy_kwh ?? 0)
  const peakDemand = formatPower(data?.summary.peak_demand_kw ?? 0)
  const peakDemandDetail = formatPeakDemandDetail(data?.summary.peak_demand_at, range)
  const monthlyEnergyDetail = formatMonthEnergyDetail(data?.summary.as_of)
  const mockEnergyCost = MOCK_ENERGY_COST[range]

  const powerPoints = useMemo(() => data?.power.points.map((point) => ({
    bucket: point.bucket,
    value: point.value / 1000,
  })) ?? [], [data?.power.points])

  const stabilityPoints = useMemo(() => data?.stability.points.map((point) => ({
    bucket: point.bucket,
    loadFactor: point.load_factor == null ? null : point.load_factor * 100,
    minToMax: point.min_to_max == null ? null : point.min_to_max * 100,
  })) ?? [], [data?.stability.points])

  const shareItems = useMemo(() => {
    const items = data?.shares.items ?? []
    return items.map((item) => ({ name: item.site_name, value: item.energy_kwh, pct: item.pct }))
  }, [data?.shares.items])

  const availableShareSites = useMemo(() => shareItems.map((item) => item.name), [shareItems])

  useEffect(() => {
    if (shareSelectionInitializedRef.current || !availableShareSites.length) return
    setSelectedShareSites(DEFAULT_SHARE_SITES.flatMap((defaultSite) => {
      const databaseSite = availableShareSites.find((site) => site.localeCompare(defaultSite, undefined, { sensitivity: 'base' }) === 0)
      return databaseSite ? [databaseSite] : []
    }))
    shareSelectionInitializedRef.current = true
  }, [availableShareSites])

  const visibleShareItems = useMemo(() => {
    return shareItems.filter((item) => selectedShareSites.some((site) => site.localeCompare(item.name, undefined, { sensitivity: 'base' }) === 0))
  }, [selectedShareSites, shareItems])

  const visibleShareEnergy = useMemo(
    () => visibleShareItems.reduce((sum, item) => sum + item.value, 0),
    [visibleShareItems],
  )

  const chartShareItems = useMemo(() => {
    const totalEnergy = shareItems.reduce((sum, item) => sum + item.value, 0)
    const visibleEnergy = visibleShareItems.reduce((sum, item) => sum + item.value, 0)
    const hiddenEnergy = Math.max(0, totalEnergy - visibleEnergy)
    return hiddenEnergy > 0
      ? [...visibleShareItems, { name: 'Other sites', value: hiddenEnergy, pct: totalEnergy > 0 ? (hiddenEnergy / totalEnergy) * 100 : 0 }]
      : visibleShareItems
  }, [shareItems, visibleShareItems])

  const toggleShareSite = (site: string) => {
    setSelectedShareSites((current) => current.includes(site)
      ? current.filter((item) => item !== site)
      : [...current, site])
  }

  return (
    <section className={styles.section} aria-labelledby="factory-performance-title">
      <header className={styles.sectionHeader}>
        <div>
          <h2 id="factory-performance-title">{scope.siteName ? `${scope.siteName} performance` : 'Factory performance'}</h2>
          <p>{scope.siteName ? `Demand, energy movement, and operating stability within the ${scope.siteName} telemetry boundary.` : 'Demand, energy movement, site contribution, and operating stability.'}</p>
        </div>
        <div className={styles.headerControls}>
          <span className={styles.autoRefreshLabel}>Auto refresh · 30s</span>
          <div className={styles.rangeControl} aria-label="Dashboard period">
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={range === option.key}
                onClick={() => setRange(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {error && <div className={styles.notice} role="alert">{error}</div>}

      <div className={styles.kpiGrid} role="list" aria-label={`${scope.siteName ?? 'Factory'} performance indicators`}>
        <KpiCard label="Active power" metric={activePower} detail={`Current ${scope.siteName ?? 'factory'} demand`} tone="cyan" loading={loading && !data} />
        <KpiCard label="Energy today" metric={dailyEnergy} detail="Midnight to latest reading" tone="blue" loading={loading && !data} />
        <KpiCard label="Energy used this month" metric={monthlyEnergy} detail={monthlyEnergyDetail} tone="violet" loading={loading && !data} />
        <KpiCard label="Peak demand" metric={peakDemand} detail={peakDemandDetail} tone="amber" loading={loading && !data} />
      </div>

      <div className={styles.chartGrid}>
        <article className={`${styles.chartCard} ${styles.costCard}`} data-chart="cost">
          <header>
            <div><h3>Energy cost</h3><p>{scope.siteScoped ? 'Tariff configuration required' : 'Estimated cost for the selected range'}</p></div>
            <span className={styles.mockBadge}>{scope.siteScoped ? 'Not configured' : 'Mock data'}</span>
          </header>
          {scope.siteScoped ? (
            <div className={styles.empty}>
              <strong>No Aris tariff is configured.</strong>
              <p>Consumption remains available; cost will appear after energy and demand rates are assigned.</p>
            </div>
          ) : (
            <div className={styles.costContent} aria-label={`Mock estimated energy cost: ${mockEnergyCost.total} Iranian rials`}>
              <div className={styles.costTotal}><span>Estimated total</span><strong>{mockEnergyCost.total}</strong><em>IRR</em></div>
              <div className={styles.costBreakdown}>
                <div><span>Energy charge</span><strong>{mockEnergyCost.energy} IRR</strong></div>
                <div><span>Demand charge</span><strong>{mockEnergyCost.demand} IRR</strong></div>
              </div>
              <p>Blended rate <strong>{mockEnergyCost.rate} IRR/kWh</strong></p>
            </div>
          )}
        </article>

        <article className={`${styles.chartCard} ${styles.shareCard} ${siteMenuOpen ? styles.shareCardMenuOpen : ''}`} data-chart="share">
          <header className={styles.shareHeader}>
            <div><h3>{scope.siteScoped ? 'Energy distribution' : 'Site energy share'}</h3><p>{scope.siteScoped ? `${scope.siteName} contribution within the authorized scope` : 'Contribution to selected-period consumption'}</p></div>
            {!scope.siteScoped && <div ref={sitePickerRef} className={`${styles.sitePicker} ${siteMenuOpen ? styles.sitePickerOpen : ''}`}>
              <button
                type="button"
                className={styles.sitePickerTrigger}
                aria-haspopup="true"
                aria-expanded={siteMenuOpen}
                onClick={() => setSiteMenuOpen((open) => !open)}
              >
                <span>Select sites</span>
                <strong>{selectedShareSites.length}</strong>
                <i aria-hidden="true" />
              </button>
              {siteMenuOpen && (
                <div className={styles.siteMenu} role="group" aria-label="Choose sites to display">
                  <div className={styles.siteMenuHeader}>
                    <span>{selectedShareSites.length} of {availableShareSites.length} selected</span>
                    <div>
                      <button type="button" onClick={() => setSelectedShareSites(availableShareSites)}>All</button>
                      <button type="button" onClick={() => setSelectedShareSites([])}>Clear</button>
                    </div>
                  </div>
                  <div className={styles.siteMenuOptions}>
                    {availableShareSites.map((site) => (
                      <label key={site} className={styles.siteOption}>
                        <input type="checkbox" checked={selectedShareSites.includes(site)} onChange={() => toggleShareSite(site)} />
                        <i aria-hidden="true" style={{ background: shareColor(site) }} />
                        <span>{site}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>}
          </header>
          <div className={styles.shareContent}>
            {loading && !data ? <ChartSkeleton /> : shareItems.length ? (
              <>
                {visibleShareItems.length ? (
                  <>
                    <div className={styles.donut} role="img" aria-label={`Energy share for ${visibleShareItems.length} selected sites`}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart accessibilityLayer>
                          <Pie data={chartShareItems} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={2} cornerRadius={4} stroke="none" isAnimationActive={false}>
                            {chartShareItems.map((item) => <Cell key={item.name} fill={item.name === 'Other sites' ? '#D8E0EA' : shareColor(item.name)} />)}
                          </Pie>
                          <Tooltip content={<ChartTooltip unit="MWh" labels={{ value: 'Energy' }} />} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className={styles.selectedShareValue}>
                        <strong>{(visibleShareEnergy / 1000).toFixed(1)}</strong>
                        <span>MWh selected</span>
                      </div>
                    </div>
                    <div className={styles.shareLegend} aria-label="Selected site energy shares">
                      {visibleShareItems.map((item) => (
                        <div key={item.name} className={styles.shareLegendItem}>
                          <i aria-hidden="true" style={{ background: shareColor(item.name) }} />
                          <span title={item.name}>{item.name}</span>
                          <strong>{item.pct.toFixed(1)}%</strong>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className={styles.shareSelectionEmpty} role="status">
                    <strong>No sites selected</strong>
                    <p>Use “Select sites” to add sites to this chart.</p>
                  </div>
                )}
              </>
            ) : <EmptyChart message="Site contribution appears when energy telemetry is configured." />}
          </div>
        </article>

        <article className={`${styles.chartCard} ${styles.powerCard}`} data-chart="power">
          <header>
            <div><h3>{scope.siteName ? `${scope.siteName} active power` : 'Factory active power'}</h3><p>Total demand across the selected period</p></div>
            <div className={styles.chartHeaderMeta}><ChartReading value={powerPoints.at(-1)?.value} unit="MW" label="Latest" /><span className={styles.chartUnit}>MW</span></div>
          </header>
          <div className={styles.chartCanvas} role="img" aria-label={`${scope.siteName ?? 'Factory'} active power trend in megawatts`}>
            {loading && !data ? <ChartSkeleton /> : powerPoints.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={powerPoints} margin={{ top: 12, right: 12, left: -10, bottom: 0 }} accessibilityLayer>
                  <defs><linearGradient id="factory-power-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.cyan} stopOpacity={0.28}/><stop offset="100%" stopColor={C.cyan} stopOpacity={0.015}/></linearGradient></defs>
                  <CartesianGrid vertical={false} stroke={C.chartGrid} strokeDasharray="3 6" />
                  <XAxis dataKey="bucket" tickFormatter={(value) => formatAxisDate(value, range)} axisLine={false} tickLine={false} minTickGap={28} tickMargin={10} tick={{ fill: C.textMuted, fontSize: 10, fontWeight: 650 }} />
                  <YAxis tickFormatter={(value) => Number(value).toFixed(1)} axisLine={false} tickLine={false} tickMargin={8} width={42} tick={{ fill: C.textMuted, fontSize: 10, fontWeight: 650 }} />
                  <Tooltip content={<ChartTooltip unit="MW" labels={{ value: 'Active power' }} />} cursor={{ stroke: C.chartAxis, strokeDasharray: '3 4' }} />
                  <Area type="monotone" dataKey="value" stroke={C.teal} strokeWidth={2.5} fill="url(#factory-power-fill)" dot={false} activeDot={{ r: 4, strokeWidth: 3, fill: '#fff', stroke: C.teal }} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <EmptyChart message="Connect the monitoring database to show active-power history." />}
          </div>
        </article>

        <article className={`${styles.chartCard} ${styles.stabilityCard}`} data-chart="stability">
          <header>
            <div><h3>Demand stability</h3><p>Average-to-peak load and minimum-to-maximum range</p></div>
            <div className={styles.chartHeaderMeta}><ChartReading value={stabilityPoints.at(-1)?.loadFactor} unit="%" label="Latest load" /><span className={styles.chartUnit}>%</span></div>
          </header>
          <div className={styles.chartCanvas} role="img" aria-label="Demand stability percentage trend">
            {loading && !data ? <ChartSkeleton /> : stabilityPoints.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stabilityPoints} margin={{ top: 12, right: 12, left: -10, bottom: 0 }} accessibilityLayer>
                  <CartesianGrid vertical={false} stroke={C.chartGrid} strokeDasharray="3 6" />
                  <XAxis dataKey="bucket" tickFormatter={(value) => formatAxisDate(value, range)} axisLine={false} tickLine={false} minTickGap={28} tickMargin={10} tick={{ fill: C.textMuted, fontSize: 10, fontWeight: 650 }} />
                  <YAxis domain={[0, 100]} tickCount={5} tickFormatter={(value) => `${value}%`} axisLine={false} tickLine={false} tickMargin={8} width={42} tick={{ fill: C.textMuted, fontSize: 10, fontWeight: 650 }} />
                  <Tooltip content={<ChartTooltip unit="%" labels={{ loadFactor: 'Load factor', minToMax: 'Min-to-max' }} />} cursor={{ stroke: C.chartAxis, strokeDasharray: '3 4' }} />
                  <Line type="monotone" dataKey="loadFactor" stroke={C.blue} strokeWidth={2.5} dot={false} activeDot={{ r: 4, strokeWidth: 3, fill: '#fff', stroke: C.blue }} connectNulls isAnimationActive={false} />
                  <Line type="monotone" dataKey="minToMax" stroke={C.amber} strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 4, strokeWidth: 3, fill: '#fff', stroke: C.amber }} connectNulls isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : <EmptyChart message="Demand stability needs minimum, average, and peak readings." />}
          </div>
          <div className={styles.lineLegend}><span><i data-series="load" />Load factor</span><span><i data-series="range" />Min-to-max</span></div>
        </article>
      </div>
    </section>
  )
}
