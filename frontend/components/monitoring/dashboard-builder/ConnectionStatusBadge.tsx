'use client'

type ConnectionState = 'mock' | 'connected' | 'disconnected'

interface Props {
  state?: ConnectionState
  label?: string
  secondary?: string
}

const DEFAULTS: Record<ConnectionState, { label: string; secondary: string }> = {
  mock: { label: 'Mock Mode', secondary: 'Live DB disconnected' },
  connected: { label: 'Connected', secondary: 'Live telemetry active' },
  disconnected: { label: 'Disconnected', secondary: 'No live telemetry' },
}

export default function ConnectionStatusBadge({ state = 'mock', label, secondary }: Props) {
  const fallback = DEFAULTS[state]
  return (
    <div className={`exec-status-badge exec-status-badge--${state}`} role="status" aria-live="polite">
      <span className="exec-status-dot" aria-hidden="true" />
      <span className="exec-status-text">
        <span className="exec-status-label">{label ?? fallback.label}</span>
        <span className="exec-status-secondary">{secondary ?? fallback.secondary}</span>
      </span>
    </div>
  )
}
