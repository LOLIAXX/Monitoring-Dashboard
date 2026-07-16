'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { NAV_GROUPS } from './monitoringNav'
import {
  IconOverview, IconFactory, IconTrends, IconReports,
  IconComparison, IconKPI, IconAI
} from './monitoringIcons'
import { C } from './monitoringColors'

interface Props { overviewLabel?: string }

const ICON_MAP: Record<string, React.FC<{ size?: number; color?: string }>> = {
  '/monitoring':                 IconFactory,
  '/monitoring/factory':         IconFactory,
  '/monitoring/trends':          IconTrends,
  '/monitoring/reports':         IconReports,
  '/monitoring/reports/builder': IconReports,
  '/monitoring/reports/kpis':    IconKPI,
  '/monitoring/comparison':      IconComparison,
  '/monitoring/kpi':             IconKPI,
  '/monitoring/ai':              IconAI,
}

export default function MonitoringFeatureSidebar({ overviewLabel }: Props) {
  const [expanded, setExpanded] = useState(true)
  const pathname = usePathname()

  function isActive(href: string) {
    return href === '/monitoring' ? pathname === '/monitoring' : pathname.startsWith(href)
  }

  const navItem: React.CSSProperties = {
    position: 'relative',
    display: 'flex', alignItems: 'center', gap: 12,
    padding: '10px 12px', borderRadius: 8, marginBottom: 4,
    textDecoration: 'none', fontSize: 13,
    fontFamily: '"Inter", system-ui, sans-serif',
    transition: 'all 200ms cubic-bezier(0.4, 0, 0.2, 1)',
    whiteSpace: 'nowrap', overflow: 'hidden',
  }

  const iconItem: React.CSSProperties = {
    position: 'relative',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    width: 40, height: 40,
    marginTop: 0, marginLeft: 'auto', marginRight: 'auto', marginBottom: 4,
    borderRadius: 8, textDecoration: 'none',
    transition: 'all 200ms cubic-bezier(0.4, 0, 0.2, 1)',
  }

  return (
    <aside style={{
      width: expanded ? 240 : 72,
      height: '100vh',
      position: 'sticky',
      top: 0,
      flexShrink: 0,
      background: '#FFFFFF', // Pure White background
      display: 'flex',
      flexDirection: 'column',
      transition: 'width 300ms cubic-bezier(0.4, 0, 0.2, 1)',
      overflow: 'hidden',
      borderRight: '1px solid #E2E8F0', // Very subtle light gray/blue border
      boxShadow: '4px 0 24px rgba(0,0,0,0.02)', // Soft ambient shadow
    }}>

      {/* ── 1. Brand / header — fixed, never scrolls ── */}
      <div style={{
        height: 64,
        flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 16px',
        borderBottom: '1px solid #E2E8F0',
        overflow: 'hidden', whiteSpace: 'nowrap',
      }}>
        {expanded && (
          <div>
            <div style={{ color: '#0F172A', fontSize: 9.5, fontWeight: 700, letterSpacing: '0.12em', fontFamily: '"Inter", system-ui, sans-serif' }}>MONITORING PORTAL</div>
            <div style={{ color: '#64748B', fontSize: 10, marginTop: 2, fontWeight: 500 }}>Feature Navigation</div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setExpanded(e => !e)}
          title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
          aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
          style={{
            background: 'transparent',
            border: '1px solid #E2E8F0',
            borderRadius: 6,
            width: 28, height: 28, flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', color: '#64748B', fontSize: 13,
            marginLeft: expanded ? 0 : 'auto',
            transition: 'background-color 150ms ease-out',
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = '#F1F5F9'}
          onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
        >
          {expanded ? '‹' : '›'}
        </button>
      </div>

      {/* ── 2. Nav — flex-1 + overflow-y-auto: only this section scrolls ── */}
      <nav
        className="light-scroll"
        style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '16px 12px' }}
      >
        {NAV_GROUPS.map(group => (
          <div key={group.label} style={{ marginBottom: expanded ? 18 : 8 }}>
            {expanded && (
              <div style={{
                fontSize: 9, fontWeight: 700, letterSpacing: '0.10em',
                color: '#94A3B8', textTransform: 'uppercase',
                padding: '0 8px', marginBottom: 8,
                fontFamily: '"Inter", system-ui, sans-serif',
              }}>
                {group.label}
              </div>
            )}
            {group.items.map(item => {
              const active    = isActive(item.href)
              const dimmed    = item.disabled ?? false
              const Icon      = ICON_MAP[item.href] ?? IconOverview

              // Colors based on state
              const textColor = active ? '#0F172A' : dimmed ? '#CBD5E1' : '#64748B'
              const iconColor = active ? '#F97316' : dimmed ? '#CBD5E1' : '#64748B'
              const bgActive = 'rgba(249, 115, 22, 0.08)' // Soft Orange background
              const bgHover = '#F8FAFC' // Soft Blue/Slate background

              if (expanded) {
                return (
                  <Link
                    key={item.href}
                    href={dimmed ? '#' : item.href}
                    onClick={dimmed ? (e: React.MouseEvent) => e.preventDefault() : undefined}
                    aria-current={active ? 'page' : undefined}
                    style={{
                      ...navItem,
                      background: active ? bgActive : 'transparent',
                      color: textColor,
                      cursor: dimmed ? 'default' : 'pointer',
                      fontWeight: active ? 600 : 500,
                    }}
                    onMouseEnter={(e) => { if (!active && !dimmed) e.currentTarget.style.background = bgHover }}
                    onMouseLeave={(e) => { if (!active && !dimmed) e.currentTarget.style.background = 'transparent' }}
                  >
                    {/* Active Indicator Bar */}
                    {active && <div style={{ position: 'absolute', left: 0, top: 6, bottom: 6, width: 3, background: '#F97316', borderRadius: '0 4px 4px 0' }} />}

                    <Icon size={16} color={iconColor} />
                    <span style={{ flex: 1 }}>{item.href === '/monitoring' && overviewLabel ? overviewLabel : item.label}</span>

                    {dimmed && (
                      <span style={{
                        fontSize: 9, fontWeight: 600,
                        background: '#F1F5F9',
                        borderRadius: 4, padding: '2px 6px',
                        color: '#94A3B8',
                      }}>SOON</span>
                    )}
                  </Link>
                )
              }

              // Collapsed state
              return (
                <Link
                  key={item.href}
                  href={dimmed ? '#' : item.href}
                  onClick={dimmed ? (e: React.MouseEvent) => e.preventDefault() : undefined}
                  aria-current={active ? 'page' : undefined}
                  title={(item.href === '/monitoring' && overviewLabel ? overviewLabel : item.label) + (dimmed ? ' (Coming Soon)' : '')}
                  style={{
                    ...iconItem,
                    background: active ? bgActive : 'transparent',
                    cursor: dimmed ? 'default' : 'pointer',
                  }}
                  onMouseEnter={(e) => { if (!active && !dimmed) e.currentTarget.style.background = bgHover }}
                  onMouseLeave={(e) => { if (!active && !dimmed) e.currentTarget.style.background = 'transparent' }}
                >
                  {/* Active Indicator Bar for collapsed state */}
                  {active && <div style={{ position: 'absolute', left: 0, top: 6, bottom: 6, width: 3, background: '#F97316', borderRadius: '0 4px 4px 0' }} />}

                  <Icon size={18} color={iconColor} />
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

    </aside>
  )
}
