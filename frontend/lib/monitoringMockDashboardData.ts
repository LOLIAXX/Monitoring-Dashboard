export type DashboardTimeRange = 'Today' | 'Last 24h' | 'Last 7d' | 'Last 30d'
export type DashboardResolution = 'Auto' | '1m' | '15m' | '1h' | '1d'
export type DashboardAggregation = 'AVG' | 'MIN' | 'MAX'

export interface MockKpiMetric {
  title: string
  value: number
  unit: string
  changeLabel: string
  tone: 'blue' | 'emerald' | 'amber' | 'rose' | 'violet'
  target?: number
  note?: string
}

export interface MockTimePoint {
  timestamp: string
  label: string
  value: number
}

export interface MockSharePoint {
  site: string
  valueMwh: number
  sharePct: number
  color: string
}

export interface MockComparisonPoint {
  timestamp: string
  label: string
  [site: string]: string | number
}

export interface MockSiteSeries {
  site: string
  color: string
  values: number[]
}

export interface MockHealthPoint {
  site: string
  lastReadingMinutes: number
  status: 'Healthy' | 'Lagging' | 'Watch'
  activeTags: number
  expectedTags: number
}

export interface MockFactoryOverviewData {
  asOf: string
  timeRange: DashboardTimeRange
  siteScope: string
  kpis: {
    factoryActivePower: MockKpiMetric
    totalEnergy: MockKpiMetric
    dailyEnergy: MockKpiMetric
    peakDemand: MockKpiMetric
  }
  mockPowerTrend: MockTimePoint[]
  mockEnergyTrend: MockTimePoint[]
  mockLoadFactorTrend: MockTimePoint[]
  mockEnergyShares: MockSharePoint[]
  mockTopConsumers: MockSharePoint[]
  mockSiteComparison: {
    labels: string[]
    series: MockSiteSeries[]
    points: MockComparisonPoint[]
  }
  mockTelemetryHealth: MockHealthPoint[]
}

export const mockPowerTrend: MockTimePoint[] = [
  { timestamp: '2026-06-23T00:00:00+03:30', label: 'Jun 23', value: 15.4 },
  { timestamp: '2026-06-23T12:00:00+03:30', label: 'Jun 23 12h', value: 17.6 },
  { timestamp: '2026-06-24T00:00:00+03:30', label: 'Jun 24', value: 16.8 },
  { timestamp: '2026-06-24T12:00:00+03:30', label: 'Jun 24 12h', value: 19.1 },
  { timestamp: '2026-06-25T00:00:00+03:30', label: 'Jun 25', value: 18.3 },
  { timestamp: '2026-06-25T12:00:00+03:30', label: 'Jun 25 12h', value: 19.4 },
  { timestamp: '2026-06-26T00:00:00+03:30', label: 'Jun 26', value: 17.9 },
  { timestamp: '2026-06-26T12:00:00+03:30', label: 'Jun 26 12h', value: 20.1 },
  { timestamp: '2026-06-27T00:00:00+03:30', label: 'Jun 27', value: 18.7 },
  { timestamp: '2026-06-27T12:00:00+03:30', label: 'Jun 27 12h', value: 19.9 },
  { timestamp: '2026-06-28T00:00:00+03:30', label: 'Jun 28', value: 17.2 },
  { timestamp: '2026-06-28T12:00:00+03:30', label: 'Jun 28 12h', value: 18.6 },
  { timestamp: '2026-06-29T00:00:00+03:30', label: 'Jun 29', value: 18.9 },
  { timestamp: '2026-06-29T12:00:00+03:30', label: 'Jun 29 12h', value: 19.2 },
]

export const mockEnergyTrend: MockTimePoint[] = [
  { timestamp: '2026-06-23T00:00:00+03:30', label: 'Jun 23', value: 244 },
  { timestamp: '2026-06-24T00:00:00+03:30', label: 'Jun 24', value: 271 },
  { timestamp: '2026-06-25T00:00:00+03:30', label: 'Jun 25', value: 289 },
  { timestamp: '2026-06-26T00:00:00+03:30', label: 'Jun 26', value: 303 },
  { timestamp: '2026-06-27T00:00:00+03:30', label: 'Jun 27', value: 276 },
  { timestamp: '2026-06-28T00:00:00+03:30', label: 'Jun 28', value: 251 },
  { timestamp: '2026-06-29T00:00:00+03:30', label: 'Jun 29', value: 257 },
]

