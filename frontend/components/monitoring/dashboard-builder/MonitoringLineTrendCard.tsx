'use client'

import { C, L } from '@/components/monitoring/monitoringColors'
import type { MockSiteSeries, MockTimePoint } from '@/lib/monitoringMockDashboardData'
import DashboardPanel from './DashboardPanel'

type SingleSeriesProps = {
  title: string
  unit: string
  data: MockTimePoint[]
  color?: string
  dotted?: boolean
  note?: string
}

type MultiSeriesProps = {
  title: string
  unit: string
  labels: string[]
  series: MockSiteSeries[]
  note?: string
}

type Props = SingleSeriesProps | MultiSeriesProps

function isMultiSeriesProps(props: Props): props is MultiSeriesProps {
  return Array.isArray((props as MultiSeriesProps).series)
}

export default function MonitoringLineTrendCard(props: Props) {
  const hasMultipleSeries = isMultiSeriesProps(props)
  const series: MockSiteSeries[] = hasMultipleSeries
    ? props.series
    : [{ site: props.title, color: props.color ?? C.rose, values: props.data.map((point) => point.value) }]
  const labels: string[] = hasMultipleSeries ? props.labels : props.data.map((point) => point.label)
  const dotted = !hasMultipleSeries && props.dotted === true
  const allValues = series.flatMap((item) => item.values)
  const rawMax = Math.max(...allValues, 1)
  const rawMin = Math.min(...allValues, 0)
  const max = props.unit === 'ratio' ? 1 : Math.ceil(rawMax * 10) / 10
  const min = props.unit === 'ratio' ? 0 : Math.max(0, Math.floor(rawMin * 10) / 10)
  const range = Math.max(max - min, 0.01)
  const width = 720
  const height = 226
  const padX = 36
  const padY = 22

  function xy(value: number, index: number, length: number) {
    const x = padX + (index / Math.max(length - 1, 1)) * (width - padX * 2)
    const y = padY + (1 - (value - min) / range) * (height - padY * 2 - 18)
    return { x, y }
  }

  function pathFor(values: number[]): string {
    return values.map((value, index) => {
      const point = xy(value, index, values.length)
      return `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`
    }).join(' ')
  }

  function areaFor(values: number[]): string {
    const line = pathFor(values)
    const last = xy(values[values.length - 1], values.length - 1, values.length)
    const first = xy(values[0], 0, values.length)
    const baseline = height - padY - 18
    return `${line} L ${last.x.toFixed(2)} ${baseline} L ${first.x.toFixed(2)} ${baseline} Z`
  }

  return (
    <DashboardPanel
      title={props.title}
      eyebrow={hasMultipleSeries ? 'Top site comparison' : 'Trend'}
      rightSlot={<span className="status-chip-premium" style={{ color: hasMultipleSeries ? C.blueText : C.roseText }}>{props.unit}</span>}
      minHeight={330}
      footer={props.note}
    >
      <div className="monitoring-chart-plot" style={{ height: 246, padding: 8 }}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" role="img" aria-label={`${props.title} chart`}>
          {[0, 1, 2, 3].map((tick) => {
            const y = padY + (tick / 3) * (height - padY * 2 - 18)
            const value = max - (tick / 3) * range
            return (
              <g key={tick}>
                <line x1={padX} x2={width - padX} y1={y} y2={y} stroke="rgba(100,116,139,0.14)" strokeWidth="1" />
                <text x={padX - 8} y={y + 3} textAnchor="end" fontFamily={L.monoFont} fontSize="9" fill={L.outline}>{formatTick(value, props.unit)}</text>
              </g>
            )
          })}
          {!hasMultipleSeries && (
            <path d={areaFor(series[0].values)} fill={series[0].color} opacity="0.08" />
          )}
          {series.map((item) => (
            <g key={item.site}>
              <path
                d={pathFor(item.values)}
                fill="none"
                stroke={item.color}
                strokeWidth={hasMultipleSeries ? 2.4 : 3}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={dotted ? '1 9' : undefined}
                opacity={hasMultipleSeries ? 0.92 : 1}
                style={{ filter: `drop-shadow(0 4px 8px ${item.color}24)` }}
              />
              {item.values.map((value, index) => {
                const point = xy(value, index, item.values.length)
                return <circle key={`${item.site}-${index}`} cx={point.x} cy={point.y} r={hasMultipleSeries ? 3 : 3.6} fill="#fff" stroke={item.color} strokeWidth="2" />
              })}
            </g>
          ))}
          {labels.map((label, index) => {
            if (index % 2 !== 0 && index !== labels.length - 1) return null
            const x = padX + (index / Math.max(labels.length - 1, 1)) * (width - padX * 2)
            return <text key={label} x={x} y={height - 4} textAnchor="middle" fontFamily={L.monoFont} fontSize="10" fill={L.outline}>{label.replace('Jun ', 'J')}</text>
          })}
        </svg>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {series.map((item) => (
          <span key={item.site} className="legend-row-premium" style={{ width: 'fit-content', color: item.color }}>
            <span className="legend-swatch" />
            <span style={{ color: L.onSurfaceVar, fontSize: 11.5, fontWeight: 750 }}>{item.site}</span>
            <strong style={{ color: L.onSurface, fontSize: 11.5, fontVariantNumeric: 'tabular-nums' }}>{item.values[item.values.length - 1].toFixed(props.unit === 'ratio' ? 2 : 1)}</strong>
          </span>
        ))}
      </div>
    </DashboardPanel>
  )
}

function formatTick(value: number, unit: string): string {
  if (unit === 'ratio') return value.toFixed(1)
  if (value >= 10) return value.toFixed(0)
  return value.toFixed(1)
}
