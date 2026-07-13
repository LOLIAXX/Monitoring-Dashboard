'use client'

import type { ExecutiveProductionPeriod } from '@/lib/monitoringMockDashboardData'
import { C, L } from '@/components/monitoring/monitoringColors'

type Period = 'today' | 'thisWeek' | 'thisMonth'

const PERIODS: { key: Period; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'thisWeek', label: 'This Week' },
  { key: 'thisMonth', label: 'This Month' },
]

interface Props {
  production: ExecutiveProductionPeriod
  period: Period
  onPeriodChange: (p: Period) => void
}

export default function ExecutiveProductionCard({ production, period, onPeriodChange }: Props) {
  const pvShare = production.pvMwh / production.totalMwh
  const genShare = production.generatorMwh / production.totalMwh
  const total = fmtEnergy(production.totalMwh)
  const pv = fmtEnergy(production.pvMwh)
  const gen = fmtEnergy(production.generatorMwh)

  return (
    <article className="exec-prod-card" aria-label="On-site generation">
      <div className="exec-prod-header">
        <div className="exec-prod-header-text">
          <span className="exec-prod-title">On-site Generation</span>
          <span className="exec-prod-dot-sep" aria-hidden="true" />
          <span className="exec-prod-subtitle">PV solar + diesel generator</span>
        </div>
        <div className="exec-period-group" role="group" aria-label="Production period">
          {PERIODS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className="exec-period-btn"
              aria-pressed={period === key}
              onClick={() => onPeriodChange(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="exec-prod-body">
        <div className="exec-prod-total">
          <span className="exec-prod-total-label">Total Production</span>
          <div className="exec-prod-total-value">
            <span className="exec-prod-total-num">{total.value}</span>
            <span className="exec-prod-total-unit">{total.unit}</span>
          </div>
        </div>

        <div className="exec-prod-sep" aria-hidden="true" />

        <div className="exec-prod-bars">
          <ProdBar
            label="PV Generation"
            val={pv.value}
            unit={pv.unit}
            fill={pvShare}
            color={C.amber}
          />
          <ProdBar
            label="Generator (DG)"
            val={gen.value}
            unit={gen.unit}
            fill={genShare}
            color={C.sky}
          />
        </div>
      </div>
    </article>
  )
}

function ProdBar({
  label, val, unit, fill, color,
}: {
  label: string; val: string; unit: string; fill: number; color: string
}) {
  return (
    <div className="exec-prod-bar">
      <div className="exec-prod-bar-header">
        <span className="exec-prod-bar-label">{label}</span>
        <span className="exec-prod-bar-value">
          <strong>{val}</strong>&nbsp;{unit}
        </span>
      </div>
      <div className="exec-prod-bar-track">
        <div
          className="exec-prod-bar-fill"
          style={{ width: `${fill * 100}%`, background: color }}
        />
      </div>
      <span className="exec-prod-bar-pct" style={{ color }}>
        {Math.round(fill * 100)}% of total
      </span>
    </div>
  )
}

function fmtEnergy(mwh: number): { value: string; unit: string } {
  if (mwh >= 1000) return { value: (mwh / 1000).toFixed(2), unit: 'GWh' }
  return { value: mwh.toFixed(0), unit: 'MWh' }
}
