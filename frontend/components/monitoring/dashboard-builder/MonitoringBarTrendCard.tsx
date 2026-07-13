'use client'

import { C, L } from '@/components/monitoring/monitoringColors'
import type { MockTimePoint } from '@/lib/monitoringMockDashboardData'
import DashboardPanel from './DashboardPanel'

export default function MonitoringBarTrendCard({
  title,
  unit,
  data,
  color = C.violet,
}: {
  title: string
  unit: string
  data: MockTimePoint[]
  color?: string
}) {
  const max = Math.ceil(Math.max(...data.map((point) => point.value), 1))
  const latest = data[data.length - 1]

  return (
    <DashboardPanel
      title={title}
      eyebrow="Time series"
      rightSlot={<span className="status-chip-premium" style={{ color: C.violetText }}>{unit}</span>}
      minHeight={348}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '42px minmax(0, 1fr)', gap: 10 }}>
        <div style={{ display: 'grid', height: 238, padding: '12px 0 32px', alignContent: 'space-between', textAlign: 'right' }}>
          {[max, Math.round(max * 0.66), Math.round(max * 0.33), 0].map((tick) => (
            <span key={tick} className="monitoring-axis-label">{tick}</span>
          ))}
        </div>
        <div className="monitoring-chart-plot" style={{ height: 238, padding: '18px 16px 28px', display: 'flex', alignItems: 'end', gap: 7 }}>
          {data.map((point, index) => {
            const height = Math.max((point.value / max) * 100, 6)
            const showLabel = index % 2 === 0 || index === data.length - 1
            return (
              <div key={point.timestamp} style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 8 }}>
                <div
                  title={`${point.label}: ${point.value.toFixed(1)} ${unit}`}
                  style={{
                    height: `${height}%`,
                    minHeight: 14,
                    borderRadius: '6px 6px 3px 3px',
                    background: `linear-gradient(180deg, color-mix(in srgb, ${color} 82%, white), ${color})`,
                    boxShadow: `0 7px 14px color-mix(in srgb, ${color} 18%, transparent)`,
                  }}
                />
                <span className="monitoring-axis-label" style={{ height: 14, overflow: 'hidden', textAlign: 'center', whiteSpace: 'nowrap' }}>
                  {showLabel ? point.label.replace(' 12h', '') : ''}
                </span>
              </div>
            )
          })}
        </div>
      </div>
      <div className="micro-stat-grid" style={{ marginTop: 12 }}>
        <MicroStat label="Latest" value={`${latest?.value.toFixed(1)} ${unit}`} />
        <MicroStat label="Peak" value={`${max.toFixed(1)} ${unit}`} />
      </div>
    </DashboardPanel>
  )
}

function MicroStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="micro-stat">
      <p className="micro-stat-label">{label}</p>
      <p className="micro-stat-value">{value}</p>
    </div>
  )
}
