'use client'

import { useState, useTransition, useEffect } from 'react'
import { C } from '@/components/monitoring/monitoringColors'
import { getToken } from '@/lib/auth'
import {
  fetchGrafanaDashboardTest,
  fetchGrafanaQuery,
  type GrafanaDashboardTestResponse,
  type GrafanaPanelSummary,
} from '@/lib/monitoringApi'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts'
import GrafanaPanelChart from '@/components/monitoring/GrafanaPanelChart'

const DEFAULT_UID = 'webapp-api-test-mock'

function statusLabel(value: boolean): string {
  return value ? 'Yes' : 'No'
}

function gridLabel(panel: GrafanaPanelSummary): string {
  const grid = panel.gridPos
  if (!grid) return 'Not provided'
  return `x ${grid.x ?? '-'} / y ${grid.y ?? '-'} / w ${grid.w ?? '-'} / h ${grid.h ?? '-'}`
}



export default function GrafanaApiTestPage() {
  const [uid, setUid] = useState(DEFAULT_UID)
  const [result, setResult] = useState<GrafanaDashboardTestResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function loadDashboardMetadata() {
    const trimmedUid = uid.trim() || DEFAULT_UID
    const token = getToken()

    if (!token) {
      setResult(null)
      setError('Sign in to load Grafana dashboard metadata.')
      return
    }

    setError(null)
    startTransition(async () => {
      try {
        const response = await fetchGrafanaDashboardTest(token, trimmedUid)
        setResult(response)
      } catch (err) {
        setResult(null)
        setError(err instanceof Error ? err.message : 'Grafana metadata request failed')
      }
    })
  }

  const dashboard = result?.dashboard ?? null
  const panels = dashboard?.panels ?? []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 1120 }}>
      <section
        className="surface-premium"
        style={{ borderRadius: C.radius.lg, padding: 18 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 750, color: C.textDark }}>
              Grafana API Test
            </h2>
            <p style={{ margin: '5px 0 0', fontSize: 12.5, color: C.textMuted, lineHeight: 1.55 }}>
              Native charts rendered securely from raw Grafana API queries!
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span style={{ fontSize: 11, color: C.textMuted, fontWeight: 700 }}>Dashboard UID</span>
              <input
                value={uid}
                onChange={event => setUid(event.target.value)}
                style={{
                  width: 260,
                  maxWidth: '70vw',
                  border: `1px solid ${C.cardBorder}`,
                  borderRadius: C.radius.sm,
                  padding: '9px 10px',
                  color: C.textDark,
                  fontSize: 13,
                  outline: 'none',
                }}
              />
            </label>
            <button
              type="button"
              onClick={loadDashboardMetadata}
              disabled={isPending}
              className="pressable-premium"
              style={{
                minHeight: 38,
                border: 'none',
                borderRadius: C.radius.sm,
                background: isPending ? C.textFaint : C.blue,
                color: '#fff',
                cursor: isPending ? 'default' : 'pointer',
                fontSize: 12.5,
                fontWeight: 750,
                padding: '0 14px',
              }}
            >
              {isPending ? 'Loading...' : 'Load dashboard metadata'}
            </button>
          </div>
        </div>
      </section>

      {(error || result) && (
        <section
          className="surface-premium"
          style={{
            borderRadius: C.radius.lg,
            padding: 16,
            borderColor: error ? `${C.danger}45` : result?.configured ? C.cardBorder : `${C.warning}45`,
          }}
        >
          {error ? (
            <div style={{ color: C.danger, fontSize: 13, fontWeight: 700 }}>{error}</div>
          ) : result ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10 }}>
              <StatusTile label="Configured" value={statusLabel(result.configured)} tone={result.configured ? C.success : C.warning} />
              <StatusTile label="Reachable" value={statusLabel(result.reachable)} tone={result.reachable ? C.success : C.warning} />
              <StatusTile label="Message" value={result.message} tone={dashboard ? C.success : C.textMuted} wide />
            </div>
          ) : null}
        </section>
      )}

      {dashboard && (
        <>
          <section
            className="surface-premium"
            style={{ borderRadius: C.radius.lg, padding: 18 }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
              <Summary label="Dashboard title" value={dashboard.title ?? 'Untitled'} />
              <Summary label="UID" value={(dashboard.uid ?? uid.trim()) || DEFAULT_UID} />
              <Summary label="Panel count" value={String(dashboard.panel_count)} />
              {dashboard.url && (
                <div>
                  <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 700, marginBottom: 5 }}>Grafana URL</div>
                  <a
                    href={dashboard.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: C.blue, fontSize: 13, fontWeight: 750, textDecoration: 'none' }}
                  >
                    Open in Grafana
                  </a>
                </div>
              )}
            </div>
          </section>

          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 12 }}>
            {panels.length > 0 ? panels.map(panel => (
              <article
                key={`${panel.id ?? 'panel'}-${panel.title ?? 'untitled'}`}
                className="surface-premium"
                style={{ borderRadius: C.radius.md, padding: 15 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                  <h3 style={{ margin: 0, color: C.textDark, fontSize: 14, fontWeight: 750 }}>
                    {panel.title ?? 'Untitled panel'}
                  </h3>
                  <span
                    style={{
                      alignSelf: 'flex-start',
                      borderRadius: C.radius.pill,
                      background: C.skyDim,
                      color: C.sky,
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '3px 8px',
                    }}
                  >
                    {panel.type ?? 'unknown'}
                  </span>
                </div>
                <PanelField label="Panel ID" value={panel.id === null || panel.id === undefined ? 'Not provided' : String(panel.id)} />
                <PanelField label="Grid position" value={gridLabel(panel)} />
                <PanelField label="Datasource" value={panel.datasource ?? 'Not provided'} />

                {panel.id != null && (
                  <GrafanaPanelChart panel={panel} />
                )}
              </article>
            )) : (
              <div
                className="surface-premium"
                style={{ borderRadius: C.radius.md, padding: 15, color: C.textMuted, fontSize: 13 }}
              >
                The dashboard exists, but no panels were returned.
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

function StatusTile({ label, value, tone, wide = false }: {
  label: string
  value: string
  tone: string
  wide?: boolean
}) {
  return (
    <div style={{ gridColumn: wide ? 'span 2' : undefined, minWidth: 0 }}>
      <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 700, marginBottom: 5 }}>{label}</div>
      <div style={{ color: tone, fontSize: 13, fontWeight: 750, lineHeight: 1.45 }}>{value}</div>
    </div>
  )
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 700, marginBottom: 5 }}>{label}</div>
      <div style={{ color: C.textDark, fontSize: 14, fontWeight: 750, lineHeight: 1.4 }}>{value}</div>
    </div>
  )
}

function PanelField({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '92px 1fr', gap: 8, marginTop: 7 }}>
      <span style={{ color: C.textMuted, fontSize: 11.5, fontWeight: 700 }}>{label}</span>
      <span style={{ color: C.textBody, fontSize: 12.5, fontWeight: 600 }}>{value}</span>
    </div>
  )
}
