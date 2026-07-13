'use client'

import { C, L } from '@/components/monitoring/monitoringColors'
import type { MockHealthPoint } from '@/lib/monitoringMockDashboardData'
import DashboardPanel from './DashboardPanel'

export default function MonitoringHealthCard({ title, data }: { title: string; data: MockHealthPoint[] }) {
  return (
    <DashboardPanel title={title} eyebrow="Telemetry" rightSlot={<span className="status-chip-premium" style={{ color: C.emeraldText }}>Mock status</span>} minHeight={330}>
      <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 82px 86px', gap: 10, padding: '0 10px 2px', color: L.outline, fontFamily: L.monoFont, fontSize: 9.5, fontWeight: 850, letterSpacing: '0.045em', textTransform: 'uppercase' }}>
          <span>Site</span>
          <span style={{ textAlign: 'right' }}>Freshness</span>
          <span style={{ textAlign: 'right' }}>Status</span>
        </div>
        {data.map((item) => {
          const tone = statusColor(item.status)
          const pct = Math.round((item.activeTags / item.expectedTags) * 100)
          return (
            <div key={item.site} className="monitoring-data-row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 82px 86px', gap: 10, alignItems: 'center', padding: '10px', color: tone }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span style={{ width: 8, height: 8, flex: '0 0 auto', borderRadius: 999, background: tone, boxShadow: `0 0 0 4px color-mix(in srgb, ${tone} 12%, transparent)` }} />
                  <strong style={{ minWidth: 0, overflow: 'hidden', color: L.onSurface, fontSize: 12.5, textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.site}</strong>
                </div>
                <div style={{ marginTop: 6, color: L.outline, fontSize: 11.2, fontWeight: 650 }}>
                  {item.activeTags} / {item.expectedTags} tags reporting ({pct}%)
                </div>
              </div>
              <span style={{ color: L.onSurface, fontFamily: L.monoFont, fontSize: 12, fontWeight: 900, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{item.lastReadingMinutes} min</span>
              <span className="monitoring-status-badge">{item.status}</span>
            </div>
          )
        })}
      </div>
    </DashboardPanel>
  )
}

function statusColor(status: MockHealthPoint['status']): string {
  if (status === 'Healthy') return C.emerald
  if (status === 'Watch') return C.amber
  return C.rose
}
