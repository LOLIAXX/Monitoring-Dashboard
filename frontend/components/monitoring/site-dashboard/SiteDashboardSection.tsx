'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { getToken } from '@/lib/auth'
import {
  fetchSiteDashboardSummary,
  fetchSitePhaseCurrentLatest,
  fetchSitePowerTrend,
  fetchSiteEnergyTrend,
  fetchSiteImbalance,
  type SiteDashboardSummary,
  type PhaseCurrentResult,
  type DashboardTrendResponse,
  type SiteImbalanceResponse,
  type PhaseImbalanceResult,
} from '@/lib/monitoringDashboardApi'

// ── Design tokens ─────────────────────────────────────────────────────────────
const T = {
  head: "'Hanken Grotesk','Inter',system-ui,sans-serif",
  mono: "'JetBrains Mono','Fira Mono',monospace",
  primary: '#003d9b',
  border: 'rgba(148,163,184,0.30)',
  on: '#191c1e',
  onVar: '#434654',
  r: { sm: 4, md: 8, lg: 12, xl: 16, full: 9999 },
  L1: '#ef4444', L2: '#22c55e', L3: '#3b82f6',
}

type SiteTimeRange = 'today' | '24h' | '7d' | '30d'

function timeParams(range: SiteTimeRange) {
  const now = new Date()
  const iso = (d: Date) => d.toISOString()
  if (range === 'today') {
    const s = new Date(now); s.setHours(0, 0, 0, 0)
    return { start_ts: iso(s), end_ts: iso(now), bucket: '1h' }
  }
  if (range === '24h') return { start_ts: iso(new Date(now.getTime() - 86_400_000)), end_ts: iso(now), bucket: '1h' }
  if (range === '7d')  return { start_ts: iso(new Date(now.getTime() - 7  * 86_400_000)), end_ts: iso(now), bucket: '1h' }
  return { start_ts: iso(new Date(now.getTime() - 30 * 86_400_000)), end_ts: iso(now), bucket: '1d' }
}

