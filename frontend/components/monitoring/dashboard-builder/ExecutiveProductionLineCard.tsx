'use client'

import { C, L } from '@/components/monitoring/monitoringColors'
import type { ProductionSeriesPoint } from '@/lib/monitoringMockDashboardData'

type Period = 'today' | 'thisWeek' | 'thisMonth'

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Today',
  thisWeek: 'This Week',
  thisMonth: 'This Month',
}

interface Props {
  series: ProductionSeriesPoint[]
  period: Period
}

const WIDTH = 320
const HEIGHT = 208
const PAD_X = 6
const PAD_TOP = 10
const PAD_BOTTOM = 22

export default function ExecutiveProductionLineCard({ series, period }: Props) {
  const totals = series.reduce(
    (acc, p) => ({ pv: acc.pv + p.pvMwh, gen: acc.gen + p.generatorMwh, total: acc.total + p.totalMwh }),
    { pv: 0, gen: 0, total: 0 },
  )

  const allValues = series.flatMap((p) => [p.pvMwh, p.generatorMwh, p.totalMwh])
  const max = Math.max(...allValues, 1) * 1.15
  const min = 0
  const range = Math.max(max - min, 0.01)
  const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM

  function xy(value: number, index: number) {
    const x = PAD_X + (index / Math.max(series.length - 1, 1)) * (WIDTH - PAD_X * 2)
    const y = PAD_TOP + (1 - (value - min) / range) * plotH
    return { x, y }
  }

  function pathFor(pick: (p: ProductionSeriesPoint) => number): string {
    return series
      .map((p, i) => {
        const { x, y } = xy(pick(p), i)
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
      })
      .join(' ')
  }

  function areaFor(pick: (p: ProductionSeriesPoint) => number): string {
    const line = pathFor(pick)
    const last = xy(pick(series[series.length - 1]), series.length - 1)
    const first = xy(pick(series[0]), 0)
    const baseline = PAD_TOP + plotH
    return `${line} L ${last.x.toFixed(1)} ${baseline} L ${first.x.toFixed(1)} ${baseline} Z`
  }

  const totalFmt = fmtEnergy(totals.total)
  const pvFmt = fmtEnergy(totals.pv)
  const genFmt = fmtEnergy(totals.gen)

  return (
    <article className="exec-prod-line-card" aria-label="Energy production trend">
      <div className="exec-prod-line-header">
        <div className="exec-prod-line-header-text">
          <span className="exec-prod-line-title">Energy Production</span>
          <span className="exec-prod-line-subtitle">PV + Generator</span>
        </div>
        <span className="exec-prod-line-period-chip">{PERIOD_LABELS[period]}</span>
      </div>

      <div className="exec-prod-line-chart-wrap">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width="100%" height="100%" role="img" aria-label="Total, PV, and generator production over the selected period">
          <defs>
            <linearGradient id="execProdTotalFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={C.sky} stopOpacity="0.30" />
              <stop offset="100%" stopColor={C.sky} stopOpacity="0" />
            </linearGradient>
          </defs>

          {[0, 1, 2].map((tick) => {
            const y = PAD_TOP + (tick / 2) * plotH
            return <line key={tick} x1={PAD_X} x2={WIDTH - PAD_X} y1={y} y2={y} stroke="rgba(100,116,139,0.14)" strokeWidth="1" />
          })}

          <path d={areaFor((p) => p.totalMwh)} fill="url(#execProdTotalFill)" />

          <path d={pathFor((p) => p.generatorMwh)} fill="none" stroke={C.violet} strokeWidth="1.6" strokeOpacity="0.55" strokeLinecap="round" strokeLinejoin="round" />
          <path d={pathFor((p) => p.pvMwh)} fill="none" stroke={C.amber} strokeWidth="1.6" strokeOpacity="0.65" strokeLinecap="round" strokeLinejoin="round" />

          <path
            d={pathFor((p) => p.totalMwh)}
            fill="none"
            stroke={C.sky}
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ filter: `drop-shadow(0 2px 5px ${C.sky}55)` }}
          />
          {series.map((p, i) => {
            const { x, y } = xy(p.totalMwh, i)
            return <circle key={p.label} cx={x} cy={y} r="2.6" fill={C.sky} />
          })}

          {series.map((p, i) => {
            if (series.length > 6 && i % 2 !== 0 && i !== series.length - 1) return null
            const x = PAD_X + (i / Math.max(series.length - 1, 1)) * (WIDTH - PAD_X * 2)
            return (
              <text key={p.label} x={x} y={HEIGHT - 5} textAnchor="middle" fontFamily={L.monoFont} fontSize="8.5" fill={L.outline}>
                {p.label}
              </text>
            )
          })}
        </svg>
      </div>

      <div className="exec-prod-line-stats">
        <StatItem label="Total" value={totalFmt.value} unit={totalFmt.unit} color={C.sky} />
        <StatItem label="PV" value={pvFmt.value} unit={pvFmt.unit} color={C.amber} />
        <StatItem label="Generator" value={genFmt.value} unit={genFmt.unit} color={C.violet} />
      </div>
    </article>
  )
}

function StatItem({ label, value, unit, color }: { label: string; value: string; unit: string; color: string }) {
  return (
    <div className="exec-prod-line-stat">
      <span className="exec-prod-line-stat-dot" style={{ background: color }} aria-hidden="true" />
      <span className="exec-prod-line-stat-label">{label}</span>
      <span className="exec-prod-line-stat-value">
        {value}<span className="exec-prod-line-stat-unit">{unit}</span>
      </span>
    </div>
  )
}

function fmtEnergy(mwh: number): { value: string; unit: string } {
  if (mwh >= 1000) return { value: (mwh / 1000).toFixed(2), unit: 'GWh' }
  return { value: mwh.toFixed(0), unit: 'MWh' }
}
