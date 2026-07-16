'use client'

import { useCallback, useEffect, useState } from 'react'

import DashboardLoginLoader from '@/components/monitoring/DashboardLoginLoader'
import FactoryOverviewDashboard from '@/components/monitoring/dashboard-builder/FactoryOverviewDashboard'
import FactoryPerformanceSection from '@/components/monitoring/dashboard-builder/FactoryPerformanceSection'
import MonitoringDashboardStyles from '@/components/monitoring/dashboard-builder/MonitoringDashboardStyles'
import StickyDashboardTopBar from '@/components/monitoring/dashboard-builder/StickyDashboardTopBar'
import { POST_LOGIN_LOADER_KEY } from '@/lib/auth'
import { useMonitoringScope } from '@/components/monitoring/MonitoringScopeContext'
import SiteOperationsSection from '@/components/monitoring/overview/SiteOperationsSection'

type LoginLoaderPhase = 'hidden' | 'visible' | 'leaving'

export default function MonitoringOverviewPage() {
  const scope = useMonitoringScope()
  const [lastRefreshed, setLastRefreshed] = useState<Date>(() => new Date())
  const [refreshKey, setRefreshKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [loginLoaderPhase, setLoginLoaderPhase] = useState<LoginLoaderPhase>('hidden')
  const [loaderMinimumElapsed, setLoaderMinimumElapsed] = useState(false)
  const [initialTelemetryReady, setInitialTelemetryReady] = useState(false)

  useEffect(() => {
    if (sessionStorage.getItem(POST_LOGIN_LOADER_KEY) !== '1') return
    sessionStorage.removeItem(POST_LOGIN_LOADER_KEY)
    setLoginLoaderPhase('visible')

    const minimumTimer = window.setTimeout(() => setLoaderMinimumElapsed(true), 3_000)
    const safetyTimer = window.setTimeout(() => setInitialTelemetryReady(true), 10_000)
    return () => {
      window.clearTimeout(minimumTimer)
      window.clearTimeout(safetyTimer)
    }
  }, [])

  useEffect(() => {
    if (loginLoaderPhase !== 'visible' || !loaderMinimumElapsed || !initialTelemetryReady) return
    setLoginLoaderPhase('leaving')
    const timer = window.setTimeout(() => setLoginLoaderPhase('hidden'), 240)
    return () => window.clearTimeout(timer)
  }, [initialTelemetryReady, loaderMinimumElapsed, loginLoaderPhase])

  const handleReload = useCallback(() => {
    setRefreshKey((value) => value + 1)
  }, [])

  const handleRefreshed = useCallback((timestamp: Date) => {
    setLastRefreshed(timestamp)
    setInitialTelemetryReady(true)
  }, [])

  return (
    <>
      {loginLoaderPhase !== 'hidden' && <DashboardLoginLoader leaving={loginLoaderPhase === 'leaving'} />}
      <MonitoringDashboardStyles />
      <div className="exec-dashboard" style={{ background: '#f2f2f4' }}>
        <div className="exec-dashboard-body">
          <StickyDashboardTopBar
            lastRefreshed={lastRefreshed}
            onReload={handleReload}
            refreshing={refreshing}
            title={scope.siteName ? `${scope.siteName} Overview` : 'Factory Overview'}
            factoryName={scope.siteName ? `${scope.factoryName} / ${scope.siteName}` : scope.factoryName}
          />
          <FactoryPerformanceSection
            refreshKey={refreshKey}
            onRefreshed={handleRefreshed}
            onRefreshStateChange={setRefreshing}
          />
        </div>

        {scope.siteScoped && scope.siteId && scope.siteName ? (
          <SiteOperationsSection siteId={scope.siteId} siteName={scope.siteName} refreshKey={refreshKey} />
        ) : (
          <div style={{ margin: '0 -24px' }}>
            <FactoryOverviewDashboard />
          </div>
        )}
      </div>
    </>
  )
}
