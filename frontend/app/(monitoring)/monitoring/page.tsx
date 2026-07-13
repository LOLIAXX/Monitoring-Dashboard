'use client'

import { useState, useEffect } from 'react'
import { C } from '@/components/monitoring/monitoringColors'
import MonitoringDashboardStyles from '@/components/monitoring/dashboard-builder/MonitoringDashboardStyles'
import StickyDashboardTopBar from '@/components/monitoring/dashboard-builder/StickyDashboardTopBar'
import ExecutiveKpiCard from '@/components/monitoring/dashboard-builder/ExecutiveKpiCard'
import ExecutiveProductionLineCard from '@/components/monitoring/dashboard-builder/ExecutiveProductionLineCard'
import { mockFactoryOverviewExecutiveData } from '@/lib/monitoringMockDashboardData'
import { fetchGrafanaDashboardTest, type GrafanaDashboardTestResponse } from '@/lib/monitoringApi'
import { getToken } from '@/lib/auth'
import { IconKPI, IconEnergy, IconOverview } from '@/components/monitoring/monitoringIcons'
import StitchMetricCard from '@/components/stitch/StitchMetricCard'
import FactoryOverviewDashboard from '@/components/monitoring/dashboard-builder/FactoryOverviewDashboard'
import GrafanaOperationsSection from '@/components/monitoring/dashboard-builder/GrafanaOperationsSection'

export default function MonitoringOverviewPage() {
  const data = mockFactoryOverviewExecutiveData
  const [lastRefreshed, setLastRefreshed] = useState<Date>(() => new Date(data.lastUpdated))
  const [grafanaData, setGrafanaData] = useState<GrafanaDashboardTestResponse | null>(null)

  useEffect(() => {
    const token = getToken()
    if (token) {
      fetchGrafanaDashboardTest(token, 'factory-overview')
        .then(res => setGrafanaData(res))
        .catch(err => console.error("Failed to load Grafana dashboard", err))
    }
  }, [])

  return (
    <>
      <MonitoringDashboardStyles />
      <div className="exec-dashboard" style={{ background: '#f2f2f4' }}>

        <div className="exec-dashboard-body">
          <StickyDashboardTopBar
            lastRefreshed={lastRefreshed}
            onReload={() => setLastRefreshed(new Date())}
          />
          <div className="exec-main-grid">
            <div className="exec-kpi-row" role="list" aria-label="Key performance indicators">
              <StitchMetricCard
                label="Active Power"
                value={data.activePowerMw.toFixed(1)}
                unit="MW"
                sub="Real-time Demand"
                accentColor={C.emerald}
                variant="solid"
                trend={{ value: '2.4%', direction: 'up' }}
                inverseTrend={true}
              />
              <StitchMetricCard
                label="Daily Energy"
                value={data.dailyEnergyMwh}
                unit="MWh"
                sub="Today 00:00 → now"
                accentColor={C.blue}
                variant="solid"
                trend={{ value: '5.1%', direction: 'up' }}
                inverseTrend={true}
              />
              <StitchMetricCard
                label="Monthly Energy"
                value={data.monthlyEnergyGwh}
                unit="GWh"
                sub="1st of month → now"
                accentColor={C.violet}
                variant="glass"
                trend={{ value: '1.2%', direction: 'down' }}
                inverseTrend={true}
              />
              <StitchMetricCard
                label="Last Month Energy Cost"
                value="2.4"
                unit="M Tomans"
                sub="Estimated cost based on consumption"
                accentColor={C.amber}
                variant="glass"
                trend={{ value: '1.5%', direction: 'down' }}
                inverseTrend={true}
              />
          </div>
        </div>
      </div>

      {/* Full-bleed Interactive Map */}
      <div style={{ margin: '0 -24px' }}>
        <FactoryOverviewDashboard />
      </div>

        <div className="exec-dashboard-body">
          <div className="exec-main-grid">
            <GrafanaOperationsSection dashboard={grafanaData?.dashboard} loading={!grafanaData} />
          </div>
        </div>
      </div>
    </>
  )
}
