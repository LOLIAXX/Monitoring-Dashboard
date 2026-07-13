'use client'

import type { ReactNode } from 'react'
import { C, L } from '@/components/monitoring/monitoringColors'

export default function DashboardPanel({
  title,
  eyebrow,
  rightSlot,
  children,
  footer,
  minHeight = 260,
  className,
}: {
  title: string
  eyebrow?: string
  rightSlot?: ReactNode
  children: ReactNode
  footer?: ReactNode
  minHeight?: number
  className?: string
}) {
  const panelClassName = ['monitoring-panel', className].filter(Boolean).join(' ')

  return (
    <section
      className={panelClassName}
      style={{
        display: 'flex',
        minHeight,
        minWidth: 0,
        flexDirection: 'column',
        borderRadius: L.r.xl,
        background: 'linear-gradient(180deg, rgba(255,255,255,0.97), rgba(248,251,255,0.92))',
        border: `1px solid ${C.cardBorderPremium}`,
        boxShadow: '0 1px 0 rgba(255,255,255,0.9) inset, 0 10px 22px rgba(15,23,42,0.07)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '14px 16px 10px',
          borderBottom: '1px solid rgba(148,163,184,0.18)',
        }}
      >
        <div style={{ minWidth: 0 }}>
          {eyebrow && (
            <div
              style={{
                marginBottom: 3,
                fontFamily: L.monoFont,
                fontSize: 9,
                fontWeight: 850,
                letterSpacing: '0.055em',
                textTransform: 'uppercase',
                color: C.skyText,
              }}
            >
              {eyebrow}
            </div>
          )}
          <h2 style={{ margin: 0, color: L.onSurface, fontSize: 15, fontWeight: 850, letterSpacing: '-0.01em', lineHeight: 1.18 }}>
            {title}
          </h2>
        </div>
        {rightSlot && <div style={{ flexShrink: 0 }}>{rightSlot}</div>}
      </div>
      <div style={{ flex: 1, minWidth: 0, padding: 16 }}>{children}</div>
      {footer && (
        <div
          style={{
            padding: '0 16px 14px',
            color: L.onSurfaceVar,
            fontSize: 11.5,
            fontWeight: 650,
            lineHeight: 1.45,
          }}
        >
          {footer}
        </div>
      )}
    </section>
  )
}
