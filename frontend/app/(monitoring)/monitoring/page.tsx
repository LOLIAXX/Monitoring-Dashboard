'use client'

/**
 * Monitoring → Factory Overview (clean card-by-card shell).
 *
 * This page intentionally contains NO data fetching, NO API calls, and NO
 * fake/mock values. It is the empty scaffold onto which dashboard cards are
 * added one at a time (choose card type → query → parameters → view style →
 * implement → test → commit). Each slot below renders the shared
 * "Not configured" placeholder until it is wired up in a future step.
 *
 * Kept from the prior frontend work: sidebar/layout/auth (via the surrounding
 * (monitoring)/layout.tsx + useAuthGuard), the live Clock, and the shared
 * monitoringColors design tokens.
 */
import { L, C } from '@/components/monitoring/monitoringColors'
import Clock from '@/components/monitoring/Clock'
import DashboardControlBar from '@/components/monitoring/dashboard-builder/DashboardControlBar'
import DashboardKpiCard from '@/components/monitoring/dashboard-builder/DashboardKpiCard'
import DashboardChartCard from '@/components/monitoring/dashboard-builder/DashboardChartCard'
import DashboardTableCard from '@/components/monitoring/dashboard-builder/DashboardTableCard'
import DashboardGaugeCard from '@/components/monitoring/dashboard-builder/DashboardGaugeCard'

export default function MonitoringOverviewPage() {
  return (
    <>
      <style>{`
        .ov-shell { display: flex; flex-direction: column; gap: 20px; padding: 2px; }
        .ov-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
        }
        .ov-main-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        @media (max-width: 1024px) {
          .ov-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 720px) {
          .ov-kpi-grid, .ov-main-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="ov-shell">

        {/* ── Header / control strip ── */}
        <DashboardControlBar
          title="Factory Overview"
          subtitle="Card-by-card build mode — add and configure one card at a time."
          rightSlot={
            <>
              <span
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '5px 10px', borderRadius: L.r.full,
                  background: C.amberBg, border: `1px solid ${C.amber}`,
                  fontFamily: L.monoFont, fontSize: 10, fontWeight: 800,
                  textTransform: 'uppercase', letterSpacing: '0.08em', color: C.amberText,
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: C.amber }} />
                Build mode · no cards configured
              </span>
              <span
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 7,
                  padding: '5px 11px', borderRadius: L.r.full,
                  background: L.surfaceLow, border: `1px solid ${L.border}`,
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={L.primary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                </svg>
                <span style={{ fontFamily: L.monoFont, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: L.onSurfaceVar }}>
                  {'Viewed: '}
                  <span style={{ color: L.onSurface, fontWeight: 700 }}><Clock /></span>
                </span>
              </span>
            </>
          }
        />

        {/* ── Top row: 4 KPI slots ── */}
        <div className="ov-kpi-grid">
          <DashboardKpiCard slotLabel="KPI Slot 1" />
          <DashboardKpiCard slotLabel="KPI Slot 2" />
          <DashboardKpiCard slotLabel="KPI Slot 3" />
          <DashboardKpiCard slotLabel="KPI Slot 4" />
        </div>

        {/* ── Main row: 2 chart slots ── */}
        <div className="ov-main-grid">
          <DashboardChartCard slotLabel="Chart Slot 1" />
          <DashboardChartCard slotLabel="Chart Slot 2" />
        </div>

        {/* ── Main row: table slot + gauge slot ── */}
        <div className="ov-main-grid">
          <DashboardTableCard slotLabel="Table Slot 1" />
          <DashboardGaugeCard slotLabel="Gauge Slot 1" />
        </div>

      </div>
    </>
  )
}
