/**
 * Minimal API helper for the Factory Overview Summary endpoint.
 * Scoped to exactly what Card 1 (Factory Total Active Power) needs.
 * Extend here as more overview cards are added, one at a time.
 */
import { apiFetch } from '@/lib/api'

export interface FactoryOverviewSummary {
  data_available: boolean
  factory_active_power_kw: number
  factory_power_source: string | null
  as_of: string | null          // ISO-8601 datetime
}

export async function fetchOverviewSummary(
  token: string,
): Promise<FactoryOverviewSummary> {
  return apiFetch<FactoryOverviewSummary>(
    '/monitoring/dashboard/overview/summary',
    {},
    token,
  )
}
