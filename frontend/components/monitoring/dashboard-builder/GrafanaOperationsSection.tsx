'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Area, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { C } from '@/components/monitoring/monitoringColors'
import { getToken } from '@/lib/auth'
import { fetchGrafanaQuery, type GrafanaDashboardSummary, type GrafanaPanelSummary } from '@/lib/monitoringApi'
import styles from './GrafanaOperationsSection.module.css'

type Props = { dashboard?: GrafanaDashboardSummary | null; loading: boolean; error?: string | null }
type Meta = { title: string; detail: string; layout: string; color: string }

const META: Record<number, Meta> = {
  4: { title: 'Active power demand', detail: 'Factory-wide demand profile', layout: 'power', color: C.cyan },
  5: { title: 'Energy distribution', detail: 'Top sites by energy share', layout: 'share', color: C.blue },
  6: { title: 'Site power comparison', detail: 'Five highest live-demand sites', layout: 'comparison', color: C.blue },
  7: { title: 'Energy consumption', detail: 'Factory energy over time', layout: 'energy', color: C.violet },
  8: { title: 'Load factor', detail: 'Average-to-peak utilization', layout: 'factor', color: C.rose },
  9: { title: 'Minimum-to-maximum', detail: 'Demand floor relative to peak', layout: 'range', color: C.amber },
}

const SERIES = [C.blue, C.cyan, C.emerald, C.violet, C.amber]
const SHARES = [C.blue, C.cyan, C.emerald, C.violet, C.textFaint]

function formatValue(value: number, unit?: string, compact = false) {
  if (unit === 'percentunit') return (value * 100).toFixed(compact ? 0 : 1) + '%'
  if (unit === 'kwatt' && value >= 1000) return (value / 1000).toFixed(compact ? 0 : 1) + ' MW'
  if (unit === 'kwatth' && value >= 1000) return (value / 1000).toFixed(compact ? 0 : 1) + ' MWh'
  const label = unit === 'kwatt' ? 'kW' : unit === 'kwatth' ? 'kWh' : unit === 'mwatth' ? 'MWh' : ''
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: compact ? 0 : 1 }).format(value) + (label ? ' ' + label : '')
}

function parse(response: any) {
  const points = new Map<number, any>()
  const categories: Array<{ name: string; value: number }> = []
  Object.values(response?.results ?? {}).forEach((result: any) => {
    result?.frames?.forEach((frame: any) => {
      const fields = frame?.schema?.fields ?? []
      const values = frame?.data?.values ?? []
      const timeIndex = fields.findIndex((field: any) => field.type === 'time')
      const nameIndex = fields.findIndex((field: any) => field.type === 'string')
      const numeric = fields.map((field: any, index: number) => ({ field, index })).filter(({ field }: any) => field.type === 'number')
      if (timeIndex >= 0) {
        ;(values[timeIndex] ?? []).forEach((raw: any, row: number) => {
          const timestamp = typeof raw === 'number' ? raw : Date.parse(raw)
          if (!Number.isFinite(timestamp)) return
          const point = points.get(timestamp) ?? {
            timestamp,
            time: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit' }).format(new Date(timestamp)),
          }
          numeric.forEach(({ field, index }: any) => {
            const value = Number(values[index]?.[row])
            if (Number.isFinite(value)) point[field.name ?? 'Value'] = value
          })
          points.set(timestamp, point)
        })
      } else if (nameIndex >= 0 && numeric[0]) {
        ;(values[nameIndex] ?? []).forEach((name: any, row: number) => {
          const value = Number(values[numeric[0].index]?.[row])
          if (Number.isFinite(value) && value > 0) categories.push({ name: String(name), value })
        })
      }
    })
  })
  const data = Array.from(points.values()).sort((a, b) => a.timestamp - b.timestamp)
  return { data, keys: data.length ? Object.keys(data[0]).filter((key) => key !== 'time' && key !== 'timestamp') : [], categories: categories.sort((a, b) => b.value - a.value) }
}

