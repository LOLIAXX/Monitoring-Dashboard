'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useAuthGuard } from '@/lib/useAuthGuard'
import TopBarSiteSelector from '@/components/monitoring/TopBarSiteSelector'
import TopBarUserProfile from '@/components/monitoring/TopBarUserProfile'
import MonitoringFeatureSidebar from '@/components/monitoring/MonitoringFeatureSidebar'
import { NAV_GROUPS } from '@/components/monitoring/monitoringNav'
import { C } from '@/components/monitoring/monitoringColors'
import { isBackendConnected } from '@/lib/api'
import { DEFAULT_FACTORY_NAME, MonitoringScopeProvider } from '@/components/monitoring/MonitoringScopeContext'

type ConnectionState = 'checking' | 'live' | 'offline'

const LS_KEY      = 'em_monitoring_site'
const LS_KEY_NAME = 'em_monitoring_site_name'

function readLS(key: string): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(key)
}

function resolvePageLabel(pathname: string): string {
  if (pathname === '/monitoring') return 'Factory Overview'
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.href !== '/monitoring' && pathname.startsWith(item.href)) return item.label
    }
  }
  return 'Monitoring'
}

export default function MonitoringLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  const { user, logout } = useAuthGuard(false)
  const [selectedKey, setSelectedKey]   = useState<string | null>(null)
  const [selectedName, setSelectedName] = useState<string>('')
  const [connectionState, setConnectionState] = useState<ConnectionState>('checking')

  useEffect(() => {
    const storedKey = readLS(LS_KEY)
    if (storedKey !== null) { setSelectedKey(storedKey); setSelectedName(readLS(LS_KEY_NAME) ?? '') }
  }, [])

  useEffect(() => {
    let active = true
    const checkConnection = async () => {
      const connected = await isBackendConnected()
      if (active) setConnectionState(connected ? 'live' : 'offline')
    }
    const handleOnline = () => { setConnectionState('checking'); void checkConnection() }
    const handleOffline = () => setConnectionState('offline')

    void checkConnection()
    const timer = window.setInterval(checkConnection, 10_000)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  function handleSiteSelect(key: string, name: string) {
    setSelectedKey(key); setSelectedName(name)
    localStorage.setItem(LS_KEY, key); localStorage.setItem(LS_KEY_NAME, name)
  }

  const featureVisible = true
  const isFactoryOverview = pathname === '/monitoring'
  const usesFactoryScopeHeader = isFactoryOverview
    || pathname.startsWith('/monitoring/trends')
    || pathname.startsWith('/monitoring/reports')
  const pageLabel      = resolvePageLabel(pathname)
  const hasAdminAccess = (user?.permissions?.includes('admin.access') ?? false) || (user?.is_superuser ?? false)
  const factoryName = user?.factories?.find(factory => factory.is_active)?.name
    ?? user?.factories?.[0]?.name
    ?? DEFAULT_FACTORY_NAME
  const defaultMonitoringSite = user?.monitoring_sites?.find(site => site.is_default)
    ?? user?.monitoring_sites?.[0]
    ?? null
  const siteScoped = user?.site_scoped === true
  const siteName = siteScoped ? defaultMonitoringSite?.site_name ?? null : null
  const resolvedPageLabel = isFactoryOverview && siteName ? `${siteName} Overview` : pageLabel
  const canExport = user?.is_superuser === true || user?.permissions?.includes('monitoring.export') === true
  const monitoringScope = {
    factoryName,
    siteId: defaultMonitoringSite?.monitoring_site_id ?? null,
    siteName,
    siteScoped,
    canExport,
  }
  const connection = {
    checking: { label: 'Checking', text: C.textMuted, dot: C.textFaint, background: C.surfaceSoft, border: C.cardBorder },
    live: { label: 'Live', text: C.emeraldText, dot: C.emerald, background: C.emeraldBg, border: 'rgba(16,185,129,0.24)' },
    offline: { label: 'Offline', text: C.roseText, dot: C.rose, background: C.roseBg, border: 'rgba(244,63,94,0.24)' },
  }[connectionState]

  return (
    <MonitoringScopeProvider scope={monitoringScope}><div style={{ display: 'flex', minHeight: '100vh', fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI','Inter',sans-serif", position: 'relative' }}>
      <style>{`
        @keyframes live-core-pulse {
          0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(34,197,94,.42), 0 0 8px rgba(34,197,94,.65); }
          50% { transform: scale(1.12); box-shadow: 0 0 0 6px rgba(34,197,94,0), 0 0 14px rgba(34,197,94,.9); }
        }
        @keyframes live-ring-ping {
          0% { transform: scale(.65); opacity: .8; }
          80%, 100% { transform: scale(2.15); opacity: 0; }
        }
        @keyframes connection-checking {
          0%, 100% { opacity: .4; }
          50% { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .connection-status-ring, .connection-status-core { animation: none !important; }
          .connection-status-ring { display: none; }
        }
      `}</style>

      {featureVisible && (
        <MonitoringFeatureSidebar overviewLabel={siteName ? `${siteName} Overview` : undefined} />
      )}

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        <header style={{ height: 64, background: '#FFFFFF', borderBottom: `1px solid #E2E8F0`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 28px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 11, color: '#64748B', fontWeight: 500, letterSpacing: '0.02em' }}>Sonergy Monitoring</span>
            <span style={{ color: '#E2E8F0', fontSize: 16 }}>/</span>
            <h1 style={{ fontSize: 15, fontWeight: 600, color: '#0F172A', margin: 0 }}>{resolvedPageLabel}</h1>
            {!usesFactoryScopeHeader && featureVisible && selectedName && selectedName !== 'All Sites' && (
              <><span style={{ color: '#E2E8F0', fontSize: 16 }}>/</span><span style={{ fontSize: 13, color: '#64748B' }}>{selectedName}</span></>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {featureVisible && usesFactoryScopeHeader && (
              <div aria-label="Factory scope" style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 11px', borderRadius: 7, color: '#334155', background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: 12, fontWeight: 650 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V9l6 3V9l8 4v8M8 17h.01M12 17h.01M16 17h.01"/></svg>
                {siteName ? `${factoryName} / ${siteName}` : factoryName}
              </div>
            )}
            <div role="status" aria-live="polite" aria-label={`Telemetry connection: ${connection.label}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 9px', borderRadius: C.radius.pill, background: connection.background, border: `1px solid ${connection.border}`, transition: `background ${C.dur.base} ${C.ease.out}, border-color ${C.dur.base} ${C.ease.out}` }}>
              <span style={{ width: 9, height: 9, position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                {connectionState === 'live' && <i className="connection-status-ring" aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: connection.dot, animation: 'live-ring-ping 1.8s ease-out infinite' }} />}
                <i className="connection-status-core" aria-hidden="true" style={{ position: 'relative', width: 7, height: 7, borderRadius: '50%', background: connection.dot, animation: connectionState === 'live' ? 'live-core-pulse 1.8s ease-in-out infinite' : connectionState === 'checking' ? 'connection-checking 1s ease-in-out infinite' : undefined, transition: `background ${C.dur.base} ${C.ease.out}` }} />
              </span>
              <span style={{ fontSize: 10.5, color: connection.text, fontWeight: 750, letterSpacing: '0.04em' }}>{connection.label}</span>
            </div>
            {featureVisible && !usesFactoryScopeHeader && !siteScoped && (
              <TopBarSiteSelector selectedKey={selectedKey} selectedName={selectedName} onSelect={handleSiteSelect} />
            )}
            <TopBarUserProfile
              userName={user?.full_name ?? user?.email ?? ''}
              userEmail={user?.email ?? ''}
              hasAdminAccess={hasAdminAccess}
              roleLabel={user?.roles?.[0]}
              onLogout={logout}
            />
          </div>
        </header>
        <main className="sonergy-page" style={{ flex: 1, overflow: 'auto', padding: 24, background: C.pageBgPremium }}>
          {featureVisible && user ? children : !user ? (
            <div aria-label="Loading authorized monitoring scope" style={{ display: 'grid', gap: 16 }}>
              <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 16 }}>
                {[0, 1, 2, 3].map(item => <div className="skeleton" key={item} style={{ height: 160, borderRadius: 14 }} />)}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 320 }}>
              <div className="surface-premium" style={{ textAlign: 'center', maxWidth: 400, borderRadius: C.radius.xl, padding: '34px 32px' }}>
                <div style={{ width: 56, height: 56, borderRadius: 16, margin: '0 auto 20px', background: 'linear-gradient(135deg,#1D4ED8,#0EA5E9)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 20px rgba(14,165,233,0.25)' }}>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><polyline points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                </div>
                <h2 style={{ fontSize: 17, fontWeight: 700, color: C.textDark, marginBottom: 8 }}>Select a Site or Factory</h2>
                <p style={{ margin: 0, fontSize: 13, color: C.textMuted, lineHeight: 1.65 }}>Choose a production site from the left panel to start monitoring.</p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div></MonitoringScopeProvider>
  )
}
