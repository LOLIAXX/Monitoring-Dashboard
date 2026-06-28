'use client'

import React, { useState, useEffect, useId } from 'react'
import Clock from '@/components/monitoring/Clock'
import { L, KpiSubRow } from '@/components/monitoring/overview/OverviewShared'
import { GridDemandCard } from '@/components/monitoring/overview/GridDemandCard'
import { FactoryEnergyMap } from '@/components/monitoring/overview/FactoryEnergyMap'
import { ManagerDashboardSection } from '@/components/monitoring/overview/ManagerDashboardSection'
import SiteDashboardSection from '@/components/monitoring/site-dashboard/SiteDashboardSection'
import { getToken } from '@/lib/auth'
import {
  fetchOverviewSummary,
  fetchOverviewPowerTrend,
  fetchOverviewEnergyTrend,
  fetchOverviewEnergyShares,
  fetchOverviewTopConsumers,
  fetchOverviewSitePowerComparison,
  fetchOverviewDataFreshness,
  type FactoryOverviewSummary,
  type DashboardTrendResponse,
  type SiteEnergyShareListResponse,
  type SitePowerListResponse,
  type DataFreshnessResponse,
} from '@/lib/monitoringDashboardApi'

// ─── Types ─────────────────────────────────────────────────────────────────────
type TimeRange = 'auto' | '24h' | '7d' | '30d'

type DashState = {
  summary:      FactoryOverviewSummary | null
  powerTrend:   DashboardTrendResponse | null
  energyTrend:  DashboardTrendResponse | null
  energyShares: SiteEnergyShareListResponse | null
  topConsumers: SiteEnergyShareListResponse | null
  sitePower:    SitePowerListResponse | null
  freshness:    DataFreshnessResponse | null
  loading:      boolean
  error:        boolean
}

// ─── Time range helpers ─────────────────────────────────────────────────────────
function buildTimeParams(
  range: TimeRange,
  asOf: Date | null,
): { start_ts?: string; end_ts?: string; bucket: string } {
  if (range === 'auto' || asOf === null) return { bucket: '1h' }
  const end = asOf
  let start: Date
  let bucket: string
  if (range === '24h') {
    start = new Date(end.getTime() - 24 * 3_600_000)
    bucket = '1h'
  } else if (range === '7d') {
    start = new Date(end.getTime() - 7 * 86_400_000)
    bucket = '1h'
  } else {
    start = new Date(end.getTime() - 30 * 86_400_000)
    bucket = '1d'
  }
  return { start_ts: start.toISOString(), end_ts: end.toISOString(), bucket }
}

function fmtNum(n: number, dec = 0): string {
  return n.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec })
}

