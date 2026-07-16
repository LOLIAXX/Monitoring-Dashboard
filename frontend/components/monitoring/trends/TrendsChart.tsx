'use client'

import { memo } from 'react'
import {
  Brush,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import styles from './TrendsWorkspace.module.css'

export type ChartTimezone = 'browser' | 'UTC' | 'Asia/Tehran'

export interface BrushSelection {
  startIndex?: number
  endIndex?: number
}

export interface TrendChartSeries {
  key: string
  dataKey: string
  name: string
  color: string
  strokeDasharray?: string
}

interface TrendsChartProps {
  rows: Array<Record<string, number | string>>
  series: TrendChartSeries[]
  unit: string
  timezone: ChartTimezone
  spanMs: number
  onBrushChange: (selection: BrushSelection) => void
}

function formatNumber(value: number, unit: string): string {
  const absolute = Math.abs(value)
  const maximumFractionDigits = absolute >= 100 ? 0 : absolute >= 10 ? 1 : 2
  return `${value.toLocaleString(undefined, { maximumFractionDigits })}${unit ? ` ${unit}` : ''}`
}

function formatDateTime(value: Date, timezone: ChartTimezone): string {
  const timeZone = timezone === 'browser' ? undefined : timezone
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(value)
}

function formatChartTime(timestamp: number, timezone: ChartTimezone, spanMs: number): string {
  const timeZone = timezone === 'browser' ? undefined : timezone
  return new Intl.DateTimeFormat(undefined, spanMs > 3 * 24 * 60 * 60_000
    ? { month: 'short', day: 'numeric', timeZone }
    : { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(timestamp))
}

function TrendsChart({
  rows,
  series,
  unit,
  timezone,
  spanMs,
  onBrushChange,
}: TrendsChartProps) {
  return (
    <div className={styles.chartArea}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 10, right: 24, left: 8, bottom: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--trends-chart-grid)" />
          <XAxis
            dataKey="timestamp"
            type="number"
            domain={['dataMin', 'dataMax']}
            scale="time"
            tickFormatter={value => formatChartTime(Number(value), timezone, spanMs)}
            tickLine={false}
            axisLine={{ stroke: 'var(--trends-chart-axis)' }}
            minTickGap={42}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={value => Number(value).toLocaleString(undefined, { maximumFractionDigits: 0 })}
          />
          <Tooltip
            labelFormatter={value => formatDateTime(new Date(Number(value)), timezone)}
            formatter={value => formatNumber(Number(value), unit)}
            contentStyle={{
              border: '1px solid var(--trends-border)',
              borderRadius: 8,
              boxShadow: '0 4px 8px rgba(15,23,42,.08)',
              fontSize: '.875rem',
            }}
          />
          {series.map((item, index) => (
            <Line
              key={item.key}
              type="monotone"
              dataKey={item.dataKey}
              name={item.name}
              stroke={item.color}
              strokeDasharray={item.strokeDasharray}
              strokeWidth={index === 0 ? 2.5 : 2}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
          <Brush
            dataKey="timestamp"
            height={28}
            travellerWidth={8}
            stroke="var(--trends-orange)"
            tickFormatter={value => formatChartTime(Number(value), timezone, spanMs)}
            onChange={next => onBrushChange(next ?? {})}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export default memo(TrendsChart)