function fmtPower(kw: number)  { return kw >= 1000 ? `${(kw/1000).toFixed(2)} MW`  : `${kw.toFixed(1)} kW` }
function fmtEnergy(kwh: number){ return kwh >= 1_000_000 ? `${(kwh/1_000_000).toFixed(2)} GWh` : kwh >= 1000 ? `${(kwh/1000).toFixed(2)} MWh` : `${kwh.toFixed(1)} kWh` }
function fmtCurrent(a: number) { return a >= 1000 ? `${(a/1000).toFixed(2)} kA` : `${a.toFixed(1)} A` }
function fmtTick(iso: string, total: number) {
  const d = new Date(iso)
  return total <= 48
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

const SKEL: React.CSSProperties = {
  display: 'inline-block', background: 'rgba(148,163,184,0.18)',
  borderRadius: 6, animation: 'site-skel 1.4s ease-in-out infinite',
}

// ── SVG Trend Chart ───────────────────────────────────────────────────────────
function TrendChart({ data, color, loading, emptyMsg }: {
  data: DashboardTrendResponse | null; color: string; loading: boolean; emptyMsg: string
}) {
  const pts = data?.points ?? []
  const W = 600; const H = 120; const P = { t: 8, b: 24, l: 44, r: 10 }
  const cW = W - P.l - P.r; const cH = H - P.t - P.b

  if (loading) return (
    <div style={{ height: H, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(148,163,184,0.06)', borderRadius: T.r.lg }}>
      <span style={{ ...SKEL, width: 100, height: 14 }} />
    </div>
  )
  if (!data?.data_available || pts.length === 0) return (
    <div style={{ height: H, display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 6, background: 'rgba(148,163,184,0.06)', borderRadius: T.r.lg }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={T.onVar}
        strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
      </svg>
      <span style={{ fontFamily: T.mono, fontSize: 11, color: T.onVar }}>{emptyMsg}</span>
    </div>
  )

  const vals = pts.map(p => p.value)
  const minV = Math.min(...vals); const maxV = Math.max(...vals); const span = maxV - minV || 1
  const x = (i: number) => P.l + (i / Math.max(pts.length - 1, 1)) * cW
  const y = (v: number) => P.t + cH - ((v - minV) / span) * cH
  const line = pts.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')
  const area = `M${x(0)},${y(pts[0].value)} ` +
    pts.slice(1).map((p, i) => `L${x(i+1)},${y(p.value)}`).join(' ') +
    ` L${x(pts.length-1)},${P.t+cH} L${x(0)},${P.t+cH} Z`
  const gId = `sg${color.replace(/\W/g,'')}`
  const yLabels = [minV, (minV+maxV)/2, maxV]
  const xStep = Math.max(1, Math.floor(pts.length / 6))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width:'100%', height: H, display:'block' }}
      preserveAspectRatio="none" role="img" aria-label="Trend chart">
      <defs>
        <linearGradient id={gId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22"/>
          <stop offset="100%" stopColor={color} stopOpacity="0.02"/>
        </linearGradient>
      </defs>
      {yLabels.map((v, i) => (
        <g key={i}>
          <line x1={P.l} x2={W-P.r} y1={y(v)} y2={y(v)} stroke="rgba(100,116,139,0.14)" strokeWidth="1"/>
          <text x={P.l-4} y={y(v)+4} textAnchor="end" fontFamily={T.mono} fontSize="9" fill={T.onVar}>
            {v >= 1000 ? `${(v/1000).toFixed(1)}k` : v.toFixed(0)}
          </text>
        </g>
      ))}
      <path d={area} fill={`url(#${gId})`}/>
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.8"
        strokeLinejoin="round" strokeLinecap="round"/>
      {pts.filter((_, i) => i % xStep === 0 || i === pts.length - 1).map((p, i) => {
        const idx = pts.indexOf(p)
        return (
          <text key={i} x={x(idx)} y={H-4} textAnchor="middle" fontFamily={T.mono} fontSize="9" fill={T.onVar}>
            {fmtTick(p.bucket, pts.length)}
          </text>
        )
      })}
    </svg>
  )
}

// ── KPI Tile ──────────────────────────────────────────────────────────────────
function KpiTile({ label, formatted, sub, accent, loading }: {
  label: string; formatted: string | null; sub?: string; accent: string; loading: boolean
}) {
  const parts = formatted?.split(' ') ?? []
  const val = parts[0] ?? null; const unit = parts[1] ?? null
  return (
    <div style={{ background: 'linear-gradient(180deg,rgba(255,255,255,0.97),rgba(248,251,255,0.93))',
      border: `1px solid ${T.border}`, borderRadius: T.r.xl, padding: '16px 18px',
      boxShadow: '0 1px 0 rgba(255,255,255,0.9) inset, 0 8px 20px rgba(15,23,42,0.055)' }}>
      <div style={{ fontFamily: T.mono, fontSize: 10, color: T.onVar, textTransform: 'uppercase',
        letterSpacing: '0.06em', marginBottom: 8 }}>{label}</div>
      {loading
        ? <span style={{ ...SKEL, width: 72, height: 28, display: 'block' }} />
        : <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
            <span style={{ fontFamily: T.head, fontSize: 26, fontWeight: 800,
              color: val ? T.on : T.onVar, lineHeight: 1 }}>{val ?? '—'}</span>
            {unit && val && <span style={{ fontFamily: T.mono, fontSize: 11, color: accent }}>{unit}</span>}
          </div>
      }
      {sub && !loading && (
        <div style={{ fontFamily: T.mono, fontSize: 10, color: T.onVar, marginTop: 5 }}>{sub}</div>
      )}
    </div>
  )
}

// ── Phase current meters ──────────────────────────────────────────────────────
function PhaseCurrentMeters({ data, loading }: { data: PhaseCurrentResult | null; loading: boolean }) {
  if (loading) return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
      {['L1','L2','L3'].map(l => (
        <div key={l} style={{ background: 'rgba(255,255,255,0.9)', border: `1px solid ${T.border}`,
          borderRadius: T.r.xl, padding: '16px 18px', minHeight: 86 }}>
          <span style={{ ...SKEL, width: 60, height: 12, display: 'block', marginBottom: 10 }} />
          <span style={{ ...SKEL, width: 72, height: 22, display: 'block' }} />
        </div>
      ))}
    </div>
  )
  if (!data?.available || data.items.length === 0) return (
    <div style={{ padding: '14px 16px', borderRadius: T.r.lg, background: 'rgba(148,163,184,0.06)',
      border: `1px solid ${T.border}`, fontFamily: T.mono, fontSize: 11, color: T.onVar, textAlign: 'center' }}>
      No phase current tags found for this site
    </div>
  )
  const phaseMap = new Map(data.items.map(it => [it.phase, it]))
  const phaseColor = (ph: string) => ph === 'l1' ? T.L1 : ph === 'l2' ? T.L2 : T.L3
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
        {(['l1','l2','l3'] as const).map(ph => {
          const item = phaseMap.get(ph); const col = phaseColor(ph)
          return (
            <div key={ph} style={{ background: `linear-gradient(180deg,rgba(255,255,255,0.97),${col}08)`,
              border: `1px solid ${col}28`, borderRadius: T.r.xl, padding: '16px 18px',
              boxShadow: `0 1px 0 rgba(255,255,255,0.9) inset, 0 6px 16px ${col}12` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 10 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: col, boxShadow: `0 0 6px ${col}66` }} />
                <span style={{ fontFamily: T.mono, fontSize: 10, fontWeight: 800, color: col,
                  textTransform: 'uppercase', letterSpacing: '0.08em' }}>{ph.toUpperCase()}</span>
              </div>
              {item
                ? <>
                    <div style={{ fontFamily: T.head, fontSize: 22, fontWeight: 800, color: T.on, lineHeight: 1 }}>
                      {fmtCurrent(item.value_a)}
                    </div>
                    <div style={{ fontFamily: T.mono, fontSize: 9, color: T.onVar, marginTop: 6 }}>
                      {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </>
                : <div style={{ fontFamily: T.mono, fontSize: 13, color: T.onVar }}>—</div>
              }
            </div>
          )
        })}
      </div>
      {data.imbalance_pct != null && (
        <div style={{ fontFamily: T.mono, fontSize: 10, color: T.onVar, display: 'flex', gap: 6 }}>
          <span style={{ color: data.imbalance_pct > 5 ? '#ef4444' : '#22c55e', fontWeight: 800 }}>
            ⌀ Current imbalance: {data.imbalance_pct.toFixed(1)}%
          </span>
          {data.imbalance_pct > 5 && <span style={{ color: '#ef4444' }}>· above 5% threshold</span>}
        </div>
      )}
    </div>
  )
}

// ── Imbalance card ────────────────────────────────────────────────────────────
function ImbalanceRow({ label, v }: { label: string; v: PhaseImbalanceResult | undefined }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr 1fr 70px', gap: 10,
      padding: '9px 0', borderBottom: `1px solid ${T.border}`, alignItems: 'center' }}>
      <span style={{ fontFamily: T.mono, fontSize: 10, fontWeight: 700, color: T.onVar }}>{label}</span>
      {v?.available
        ? <>
            <span style={{ fontFamily: T.mono, fontSize: 11, color: T.on }}>min {v.minimum?.toFixed(1) ?? '—'}</span>
            <span style={{ fontFamily: T.mono, fontSize: 11, color: T.on }}>avg {v.average?.toFixed(1) ?? '—'}</span>
            <span style={{ fontFamily: T.mono, fontSize: 11, color: T.on }}>max {v.maximum?.toFixed(1) ?? '—'}</span>
            <span style={{ fontFamily: T.mono, fontSize: 11, fontWeight: 800,
              color: (v.imbalance_pct ?? 0) > 5 ? '#ef4444' : '#22c55e' }}>
              {v.imbalance_pct != null ? `${v.imbalance_pct.toFixed(1)}%` : '—'}
            </span>
          </>
        : <span style={{ gridColumn: 'span 4', fontFamily: T.mono, fontSize: 11, color: T.onVar }}>
            No {label.toLowerCase()} imbalance data
          </span>
      }
    </div>
  )
}

