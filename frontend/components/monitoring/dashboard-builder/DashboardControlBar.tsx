'use client'

/**
 * DashboardControlBar — UI-only header / control strip for the overview shell.
 *
 * Purely presentational: a title block on the left and an optional right slot
 * (used by the page to show a build-mode badge + live clock). No filters are
 * wired to any backend yet — controls will be added per-card during the
 * card-by-card build process.
 */
import type { ReactNode } from 'react'
import { L, C } from '@/components/monitoring/monitoringColors'

export default function DashboardControlBar({
  title,
  subtitle,
  rightSlot,
}: {
  title: string
  subtitle?: string
  rightSlot?: ReactNode
}) {
  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 16,
        flexWrap: 'wrap',
        padding: '16px 18px',
        borderRadius: L.r.xl,
        background: C.cardBg,
        border: `1px solid ${C.cardBorder}`,
        boxShadow: C.cardShadow,
      }}
    >
      <div>
        <h1 style={{ fontFamily: L.headFont, fontSize: 24, fontWeight: 700, color: L.onSurface, margin: '0 0 4px', lineHeight: 1.2 }}>
          {title}
        </h1>
        {subtitle && (
          <p style={{ margin: 0, fontFamily: "'Inter',sans-serif", fontSize: 13, color: L.onSurfaceVar }}>
            {subtitle}
          </p>
        )}
      </div>
      {rightSlot && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {rightSlot}
        </div>
      )}
    </header>
  )
}
