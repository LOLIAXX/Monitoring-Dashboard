'use client'

import { C, L } from '@/components/monitoring/monitoringColors'
import type { MockSharePoint } from '@/lib/monitoringMockDashboardData'
import DashboardPanel from './DashboardPanel'

export default function MonitoringDonutShareCard({ title, data }: { title: string; data: MockSharePoint[] }) {
  const total = data.reduce((sum, item) => sum + item.valueMwh, 0)
  let offset = 25

  return (
    <DashboardPanel title={title} eyebrow="Shares" rightSlot={<span className="status-chip-premium" style={{ color: C.blueText }}>MWh</span>} minHeight={382}>
      <div className="monitoring-share-layout" style={{ display: 'grid', gridTemplateColumns: 'minmax(210px, 0.72fr) minmax(300px, 1.28fr)', gap: 20, alignItems: 'center' }}>
        <div style={{ position: 'relative', minHeight: 226, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="224" height="224" viewBox="0 0 42 42" aria-label="Sites energy share donut" role="img">
            <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="rgba(148,163,184,0.14)" strokeWidth="6.4" />
            {data.map((item) => {
              const segment = (
                <circle
                  key={item.site}
                  cx="21"
                  cy="21"
                  r="15.915"
                  fill="transparent"
                  stroke={item.color}
                  strokeWidth="6.4"
                  strokeDasharray={`${item.sharePct} ${100 - item.sharePct}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                />
              )
              offset -= item.sharePct
              return segment
            })}
          </svg>
          <div style={{ position: 'absolute', textAlign: 'center' }}>
            <div style={{ color: L.onSurface, fontSize: 30, fontWeight: 900, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{(total / 1000).toFixed(2)}</div>
            <div style={{ color: L.outline, fontFamily: L.monoFont, fontSize: 11, fontWeight: 850 }}>GWh total</div>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 72px 82px', gap: 10, padding: '0 10px 2px', color: L.outline, fontFamily: L.monoFont, fontSize: 9.5, fontWeight: 850, letterSpacing: '0.045em', textTransform: 'uppercase' }}>
            <span>Site</span>
            <span style={{ textAlign: 'right' }}>Share</span>
            <span style={{ textAlign: 'right' }}>Energy</span>
          </div>
          {data.map((item) => (
            <div key={item.site} className="monitoring-data-row" style={{ display: 'grid', gridTemplateColumns: '10px minmax(0, 1fr) 72px 82px', alignItems: 'center', gap: 10, padding: '9px 10px', color: item.color }}>
              <span className="legend-swatch" />
              <span style={{ minWidth: 0, overflow: 'hidden', color: L.onSurfaceVar, fontSize: 12, fontWeight: 780, textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.site}</span>
              <span style={{ color: L.onSurface, fontFamily: L.monoFont, fontSize: 11.5, fontWeight: 900, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{item.sharePct.toFixed(1)}%</span>
              <span style={{ color: L.onSurface, fontFamily: L.monoFont, fontSize: 11.5, fontWeight: 850, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{formatEnergy(item.valueMwh)}</span>
            </div>
          ))}
        </div>
      </div>
    </DashboardPanel>
  )
}

function formatEnergy(mwh: number): string {
  return mwh >= 1000 ? `${(mwh / 1000).toFixed(2)} GWh` : `${mwh.toFixed(0)} MWh`
}
