'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { IconEnergy, IconReports } from '@/components/monitoring/monitoringIcons'
import { classifyMonitoringSites } from '@/components/monitoring/siteClassification'
import { useMonitoringScope } from '@/components/monitoring/MonitoringScopeContext'
import { getToken } from '@/lib/auth'
import {
  fetchBaselineAnalysis,
  fetchMonitoringSites,
  type BaselineAnalysisResponse,
  type BaselineMode,
  type BaselineResolution,
  type BaselineScope,
  type MonitoringSite,
} from '@/lib/monitoringApi'
import { BaselineChart } from './BaselineChart'
import styles from './BaselineWorkspace.module.css'

type RangeKey = '24h' | '7d' | '30d'
type WorkspaceScope = Exclude<BaselineScope, 'all'>

interface AppliedSettings {
  baselineKw: number
  scope: WorkspaceScope
  baselineMode: BaselineMode
  siteIds: number[]
  range: RangeKey
  resolution: BaselineResolution
}

const BASELINE_STORAGE_KEY = 'sonergy.analysis.baseline_kw'
const CUSTOM_BASELINE_STORAGE_KEY = 'sonergy.analysis.custom_baseline_kw'

const rangeOptions: Array<{ value: RangeKey; label: string; hours: number }> = [
  { value: '24h', label: 'Last 24 hours', hours: 24 },
  { value: '7d', label: 'Last 7 days', hours: 24 * 7 },
  { value: '30d', label: 'Last 30 days', hours: 24 * 30 },
]

function scopeLabel(scope: WorkspaceScope, selectedCount: number): string {
  if (scope === 'factory') return 'Total factory'
  return selectedCount === 1 ? '1 site' : `${selectedCount} sites`
}

function formatKw(value: number | null | undefined, signed = false): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const prefix = signed && value > 0 ? '+' : ''
  return `${prefix}${Math.round(value).toLocaleString()} kW`
}

function ScopeDialog({
  open,
  sites,
  selectedIds,
  onClose,
  onConfirm,
}: {
  open: boolean
  sites: MonitoringSite[]
  selectedIds: number[]
  onClose: () => void
  onConfirm: (ids: number[]) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [draftIds, setDraftIds] = useState(selectedIds)
  const [search, setSearch] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      setDraftIds(selectedIds)
      setSearch('')
      dialog.showModal()
    } else if (!open && dialog.open) dialog.close()
  }, [open, selectedIds])

  const visibleSites = sites.filter(site => site.name.toLowerCase().includes(search.trim().toLowerCase()))
  const toggle = (id: number) => setDraftIds(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id])

  return (
    <dialog ref={dialogRef} className={styles.dialog} onClose={onClose} onCancel={event => { event.preventDefault(); onClose() }}>
      <div className={styles.dialogHeader}>
        <div>
          <p className={styles.eyebrow}>Custom scope</p>
          <h3>Choose production sites</h3>
        </div>
        <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close site picker">×</button>
      </div>
      <div className={styles.dialogTools}>
        <input
          className={styles.searchInput}
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="Search sites"
          aria-label="Search production sites"
        />
        <button type="button" className={styles.textButton} onClick={() => setDraftIds(sites.map(site => site.id))}>Select all</button>
        <button type="button" className={styles.textButton} onClick={() => setDraftIds([])}>Clear</button>
      </div>
      <div className={styles.siteList}>
        {visibleSites.map(site => (
          <label key={site.id} className={styles.siteOption}>
            <input type="checkbox" checked={draftIds.includes(site.id)} onChange={() => toggle(site.id)} />
            <span>{site.name}</span>
            {site.location && <small>{site.location}</small>}
          </label>
        ))}
        {visibleSites.length === 0 && <p className={styles.noSites}>No matching sites.</p>}
      </div>
      <div className={styles.dialogFooter}>
        <span>{draftIds.length} selected</span>
        <div>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>Cancel</button>
          <button type="button" className={styles.primaryButton} disabled={draftIds.length === 0} onClick={() => onConfirm(draftIds)}>Use selected sites</button>
        </div>
      </div>
    </dialog>
  )
}

