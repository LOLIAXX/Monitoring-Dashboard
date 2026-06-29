'use client'

/**
 * DashboardTableCard — UI-only table slot wrapper.
 *
 * Renders the shared "Not configured" empty state until a query +
 * visualization is chosen. When `children` are provided (a future
 * card-by-card step), they render inside the card chrome. No data fetching.
 */
import type { ReactNode } from 'react'
import { L, C } from '@/components/monitoring/monitoringColors'
import DashboardEmptySlot from './DashboardEmptySlot'

export default function DashboardTableCard({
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
        minHeight: 280,
      }}
    >
      {title && (
        <div style={{ padding: '12px 16px 0', fontFamily: L.headFont, fontSize: 14, fontWeight: 700, color: L.onSurface }}>
          {title}
        </div>
      )}
      <div style={{ flex: 1, display: 'flex', padding: configured ? 16 : 8 }}>
        {configured ? children : <DashboardEmptySlot kind="table" slotLabel={slotLabel} minHeight={220} />}
      </div>
    </div>
  )
}
