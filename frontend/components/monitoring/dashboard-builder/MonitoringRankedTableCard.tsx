'use client'

import { C, L } from '@/components/monitoring/monitoringColors'
import type { MockSharePoint } from '@/lib/monitoringMockDashboardData'
import DashboardPanel from './DashboardPanel'

export default function MonitoringRankedTableCard({ title, data }: { title: string; data: MockSharePoint[] }) {
  const max = Math.max(...data.map((item) => item.valueMwh), 1)

  return (
    <DashboardPanel title={title} eyebrow="Ranking" rightSlot={<span className="status-chip-premium" style={{ color: C.amberText }}>Top N</span>} minHeight={382}>
      <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '36px minmax(0, 1fr) 68px 74px', gap: 10, padding: '0 10px 2px', color: L.outline, fontFamily: L.monoFont, fontSize: 9.5, fontWeight: 850, letterSpacing: '0.045em', textTransform: 'uppercase' }}>
          <span>Rank</span>
          <span>Consumer</span>
          <span style={{ textAlign: 'right' }}>Share</span>
          <span style={{ textAlign: 'right' }}>Energy</span>
        </div>
        {data.map((item, index) => (
          <div key={item.site} className="monitoring-data-row" style={{ padding: '10px 10px 9px', color: item.color }}>
            <div style={{ display: 'grid', gridTemplateColumns: '36px minmax(0, 1fr) 68px 74px', gap: 10, alignItems: 'center' }}>
              <span className="monitoring-rank-pill">{index + 1}</span>
              <span style={{ minWidth: 0, overflow: 'hidden', color: L.onSurface, fontSize: 12.5, fontWeight: 850, textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.site}</span>
              <span style={{ color: L.onSurfaceVar, fontFamily: L.monoFont, fontSize: 11.5, fontWeight: 850, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{item.sharePct.toFixed(1)}%</span>
              <span style={{ color: L.onSurface, fontFamily: L.monoFont, fontSize: 11.5, fontWeight: 900, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{formatEnergy(item.valueMwh)}</span>
            </div>
            <div style={{ height: 6, marginTop: 9, overflow: 'hidden', borderRadius: 999, background: 'rgba(148,163,184,0.14)' }}>
              <div style={{ width: `${(item.valueMwh / max) * 100}%`, height: '100%', borderRadius: 999, background: item.color }} />
            </div>
          </div>
        ))}
      </div>
    </DashboardPanel>
  )
}

function formatEnergy(mwh: number): string {
  return mwh >= 1000 ? `${(mwh / 1000).toFixed(2)} GWh` : `${mwh.toFixed(0)} MWh`
}