export const mockLoadFactorTrend: MockTimePoint[] = [
  { timestamp: '2026-06-23T00:00:00+03:30', label: 'Jun 23', value: 0.86 },
  { timestamp: '2026-06-24T00:00:00+03:30', label: 'Jun 24', value: 0.91 },
  { timestamp: '2026-06-25T00:00:00+03:30', label: 'Jun 25', value: 0.94 },
  { timestamp: '2026-06-26T00:00:00+03:30', label: 'Jun 26', value: 0.96 },
  { timestamp: '2026-06-27T00:00:00+03:30', label: 'Jun 27', value: 0.92 },
  { timestamp: '2026-06-28T00:00:00+03:30', label: 'Jun 28', value: 0.88 },
  { timestamp: '2026-06-29T00:00:00+03:30', label: 'Jun 29', value: 0.90 },
]

export const mockEnergyShares: MockSharePoint[] = [
  { site: 'Melting Line', valueMwh: 486, sharePct: 25.7, color: '#7c3aed' },
  { site: 'Rolling Mill', valueMwh: 392, sharePct: 20.7, color: '#2563eb' },
  { site: 'Casting Hall', valueMwh: 318, sharePct: 16.8, color: '#06b6d4' },
  { site: 'Compressor Room', valueMwh: 211, sharePct: 11.2, color: '#10b981' },
  { site: 'Utility Substation', valueMwh: 166, sharePct: 8.8, color: '#f59e0b' },
  { site: 'Finishing', valueMwh: 143, sharePct: 7.6, color: '#ef4444' },
  { site: 'Packaging', valueMwh: 94, sharePct: 5.0, color: '#64748b' },
  { site: 'Warehouse', valueMwh: 80, sharePct: 4.2, color: '#94a3b8' },
]

export const mockTopConsumers = mockEnergyShares.slice(0, 6)

const comparisonLabels = ['Jun 23', 'Jun 24', 'Jun 25', 'Jun 26', 'Jun 27', 'Jun 28', 'Jun 29']
const comparisonSeries: MockSiteSeries[] = [
  { site: 'Melting Line', color: '#7c3aed', values: [4.4, 4.8, 5.1, 5.5, 5.2, 4.9, 5.0] },
  { site: 'Rolling Mill', color: '#2563eb', values: [3.6, 3.9, 4.3, 4.6, 4.1, 3.8, 4.0] },
  { site: 'Casting Hall', color: '#06b6d4', values: [3.1, 3.3, 3.4, 3.7, 3.5, 3.2, 3.3] },
  { site: 'Compressor Room', color: '#10b981', values: [2.1, 2.2, 2.5, 2.6, 2.4, 2.1, 2.3] },
  { site: 'Utility Substation', color: '#f59e0b', values: [1.8, 1.9, 2.0, 2.1, 2.0, 1.8, 1.9] },
]

export const mockSiteComparison = {
  labels: comparisonLabels,
  series: comparisonSeries,
  points: comparisonLabels.map((label, index) => {
    const row: MockComparisonPoint = {
      timestamp: `2026-06-${String(23 + index).padStart(2, '0')}T12:00:00+03:30`,
      label,
    }
    comparisonSeries.forEach((item) => {
      row[item.site] = item.values[index]
    })
    return row
  }),
}

export const mockTelemetryHealth: MockHealthPoint[] = [
  { site: 'Melting Line', lastReadingMinutes: 2, status: 'Healthy', activeTags: 186, expectedTags: 190 },
  { site: 'Rolling Mill', lastReadingMinutes: 4, status: 'Healthy', activeTags: 171, expectedTags: 176 },
  { site: 'Casting Hall', lastReadingMinutes: 7, status: 'Healthy', activeTags: 152, expectedTags: 158 },
  { site: 'Compressor Room', lastReadingMinutes: 16, status: 'Watch', activeTags: 88, expectedTags: 93 },
  { site: 'Utility Substation', lastReadingMinutes: 24, status: 'Lagging', activeTags: 67, expectedTags: 74 },
]

// ── CEO Factory Overview Executive Data ──────────────────────────────────────

export interface ExecutiveProductionPeriod {
  pvMwh: number
  generatorMwh: number
  totalMwh: number
}

export interface ProductionSeriesPoint {
  label: string
  pvMwh: number
  generatorMwh: number
  totalMwh: number
}