// ─── Trend chart ────────────────────────────────────────────────────────────────
function TrendChart({
  trend, loading, unit, color = '#2563EB', emptyMsg,
}: {
  trend: DashboardTrendResponse | null
  loading: boolean
  unit: string
  color?: string
  emptyMsg?: string
}) {
  const uid = useId()

  if (loading) {
    return (
      <div style={{ height: 160, display: 'flex', alignItems: 'flex-end', gap: 4, padding: '0 4px' }}>
        {[55, 40, 70, 48, 82, 45, 65, 38, 60, 77, 50, 68].map((h, i) => (
          <div key={i} style={{ flex: 1, height: `${h}%`, borderRadius: 3, background: 'rgba(148,163,184,0.12)', animation: 'gd-skel 1.4s ease-in-out infinite' }}/>
        ))}
      </div>
    )
  }

  const hasData = trend?.data_available === true && trend.points.length >= 2
  if (!hasData) {
    return (
      <div style={{ height: 160, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="1.5" aria-hidden="true">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
        </svg>
        <p style={{ fontFamily: L.monoFont, fontSize: 11, color: L.onSurfaceVar, margin: 0, textAlign: 'center', lineHeight: 1.55 }}>
          {emptyMsg ?? 'No data for this period.'}<br/>
          <span style={{ opacity: 0.65, fontSize: 10 }}>Try a longer time range or check backend connection.</span>
        </p>
      </div>
    )
  }

  const pts = trend!.points
  const vals = pts.map(p => p.value)
  const maxV = Math.max(...vals, 1)
  const minV = Math.min(0, ...vals)
  const vRange = (maxV - minV) || 1
  const W = 300, H = 80

  const mapped = pts.map((p, i) => ({
    x: (i / (pts.length - 1)) * W,
    y: H - ((p.value - minV) / vRange) * H * 0.84 - H * 0.08,
    ts: p.bucket,
  }))

  const lineStr = mapped.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
  const areaStr = `0,${H} ${lineStr} ${W},${H}`
  const last = mapped[mapped.length - 1]

  const step = Math.max(1, Math.floor(pts.length / 4))
  const tickIdx = Array.from(new Set([0, step, step * 2, step * 3, pts.length - 1])).filter(v => v < pts.length)

  const formatV = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : fmtNum(v)
  const formatTick = (bucket: string) => {
    const d = new Date(bucket)
    return pts.length <= 48
      ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString([], { month: 'short', day: 'numeric' })
  }

  return (
    <div style={{ position: 'relative' }}>
      <div style={{
        position: 'absolute', left: 0, top: 0, bottom: 22,
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        alignItems: 'flex-end', width: 38, paddingRight: 5,
      }}>
        {[maxV, (maxV + minV) / 2, minV].map((v, i) => (
          <span key={i} style={{ fontFamily: L.monoFont, fontSize: 8.5, color: L.onSurfaceVar, whiteSpace: 'nowrap' }}>
            {formatV(v)} <span style={{ opacity: 0.55 }}>{unit}</span>
          </span>
        ))}
      </div>
      <div style={{ marginLeft: 40, paddingBottom: 22 }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: '100%', height: 138, display: 'block', overflow: 'visible' }}
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={`${uid}-g`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={color} stopOpacity="0.20"/>
              <stop offset="100%" stopColor={color} stopOpacity="0.01"/>
            </linearGradient>
          </defs>
          {[0.2, 0.5, 0.8].map(f => (
            <line key={f} x1="0" y1={H * f} x2={W} y2={H * f} stroke="rgba(148,163,184,0.15)" strokeWidth="0.6" vectorEffect="non-scaling-stroke"/>
          ))}
          <polygon points={areaStr} fill={`url(#${uid}-g)`}/>
          <polyline
            points={lineStr}
            fill="none"
            stroke={color}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={last.x} cy={last.y} r="3.5" fill="#fff" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke"/>
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
          {tickIdx.map(idx => (
            <span key={idx} style={{ fontFamily: L.monoFont, fontSize: 8.5, color: L.onSurfaceVar }}>
              {formatTick(pts[idx].bucket)}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Dashboard control bar ──────────────────────────────────────────────────────
const TIME_RANGE_OPTIONS: { key: TimeRange; label: string }[] = [
  { key: 'auto', label: 'Default' },
  { key: '24h',  label: 'Last 24h' },
  { key: '7d',   label: '7 Days'  },
  { key: '30d',  label: '30 Days' },
]
const TOP_N_OPTIONS = [5, 10, 15, 20]

function DashboardControlBar({
  timeRange, onTimeRange, topN, onTopN, lastUpdated, loading, onRefresh, asOf,
}: {
  timeRange: TimeRange
  onTimeRange: (r: TimeRange) => void
  topN: number
  onTopN: (n: number) => void
  lastUpdated: Date | null
  loading: boolean
  onRefresh: () => void
  asOf: Date | null
}) {
  const btnBase: React.CSSProperties = {
    padding: '5px 11px', borderRadius: L.r.md, border: 'none',
    cursor: 'pointer', fontFamily: L.monoFont, fontSize: 11, fontWeight: 700,
    transition: 'all 140ms cubic-bezier(0.16,1,0.3,1)',
  }
  const activeBtn: React.CSSProperties = { ...btnBase, background: '#2563EB', color: '#fff', boxShadow: '0 2px 8px rgba(37,99,235,0.28)' }
  const inactiveBtn: React.CSSProperties = { ...btnBase, background: 'transparent', color: L.onSurfaceVar }
  const segTrack: React.CSSProperties = {
    display: 'flex', background: 'rgba(234,241,250,0.86)',
    border: '1px solid rgba(148,163,184,0.22)', borderRadius: L.r.lg, padding: 3, gap: 2,
  }
  const groupLabel: React.CSSProperties = {
    fontFamily: L.monoFont, fontSize: 10, color: L.onSurfaceVar,
    fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.05em',
  }

  return (
    <div style={{
      display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 14,
      padding: '12px 18px', borderRadius: L.r.xl,
      background: 'rgba(255,255,255,0.88)',
      border: '1px solid rgba(148,163,184,0.26)',
      boxShadow: '0 1px 0 rgba(255,255,255,0.9) inset, 0 4px 14px rgba(15,23,42,0.055)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
        <span style={groupLabel}>Period</span>
        <div style={segTrack}>
          {TIME_RANGE_OPTIONS.map(({ key, label }) => (
            <button key={key} type="button" onClick={() => onTimeRange(key)}
              style={timeRange === key ? activeBtn : inactiveBtn}>{label}</button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
        <span style={groupLabel}>Top N</span>
        <div style={segTrack}>
          {TOP_N_OPTIONS.map(n => (
            <button key={n} type="button" onClick={() => onTopN(n)}
              style={topN === n ? activeBtn : inactiveBtn}>{n}</button>
          ))}
        </div>
      </div>

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
        {(lastUpdated || asOf) && (
          <span style={{ fontFamily: L.monoFont, fontSize: 10, color: L.onSurfaceVar, whiteSpace: 'nowrap' }}>
            {lastUpdated && <>Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</>}
            {asOf && <> &middot; data as of {asOf.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</>}
          </span>
        )}
        <button
          type="button" onClick={onRefresh} disabled={loading}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px',
            borderRadius: L.r.lg, border: '1px solid rgba(37,99,235,0.24)',
            background: 'rgba(37,99,235,0.07)', color: L.primary,
            cursor: loading ? 'not-allowed' : 'pointer',
            fontFamily: L.monoFont, fontSize: 11, fontWeight: 700,
            opacity: loading ? 0.65 : 1, transition: 'opacity 140ms ease',
          }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
            style={{ animation: loading ? 'ov-spin 0.9s linear infinite' : undefined }}
          >
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
            <path d="M3 3v5h5"/>
          </svg>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
    </div>
  )
}

// ─── Period Energy KPI card ─────────────────────────────────────────────────────
function PeriodEnergyCard({ summary, loading }: { summary: FactoryOverviewSummary | null; loading: boolean }) {
  const live     = summary?.data_available === true
  const totalMwh = live ? summary!.total_energy_kwh / 1000 : null
  const dailyMwh = live ? summary!.daily_energy_kwh / 1000 : null
  const E = '—'
  const kpiStyle: React.CSSProperties = {
    borderRadius: L.r.xl, minHeight: 204, padding: 20,
    display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16,
  }

  return (
    <div className="kpi-premium" style={kpiStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h3 style={{ fontFamily: L.headFont, fontSize: 15, fontWeight: 700, color: L.onSurface, margin: 0 }}>Period Energy</h3>
          <p style={{ fontFamily: L.monoFont, fontSize: 10, color: L.onSurfaceVar, margin: '3px 0 0' }}>
            {live ? 'Factory cumulative · selected period' : loading ? 'Connecting to monitoring database…' : 'No telemetry data available'}
          </p>
        </div>
        {live && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 8px', borderRadius: L.r.full, background: 'rgba(0,78,50,0.10)', border: '1px solid rgba(0,78,50,0.22)', fontFamily: L.monoFont, fontSize: 10, fontWeight: 800, color: '#004e32' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981' }}/>
            Live
          </span>
        )}
      </div>
      <div className="metric-stack">
        {loading
          ? <span style={{ display: 'inline-block', width: 80, height: 34, background: 'rgba(148,163,184,0.18)', borderRadius: 6, animation: 'gd-skel 1.4s ease-in-out infinite' }}/>
          : <span className="metric-value" style={{ fontFamily: L.headFont, color: live ? L.onSurface : L.onSurfaceVar }}>
              {totalMwh !== null ? fmtNum(totalMwh, 1) : E}
            </span>
        }
        <span className="metric-unit" style={{ color: live ? undefined : L.onSurfaceVar }}>MWh</span>
      </div>
      <KpiSubRow items={[
        { label: 'Today',  value: loading ? E : dailyMwh !== null ? `${fmtNum(dailyMwh, 1)} MWh` : E },
        { label: 'Source', value: loading ? E : (live && summary?.daily_energy_source) ? summary.daily_energy_source : E },
      ]}/>
    </div>
  )
}

// ─── Peak Demand KPI card ───────────────────────────────────────────────────────
function PeakDemandCard({ summary, loading }: { summary: FactoryOverviewSummary | null; loading: boolean }) {
  const live   = summary?.data_available === true
  const peakKw = live ? summary!.peak_demand_kw : null
  const E = '—'
  const asOfStr = live && summary?.as_of
    ? new Date(summary.as_of as unknown as string).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null
  const kpiStyle: React.CSSProperties = {
    borderRadius: L.r.xl, minHeight: 204, padding: 20,
    display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16,
  }

  return (
    <div className="kpi-premium" style={kpiStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h3 style={{ fontFamily: L.headFont, fontSize: 15, fontWeight: 700, color: L.onSurface, margin: 0 }}>Peak Demand</h3>
          <p style={{ fontFamily: L.monoFont, fontSize: 10, color: L.onSurfaceVar, margin: '3px 0 0' }}>
            {live ? 'Maximum 1-hour average · selected period' : loading ? 'Connecting to monitoring database…' : 'No telemetry data available'}
          </p>
        </div>
        <div style={{ width: 32, height: 32, borderRadius: L.r.lg, background: 'rgba(0,61,155,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={L.primary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
          </svg>
        </div>
      </div>
      <div className="metric-stack">
        {loading
          ? <span style={{ display: 'inline-block', width: 80, height: 34, background: 'rgba(148,163,184,0.18)', borderRadius: 6, animation: 'gd-skel 1.4s ease-in-out infinite' }}/>
          : <span className="metric-value" style={{ fontFamily: L.headFont, color: live ? L.onSurface : L.onSurfaceVar }}>
              {peakKw !== null ? fmtNum(peakKw) : E}
            </span>
        }
        <span className="metric-unit" style={{ color: live ? undefined : L.onSurfaceVar }}>kW</span>
      </div>
      <KpiSubRow items={[
        { label: 'Load at peak', value: loading ? E : peakKw !== null ? `${Math.min(100, Math.round((peakKw / 1500) * 100))}%` : E },
        { label: 'As of',        value: loading ? E : (asOfStr ?? E) },
      ]}/>
    </div>
  )
}

// ─── Mode tab bar ───────────────────────────────────────────────────────────────
type DashMode = 'overview' | 'site'

function ModeTabBar({ mode, onMode, siteAvailable }: { mode: DashMode; onMode: (m: DashMode) => void; siteAvailable: boolean }) {
  const base: React.CSSProperties = {
    padding: '7px 18px', border: 'none', cursor: 'pointer',
    fontFamily: L.monoFont, fontSize: 12, fontWeight: 700,
    borderRadius: L.r.lg, transition: 'all 140ms cubic-bezier(0.16,1,0.3,1)',
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4,
      background: 'rgba(234,241,250,0.86)', border: '1px solid rgba(148,163,184,0.22)',
      borderRadius: L.r.xl, padding: 4, width: 'fit-content' }}>
      <button type="button" onClick={() => onMode('overview')}
        style={{ ...base, background: mode === 'overview' ? L.surface : 'transparent',
          color: mode === 'overview' ? L.primary : L.onSurfaceVar,
          boxShadow: mode === 'overview' ? '0 1px 4px rgba(9,30,66,0.12)' : 'none' }}>
        Factory Overview
      </button>
      <button type="button" onClick={() => siteAvailable && onMode('site')}
        aria-disabled={!siteAvailable}
        style={{ ...base, background: mode === 'site' ? L.surface : 'transparent',
          color: mode === 'site' ? L.primary : siteAvailable ? L.onSurfaceVar : 'rgba(148,163,184,0.5)',
          boxShadow: mode === 'site' ? '0 1px 4px rgba(9,30,66,0.12)' : 'none',
          cursor: siteAvailable ? 'pointer' : 'not-allowed' }}>
        Production Site
        {!siteAvailable && (
          <span style={{ fontFamily: L.monoFont, fontSize: 9, opacity: 0.6, marginLeft: 5 }}>
            (select a site)
          </span>
        )}
      </button>
    </div>
  )
}

// ─── Main page ─────────────────────────────────────────────────────────────────
export default function MonitoringOverviewPage() {
  const [mounted, setMounted]         = useState(false)
  const [dashMode, setDashMode]       = useState<DashMode>('overview')
  const [siteId, setSiteId]           = useState<number | null>(null)
  const [siteName, setSiteName]       = useState<string>('')
  const [timeRange, setTimeRange]     = useState<TimeRange>('auto')
  const [topN, setTopN]               = useState(10)
  const [refreshKey, setRefreshKey]   = useState(0)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [asOf, setAsOf]               = useState<Date | null>(null)
  const [dash, setDash] = useState<DashState>({
    summary: null, powerTrend: null, energyTrend: null,
    energyShares: null, topConsumers: null, sitePower: null,
    freshness: null, loading: false, error: false,
  })

  useEffect(() => { setMounted(true) }, [])

  // Read selected site from localStorage (same keys as layout.tsx)
  useEffect(() => {
    if (!mounted) return
    const key  = localStorage.getItem('em_monitoring_site')
    const name = localStorage.getItem('em_monitoring_site_name') ?? ''
    if (key && key !== 'all') {
      const id = parseInt(key, 10)
      if (!isNaN(id)) { setSiteId(id); setSiteName(name) }
    } else {
      setSiteId(null); setSiteName('')
      setDashMode('overview')
    }
  }, [mounted])

  useEffect(() => {
    if (!mounted) return
    const token = getToken()
    if (!token) return

    const { start_ts, end_ts, bucket } = buildTimeParams(timeRange, asOf)
    const tsParams = start_ts ? { start_ts, end_ts } : {}

    setDash(d => ({ ...d, loading: true, error: false }))
    Promise.allSettled([
      fetchOverviewSummary(token, tsParams),
      fetchOverviewPowerTrend(token, { bucket_interval: bucket, ...tsParams }),
      fetchOverviewEnergyTrend(token, { bucket_interval: bucket, ...tsParams }),
      fetchOverviewEnergyShares(token, { limit: topN, ...tsParams }),
      fetchOverviewTopConsumers(token, { limit: topN, ...tsParams }),
      fetchOverviewSitePowerComparison(token, { limit: topN, ...tsParams }),
      fetchOverviewDataFreshness(token),
    ]).then(([sumRes, ptRes, etRes, esRes, tcRes, spRes, dfRes]) => {
      const hadError = [sumRes, ptRes, etRes, esRes, tcRes, spRes, dfRes].some(r => r.status === 'rejected')
      const summary  = sumRes.status === 'fulfilled' ? sumRes.value : null

      if (summary?.data_available && summary.as_of) {
        const d = new Date(summary.as_of as unknown as string)
        if (!isNaN(d.getTime())) setAsOf(d)
      }
      setLastUpdated(new Date())
      setDash({
        summary,
        powerTrend:   ptRes.status === 'fulfilled' ? ptRes.value : null,
        energyTrend:  etRes.status === 'fulfilled' ? etRes.value : null,
        energyShares: esRes.status === 'fulfilled' ? esRes.value : null,
        topConsumers: tcRes.status === 'fulfilled' ? tcRes.value : null,
        sitePower:    spRes.status === 'fulfilled' ? spRes.value : null,
        freshness:    dfRes.status === 'fulfilled' ? dfRes.value : null,
        loading: false,
        error:   hadError,
      })
    })
  }, [mounted, timeRange, topN, refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const liveData = dash.summary?.data_available === true

  return (
    <>
      <style>{`
        @keyframes pulse-ring {
          0%   { transform: scale(0.85); opacity: 0.6; }
          70%  { transform: scale(1.6);  opacity: 0; }
          100% { transform: scale(0.85); opacity: 0; }
        }
        @keyframes pulse-dot {
          0%, 100% { box-shadow: 0 0 0 3px rgba(0,78,50,0.20); }
          50%       { box-shadow: 0 0 0 6px rgba(0,78,50,0.06); }
        }
        @keyframes gd-skel { 0%,100%{opacity:.4} 50%{opacity:.9} }
        @keyframes ov-spin  { to { transform: rotate(360deg); } }
        .metric-value, .sub-metric-value, .chart-callout, .micro-stat-value, .manager-pill, .status-chip-premium, .manager-reference-pill, .metric-pair b, .tabular-nums {
          font-variant-numeric: tabular-nums;
        }
        .kpi-premium, .manager-card, .data-row-premium {
          transition: transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
        }
        .kpi-premium:hover, .manager-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 12px 30px rgba(15,23,42,0.08);
        }
        .overview-shell {
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 24px;
          padding: 2px;
        }
        .overview-hero {
          position: relative;
          overflow: hidden;
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          flex-wrap: wrap;
          gap: 18px;
          padding: 22px 24px;
          border-radius: 22px;
          background:
            radial-gradient(circle at 11% 0%, rgba(56,189,248,0.22), transparent 34%),
            radial-gradient(circle at 94% 0%, rgba(37,99,235,0.16), transparent 30%),
            linear-gradient(135deg, rgba(255,255,255,0.98), rgba(239,246,255,0.92));
          border: 1px solid rgba(148,163,184,0.28);
          box-shadow: 0 1px 0 rgba(255,255,255,0.92) inset, 0 18px 44px rgba(15,23,42,0.10), 0 8px 24px rgba(37,99,235,0.08);
        }
        .overview-hero::after {
          content: "";
          position: absolute;
          inset: 0;
          pointer-events: none;
          background-image:
            linear-gradient(rgba(37,99,235,0.055) 1px, transparent 1px),
            linear-gradient(90deg, rgba(37,99,235,0.055) 1px, transparent 1px);
          background-size: 32px 32px;
          mask-image: linear-gradient(90deg, #000 0%, rgba(0,0,0,0.58) 42%, transparent 90%);
          -webkit-mask-image: linear-gradient(90deg, #000 0%, rgba(0,0,0,0.58) 42%, transparent 90%);
        }
        .overview-hero > * { position: relative; z-index: 1; }
        .overview-status-chip {
          display: flex;
          align-items: center;
          gap: 7px;
          background: linear-gradient(135deg, #003d9b, #0ea5e9);
          color: #fff;
          border-radius: ${L.r.full}px;
          padding: 8px 15px;
          font-family: ${L.monoFont};
          font-size: 11px;
          font-weight: 700;
          box-shadow: 0 10px 24px rgba(0,61,155,0.24);
        }
        .overview-clock {
          border-radius: ${L.r.lg}px;
          padding: 8px 14px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .overview-data-note {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 11px 13px;
          border-radius: ${L.r.lg}px;
          background: rgba(255,255,255,0.78);
          border: 1px solid rgba(245,158,11,0.24);
          box-shadow: 0 1px 0 rgba(255,255,255,0.9) inset;
        }
        .overview-data-note strong {
          display: block;
          margin-bottom: 2px;
          color: ${L.onSurface};
          font-family: ${L.headFont};
          font-size: 12.5px;
          font-weight: 800;
        }
        .overview-data-note span {
          color: ${L.onSurfaceVar};
          font-family: ${L.monoFont};
          font-size: 10.5px;
          line-height: 1.5;
        }
        .kpi-card-grid {
          display: grid;
          grid-template-columns: minmax(300px, 1.12fr) minmax(280px, 0.98fr) minmax(300px, 1fr);
          gap: 16px;
          align-items: stretch;
        }
        .overview-visual-head {
          padding: 18px 22px;
          border-bottom: 1px solid ${L.border};
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          background:
            radial-gradient(circle at 0% 0%, rgba(14,165,233,0.13), transparent 35%),
            linear-gradient(180deg, rgba(255,255,255,0.86), rgba(248,251,255,0.72));
        }
        .manager-dashboard {
          display: flex;
          flex-direction: column;
          gap: 18px;
          padding: 22px 24px 24px;
          background:
            radial-gradient(circle at 12% 0%, rgba(56,189,248,0.18), transparent 33%),
            radial-gradient(circle at 88% 4%, rgba(37,99,235,0.12), transparent 32%),
            linear-gradient(180deg, #F8FBFF 0%, #EEF6FF 100%);
          border-top: 1px solid ${L.border};
        }
        .manager-dashboard-head,
        .manager-card-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
        }
        .manager-summary-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
        }
        .manager-grid {
          display: grid;
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 16px;
          align-items: stretch;
        }
        .manager-span-2 { grid-column: span 4; }
        .manager-card {
          grid-column: span 2;
          background:
            radial-gradient(circle at 0% 0%, rgba(14,165,233,0.08), transparent 38%),
            linear-gradient(180deg, rgba(255,255,255,0.96), rgba(248,251,255,0.93));
          border: 1px solid rgba(148,163,184,0.30);
          border-radius: ${L.r.xl}px;
          box-shadow: 0 1px 0 rgba(255,255,255,0.90) inset, 0 12px 28px rgba(15,23,42,0.075);
          padding: 18px;
          min-height: 224px;
          transition: transform 180ms cubic-bezier(0.16,1,0.3,1), box-shadow 180ms, border-color 180ms;
        }
        @media (hover: hover) and (pointer: fine) {
          .manager-card:hover {
            transform: translateY(-2px);
            border-color: rgba(37,99,235,0.28);
            box-shadow: 0 1px 0 rgba(255,255,255,0.90) inset, 0 16px 38px rgba(15,23,42,0.10), 0 8px 24px rgba(37,99,235,0.08);
          }
        }
        .manager-card.manager-span-2 { grid-column: span 4; }
        .manager-donut-card {
          min-height: 336px;
          background:
            radial-gradient(circle at 50% 39%, rgba(14,165,233,0.17), transparent 40%),
            radial-gradient(circle at 8% 2%, rgba(37,99,235,0.10), transparent 30%),
            linear-gradient(180deg, rgba(255,255,255,0.98), rgba(248,251,255,0.96));
          border-color: rgba(37,99,235,0.22);
        }
        .manager-card-title { font-family: ${L.headFont}; font-size: 15px; font-weight: 800; color: ${L.onSurface}; margin: 0 0 2px; }
        .manager-card-sub   { font-family: ${L.monoFont}; font-size: 10px; color: ${L.onSurfaceVar}; margin: 0; }
        .manager-reference-pill, .manager-pill {
          border-radius: ${L.r.full}px;
          background: rgba(0,61,155,0.08);
          border: 1px solid rgba(0,61,155,0.16);
          padding: 4px 8px;
          font-family: ${L.monoFont};
          font-size: 10px;
          color: ${L.primary};
          font-weight: 800;
          white-space: nowrap;
        }
        .manager-reference-pill {
          background: rgba(255,255,255,0.72);
          color: ${L.onSurfaceVar};
          border-color: rgba(195,198,214,0.72);
          padding: 6px 10px;
        }
        .manager-metric-tile {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 13px;
          min-height: 128px;
          background: radial-gradient(circle at 100% 0%, rgba(14,165,233,0.07), transparent 38%), rgba(255,255,255,0.92);
          border: 1px solid;
          border-radius: ${L.r.xl}px;
          box-shadow: 0 1px 0 rgba(255,255,255,0.9) inset, 0 8px 20px rgba(15,23,42,0.055);
          padding: 16px;
          transition: transform 160ms cubic-bezier(0.16,1,0.3,1), box-shadow 160ms;
        }
        @media (hover: hover) and (pointer: fine) {
          .manager-metric-tile:hover { transform: translateY(-1px); box-shadow: 0 1px 0 rgba(255,255,255,0.9) inset, 0 12px 26px rgba(15,23,42,0.075); }
        }
        .manager-donut-layout {
          display: grid;
          grid-template-columns: minmax(180px, 196px) minmax(0, 1fr);
          gap: 18px;
          align-items: center;
          margin-top: 18px;
        }
        .manager-donut-shell {
          position: relative;
          width: 196px; height: 196px;
          border-radius: 50%;
          background: radial-gradient(circle at 42% 34%, rgba(255,255,255,0.92), transparent 42%), linear-gradient(145deg, rgba(255,255,255,0.92), rgba(219,234,254,0.72));
          box-shadow: inset 0 0 0 1px rgba(37,99,235,0.14), 0 16px 34px rgba(37,99,235,0.14);
        }
        .manager-donut-legend { display: grid; gap: 10px; min-width: 0; }
        .manager-donut-row {
          display: grid;
          grid-template-columns: 12px minmax(0, 1fr) auto;
          gap: 8px; align-items: center; min-width: 0; padding: 9px 10px;
        }
        .manager-factory-row {
          display: grid;
          grid-template-columns: minmax(170px, 1fr) minmax(360px, 1.6fr);
          gap: 14px; align-items: center;
          border: 1px solid rgba(148,163,184,0.24);
          border-radius: ${L.r.lg}px;
          background: linear-gradient(135deg, rgba(255,255,255,0.86), rgba(248,250,252,0.72));
          padding: 11px 12px;
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.82);
          transition: transform 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
        }
        .manager-row-metrics {
          display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px; font-family: ${L.monoFont}; font-size: 10px; color: ${L.onSurfaceVar}; text-align: right;
        }
        .manager-row-metrics b { color: ${L.onSurface}; font-size: 12px; font-weight: 900; letter-spacing: -0.01em; }
        @media (hover: hover) and (pointer: fine) {
          .manager-factory-row:hover { transform: translateY(-1px); border-color: rgba(37,99,235,0.24); box-shadow: inset 0 1px 0 rgba(255,255,255,0.9), 0 12px 24px rgba(15,23,42,0.07); }
        }
        @media (max-width: 1024px) {
          .kpi-card-grid, .manager-summary-grid, .manager-grid { grid-template-columns: 1fr; }
          .manager-span-2, .manager-card, .manager-card.manager-span-2 { grid-column: span 1; }
          .manager-factory-row { grid-template-columns: 1fr; }
          .manager-row-metrics { text-align: left; }
          .manager-donut-layout { grid-template-columns: 1fr; justify-items: center; }
          .manager-donut-legend { width: 100%; }
        }
        @media (max-width: 640px) {
          .manager-dashboard { padding: 18px 16px 20px; }
          .manager-dashboard-head, .manager-card-head { flex-direction: column; }
          .manager-row-metrics { grid-template-columns: 1fr 1fr; }
        }
        @media (prefers-reduced-motion: reduce) {
          * { animation-duration: 0.001ms !important; animation-iteration-count: 1 !important; transition-duration: 0.001ms !important; }
        }
      `}</style>

      <div className="overview-shell stagger-in">

        {/* ── Mode tabs ── */}
        <ModeTabBar mode={dashMode} onMode={setDashMode} siteAvailable={siteId !== null} />

        {/* ── Production Site dashboard ── */}
        {dashMode === 'site' && siteId !== null && (
          <SiteDashboardSection siteId={siteId} siteName={siteName} />
        )}

        {/* ── Site required notice ── */}
        {dashMode === 'site' && siteId === null && (
          <div style={{ padding: '18px 20px', borderRadius: L.r.xl,
            background: 'rgba(255,255,255,0.82)', border: `1px solid ${L.border}`,
            fontFamily: L.monoFont, fontSize: 12, color: L.onSurfaceVar,
            display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            Select a production site from the left panel to view its dashboard.
          </div>
        )}

        {/* ── Factory Overview (hidden when site mode active) ── */}
        {dashMode === 'overview' && <>

        {/* ── Control bar ── */}
        <DashboardControlBar
          timeRange={timeRange}
          onTimeRange={r => { setTimeRange(r); setAsOf(null) }}
          topN={topN}
          onTopN={setTopN}
          lastUpdated={lastUpdated}
          loading={dash.loading}
          onRefresh={() => setRefreshKey(k => k + 1)}
          asOf={asOf}
        />

        {/* ── Page header ── */}
        <header className="overview-hero">
          <div>
            <h1 style={{ fontFamily: L.headFont, fontSize: 28, fontWeight: 700, color: L.onSurface, margin: '0 0 4px', lineHeight: 1.2 }}>
              Factory Overview
            </h1>
            <p style={{ margin: 0, fontFamily: "'Inter',sans-serif", fontSize: 14, color: L.onSurfaceVar }}>
              Real-time energy distribution and asset performance across all production sites.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="overview-status-chip">
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: liveData ? '#10B981' : '#fbbf24' }}/>
              {liveData ? 'Live Telemetry' : dash.loading ? 'Connecting…' : 'No Live Data'}
            </div>
            <div className="surface-premium overview-clock">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={L.primary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
              </svg>
              <span style={{ fontFamily: L.monoFont, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: L.onSurfaceVar }}>
                {'Viewed: '}<span style={{ color: L.onSurface, fontWeight: 700 }}><Clock /></span>
              </span>
            </div>
          </div>
        </header>

        {/* ── Live / fallback banner ── */}
        <div className="overview-data-note" style={liveData ? { borderColor: 'rgba(0,78,50,0.24)', background: 'rgba(0,78,50,0.04)' } : undefined}>
          {liveData ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 8px', borderRadius: L.r.full, background: 'rgba(0,78,50,0.10)', border: '1px solid rgba(0,78,50,0.22)', fontFamily: L.monoFont, fontSize: 10, fontWeight: 800, color: '#004e32', whiteSpace: 'nowrap' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981' }}/>
              Live
            </span>
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 8px', borderRadius: L.r.full, background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.22)', fontFamily: L.monoFont, fontSize: 10, fontWeight: 800, color: '#92400e', whiteSpace: 'nowrap' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f59e0b' }}/>
              {dash.loading ? 'Loading…' : 'No Data'}
            </span>
          )}
          <div>
            {liveData ? (
              <>
                <strong>Live monitoring data active.</strong>
                <span>
                  {'KPI values are sourced from the monitoring database'}
                  {dash.summary?.as_of ? ` · as of ${new Date(dash.summary.as_of as unknown as string).toLocaleString()}` : ''}.
                </span>
              </>
            ) : dash.loading ? (
              <>
                <strong>Connecting to monitoring database…</strong>
                <span>Fetching live telemetry. This usually takes a moment.</span>
              </>
            ) : (
              <>
                <strong>No live data returned for this period.</strong>
                <span>
                  {'The monitoring database may be offline, or no readings match the selected time range. '}
                  {'Try “Default” period or check backend connection.'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* ── KPI row (3 real-data tiles) ── */}
        <div className="kpi-card-grid">
          <GridDemandCard summary={dash.summary} powerTrend={dash.powerTrend} loading={dash.loading} />
          <PeriodEnergyCard summary={dash.summary} loading={dash.loading} />
          <PeakDemandCard summary={dash.summary} loading={dash.loading} />
        </div>

        {/* ── Factory Active Power Trend (full width) ── */}
        <div className="surface-premium" style={{ borderRadius: L.r.xl, overflow: 'hidden', border: '1px solid rgba(148,163,184,0.26)', boxShadow: '0 1px 0 rgba(255,255,255,0.9) inset, 0 10px 28px rgba(15,23,42,0.075)' }}>
          <div className="overview-visual-head">
            <div>
              <h4 style={{ fontFamily: L.headFont, fontSize: 15, fontWeight: 800, color: L.onSurface, margin: 0 }}>Factory Active Power Trend</h4>
              <p style={{ fontFamily: L.monoFont, fontSize: 10, color: L.onSurfaceVar, margin: '3px 0 0' }}>
                {dash.powerTrend?.data_available
                  ? `${dash.powerTrend.points.length} data points · ${dash.powerTrend.resolution} resolution`
                  : 'Total factory active power over selected period'}
              </p>
            </div>
            {dash.powerTrend?.data_available && (
              <span style={{ padding: '4px 10px', borderRadius: L.r.full, background: 'rgba(37,99,235,0.08)', border: '1px solid rgba(37,99,235,0.18)', fontFamily: L.monoFont, fontSize: 10, fontWeight: 700, color: L.primary }}>
                {dash.powerTrend.resolution}
              </span>
            )}
          </div>
          <div style={{ padding: '8px 18px 18px' }}>
            <TrendChart
              trend={dash.powerTrend}
              loading={dash.loading}
              unit="kW"
              color="#2563EB"
              emptyMsg="No active power readings for this period."
            />
          </div>
        </div>

        {/* ── Data freshness strip ── */}
        {dash.freshness?.data_available && dash.freshness.items.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '10px 14px', borderRadius: L.r.lg, background: 'rgba(255,255,255,0.72)', border: '1px solid rgba(148,163,184,0.22)', boxShadow: '0 1px 0 rgba(255,255,255,0.9) inset', alignItems: 'center' }}>
            <span style={{ fontFamily: L.monoFont, fontSize: 10, color: L.onSurfaceVar, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.06em' }}>Data Freshness</span>
            {dash.freshness.items.map(item => (
              <span key={item.site_id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 9px', borderRadius: L.r.full, background: item.stale ? 'rgba(186,26,26,0.08)' : 'rgba(0,78,50,0.08)', border: `1px solid ${item.stale ? 'rgba(186,26,26,0.22)' : 'rgba(0,78,50,0.22)'}`, fontFamily: L.monoFont, fontSize: 10, fontWeight: 700, color: item.stale ? '#ba1a1a' : '#004e32' }}>
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: item.stale ? '#ba1a1a' : '#10B981' }}/>
                {item.site_name}
                {item.age_seconds != null && (
                  <span style={{ fontWeight: 400, opacity: 0.7 }}>
                    {' · '}{item.age_seconds < 120 ? `${Math.round(item.age_seconds)}s` : item.age_seconds < 3600 ? `${Math.round(item.age_seconds / 60)}m` : `${Math.round(item.age_seconds / 3600)}h`}
                  </span>
                )}
              </span>
            ))}
          </div>
        )}

        <FactoryEnergyMap />

        {/* ── Error banner ── */}
        {dash.error && (
          <div style={{ padding: '10px 16px', borderRadius: 10, background: 'rgba(186,26,26,0.06)', border: '1px solid rgba(186,26,26,0.22)', fontFamily: L.monoFont, fontSize: 11, color: '#ba1a1a', display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            One or more monitoring endpoints failed. Showing available data only. Check backend logs and authentication.
          </div>
        )}

        {/* ── Manager / energy section ── */}
        <ManagerDashboardSection
          summary={dash.summary}
          energyShares={dash.energyShares}
          topConsumers={dash.topConsumers}
          sitePower={dash.sitePower}
          energyTrend={dash.energyTrend}
          loading={dash.loading}
        />

        </>}{/* end dashMode === 'overview' */}

      </div>
    </>
  )
}
