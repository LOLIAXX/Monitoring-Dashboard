'use client'

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { BaselineTrendPoint } from '@/lib/monitoringApi'
import styles from './BaselineWorkspace.module.css'

interface ChartPoint {
  timestamp: number
  actualKw: number
  exceedance: [number, number]
}

function formatPower(valueKw: number): string {
  const absoluteValue = Math.abs(valueKw)
  if (absoluteValue >= 1_000) {
    const valueMw = valueKw / 1_000
    return `${valueMw.toLocaleString(undefined, { maximumFractionDigits: valueMw < 10 ? 1 : 0 })} MW`
  }
  return `${valueKw.toLocaleString(undefined, { maximumFractionDigits: 0 })} kW`
}

function formatTime(timestamp: number, longRange: boolean): string {
  return new Intl.DateTimeFormat('en-GB', longRange
    ? { month: 'short', day: 'numeric' }
    : { hour: '2-digit', minute: '2-digit' }).format(timestamp)
}

function BaselineTooltip({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ dataKey?: string; value?: number | [number, number]; color?: string }>
  label?: number
}) {
  if (!active || !payload?.length || label == null) return null
  const actual = payload.find(item => item.dataKey === 'actualKw')?.value
  return (
    <div className={styles.tooltip}>
      <span>{new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(label)}</span>
      <strong>{typeof actual === 'number' ? formatPower(actual) : '—'}</strong>
    </div>
  )
}

export function BaselineChart({
  points,
  baselineKw,
}: {
  points: BaselineTrendPoint[]
  baselineKw: number
}) {
  const measuredPoints = points.map(point => ({
    timestamp: new Date(point.timestamp).getTime(),
    actualKw: Number(point.actual_kw),
  }))
  const data: ChartPoint[] = []

  measuredPoints.forEach((point, index) => {
    const previous = measuredPoints[index - 1]
    if (previous) {
      const crossesBaseline = (
        previous.actualKw < baselineKw && point.actualKw > baselineKw
      ) || (
        previous.actualKw > baselineKw && point.actualKw < baselineKw
      )
      if (crossesBaseline) {
        const crossingRatio = (baselineKw - previous.actualKw) / (point.actualKw - previous.actualKw)
        const crossingTimestamp = previous.timestamp + crossingRatio * (point.timestamp - previous.timestamp)
        data.push({
          timestamp: crossingTimestamp,
          actualKw: baselineKw,
          exceedance: [baselineKw, baselineKw],
        })
      }
    }

    const actualKw = point.actualKw
    data.push({
      timestamp: point.timestamp,
      actualKw,
      exceedance: actualKw > baselineKw ? [baselineKw, actualKw] : [baselineKw, baselineKw],
    })
  })
  const longRange = data.length > 96

  return (
    <div className={styles.chart} role="img" aria-label="Active power trend compared with the allocated baseline">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 14, right: 18, bottom: 2, left: 2 }}>
          <CartesianGrid stroke="#E8EDF4" strokeDasharray="3 5" vertical={false} />
          <XAxis
            dataKey="timestamp"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={value => formatTime(value, longRange)}
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#718096', fontSize: 11 }}
            minTickGap={34}
          />
          <YAxis
            tickFormatter={formatPower}
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#718096', fontSize: 11 }}
            width={52}
            domain={[0, 'auto']}
          />
          <Tooltip content={<BaselineTooltip />} cursor={{ stroke: '#94A3B8', strokeDasharray: '3 4' }} />
          <Area
            dataKey="actualKw"
            type="monotone"
            fill="#2563EB"
            fillOpacity={0.07}
            stroke="none"
            isAnimationActive={false}
          />
          <Area
            dataKey="exceedance"
            type="monotone"
            fill="#EF4444"
            fillOpacity={0.12}
            stroke="none"
            isAnimationActive={false}
          />
          <ReferenceLine
            y={baselineKw}
            stroke="#F59E0B"
            strokeWidth={2}
            strokeDasharray="7 5"
            label={{ value: formatPower(baselineKw), position: 'insideTopRight', fill: '#B45309', fontSize: 11 }}
          />
          <Line
            dataKey="actualKw"
            type="monotone"
            stroke="#2563EB"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 4, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
