'use client'

import type { CSSProperties } from 'react'
import { IconEnergy } from '@/components/monitoring/monitoringIcons'
import styles from './FactoryOverviewDashboard.module.css'

const PLANT_LOAD_MW = 14

type Consumer = {
  id: string
  title: string
  demand: number
  powerFactor: string
}

type SourceAsset = {
  id: string
  code: string
  title: string
  primaryLabel: string
  value: string
  unit: string
  detailLabel: string
  detailValue: string
  status: string
}

const CONSUMERS: Consumer[] = [
  { id: 'line3', title: 'Production Line 3', demand: 1.5, powerFactor: '0.95' },
  { id: 'line1', title: 'Production Line 1', demand: 1.2, powerFactor: '0.96' },
  { id: 'line5', title: 'Production Line 5', demand: 0.9, powerFactor: '0.97' },
  { id: 'line2', title: 'Production Line 2', demand: 0.8, powerFactor: '0.98' },
  { id: 'line4', title: 'Production Line 4', demand: 0.4, powerFactor: '0.99' },
]

const SOURCES: SourceAsset[] = [
  {
    id: 'solar',
    code: 'PV',
    title: 'Solar array',
    primaryLabel: 'Installed capacity',
    value: '5.0',
    unit: 'MWp',
    detailLabel: 'Energy today',
    detailValue: '22.5 MWh',
    status: 'Available',
  },
  {
    id: 'backup',
    code: 'DG',
    title: 'Backup generation',
    primaryLabel: 'Available capacity',
    value: '6.0',
    unit: 'MW',
    detailLabel: 'Fuel reserve',
    detailValue: '85%',
    status: 'Ready',
  },
  {
    id: 'battery',
    code: 'ESS',
    title: 'Battery storage',
    primaryLabel: 'State of charge',
    value: '72',
    unit: '%',
    detailLabel: 'Stored energy',
    detailValue: '5.0 MWh',
    status: 'Supplying',
  },
]

const MAX_CONSUMER_DEMAND = Math.max(...CONSUMERS.map((consumer) => consumer.demand))

const SUBSTATION_METRICS = [
  { label: 'Available reserve', value: '2.5', unit: 'MW' },
  { label: 'Bus voltage', value: '63.0', unit: 'kV' },
  { label: 'Frequency', value: '50.0', unit: 'Hz' },
  { label: 'Power factor', value: '0.97', unit: '' },
  { label: 'Open alerts', value: '0', unit: '' },
  { label: 'Capacity used', value: '87', unit: '%' },
]

const barStyle = (value: number) => ({ '--bar-width': `${value}%` }) as CSSProperties

function PanelHeading({ title, detail, id }: { title: string; detail: string; id?: string }) {
  return (
    <header className={styles.panelHeading}>
      <div>
        <h3 id={id}>{title}</h3>
        <p>{detail}</p>
      </div>
    </header>
  )
}

