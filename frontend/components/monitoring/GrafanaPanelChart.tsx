'use client'

import { useState, useEffect } from 'react'
import { C } from '@/components/monitoring/monitoringColors'
import { getToken } from '@/lib/auth'
import { fetchGrafanaQuery, type GrafanaPanelSummary } from '@/lib/monitoringApi'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts'

function parseGrafanaData(response: any) {
  const chartData: any[] = []
  if (!response?.results) return chartData

  for (const refId of Object.keys(response.results)) {
    const result = response.results[refId]
    const frames = result.frames ?? []
    for (const frame of frames) {
      if (!frame.data?.values || !frame.schema?.fields) continue

      const timeIndex = frame.schema.fields.findIndex((f: any) => f.type === 'time')
      const valueIndex = frame.schema.fields.findIndex((f: any) => f.type === 'number')

      if (timeIndex !== -1 && valueIndex !== -1) {
        const times = frame.data.values[timeIndex]
        const values = frame.data.values[valueIndex]
        const valName = frame.schema.fields[valueIndex].name ?? 'value'

        for (let i = 0; i < times.length; i++) {
          const date = new Date(times[i])
          const formattedTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

          let existing = chartData.find(d => d.time === formattedTime)
          if (!existing) {
            existing = { time: formattedTime, timestamp: times[i] }
            chartData.push(existing)
          }
          existing[valName] = values[i]
        }
      }
    }
  }

  return chartData.sort((a, b) => a.timestamp - b.timestamp)
}

export default function GrafanaPanelChart({ panel }: { panel: GrafanaPanelSummary }) {
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const token = getToken()

    const queries = panel.targets || []

    if (queries.length === 0 && (panel.datasource === 'Mock datasource' || panel.datasource === 'grafana')) {
      import('@/components/monitoring/trendsMockData').then(({ MOCK_TREND_SERIES }) => {
        if (!cancelled) setData(MOCK_TREND_SERIES)
      })
      return
    }

    if (queries.length === 0) {
      if (!cancelled) setError("No queries found for this panel")
      return
    }

    setLoading(true)
    setError(null)

    const payload = {
      queries: queries,
      from: "2026-05-17T00:00:00.000Z",
      to: "2026-05-19T23:59:59.000Z"
    }

    fetchGrafanaQuery(token, payload)
      .then(res => {
        if (cancelled) return
        try {
          const parsed = parseGrafanaData(res)
          setData(parsed)
          if (parsed.length === 0) setError("Query returned no data")
        } catch (e) {
          setError("Failed to parse Grafana response")
        }
      })
      .catch(err => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => { cancelled = true }
  }, [panel.targets, panel.datasource])

  if (loading) {
    return <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.textMuted, fontSize: 13, fontWeight: 600 }}>Loading raw data from Grafana API...</div>
  }

  if (error) {
    return <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.danger, fontSize: 13, fontWeight: 600 }}>{error}</div>
  }

  const valKey = data.length > 0 ? Object.keys(data[0]).find(k => k !== 'time' && k !== 'timestamp') || 'value' : 'value'

  return (
    <div style={{ marginTop: 16, height: 300, border: `1px solid ${C.cardBorder}`, borderRadius: C.radius.sm, overflow: 'hidden', padding: '16px 16px 0 0', backgroundColor: C.cardBg }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id={`color-${panel.id || 'default'}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={C.blue} stopOpacity={0.3}/>
              <stop offset="95%" stopColor={C.blue} stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={C.cardBorder} />
          <XAxis
            dataKey="time"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: C.textMuted }}
            dy={10}
            minTickGap={30}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: C.textMuted }}
            dx={-10}
          />
          <Tooltip
            contentStyle={{ borderRadius: 8, border: `1px solid ${C.cardBorder}`, boxShadow: '0 4px 12px rgba(0,0,0,0.05)', fontSize: 12, fontWeight: 600, color: C.textDark }}
            itemStyle={{ color: C.blue }}
          />
          <Area
            type="monotone"
            dataKey={valKey}
            name={valKey}
            stroke={C.blue}
            strokeWidth={2}
            fillOpacity={1}
            fill={`url(#color-${panel.id || 'default'})`}
            activeDot={{ r: 5, strokeWidth: 0, fill: C.blue }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
