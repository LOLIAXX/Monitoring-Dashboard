'use client'

import type { ReactNode } from 'react'
import { L, C } from '@/components/monitoring/monitoringColors'

export default function DashboardControlBar({
  title,
  subtitle,
  badge,
  rightSlot,
}: {
  title: string
  subtitle?: string
  badge?: ReactNode
  rightSlot?: ReactNode
}) {
  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'stretch',
        justifyContent: 'space-between',
        gap: 20,
        flexWrap: 'wrap',
        padding: '18px 20px',
        borderRadius: L.r.xl,
        background: 'linear-gradient(180deg, rgba(255,255,255,0.96), rgba(248,251,255,0.90))',
        border: `1px solid ${C.cardBorderPremium}`,
        boxShadow: C.cardShadowPremium,
      }}
    >
      <div style={{ display: 'flex', minWidth: 260, maxWidth: 560, flex: '1 1 340px', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: subtitle ? 5 : 0 }}>
          <h1 style={{ fontFamily: L.headFont, fontSize: 24, fontWeight: 850, letterSpacing: '-0.018em', color: L.onSurface, margin: 0, lineHeight: 1.08 }}>
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p style={{ maxWidth: 620, margin: 0, fontFamily: "'Inter',sans-serif", fontSize: 12.5, color: L.onSurfaceVar, lineHeight: 1.5 }}>
            {subtitle}
          </p>
        )}
      </div>
      {rightSlot && (
        <div style={{ display: 'flex', flex: '1 1 620px', alignItems: 'center', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
          {rightSlot}
        </div>
      )}
    </header>
  )
}