function SiteImbalanceCard({ data, loading }: { data: SiteImbalanceResponse | null; loading: boolean }) {
  const cs: React.CSSProperties = {
    background: 'linear-gradient(180deg,rgba(255,255,255,0.97),rgba(248,251,255,0.93))',
    border: `1px solid ${T.border}`, borderRadius: T.r.xl, padding: '18px 20px',
    boxShadow: '0 1px 0 rgba(255,255,255,0.9) inset, 0 8px 20px rgba(15,23,42,0.055)',
  }
  if (loading) return (
    <div style={cs}>
      <span style={{ ...SKEL, width: 120, height: 14, display: 'block', marginBottom: 12 }} />
      <span style={{ ...SKEL, width: '80%', height: 10, display: 'block', marginBottom: 8 }} />
      <span style={{ ...SKEL, width: '60%', height: 10, display: 'block' }} />
    </div>
  )
  if (!data?.data_available) return (
    <div style={{ ...cs, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 80 }}>
      <span style={{ fontFamily: T.mono, fontSize: 11, color: T.onVar }}>No imbalance data for this site</span>
    </div>
  )
  return (
    <div style={cs}>
      <h3 style={{ fontFamily: T.head, fontSize: 14, fontWeight: 700, color: T.on, margin: '0 0 12px' }}>
        Current / Voltage Imbalance
      </h3>
      <ImbalanceRow label="Current" v={data.current} />
      <ImbalanceRow label="Voltage" v={data.voltage} />
    </div>
  )
}

