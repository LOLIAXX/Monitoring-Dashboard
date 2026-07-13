'use client'

import React, { useState, useEffect } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'
import { C } from '@/components/monitoring/monitoringColors'
import { getToken } from '@/lib/auth'
import { fetchGrafanaQuery } from '@/lib/monitoringApi'

function parseGrafanaData(response: any) {
  const chartData: any[] = []
  if (!response?.results) return chartData

  Object.values(response.results).forEach((result: any) => {
    if (result.frames && result.frames.length > 0) {
      result.frames.forEach((frame: any) => {
        if (!frame.data || !frame.data.values) return

        const timeIndex = frame.schema.fields.findIndex((f: any) => f.type === 'time' || f.name.toLowerCase() === 'time')
        const valIndex = frame.schema.fields.findIndex((f: any) => f.type === 'number' || f.name.toLowerCase() === 'value')

        if (timeIndex !== -1 && valIndex !== -1) {
          const times = frame.data.values[timeIndex]
          const vals = frame.data.values[valIndex]
          const metricName = frame.schema.fields[valIndex].name || 'value'

          times.forEach((t: number, i: number) => {
            chartData.push({
              time: new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
              timestamp: t,
              [metricName]: vals[i]
            })
          })
        }
      })
    }
  })

  return chartData.sort((a, b) => a.timestamp - b.timestamp)
}

export default function GrafanaGaugePanel({ panel }: { panel: any }) {
  const [value, setValue] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const token = getToken()
    const queries = panel.targets || []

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
          if (parsed.length > 0) {
            const valKey = Object.keys(parsed[0]).find(k => k !== 'time' && k !== 'timestamp') || 'value'
            let lastVal = null
            for (let i = parsed.length - 1; i >= 0; i--) {
              if (parsed[i][valKey] != null) {
                lastVal = parsed[i][valKey]
                break
              }
            }
            if (lastVal !== null) {
              setValue(Number(lastVal))
            } else {
              setError("No data points found")
            }
          } else {
            setError("Query returned no data")
          }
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
  }, [panel])

  if (loading && value === null) {
    return <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.textMuted, fontSize: 13, fontWeight: 500 }}>Loading gauge data...</div>
  }

  if (error) {
    return <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.danger, fontSize: 13, fontWeight: 600 }}>{error}</div>
  }

  const max = panel.fieldConfig?.defaults?.max || 25000
  const displayVal = value !== null ? Math.round(value) : 0

  const percentage = Math.min(100, Math.max(0, (displayVal / max) * 100))

  const data = [
    { name: 'value', value: percentage },
    { name: 'remainder', value: 100 - percentage }
  ]

  let color: string = C.blue
  if (panel.fieldConfig?.defaults?.thresholds?.steps) {
    const steps = [...panel.fieldConfig.defaults.thresholds.steps].sort((a, b) => (b.value || 0) - (a.value || 0))
    for (const step of steps) {
      if (step.value === null || displayVal >= step.value) {
        if (step.color === 'red') color = C.danger
        else if (step.color === 'orange') color = C.warning
        else if (step.color === 'green') color = C.success
        else color = step.color
        break
      }
    }
  }

  return (
    <div style={{ marginTop: 16, height: 200, border: `1px solid ${C.cardBorder}`, borderRadius: C.radius.sm, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: C.cardBg, position: 'relative' }}>
      <div style={{ position: 'absolute', top: 16, left: 16, fontSize: 14, fontWeight: 600, color: C.textDark }}>
        {panel.title}
      </div>
      <div style={{ width: '100%', height: 120, marginTop: 30 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="100%"
              startAngle={180}
              endAngle={0}
              innerRadius={60}
              outerRadius={80}
              paddingAngle={0}
              dataKey="value"
              stroke="none"
              isAnimationActive={true}
            >
              <Cell fill={color} />
              <Cell fill={C.cardBorder} />
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div style={{ position: 'absolute', bottom: 30, textAlign: 'center' }}>
        <div style={{ fontSize: 28, fontWeight: 800, color: C.textDark, lineHeight: 1 }}>
          {displayVal.toLocaleString()}
        </div>
        <div style={{ fontSize: 12, fontWeight: 500, color: C.textMuted, marginTop: 4 }}>
          {panel.fieldConfig?.defaults?.unit === 'kwatt' ? 'kW' : panel.fieldConfig?.defaults?.unit || ''}
        </div>
      </div>
    </div>
  )
}
