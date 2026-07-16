import type { MonitoringSite, MonitoringTarget } from '@/lib/monitoringApi'

export function isJkSite(site: Pick<MonitoringSite, 'name'>): boolean {
  return site.name.toLowerCase().includes('jk')
}

export function isSubstationSite(site: Pick<MonitoringSite, 'name'>): boolean {
  return site.name.toLowerCase().includes('post')
}

export function isSubMainSite(site: Pick<MonitoringSite, 'name'>): boolean {
  const name = site.name.toLowerCase()
  return name.includes('sub_main')
    || name.includes('sub main')
    || name.includes('substation_main')
    || name.includes('substation main')
}

function normalizeTargetCode(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

export function selectPrimaryMonitoringTarget(
  site: MonitoringSite,
  targets: MonitoringTarget[],
): MonitoringTarget | undefined {
  if (isSubMainSite(site)) {
    const plantTotal = targets.find(target => normalizeTargetCode(target.serial_number) === 'total_kw_63')
    if (plantTotal) return plantTotal
  }
  return targets[0]
}

export function classifyMonitoringSites(sites: MonitoringSite[]) {
  const visibleSites: MonitoringSite[] = []
  const substations: MonitoringSite[] = []
  const mainSubstation: MonitoringSite[] = []

  for (const site of sites) {
    const isJK = isJkSite(site)
    const isSubstation = isSubstationSite(site)
    const isSubMain = isSubMainSite(site)

    if (!isSubstation && !isJK && !isSubMain) visibleSites.push(site)
    if (isSubstation && !isJK) substations.push(site)
    if (isJK || isSubMain) mainSubstation.push(site)
  }

  return { sites: visibleSites, substations, mainSubstation }
}
