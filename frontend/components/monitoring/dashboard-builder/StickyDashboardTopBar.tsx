'use client'

import { useEffect, useState } from 'react'
import Clock from '@/components/monitoring/Clock'



interface Props {
  lastRefreshed: Date
  onReload: () => void
  factoryName?: string
}

export default function StickyDashboardTopBar({ lastRefreshed, onReload, factoryName = "All Sites" }: Props) {
  const [dateLabel, setDateLabel] = useState('Today')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    setDateLabel(formatTodayLabel(new Date()))
  }, [])

  return (
    <header style={{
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
          Factory Overview
        </h1>
        <div style={{ width: 1, height: 16, background: '#e5e7eb' }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>
          {factoryName}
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

        <span style={{ fontSize: 12, color: '#6b7280', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
          Updated {mounted ? formatTime(lastRefreshed) : '--:--'}
        </span>
        <button
          type="button"
          onClick={(e) => { e.preventDefault(); onReload(); }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 32,
            height: 32,
            background: 'transparent',
            color: '#4b5563',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
            transition: 'background 0.15s ease'
          }}
          onMouseOver={(e) => (e.currentTarget.style.background = '#f3f4f6')}
          onMouseOut={(e) => (e.currentTarget.style.background = 'transparent')}
          aria-label="Refresh Data"
          title="Refresh Data"
        >
          <ReloadIcon />
        </button>
      </div>
    </header>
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