// ── Dashboard state ───────────────────────────────────────────────────────────
interface SiteDash {
  summary:     SiteDashboardSummary | null
  phase:       PhaseCurrentResult   | null
  powerTrend:  DashboardTrendResponse | null
  energyTrend: DashboardTrendResponse | null
  imbalance:   SiteImbalanceResponse | null
  loading:     boolean
  error:       string | null
  lastUpdated: Date | null
}

// ── Main component ────────────────────────────────────────────────────────────
export default function SiteDashboardSection({ siteId, siteName }: { siteId: number; siteName: string }) {
  const [range, setRange]       = useState<SiteTimeRange>('24h')
  const [refreshKey, setRefreshKey] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [dash, setDash]         = useState<SiteDash>({
    summary: null, phase: null, powerTrend: null, energyTrend: null,
    imbalance: null, loading: false, error: null, lastUpdated: null,
  })

  const load = useCallback(() => {
    const token = getToken()
    if (!token) return
    const { start_ts, end_ts, bucket } = timeParams(range)
    setDash(d => ({ ...d, loading: true, error: null }))
    setSpinning(true)
    Promise.allSettled([
      fetchSiteDashboardSummary(token, siteId, { start_ts, end_ts }),
      fetchSitePhaseCurrentLatest(token, siteId),
      fetchSitePowerTrend(token, siteId, { start_ts, end_ts, bucket_interval: bucket }),
      fetchSiteEnergyTrend(token, siteId, { start_ts, end_ts, bucket_interval: bucket }),
      fetchSiteImbalance(token, siteId),
    ]).then(([sumR, phR, ptR, etR, imR]) => {
      const anyErr = [sumR, phR, ptR, etR, imR].some(r => r.status === 'rejected')
      setDash({
        summary:     sumR.status === 'fulfilled' ? sumR.value : null,
        phase:       phR.status  === 'fulfilled' ? phR.value  : null,
        powerTrend:  ptR.status  === 'fulfilled' ? ptR.value  : null,
        energyTrend: etR.status  === 'fulfilled' ? etR.value  : null,
        imbalance:   imR.status  === 'fulfilled' ? imR.value  : null,
        loading: false,
        error: anyErr ? 'One or more endpoints could not be reached.' : null,
        lastUpdated: new Date(),
      })
      setTimeout(() => setSpinning(false), 400)
    })
  }, [siteId, range])

  useEffect(() => { load() }, [load, refreshKey])

  const s = dash.summary?.data_available ? dash.summary : null
  const asOf = s?.as_of ? new Date(s.as_of).toLocaleTimeString() : null
  const loadPct = s && s.peak_demand_kw > 0
    ? Math.min(Math.round((s.active_power_kw / s.peak_demand_kw) * 100), 100) : null

  const RANGES: { k: SiteTimeRange; label: string }[] = [
    { k: 'today', label: 'Today' }, { k: '24h', label: 'Last 24h' },
    { k: '7d', label: 'Last 7d' }, { k: '30d', label: 'Last 30d' },
  ]

  return (
    <>
      <style>{`
        @keyframes site-skel { 0%,100%{opacity:.45} 50%{opacity:1} }
        @keyframes site-spin  { to { transform: rotate(360deg); } }
        .site-ctrl-btn {
          padding: 6px 13px; border: 1px solid ${T.border}; border-radius: ${T.r.lg}px;
          font-family: ${T.mono}; font-size: 11px; font-weight: 700; cursor: pointer;
          transition: background 140ms, color 140ms, border-color 140ms; background: rgba(255,255,255,0.82); color: ${T.onVar};
        }
        .site-ctrl-btn[data-active="true"] { background: ${T.primary}; color: #fff; border-color: ${T.primary}; }
        .site-sec { background: linear-gradient(180deg,rgba(255,255,255,0.97),rgba(248,251,255,0.93));
          border: 1px solid ${T.border}; border-radius: ${T.r.xl}px; padding: 20px 22px;
          box-shadow: 0 1px 0 rgba(255,255,255,0.9) inset, 0 10px 26px rgba(15,23,42,0.06); }
        .site-sec h3 { font-family: ${T.head}; font-size: 14px; font-weight: 700; color: ${T.on}; margin: 0 0 14px; }
      `}</style>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

        {/* Control bar */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10,
          padding: '12px 16px', background: 'rgba(255,255,255,0.82)',
          border: `1px solid ${T.border}`, borderRadius: T.r.xl,
          boxShadow: '0 1px 0 rgba(255,255,255,0.9) inset' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e',
              boxShadow: '0 0 6px rgba(34,197,94,0.5)' }} />
            <span style={{ fontFamily: T.mono, fontSize: 11, fontWeight: 800, color: T.on }}>{siteName}</span>
          </div>
          <div style={{ width: 1, height: 20, background: T.border }} />
          <div style={{ display: 'flex', gap: 4 }}>
            {RANGES.map(r => (
              <button key={r.k} type="button" className="site-ctrl-btn"
                data-active={String(range === r.k)} onClick={() => setRange(r.k)}>
                {r.label}
              </button>
            ))}
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
            {dash.lastUpdated && (
              <span style={{ fontFamily: T.mono, fontSize: 10, color: T.onVar }}>
                Updated {dash.lastUpdated.toLocaleTimeString()}{asOf ? ` · as of ${asOf}` : ''}
              </span>
            )}
            <button type="button" className="site-ctrl-btn"
              onClick={() => setRefreshKey(n => n + 1)}
              aria-label="Refresh site dashboard"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
                style={spinning ? { animation: 'site-spin 0.6s linear infinite' } : undefined}
                aria-hidden="true">
                <polyline points="23 4 23 10 17 10"/>
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
              </svg>
              Refresh
            </button>
          </div>
        </div>

        {/* Error banner */}
        {dash.error && (
          <div style={{ padding: '10px 14px', borderRadius: T.r.lg, fontFamily: T.mono, fontSize: 11,
            background: 'rgba(186,26,26,0.06)', border: '1px solid rgba(186,26,26,0.22)', color: '#ba1a1a',
            display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            {dash.error} Showing available data only. Try Last 24 hours.
          </div>
        )}

        {/* KPI row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14 }}>
          <KpiTile label="Active Power"  accent={T.primary} loading={dash.loading}
            formatted={s ? fmtPower(s.active_power_kw) : null} />
          <KpiTile label="Daily Energy"  accent="#0ea5e9"  loading={dash.loading}
            formatted={s ? fmtEnergy(s.daily_energy_kwh) : null} />
          <KpiTile label="Period Energy" accent="#8b5cf6"  loading={dash.loading}
            formatted={s ? fmtEnergy(s.period_energy_kwh) : null}
            sub={`range: ${range}`} />
          <KpiTile label="Peak Demand"   accent="#f59e0b"  loading={dash.loading}
            formatted={s ? fmtPower(s.peak_demand_kw) : null}
            sub={loadPct != null ? `Load factor ${loadPct}%` : undefined} />
        </div>

        {/* Phase current */}
        <div className="site-sec">
          <h3>Phase Current — L1 / L2 / L3</h3>
          <PhaseCurrentMeters data={dash.phase} loading={dash.loading} />
        </div>

        {/* Power trend — full width */}
        <div className="site-sec">
          <h3>Site Active Power Trend</h3>
          <TrendChart data={dash.powerTrend} color={T.primary} loading={dash.loading}
            emptyMsg="No power readings for selected time range" />
        </div>

        {/* Energy + Imbalance side by side */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 14, alignItems: 'start' }}>
          <div className="site-sec">
            <h3>Site Energy Trend</h3>
            <TrendChart data={dash.energyTrend} color="#0ea5e9" loading={dash.loading}
              emptyMsg="No energy readings for selected time range" />
          </div>
          <SiteImbalanceCard data={dash.imbalance} loading={dash.loading} />
        </div>

      </div>
    </>
  )
}
