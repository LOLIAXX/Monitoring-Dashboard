'use client'

import { L, C } from '@/components/monitoring/monitoringColors'
import type { MockKpiMetric } from '@/lib/monitoringMockDashboardData'

const CX = 100
const CY = 92
const R = 72
const START_DEG = 225
const ARC_DEG = 270

function polar(deg: number, r: number) {
  const rad = (deg - 90) * (Math.PI / 180)
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) }
}

function arcPath(startDeg: number, endDeg: number, r: number): string {
  const start = polar(startDeg, r)
  const end = polar(endDeg, r)
  const largeArc = endDeg - startDeg > 180 ? 1 : 0
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
}

export default function MonitoringGaugeCard({ metric, max = 30 }: { metric: MockKpiMetric; max?: number }) {
  const fill = Math.min(metric.value / max, 1)
  const endDeg = START_DEG + ARC_DEG * fill
  const color = fill > 0.85 ? C.amber : C.emerald
  const track = arcPath(START_DEG, START_DEG + ARC_DEG, R)
  const active = arcPath(START_DEG, endDeg, R)

  return (
    <article
      className="monitoring-gauge-card"
      style={{
        display: 'flex',
        minHeight: 186,
        minWidth: 0,
        flexDirection: 'column',
        borderRadius: L.r.xl,
        padding: '16px 16px 14px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: L.outline, fontFamily: L.monoFont, fontSize: 10, fontWeight: 850, letterSpacing: '0.055em', textTransform: 'uppercase' }}>
          <span style={{ width: 7, height: 7, borderRadius: 999, background: color, boxShadow: `0 0 0 4px color-mix(in srgb, ${color} 12%, transparent)` }} />
          {metric.title}
        </div>
        <span style={{ color: color, fontFamily: L.monoFont, fontSize: 10, fontWeight: 900 }}>{Math.round(fill * 100)}%</span>
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 126, marginTop: 2 }}>
        <svg viewBox="0 0 200 160" width="100%" height="100%" role="img" aria-label={`${metric.title}: ${metric.value.toFixed(1)} ${metric.unit}`} style={{ display: 'block' }}>
          <path d={track} fill="none" stroke="rgba(148,163,184,0.20)" strokeWidth="18" strokeLinecap="round" />
          <path d={active} fill="none" stroke={color} strokeWidth="18" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 9px ${color}55)` }} />
          <g opacity="0.58" stroke={L.outline} strokeWidth="1">
            <line x1="34" y1="130" x2="24" y2="140" />
            <line x1="166" y1="130" x2="176" y2="140" />
          </g>
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: '30px 0 0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'column',
          }}
        >
          <div className="metric-stack">
            <span className="metric-value" style={{ fontSize: 42, fontVariantNumeric: 'tabular-nums' }}>{metric.value.toFixed(1)}</span>
            <span className="metric-unit">{metric.unit}</span>
          </div>
          <div style={{ marginTop: 6, color: L.onSurfaceVar, fontSize: 11.5, fontWeight: 750 }}>{metric.changeLabel}</div>
        </div>
      </div>
      {metric.note && <div style={{ color: L.outline, fontSize: 10.5, lineHeight: 1.35 }}>{metric.note}</div>}
    </article>
  )
}
