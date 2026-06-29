'use client'

/**
 * DashboardKpiCard — UI-only KPI slot wrapper.
 *
 * Until a query + visualization is chosen, it renders the shared
 * "Not configured" empty state. When `children` are provided (a future
 * card-by-card step), it renders them inside the card chrome instead.
 * No data fetching here.
 */
import type { ReactNode } from 'react'
import { L, C } from '@/components/monitoring/monitoringColors'
import DashboardEmptySlot from './DashboardEmptySlot'

export default function DashboardKpiCard({
  slotLabel,
  title,
  children,
}: {
  slotLabel: string
  title?: string
  children?: ReactNode
}) {
  const configured = children != null
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        borderRadius: L.r.lg,
        background: C.cardBg,
        border: `1px solid ${C.cardBorder}`,
        boxShadow: C.cardShadow,
        overflow: 'hidden',
      }}
    >
      {title && (
        <div style={{ padding: '10px 14px 0', fontFamily: L.monoFont, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: L.outline }}>
          {title}
        </div>
      )}
      <div style={{ flex: 1, padding: configured ? 14 : 6 }}>
        {configured ? children : <DashboardEmptySlot kind="kpi" slotLabel={slotLabel} minHeight={120} />}
      </div>
    </div>
  )
}
