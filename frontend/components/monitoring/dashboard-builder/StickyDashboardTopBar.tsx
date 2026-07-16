'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Clock from '@/components/monitoring/Clock'
import { C } from '@/components/monitoring/monitoringColors'
import { useMonitoringFactoryName } from '@/components/monitoring/MonitoringScopeContext'



interface Props {
  lastRefreshed: Date
  onReload: () => void
  factoryName?: string
  refreshing?: boolean
  title?: string
  actions?: ReactNode
  showRefresh?: boolean
}

export default function StickyDashboardTopBar({ lastRefreshed, onReload, factoryName, refreshing = false, title = 'Factory Overview', actions, showRefresh = true }: Props) {
  const scopeFactoryName = useMonitoringFactoryName()
  const displayFactoryName = factoryName ?? scopeFactoryName
  const [dateLabel, setDateLabel] = useState('Today')
  const [mounted, setMounted] = useState(false)
  const [showRefreshing, setShowRefreshing] = useState(refreshing)
  const refreshStartedAt = useRef(0)
  const refreshMotionRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    setMounted(true)
    setDateLabel(formatTodayLabel(new Date()))
  }, [])

  useEffect(() => {
    if (refreshing) {
      refreshStartedAt.current = performance.now()
      setShowRefreshing(true)
      return
    }

    const elapsed = performance.now() - refreshStartedAt.current
    const remaining = Math.max(0, 650 - elapsed)
    const timer = window.setTimeout(() => setShowRefreshing(false), remaining)
    return () => window.clearTimeout(timer)
  }, [refreshing])

  useEffect(() => {
    if (!showRefreshing || !refreshMotionRef.current) return
    const animation = refreshMotionRef.current.animate(
      [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
      { duration: 650, iterations: Infinity, easing: 'linear' },
    )
    return () => animation.cancel()
  }, [showRefreshing])

  return (
    <><style>{`
      .dashboard-refresh-motion {
        display: inline-grid;
        place-items: center;
        transform-origin: center;
        will-change: transform;
      }
      .dashboard-refresh-button:hover:not(:disabled) {
        background: ${C.surfaceSoft} !important;
        color: ${C.textDark} !important;
      }
      .dashboard-refresh-button:active:not(:disabled) { transform: scale(.94); }
      .dashboard-refresh-button:focus { outline: none; }
      .dashboard-refresh-button:focus-visible {
        outline: 2px solid ${C.blue};
        outline-offset: 2px;
      }
    `}</style><header style={{
      position: 'relative', // Removed sticky so it moves with scroll
      height: 56,
      background: 'rgba(255, 255, 255, 0.9)',
      borderBottom: '1px solid #e5e7eb',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 24px',
      margin: '0 -24px 24px -24px',
      flexShrink: 0,
    }}>
      {/* LEFT: Clean Title, Factory Name & Clock */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <h1 style={{ fontSize: 16, fontWeight: 600, color: '#111827', margin: 0, letterSpacing: '-0.01em' }}>
          {title}
        </h1>
        <div style={{ width: 1, height: 16, background: '#e5e7eb' }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>
          {displayFactoryName}
        </span>
        <div style={{ width: 1, height: 16, background: '#e5e7eb' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6b7280', fontWeight: 500 }}>
          <span>{mounted ? dateLabel : '—'}</span>
          <span>•</span>
          <span><Clock /></span>
        </div>
      </div>

      {/* RIGHT: Actions and Dropdown */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        {actions}
        {showRefresh && <>
        <span aria-live="polite" style={{ fontSize: 12, color: '#6b7280', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
          {showRefreshing ? 'Refreshing data…' : `Updated ${mounted ? formatTime(lastRefreshed) : '--:--'}`}
        </span>
        <button
          className="dashboard-refresh-button"
          type="button"
          onClick={onReload}
          disabled={showRefreshing}
          aria-busy={showRefreshing}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 34,
            height: 34,
            padding: 0,
            background: C.cardBg,
            color: C.textMuted,
            border: `1px solid ${C.cardBorder}`,
            borderRadius: '50%',
            cursor: showRefreshing ? 'wait' : 'pointer',
            opacity: 1,
            transition: `background ${C.dur.fast} ${C.ease.out}, color ${C.dur.fast} ${C.ease.out}, transform ${C.dur.fast} ${C.ease.out}`,
          }}
          aria-label={showRefreshing ? 'Refreshing data' : 'Refresh data'}
          title={showRefreshing ? 'Refreshing data…' : 'Refresh data'}
        >
          {showRefreshing ? (
            <span ref={refreshMotionRef} className="dashboard-refresh-motion" aria-hidden="true">
              <img
                className="dashboard-refresh-gif"
                src="/icons8-refresh-50.gif"
                width="22"
                height="22"
                alt=""
                aria-hidden="true"
                style={{ display: 'block', width: 22, height: 22 }}
              />
            </span>
          ) : <ReloadIcon />}
        </button>
        </>}
      </div>
    </header></>
  )
}



function ReloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.92-10.26l1.08 1.19" />
    </svg>
  )
}

function formatTodayLabel(d: Date): string {
  const formatted = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(d)
  return formatted
}

function formatTime(d: Date): string {
  return new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d)
}
