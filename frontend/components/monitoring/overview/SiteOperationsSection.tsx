'use client'

import { useEffect, useState } from 'react'

import { getToken } from '@/lib/auth'
import {
  fetchOverviewDataFreshness,
  fetchSiteDashboardSummary,
  fetchSitePhaseCurrent,
  fetchSitePhaseVoltage,
  type DataFreshnessItem,
  type PhaseCurrentResult,
  type PhaseVoltageResult,
  type SiteDashboardSummary,
} from '@/lib/monitoringDashboardApi'

import styles from './SiteOperationsSection.module.css'

type State = {
  summary: SiteDashboardSummary
  currents: PhaseCurrentResult
  voltages: PhaseVoltageResult
  freshness: DataFreshnessItem | null
}

type BarReading = { phase: string; value: number }

const PHASE_ORDER: Record<string, number> = { l1: 1, l2: 2, l3: 3 }

function formatNumber(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return 'Unavailable'
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value)
}

function formatMeasurement(value: number | null | undefined, unit: string, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return 'Unavailable'
  return `${formatNumber(value, digits)} ${unit}`
}

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return 'No recent reading'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'No recent reading'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function PhaseBarChart({
  title,
  description,
  unit,
  items,
  available,
  imbalance,
}: {
  title: string
  description: string
  unit: 'A' | 'V'
  items: BarReading[]
  available: boolean
  imbalance: number | null
}) {
  const orderedItems = [...items].sort((a, b) => (PHASE_ORDER[a.phase] ?? 99) - (PHASE_ORDER[b.phase] ?? 99))
  const maximum = Math.max(1, ...orderedItems.map(item => item.value))

  return (
    <section className={styles.metricGroup} aria-label={`${title} by line`}>
      <header className={styles.metricHeader}>
        <div><h3>{title}</h3><p>{description}</p></div>
        <span>{imbalance == null ? 'No balance data' : `${formatNumber(imbalance)}% imbalance`}</span>
      </header>
      {available && orderedItems.length > 0 ? (
        <div className={styles.barChart} role="img" aria-label={orderedItems.map(item => `${item.phase.toUpperCase()} ${formatNumber(item.value)} ${unit}`).join(', ')}>
          {orderedItems.map(item => (
            <div className={styles.barColumn} data-phase={item.phase.toLowerCase()} key={item.phase}>
              <span className={styles.barValue}>{formatNumber(item.value)} <small>{unit}</small></span>
              <div className={styles.barWell} aria-hidden="true">
                <i style={{ height: `${Math.max(8, item.value / maximum * 100)}%` }} />
              </div>
              <strong>{item.phase.toUpperCase()}</strong>
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.metricEmpty}><strong>{title} unavailable</strong><p>Phase tags have not reported a value.</p></div>
      )}
    </section>
  )
}

export default function SiteOperationsSection({ siteId, siteName, refreshKey }: { siteId: number; siteName: string; refreshKey: number }) {
  const [state, setState] = useState<State | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    const token = getToken()
    Promise.all([
      fetchSiteDashboardSummary(token, siteId),
      fetchSitePhaseCurrent(token, siteId),
      fetchSitePhaseVoltage(token, siteId),
      fetchOverviewDataFreshness(token),
    ])
      .then(([summary, currents, voltages, freshness]) => {
        if (!active) return
        setState({
          summary,
          currents,
          voltages,
          freshness: freshness.items.find(item => item.site_id === siteId) ?? null,
        })
      })
      .catch(cause => {
        if (active) setError(cause instanceof Error ? cause.message : String(cause))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshKey, siteId])

  const telemetryStatus = loading && !state
    ? 'loading'
    : state?.freshness ? state.freshness.stale ? 'stale' : 'live' : 'unavailable'
  const telemetryLabel = telemetryStatus === 'loading'
    ? 'Checking telemetry'
    : telemetryStatus === 'live' ? 'Live telemetry'
      : telemetryStatus === 'stale' ? 'Telemetry delayed' : 'Telemetry unavailable'

  return (
    <section className={styles.section} aria-labelledby="site-operations-title">
      <header className={styles.header}>
        <div>
          <h2 id="site-operations-title">{siteName} electrical operations</h2>
          <p>Phase load, voltage balance, demand, and telemetry freshness.</p>
        </div>
        <span
          className={styles.scopeBadge}
          data-status={telemetryStatus}
          aria-label={`Telemetry status: ${telemetryLabel}`}
        >
          <i aria-hidden="true" />
          {telemetryLabel}
        </span>
      </header>

      {error && <div className={styles.error} role="alert">{error}</div>}
      {loading && !state ? (
        <div className={styles.loading} role="status" aria-label="Loading site electrical operations"><i /><i /></div>
      ) : (
        <div className={styles.layout}>
          <article className={styles.electricalPanel}>
            <div className={styles.metricGrid}>
              <PhaseBarChart
                title="Line current"
                description="Latest phase load"
                unit="A"
                available={state?.currents.available ?? false}
                imbalance={state?.currents.imbalance_pct ?? null}
                items={state?.currents.items.map(item => ({ phase: item.phase, value: item.value_a })) ?? []}
              />
              <PhaseBarChart
                title="Line voltage"
                description="Latest phase voltage"
                unit="V"
                available={state?.voltages.available ?? false}
                imbalance={state?.voltages.imbalance_pct ?? null}
                items={state?.voltages.items.map(item => ({ phase: item.phase, value: item.value_v })) ?? []}
              />
            </div>
            <div className={styles.lineLegend} aria-label="Line color legend">
              <span data-phase="l1"><i />L1</span>
              <span data-phase="l2"><i />L2</span>
              <span data-phase="l3"><i />L3</span>
            </div>
          </article>

          <article className={styles.diagnosticsPanel}>
            <header><h3>Operational summary</h3><p>Latest site readings</p></header>
            <dl>
              <div><dt>Current imbalance</dt><dd>{formatNumber(state?.currents.imbalance_pct)}{state?.currents.imbalance_pct != null ? '%' : ''}</dd></div>
              <div><dt>Voltage imbalance</dt><dd>{formatNumber(state?.voltages.imbalance_pct)}{state?.voltages.imbalance_pct != null ? '%' : ''}</dd></div>
              <div><dt>Site demand</dt><dd>{formatMeasurement(state?.summary.active_power_kw, 'kW')}</dd></div>
              <div><dt>Telemetry</dt><dd data-status={telemetryStatus}>{telemetryStatus === 'live' ? 'Live' : telemetryStatus === 'stale' ? 'Delayed' : 'Unavailable'}</dd></div>
              <div><dt>Last reading</dt><dd>{formatTimestamp(state?.freshness?.last_ts ?? state?.summary.as_of)}</dd></div>
            </dl>
          </article>
        </div>
      )}
    </section>
  )
}
