'use client'

import MonitoringGaugeCard from './MonitoringGaugeCard'
import type { MockKpiMetric } from '@/lib/monitoringMockDashboardData'

export default function FactoryTotalPowerCard({ metric }: { metric: MockKpiMetric }) {
  return <MonitoringGaugeCard metric={metric} max={30} />
}
