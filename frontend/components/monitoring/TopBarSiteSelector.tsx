'use client'

import { useEffect, useRef, useState } from 'react'
import { getToken } from '@/lib/auth'
import { fetchMonitoringSites } from '@/lib/monitoringApi'
import { C } from './monitoringColors'

interface SiteRow {
  id: number
  name: string
  location?: string | null
  is_active: boolean
}

interface Props {
  selectedKey: string | null
  selectedName: string
  onSelect: (key: string, name: string) => void
}

export default function TopBarSiteSelector({ selectedKey, selectedName, onSelect }: Props) {
  const [open, setOpen] = useState(false)
  const [sites, setSites] = useState<SiteRow[]>([])
  const [loading, setLoading] = useState(true)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const token = getToken()
    fetchMonitoringSites(token)
      .then(data => { setSites(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  function handleSelect(key: string, name: string) {
    onSelect(key, name)
    setOpen(false)
  }

  const label = selectedKey === null ? 'Select Site' : selectedKey === 'all' ? 'All Sites' : selectedName

  return (
    <div style={{ position: 'relative' }} ref={menuRef}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: open ? '#F1F5F9' : '#FFFFFF',
          color: '#0F172A',
          border: `1px solid #E2E8F0`,
          borderRadius: 6,
          padding: '6px 14px',
          fontSize: 12.5,
          fontWeight: 600,
          cursor: 'pointer',
          transition: 'all 0.2s ease',
          boxShadow: '0 2px 5px rgba(0,0,0,0.1)',
        }}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ opacity: 0.8 }}>
          <rect x="1" y="1" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.5"/>
          <rect x="9" y="1" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.5"/>
          <rect x="1" y="9" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.5"/>
          <rect x="9" y="9" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.5"/>
        </svg>
        {label}
        <svg
          width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', opacity: 0.6 }}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div style={{
          position: 'absolute',
          top: 'calc(100% + 6px)',
          right: 0,
          width: 240,
          background: '#FFFFFF',
          border: `1px solid #E2E8F0`,
          borderRadius: 8,
          padding: 6,
          boxShadow: '0 12px 32px rgba(0,0,0,0.3), 0 4px 12px rgba(0,0,0,0.1)',
          zIndex: 50,
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}>
          <button
            onClick={() => handleSelect('all', 'All Sites')}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              width: '100%', padding: '10px 12px',
              borderRadius: C.radius.sm,
              background: selectedKey === 'all' ? '#F1F5F9' : 'transparent',
              color: selectedKey === 'all' ? '#0F172A' : '#64748B',
              border: 'none', cursor: 'pointer', textAlign: 'left',
              fontSize: 12.5, fontWeight: 500,
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => { if (selectedKey !== 'all') e.currentTarget.style.background = '#F8FAFC' }}
            onMouseLeave={e => { if (selectedKey !== 'all') e.currentTarget.style.background = 'transparent' }}
          >
            All Sites
          </button>

          <div style={{ height: 1, background: '#E2E8F0', margin: '4px 8px' }} />

          {loading ? (
            <div style={{ padding: '12px', color: C.sidebarTextMuted, fontSize: 12, textAlign: 'center' }}>Loading...</div>
          ) : sites.length === 0 ? (
            <div style={{ padding: '12px', color: C.sidebarTextMuted, fontSize: 12, textAlign: 'center' }}>No sites found</div>
          ) : (
            <div style={{ maxHeight: 280, overflowY: 'auto' }} className="dark-scroll">
              {sites.map(site => {
                const key = String(site.id)
                const active = selectedKey === key
                return (
                  <button
                    key={site.id}
                    onClick={() => handleSelect(key, site.name)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      width: '100%', padding: '10px 12px',
                      borderRadius: C.radius.sm,
                      background: active ? '#F1F5F9' : 'transparent',
                      color: active ? '#0F172A' : site.is_active ? '#334155' : '#94A3B8',
                      border: 'none', cursor: 'pointer', textAlign: 'left',
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={e => { if (!active) e.currentTarget.style.background = '#F8FAFC' }}
                    onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                      <span style={{ fontSize: 12.5, fontWeight: active ? 600 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {site.name}
                      </span>
                      {site.location && (
                        <span style={{ fontSize: 10, color: C.sidebarTextMuted, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {site.location}
                        </span>
                      )}
                    </div>
                    {site.is_active && (
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#F97316', flexShrink: 0, marginLeft: 8 }} />
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