function Chart({ panel, meta }: { panel: GrafanaPanelSummary; meta: Meta }) {
  const [response, setResponse] = useState<any>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let cancelled = false
    fetchGrafanaQuery(getToken(), { queries: panel.targets ?? [], from: '2026-05-14T00:00:00.000Z', to: '2026-05-19T23:59:59.000Z' })
      .then((result) => { if (!cancelled) { setResponse(result); setState('ready') } })
      .catch(() => { if (!cancelled) setState('error') })
    return () => { cancelled = true }
  }, [panel.id, panel.targets])

  const parsed = useMemo(() => parse(response), [response])
  const unit = panel.fieldConfig?.defaults?.unit

  if (state === 'loading') return <div className={styles.loading} aria-label="Loading chart data"><i /><i /><i /></div>
  if (state === 'error') return <div className={styles.empty}>Unable to load this Grafana chart.</div>

  if (panel.type === 'piechart') {
    const top = parsed.categories.slice(0, 4)
    const other = parsed.categories.slice(4).reduce((sum, item) => sum + item.value, 0)
    const items = other ? [...top, { name: 'Other sites', value: other }] : top
    const total = items.reduce((sum, item) => sum + item.value, 0)
    if (!items.length) return <div className={styles.empty}>No energy-share data in this range.</div>
    return <div className={styles.shareBody}><div className={styles.donut}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={items} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="80%" paddingAngle={2} cornerRadius={4} stroke="none" animationDuration={420}>{items.map((item, index) => <Cell key={item.name} fill={SHARES[index]} />)}</Pie><Tooltip formatter={(value) => formatValue(Number(value), unit)} /></PieChart></ResponsiveContainer><div><strong>{formatValue(total, unit, true)}</strong><span>Total energy</span></div></div><div className={styles.legend}>{items.map((item, index) => <p key={item.name}><i style={{ background: SHARES[index] }} /><span>{item.name}</span><strong>{((item.value / total) * 100).toFixed(1)}%</strong></p>)}</div></div>
  }

  const keys = panel.id === 6 ? [...parsed.keys].sort((a, b) => Number(parsed.data.at(-1)?.[b] ?? 0) - Number(parsed.data.at(-1)?.[a] ?? 0)).slice(0, 5) : parsed.keys.slice(0, 1)
  if (!parsed.data.length || !keys.length) return <div className={styles.empty}>No data in this time range.</div>
  const latest = Number(parsed.data.at(-1)?.[keys[0]] ?? 0)

  return <><div className={styles.canvas} role="img" aria-label={meta.title + ', latest value ' + formatValue(latest, unit)}><ResponsiveContainer width="100%" height="100%"><ComposedChart data={parsed.data} margin={{ top: 8, right: 6, left: 0, bottom: 2 }}><defs><linearGradient id={'fill-' + panel.id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={meta.color} stopOpacity={0.24}/><stop offset="95%" stopColor={meta.color} stopOpacity={0.01}/></linearGradient></defs><CartesianGrid vertical={false} stroke={C.chartGrid} strokeDasharray="2 5"/><XAxis dataKey="time" axisLine={false} tickLine={false} minTickGap={42} tick={{ fill: C.textMuted, fontSize: 10, fontWeight: 600 }}/><YAxis axisLine={false} tickLine={false} width={56} tick={{ fill: C.textMuted, fontSize: 10, fontWeight: 600 }} tickFormatter={(value) => formatValue(Number(value), unit, true)}/><Tooltip contentStyle={{ border: '1px solid ' + C.cardBorder, borderRadius: 10, boxShadow: '0 4px 8px rgba(15,23,42,.10)', fontSize: 12, fontWeight: 650 }} formatter={(value) => formatValue(Number(value), unit)}/>{keys.length === 1 && <Area type="monotone" dataKey={keys[0]} stroke="none" fill={'url(#fill-' + panel.id + ')'} animationDuration={420}/>} {keys.map((key, index) => <Line key={key} type="monotone" dataKey={key} stroke={keys.length === 1 ? meta.color : SERIES[index]} strokeWidth={keys.length === 1 ? 2.6 : 2} dot={false} activeDot={{ r: 4 }} animationDuration={420}/>)}</ComposedChart></ResponsiveContainer></div>{keys.length > 1 ? <div className={styles.series}>{keys.map((key, index) => <p key={key}><i style={{ background: SERIES[index] }} /><span>{key}</span><strong>{formatValue(Number(parsed.data.at(-1)?.[key] ?? 0), unit)}</strong></p>)}</div> : <div className={styles.latest}><span>Latest</span><strong>{formatValue(latest, unit)}</strong></div>}</>
}

export default function GrafanaOperationsSection({ dashboard, loading, error }: Props) {
  const panels = (dashboard?.panels ?? []).filter((panel) => panel.id && META[panel.id]).sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
  return <section className={styles.section} aria-labelledby="factory-analytics-title"><header className={styles.header}><div><h2 id="factory-analytics-title">Factory analytics</h2><p>Demand, distribution, and power-quality trends from Grafana.</p></div><span><i />Live source</span></header>{error && <div className={styles.notice}>{error}</div>}<div className={styles.grid}>{loading ? Object.values(META).map((meta) => <article key={meta.title} className={[styles.card, styles[meta.layout]].join(' ')}><header><h3>{meta.title}</h3><p>{meta.detail}</p></header><div className={styles.loading}><i /><i /><i /></div></article>) : panels.map((panel) => { const meta = META[panel.id as number]; return <article key={panel.id} className={[styles.card, styles[meta.layout]].join(' ')} style={{ '--accent': meta.color } as CSSProperties}><header><div><h3>{meta.title}</h3><p>{meta.detail}</p></div><span>{panel.fieldConfig?.defaults?.unit === 'percentunit' ? '%' : panel.fieldConfig?.defaults?.unit === 'kwatt' ? 'kW' : panel.fieldConfig?.defaults?.unit === 'kwatth' ? 'kWh' : panel.fieldConfig?.defaults?.unit === 'mwatth' ? 'MWh' : ''}</span></header><Chart panel={panel} meta={meta} /></article> })}</div></section>
}
