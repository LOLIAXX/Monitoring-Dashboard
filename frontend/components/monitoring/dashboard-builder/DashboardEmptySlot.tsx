'use client'

/**
 * DashboardEmptySlot — reusable "Not configured" placeholder.
 *
 * UI-only. No data, no API calls, no fake values. This is the shared empty
 * state rendered by every dashboard-builder card until a query + visualization
 * is chosen for that slot during the card-by-card build process.
 */
import { L } from '@/components/monitoring/monitoringColors'

export type SlotKind = 'kpi' | 'chart' | 'table' | 'gauge'

const KIND_LABEL: Record<SlotKind, string> = {
  kpi:   'KPI Card',
  chart: 'Chart Card',
  table: 'Table Card',
  gauge: 'Gauge Card',
}

function KindIcon({ kind }: { kind: SlotKind }) {
  const common = {
    width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none',
    stroke: L.outline, strokeWidth: 1.6, strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const, 'aria-hidden': true,
  }
  switch (kind) {
    case 'kpi':
      return (<svg {...common}><path d="M3 3v18h18"/><rect x="7" y="11" width="3" height="6"/><rect x="13" y="7" width="3" height="10"/></svg>)
    case 'chart':
      return (<svg {...common}><path d="M3 3v18h18"/><polyline points="6 14 10 9 14 12 19 5"/></svg>)
    case 'table':
      return (<svg {...common}><rect x="3" y="4" width="18" height="16" rx="1.5"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="14" x2="21" y2="14"/><line x1="9" y1="4" x2="9" y2="20"/></svg>)
    case 'gauge':
      return (<svg {...common}><path d="M4 18a8 8 0 0 1 16 0"/><line x1="12" y1="18" x2="16" y2="11"/></svg>)
  }
}

export default function DashboardEmptySlot({
  kind,
  slotLabel,
  minHeight = 140,
}: {
  kind: SlotKind
  /** e.g. "KPI Slot 1", "Chart Slot 1" */
  slotLabel: string
  minHeight?: number
}) {
  return (
    <div
      style={{
        minHeight,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        textAlign: 'center',
        padding: '20px 18px',
        borderRadius: L.r.lg,
        border: `1.5px dashed ${L.border}`,
        background: L.surfaceLow,
        color: L.onSurfaceVar,
      }}
    >
      <div
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 44, height: 44, borderRadius: L.r.full,
          background: L.surfaceContainer, color: L.outline,
        }}
      >
        <KindIcon kind={kind} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span style={{ fontFamily: L.headFont, fontSize: 14, fontWeight: 700, color: L.onSurface }}>
          Not configured
        </span>
        <span style={{ fontFamily: L.monoFont, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: L.outline }}>
          {slotLabel} · {KIND_LABEL[kind]}
        </span>
      </div>

      <p style={{ margin: 0, maxWidth: 280, fontFamily: "'Inter',sans-serif", fontSize: 12, lineHeight: 1.5, color: L.onSurfaceVar }}>
        Choose query and visualization to activate this card.
      </p>
    </div>
  )
}