export interface MockFactoryOverviewExecutiveData {
  lastUpdated: string
  activePowerMw: number
  dailyEnergyMwh: number
  monthlyEnergyGwh: number
  production: {
    today: ExecutiveProductionPeriod
    thisWeek: ExecutiveProductionPeriod
    thisMonth: ExecutiveProductionPeriod
  }
  productionSeries: {
    today: ProductionSeriesPoint[]
    thisWeek: ProductionSeriesPoint[]
    thisMonth: ProductionSeriesPoint[]
  }
}

export const mockFactoryOverviewExecutiveData: MockFactoryOverviewExecutiveData = {
  lastUpdated: '2026-07-01T08:45:00+03:30',
  activePowerMw: 18.9,
  dailyEnergyMwh: 257,
  monthlyEnergyGwh: 5.8,
  production: {
    today: {
      pvMwh: 42,
      generatorMwh: 18,
      totalMwh: 60,
    },
    thisWeek: {
      pvMwh: 286,
      generatorMwh: 112,
      totalMwh: 398,
    },
    thisMonth: {
      pvMwh: 1180,
      generatorMwh: 430,
      totalMwh: 1610,
    },
  },
  // Stable, hand-authored points — no random generation, no intervals.
  // Each period's pv/generator/total sums match the `production` totals above.
  productionSeries: {
    today: [
      { label: '00:00', pvMwh: 0, generatorMwh: 1.2, totalMwh: 1.2 },
      { label: '04:00', pvMwh: 0, generatorMwh: 2.0, totalMwh: 2.0 },
      { label: '08:00', pvMwh: 5.5, generatorMwh: 2.5, totalMwh: 8.0 },
      { label: '12:00', pvMwh: 18.0, generatorMwh: 3.0, totalMwh: 21.0 },
      { label: '16:00', pvMwh: 13.5, generatorMwh: 4.0, totalMwh: 17.5 },
      { label: '20:00', pvMwh: 2.5, generatorMwh: 6.0, totalMwh: 8.5 },
    ],
    thisWeek: [
      { label: 'Mon', pvMwh: 38, generatorMwh: 16, totalMwh: 54 },
      { label: 'Tue', pvMwh: 44, generatorMwh: 15, totalMwh: 59 },
      { label: 'Wed', pvMwh: 41, generatorMwh: 17, totalMwh: 58 },
      { label: 'Thu', pvMwh: 47, generatorMwh: 14, totalMwh: 61 },
      { label: 'Fri', pvMwh: 36, generatorMwh: 18, totalMwh: 54 },
      { label: 'Sat', pvMwh: 40, generatorMwh: 16, totalMwh: 56 },
      { label: 'Sun', pvMwh: 40, generatorMwh: 16, totalMwh: 56 },
    ],
    thisMonth: [
      { label: 'Week 1', pvMwh: 280, generatorMwh: 110, totalMwh: 390 },
      { label: 'Week 2', pvMwh: 310, generatorMwh: 100, totalMwh: 410 },
      { label: 'Week 3', pvMwh: 295, generatorMwh: 115, totalMwh: 410 },
      { label: 'Week 4', pvMwh: 295, generatorMwh: 105, totalMwh: 400 },
    ],
  },
}

// ─── Legacy full dashboard data (kept for reuse in future technical dashboard) ─

export const mockFactoryOverviewData: MockFactoryOverviewData = {
  asOf: '2026-06-29T14:20:00+03:30',
  timeRange: 'Last 7d',
  siteScope: 'All Sites',
  kpis: {
    factoryActivePower: {
      title: 'Factory Active Power',
      value: 18.9,
      unit: 'MW',
      changeLabel: 'Current demand',
      tone: 'emerald',
      target: 30,
      note: 'Source later: site 120 / circuit 340 / Total_KW_63',
    },
    totalEnergy: {
      title: 'Total Energy',
      value: 1.89,
      unit: 'GWh',
      changeLabel: 'Last 7 days',
      tone: 'blue',
      target: 2.1,
    },
    dailyEnergy: {
      title: 'Daily Energy',
      value: 257,
      unit: 'MWh',
      changeLabel: 'Today to latest',
      tone: 'violet',
      target: 300,
    },
    peakDemand: {
      title: 'Peak Demand',
      value: 20.1,
      unit: 'MW',
      changeLabel: '7 day peak',
      tone: 'amber',
      target: 22,
    },
  },
  mockPowerTrend,
  mockEnergyTrend,
  mockLoadFactorTrend,
  mockEnergyShares,
  mockTopConsumers,
  mockSiteComparison,
  mockTelemetryHealth,
}