function ConsumersPanel() {
  const monitoredLoad = CONSUMERS.reduce((total, consumer) => total + consumer.demand, 0)

  return (
    <section className={`${styles.panel} ${styles.consumersPanel}`} aria-labelledby="top-consumers-title">
      <header className={styles.panelHeading}>
        <div>
          <h3 id="top-consumers-title">Top consumers</h3>
          <p>Ranked by current demand</p>
        </div>
        <strong className={styles.panelTotal}>{monitoredLoad.toFixed(1)} MW</strong>
      </header>

      <ol className={styles.consumerList}>
        {CONSUMERS.map((consumer, index) => {
          const share = (consumer.demand / PLANT_LOAD_MW) * 100
          const relativeDemand = (consumer.demand / MAX_CONSUMER_DEMAND) * 100

          return (
            <li key={consumer.id} className={styles.consumerRow}>
              <span className={styles.rank} aria-hidden="true">{index + 1}</span>
              <div className={styles.consumerData}>
                <div className={styles.rowPrimary}>
                  <h4>{consumer.title}</h4>
                  <strong>{consumer.demand.toFixed(1)} <span>MW</span></strong>
                </div>
                <div className={styles.rowMeta}>
                  <span>PF {consumer.powerFactor}</span>
                  <span>{share.toFixed(1)}% of plant</span>
                </div>
                <div
                  className={styles.loadBar}
                  role="progressbar"
                  aria-label={`${consumer.title} demand relative to the highest consumer`}
                  aria-valuemin={0}
                  aria-valuemax={MAX_CONSUMER_DEMAND}
                  aria-valuenow={consumer.demand}
                >
                  <span style={barStyle(relativeDemand)} />
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function SubstationPanel() {
  return (
    <section className={`${styles.panel} ${styles.substationPanel}`} aria-labelledby="main-substation-title">
      <header className={styles.substationHeader}>
        <div className={styles.substationIdentity}>
          <span className={styles.substationIcon} aria-hidden="true">
            <IconEnergy size={20} />
          </span>
          <div>
            <p>Grid distribution</p>
            <h3 id="main-substation-title">Main substation</h3>
          </div>
        </div>
        <span className={styles.onlineState}><i aria-hidden="true" />Online</span>
      </header>

      <div className={styles.loadSummary}>
        <div className={styles.primaryLoad}>
          <span>Current plant load</span>
          <strong>14.0 <em>MW</em></strong>
          <p>Within normal operating range</p>
        </div>
        <div className={styles.capacitySummary}>
          <div><span>Operating capacity</span><strong>87%</strong></div>
          <div className={styles.capacityBar} role="progressbar" aria-label="Operating capacity used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={87}>
            <span style={barStyle(87)} />
          </div>
          <p>2.5 MW reserve available</p>
        </div>
      </div>

      <div className={styles.supplyBalance}>
        <div className={styles.balanceHeading}>
          <h4>Supply balance</h4>
          <span>14.0 MW delivered</span>
        </div>
        <div className={styles.balanceTrack} aria-label="Grid and local supply balance">
          <span className={styles.gridShare} style={{ width: '49.3%' }} />
          <span className={styles.localShare} style={{ width: '50.7%' }} />
        </div>
        <div className={styles.balanceLegend}>
          <div><span data-tone="grid" /><p>Grid import</p><strong>6.9 MW</strong></div>
          <div><span data-tone="local" /><p>Local supply</p><strong>7.1 MW</strong></div>
        </div>
      </div>

      <dl className={styles.metricGrid}>
        {SUBSTATION_METRICS.map((metric) => (
          <div key={metric.label}>
            <dt>{metric.label}</dt>
            <dd>{metric.value}{metric.unit && <span>{metric.unit}</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function SourcesPanel() {
  return (
    <section className={`${styles.panel} ${styles.sourcesPanel}`} aria-labelledby="production-sources-title">
      <PanelHeading id="production-sources-title" title="Production sources" detail="Availability and stored energy" />
      <div className={styles.sourceList}>
        {SOURCES.map((source) => (
          <article key={source.id} className={styles.sourceRow}>
            <header className={styles.sourceHeader}>
              <span className={styles.sourceCode} aria-hidden="true">{source.code}</span>
              <div>
                <h4>{source.title}</h4>
                <span className={styles.assetState}><i aria-hidden="true" />{source.status}</span>
              </div>
            </header>
            <div className={styles.sourceValue}>
              <span>{source.primaryLabel}</span>
              <strong>{source.value} <em>{source.unit}</em></strong>
            </div>
            <div className={styles.sourceDetail}>
              <span>{source.detailLabel}</span>
              <strong>{source.detailValue}</strong>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

export default function FactoryOverviewDashboard() {
  return (
    <section className={styles.section} aria-labelledby="energy-operations-title">
      <header className={styles.sectionHeader}>
        <div>
          <h2 id="energy-operations-title">Energy operations</h2>
          <p>Plant demand, production availability, and substation health.</p>
        </div>
        <div className={styles.sectionState} aria-label="System status">
          <span><i aria-hidden="true" />System normal</span>
          <p>Updated now</p>
        </div>
      </header>

      <div className={styles.dashboardSurface}>
        <ConsumersPanel />
        <SubstationPanel />
        <SourcesPanel />
      </div>
    </section>
  )
}
