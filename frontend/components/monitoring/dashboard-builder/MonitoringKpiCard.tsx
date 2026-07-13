'use client'

import { L, C } from '@/components/monitoring/monitoringColors'
import type { MockKpiMetric } from '@/lib/monitoringMockDashboardData'

export default function MonitoringKpiCard({ metric }: { metric: MockKpiMetric }) {
  const tone = toneColor(metric.tone)
  const pct = metric.target ? Math.min((metric.value / metric.target) * 100, 100) : 0

  return (
    <article
      className="monitoring-kpi-card"
      style={{
        display: 'flex',
        minHeight: 186,
        minWidth: 0,
        flexDirection: 'column',
        gap: 14,
        borderRadius: L.r.xl,
        padding: '16px 16px 14px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: L.outline, fontFamily: L.monoFont, fontSize: 10, fontWeight: 850, letterSpacing: '0.055em', textTransform: 'uppercase' }}>
            <span style={{ width: 7, height: 7, borderRadius: 999, background: tone, boxShadow: `0 0 0 4px color-mix(in srgb, ${tone} 12%, transparent)` }} />
            {metric.title}
          </div>
          <div className="metric-stack" style={{ marginTop: 14 }}>
            <span className="metric-value" style={{ fontVariantNumeric: 'tabular-nums' }}>{formatMetricValue(metric.value)}</span>
            <span className="metric-unit">{metric.unit}</span>
          </div>
        </div>
        <div
          className="kpi-icon-plate"
          style={{
            width: 40,
            height: 40,
            flex: '0 0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 11,
            color: tone,
            background: `color-mix(in srgb, ${tone} 10%, white)`,
            border: `1px solid color-mix(in srgb, ${tone} 22%, white)`,
          }}
        >
          <MetricGlyph />
        </div>
      </div>
      <div style={{ marginTop: 'auto' }}>
        <div className="metric-caption" style={{ color: tone }}>
          <span>{metric.changeLabel}</span>
        </div>
        {metric.target && (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6, color: L.outline, fontFamily: L.monoFont, fontSize: 9.5, fontWeight: 750 }}>
              <span>0</span>
              <span>{Math.round(pct)}% of reference</span>
            </div>
            <div className="bullet-track">
              <span className="bullet-fill" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${tone}, ${C.sky})` }} />
              <i className="bullet-target" style={{ left: '82%' }} />
            </div>
          </div>
        )}
      </div>
    </article>
  )
}

function toneColor(tone: MockKpiMetric['tone']): string {
  const map = {
    blue: C.blue,
    emerald: C.emerald,
    amber: C.amber,
    rose: C.rose,
    violet: C.violet,
  }
  return map[tone]
}

function formatMetricValue(value: number): string {
  if (value >= 100) return value.toFixed(0)
  if (value >= 10) return value.toFixed(1)
  return value.toFixed(2)
}

function MetricGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19V5" />
      <path d="M4 19h16" />
      <path d="M8 15l3-4 3 2 5-7" />
      <path d="M17 6h2v2" />
    </svg>
  )
}