export function BaselineWorkspace() {
  const monitoringScope = useMonitoringScope()
  const [baselineInput, setBaselineInput] = useState('')
  const [customBaselineInput, setCustomBaselineInput] = useState('')
  const [scope, setScope] = useState<WorkspaceScope>(monitoringScope.siteScoped ? 'custom' : 'factory')
  const [baselineMode, setBaselineMode] = useState<BaselineMode>('calculated')
  const [selectedSiteIds, setSelectedSiteIds] = useState<number[]>(monitoringScope.siteId ? [monitoringScope.siteId] : [])
  const [range, setRange] = useState<RangeKey>('24h')
  const [resolution, setResolution] = useState<BaselineResolution>('15m')
  const [sites, setSites] = useState<MonitoringSite[]>([])
  const [sitesLoading, setSitesLoading] = useState(true)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [applied, setApplied] = useState<AppliedSettings | null>(null)
  const [result, setResult] = useState<BaselineAnalysisResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const token = getToken()
    const saved = window.localStorage.getItem(BASELINE_STORAGE_KEY)
    const savedNumber = Number(saved)
    const savedCustom = window.localStorage.getItem(CUSTOM_BASELINE_STORAGE_KEY)
    if (savedCustom) setCustomBaselineInput(savedCustom)
    if (saved && Number.isFinite(savedNumber) && savedNumber > 0) {
      setBaselineInput(saved)
      setApplied({
        baselineKw: savedNumber,
        scope: monitoringScope.siteScoped ? 'custom' : 'factory',
        baselineMode: 'calculated',
        siteIds: monitoringScope.siteId ? [monitoringScope.siteId] : [],
        range: '24h',
        resolution: '15m',
      })
    }
    if (!token) {
      setSitesLoading(false)
      setError('Sign in to load analysis data.')
      return
    }
    fetchMonitoringSites(token)
      .then(items => setSites(classifyMonitoringSites(items.filter(item => item.is_active !== false)).sites))
      .catch(loadError => setError(loadError instanceof Error ? loadError.message : 'Sites could not be loaded.'))
      .finally(() => setSitesLoading(false))
  }, [monitoringScope.siteId, monitoringScope.siteScoped])

  useEffect(() => {
    if (!applied) return
    const token = getToken()
    if (!token) return
    const controller = new AbortController()
    const selectedRange = rangeOptions.find(option => option.value === applied.range) ?? rangeOptions[0]
    const to = new Date()
    const from = new Date(to.getTime() - selectedRange.hours * 60 * 60 * 1000)
    setLoading(true)
    setError(null)
    fetchBaselineAnalysis(token, {
      factoryBaselineKw: applied.scope === 'factory' || applied.baselineMode === 'calculated' ? applied.baselineKw : undefined,
      baselineMode: applied.baselineMode,
      customBaselineKw: applied.scope === 'custom' && applied.baselineMode === 'manual' ? applied.baselineKw : undefined,
      scope: applied.scope,
      siteIds: applied.siteIds,
      from: from.toISOString(),
      to: to.toISOString(),
      resolution: applied.resolution,
      signal: controller.signal,
    })
      .then(setResult)
      .catch(loadError => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setResult(null)
        setError(loadError instanceof Error ? loadError.message : 'Baseline analysis could not be loaded.')
      })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [applied])

  const baselineNumber = Number(baselineInput.replace(/,/g, ''))
  const customBaselineNumber = Number(customBaselineInput.replace(/,/g, ''))
  const activeBaselineNumber = scope === 'custom' && baselineMode === 'manual' ? customBaselineNumber : baselineNumber
  const inputValid = Number.isFinite(activeBaselineNumber) && activeBaselineNumber > 0
  const canApply = inputValid && (scope === 'factory' || selectedSiteIds.length > 0)
  const selectedNames = useMemo(() => sites.filter(site => selectedSiteIds.includes(site.id)).map(site => site.name), [selectedSiteIds, sites])

  const apply = () => {
    if (!canApply) return
    if (scope === 'custom' && baselineMode === 'manual') {
      window.localStorage.setItem(CUSTOM_BASELINE_STORAGE_KEY, String(customBaselineNumber))
    } else {
      window.localStorage.setItem(BASELINE_STORAGE_KEY, String(baselineNumber))
    }
    setApplied({ baselineKw: activeBaselineNumber, scope, baselineMode, siteIds: scope === 'custom' ? selectedSiteIds : [], range, resolution })
  }

  const baselineKw = result?.allocated_baseline_kw ?? applied?.baselineKw ?? null
  const currentKw = result?.current_kw
  const headroom = baselineKw != null && currentKw != null ? baselineKw - currentKw : null
  const utilization = baselineKw && currentKw != null ? (currentKw / baselineKw) * 100 : null

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.titleMark}><IconReports size={20} color="currentColor" /></div>
        <div>
          <p className={styles.eyebrow}>Advanced KPI workspace</p>
          <h1>Analysis &amp; Reports</h1>
          <p>{monitoringScope.siteName ? `Configure KPIs and prepare report-ready analysis for ${monitoringScope.siteName}.` : 'Analyze total factory performance or select production sites for a focused report.'}</p>
        </div>
      </header>

      <section className={styles.kpiSection} aria-labelledby="baseline-title">
        <div className={styles.sectionHeader}>
          <div className={styles.sectionIdentity}>
            <span className={styles.sectionNumber}>01</span>
            <div>
              <h2 id="baseline-title">Baseline</h2>
              <p>Compare measured active power with the operating limit for the total factory or selected sites.</p>
            </div>
          </div>
          {result && (
            <span className={styles.coverageBadge} title="Share of the factory baseline represented by sites with enough coincident data">
              {result.scope === 'factory'
                ? 'Total factory meter'
                : result.allocation_method === 'manual'
                  ? 'Manual baseline'
                  : `${Math.round(result.allocation_coverage_pct)}% measured coverage`}
            </span>
          )}
        </div>

        <div className={styles.controls}>
          {monitoringScope.siteScoped ? (
            <div className={styles.field}>
              <span>Authorized scope</span>
              <strong>{monitoringScope.siteName ?? 'Assigned site'}</strong>
            </div>
          ) : <fieldset className={styles.scopeField}>
            <legend>Scope</legend>
            <div className={styles.segmented}>
              {(['factory', 'custom'] as WorkspaceScope[]).map(option => (
                <button key={option} type="button" aria-pressed={scope === option} onClick={() => setScope(option)}>
                  {option === 'factory' ? 'Total factory' : 'Selected sites'}
                </button>
              ))}
            </div>
          </fieldset>}

          {scope === 'custom' && !monitoringScope.siteScoped && (
            <>
              <div className={styles.field}>
                <span>Selected sites</span>
                <button type="button" className={styles.pickerButton} onClick={() => setPickerOpen(true)} disabled={sitesLoading}>
                  <span>{sitesLoading ? 'Loading sites…' : scopeLabel(scope, selectedSiteIds.length)}</span>
                  <b>Choose</b>
                </button>
              </div>
              <fieldset className={styles.sourceField}>
                <legend>Baseline source</legend>
                <div className={styles.segmented}>
                  <button type="button" aria-pressed={baselineMode === 'calculated'} onClick={() => setBaselineMode('calculated')}>Calculate</button>
                  <button type="button" aria-pressed={baselineMode === 'manual'} onClick={() => setBaselineMode('manual')}>Manual</button>
                </div>
              </fieldset>
            </>
          )}

          <label className={styles.field}>
            <span>{scope === 'custom' && baselineMode === 'manual' ? 'Selected sites baseline' : 'Total factory baseline'}</span>
            <span className={styles.inputShell}>
              <input
                value={scope === 'custom' && baselineMode === 'manual' ? customBaselineInput : baselineInput}
                onChange={event => {
                  const value = event.target.value.replace(/[^0-9.]/g, '')
                  if (scope === 'custom' && baselineMode === 'manual') setCustomBaselineInput(value)
                  else setBaselineInput(value)
                }}
                inputMode="decimal"
                placeholder="Enter limit"
                aria-describedby="baseline-help"
              />
              <b>kW</b>
            </span>
          </label>

          <label className={styles.field}>
            <span>Time range</span>
            <select value={range} onChange={event => setRange(event.target.value as RangeKey)}>
              {rangeOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>

          <label className={styles.field}>
            <span>Interval</span>
            <select value={resolution} onChange={event => setResolution(event.target.value as BaselineResolution)}>
              <option value="15m">15 minutes</option>
              <option value="1h">1 hour</option>
              <option value="1d">1 day</option>
            </select>
          </label>

          <button type="button" className={styles.applyButton} onClick={apply} disabled={!canApply || loading}>
            {loading ? 'Applying…' : 'Apply'}
          </button>
        </div>
        <p id="baseline-help" className={styles.controlHint}>
          {scope === 'factory'
            ? 'Enter the total factory operating limit based on grid capacity.'
            : baselineMode === 'calculated'
              ? 'The app allocates the factory baseline using the selected sites’ contribution during the highest-demand hours.'
              : 'The manual baseline applies to the combined active power of all selected sites.'}
        </p>

        {scope === 'custom' && selectedNames.length > 0 && !monitoringScope.siteScoped && (
          <div className={styles.selectionSummary}>
            {selectedNames.slice(0, 4).map(name => <span key={name}>{name}</span>)}
            {selectedNames.length > 4 && <span>+{selectedNames.length - 4} more</span>}
          </div>
        )}

        <div className={styles.chartPanel}>
          <div className={styles.chartHeader}>
            <div>
              <h3>Active power vs baseline</h3>
              <p>{result ? `${result.scope_label} · ${rangeOptions.find(item => item.value === applied?.range)?.label ?? ''}` : 'Measured demand and the configured operating limit'}</p>
            </div>
            <div className={styles.legend} aria-label="Chart legend">
              <span><i className={styles.actualLegend} />Measured power</span>
              <span><i className={styles.baselineLegend} />Baseline</span>
              <span><i className={styles.excessLegend} />Above baseline</span>
            </div>
          </div>

          {!applied && (
            <div className={styles.emptyState}>
              <span><IconEnergy size={22} color="currentColor" /></span>
              <h3>Set the total factory baseline</h3>
              <p>Enter the current grid-capacity limit, choose a scope, then apply the settings to load measured power.</p>
            </div>
          )}
          {applied && loading && <div className={styles.loadingState}><span /><span /><span /></div>}
          {applied && !loading && error && (
            <div className={styles.emptyState} role="alert">
              <h3>Analysis could not be loaded</h3>
              <p>{error}</p>
            </div>
          )}
          {applied && !loading && !error && result && !result.data_available && (
            <div className={styles.emptyState}>
              <h3>No active power data in this range</h3>
              <p>Try another time range or choose sites that already have active-power telemetry.</p>
            </div>
          )}
          {applied && !loading && !error && result?.data_available && (
            <BaselineChart points={result.points} baselineKw={result.allocated_baseline_kw} />
          )}
        </div>

        <div className={styles.metrics} aria-label="Baseline summary">
          <div><span>Current</span><strong>{formatKw(currentKw)}</strong><small>Latest measured sample</small></div>
          <div data-tone={headroom != null && headroom < 0 ? 'danger' : 'normal'}><span>Headroom</span><strong>{formatKw(headroom, true)}</strong><small>{headroom != null && headroom < 0 ? 'Above the assigned limit' : 'Available before limit'}</small></div>
          <div data-tone={utilization != null && utilization > 100 ? 'danger' : 'normal'}><span>Utilization</span><strong>{utilization == null ? '—' : `${utilization.toFixed(1)}%`}</strong><small>Current ÷ baseline</small></div>
          <div><span>Period peak</span><strong>{formatKw(result?.peak_kw)}</strong><small>Highest measured sample</small></div>
        </div>
      </section>

      <ScopeDialog
        open={pickerOpen}
        sites={sites}
        selectedIds={selectedSiteIds}
        onClose={() => setPickerOpen(false)}
        onConfirm={ids => { setSelectedSiteIds(ids); setPickerOpen(false) }}
      />
    </div>
  )
}
