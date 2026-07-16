'use client'

import { useState, useRef, useEffect } from 'react'
import { C } from './monitoringColors'
import { IconAdmin, IconLogout } from './monitoringIcons'

interface Props {
  userName: string
  userEmail: string
  hasAdminAccess: boolean
  roleLabel?: string
  onLogout: () => void
}

export default function TopBarUserProfile({ userName, userEmail, hasAdminAccess, roleLabel, onLogout }: Props) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const displayName = userName || userEmail
  const initial = (displayName || '?')[0]?.toUpperCase() ?? '?'

  const menuItemStyle: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 10,
    width: '100%', padding: '10px 14px',
    border: 'none', background: 'transparent',
    color: '#64748B', cursor: 'pointer',
    fontSize: 13, fontWeight: 500, textAlign: 'left',
    transition: 'background 0.15s',
  }

  return (
    <div style={{ position: 'relative' }} ref={menuRef}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          display: 'flex', alignItems: 'center', gap: 10,
          background: open ? '#F1F5F9' : 'transparent',
          border: 'none', cursor: 'pointer',
          padding: '4px 8px', borderRadius: 9999,
          transition: 'background 0.2s',
        }}
        onMouseEnter={e => { if (!open) e.currentTarget.style.background = '#F8FAFC' }}
        onMouseLeave={e => { if (!open) e.currentTarget.style.background = 'transparent' }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: '#0F172A' }}>{displayName || '...'}</span>
          <span style={{ fontSize: 10, color: '#64748B', lineHeight: 1 }}>
            {hasAdminAccess ? 'Administrator' : roleLabel || 'Operator'}
          </span>
        </div>
        <div style={{
          width: 32, height: 32, borderRadius: '50%',
          background: 'linear-gradient(135deg,#1D4ED8,#0EA5E9)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontSize: 13, fontWeight: 700,
          boxShadow: '0 2px 8px rgba(14,165,233,0.3)'
        }}>
          {initial}
        </div>
      </button>

      {open && (
        <div style={{
          position: 'absolute',
          top: 'calc(100% + 8px)',
          right: 0,
          width: 220,
          background: '#FFFFFF',
          border: `1px solid #E2E8F0`,
          borderRadius: 8,
          padding: '6px 0',
          boxShadow: '0 12px 32px rgba(0,0,0,0.1), 0 4px 12px rgba(0,0,0,0.05)',
          zIndex: 50,
          display: 'flex',
          flexDirection: 'column',
        }}>
          <div style={{ padding: '10px 16px 12px', borderBottom: `1px solid #E2E8F0`, marginBottom: 4 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {displayName || '...'}
            </div>
            <div style={{ fontSize: 11, color: '#64748B', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {userEmail}
            </div>
          </div>

          {hasAdminAccess && (
            <a
              href="/dashboard"
              target="_blank"
              rel="noopener noreferrer"
              style={{ ...menuItemStyle, textDecoration: 'none' }}
              onMouseEnter={e => { e.currentTarget.style.background = '#F8FAFC' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >
              <IconAdmin size={16} color="#64748B" />
              <span>Admin Console</span>
            </a>
          )}

          <button
            onClick={() => { setOpen(false); onLogout(); }}
            style={menuItemStyle}
            onMouseEnter={e => { e.currentTarget.style.background = '#F8FAFC' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
          >
            <IconLogout size={16} color="#64748B" />
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  )
}
