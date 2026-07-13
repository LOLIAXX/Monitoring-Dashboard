'use client'

import React from 'react'
import { L } from '@/components/monitoring/monitoringColors'

interface Props {
  label: string
  value: string | number
  unit: string
  accent: string
  sublabel?: string
  fill?: number
  isLive?: boolean
  icon?: React.ReactNode
}

export default function ExecutiveKpiCard({ label, value, unit, accent, sublabel, fill, isLive, icon }: Props) {
  const fillPct = fill !== undefined ? Math.min(fill, 1) : undefined
  const fillColor = fillPct !== undefined && fillPct > 0.85 ? '#F59E0B' : accent
  const isSolid = fill === undefined

  const cardStyle = isSolid
    ? { background: `linear-gradient(135deg, ${accent}, color-mix(in srgb, ${accent} 40%, black))` }
    : undefined

  return (
    <article
      className={`exec-kpi-card ${isSolid ? 'exec-kpi-card--solid' : ''}`}
      style={cardStyle}
      aria-label={`${label}: ${value} ${unit}`}
    >
      <div className="exec-kpi-header">
        <div className="exec-kpi-label">
          <span
            className={`exec-kpi-dot${isLive ? ' exec-kpi-dot--live' : ''}`}
            style={{
              background: isSolid ? '#fff' : accent,
              boxShadow: `0 0 0 3px color-mix(in srgb, ${isSolid ? '#fff' : accent} 25%, transparent)`
            }}
          />
          {label}
        </div>
        {icon && (
          <div className="exec-kpi-icon-wrapper" style={{ color: isSolid ? '#fff' : accent }}>
            {icon}
          </div>
        )}
      </div>

      <div className="exec-kpi-value-group">
        <span className="exec-kpi-value">{value}</span>
        <span className="exec-kpi-unit" style={{ color: isSolid ? 'rgba(255,255,255,0.8)' : L.outline }}>{unit}</span>
      </div>

      {fillPct !== undefined ? (
        <div className="exec-kpi-fill-wrap">
          <div
            className="exec-kpi-fill-track"
            role="progressbar"
            aria-valuenow={Math.round(fillPct * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${Math.round(fillPct * 100)}% of capacity`}
          >
            <div
              className="exec-kpi-fill-bar"
              style={{ width: `${fillPct * 100}%`, background: fillColor }}
            />
          </div>
          <span className="exec-kpi-fill-pct" style={{ color: fillColor }}>
            {Math.round(fillPct * 100)}%
          </span>
        </div>
      ) : (
        sublabel && <div className="exec-kpi-sublabel">{sublabel}</div>
      )}
    </article>
  )
}
