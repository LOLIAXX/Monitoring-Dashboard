'use client'

import { createContext, useContext, type ReactNode } from 'react'

export const DEFAULT_FACTORY_NAME = 'Kalleh Amol Dairy Factory'

export interface MonitoringScope {
  factoryName: string
  siteId: number | null
  siteName: string | null
  siteScoped: boolean
  canExport: boolean
}

const DEFAULT_SCOPE: MonitoringScope = {
  factoryName: DEFAULT_FACTORY_NAME,
  siteId: null,
  siteName: null,
  siteScoped: false,
  canExport: false,
}

const MonitoringScopeContext = createContext<MonitoringScope>(DEFAULT_SCOPE)

export function MonitoringScopeProvider({ scope, children }: { scope: MonitoringScope; children: ReactNode }) {
  return <MonitoringScopeContext.Provider value={scope}>{children}</MonitoringScopeContext.Provider>
}

export function useMonitoringFactoryName(): string {
  return useContext(MonitoringScopeContext).factoryName
}

export function useMonitoringScope(): MonitoringScope {
  return useContext(MonitoringScopeContext)
}
