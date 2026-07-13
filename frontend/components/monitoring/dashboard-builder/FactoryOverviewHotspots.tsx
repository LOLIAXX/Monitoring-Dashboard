'use client'

import { useState, useRef, useEffect } from 'react'
import Image from 'next/image'
import { FACTORY_HOTSPOTS, HotspotConfig } from '@/lib/factoryHotspots'
import { SC } from '@/components/stitch/stitchDesignTokens'

interface Props {
  hotspotData?: Record<string, Record<string, string>>
}

export default function FactoryOverviewHotspots({ hotspotData = {} }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Clicking outside removes pinned state
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPinnedId(null)
      }
    }
    window.addEventListener('click', handleClickOutside)
    return () => window.removeEventListener('click', handleClickOutside)
  }, [])

  const currentActiveId = pinnedId || activeId

  return (
    <div
      ref={containerRef}
      style={{
        marginTop: 24,
        position: 'relative',
        width: '100%',
        aspectRatio: '1672 / 941',
        borderRadius: SC.radius.xl,
        overflow: 'hidden',
        backgroundColor: '#fff',
        border: `1px solid ${SC.cardBorder}`,
        boxShadow: SC.cardShadow,
      }}
    >
      {/* Base Image */}
      <img
        src="/factory_base_clean.webp"
        alt="Factory Overview"
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }}
      />

      {/* SVG Layer for Polygons */}
      <svg
        viewBox="0 0 1672 941"
        style={{
          position: 'absolute',
          top: 0, left: 0,
          width: '100%', height: '100%',
          pointerEvents: 'none'
        }}
      >
        <defs>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {FACTORY_HOTSPOTS.map((hotspot) => {
          const isActive = currentActiveId === hotspot.id
          const points = hotspot.polygonPx.map(p => `${p.x},${p.y}`).join(' ')

          return (
            <g key={hotspot.id}>
              {/* Invisible Hit Area */}
              <polygon
                points={points}
                fill="transparent"
                style={{ pointerEvents: 'all', cursor: 'pointer', outline: 'none' }}
                onMouseEnter={() => setActiveId(hotspot.id)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(hotspot.id)}
                onBlur={() => setActiveId(null)}
                onClick={() => setPinnedId(pinnedId === hotspot.id ? null : hotspot.id)}
                tabIndex={0}
                aria-label={`Highlight ${hotspot.name}`}
              />

              {/* Visible Frame */}
              <polygon
                points={points}
                fill="rgba(34, 197, 94, 0.16)"
                stroke="#16a34a"
                strokeWidth="5"
                filter="url(#glow)"
                style={{
                  pointerEvents: 'none',
                  opacity: isActive ? 1 : 0,
                  transition: 'opacity 180ms ease'
                }}
              />

              {/* Center Pulse Marker */}
              {isActive && (
                <circle
                  cx={hotspot.centerPx.x}
                  cy={hotspot.centerPx.y}
                  r="6"
                  fill="#16a34a"
                  stroke="#fff"
                  strokeWidth="2"
                  style={{ pointerEvents: 'none', animation: 'pulse-dot 2s ease-in-out infinite' }}
                />
              )}
            </g>
          )
        })}
      </svg>

      {/* HTML Popups */}
      {FACTORY_HOTSPOTS.map((hotspot) => {
        const isActive = currentActiveId === hotspot.id
        const metrics = hotspotData[hotspot.id] || hotspot.sampleMetrics

        return (
          <div
            key={`popup-${hotspot.id}`}
            style={{
              position: 'absolute',
              left: `${hotspot.popupAnchorPercent.x}%`,
              top: `${hotspot.popupAnchorPercent.y}%`,
              transform: isActive ? 'translate(-50%, -100%) scale(1)' : 'translate(-50%, -90%) scale(0.95)',
              opacity: isActive ? 1 : 0,
              visibility: isActive ? 'visible' : 'hidden',
              pointerEvents: isActive ? 'auto' : 'none',
              transition: 'opacity 180ms ease, transform 180ms ease, visibility 180ms',
              backgroundColor: 'rgba(255, 255, 255, 0.95)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              padding: '16px 20px',
              borderRadius: SC.radius.lg,
              boxShadow: '0 12px 30px rgba(0,0,0,0.15), 0 4px 12px rgba(0,0,0,0.08)',
              border: `1px solid rgba(0,0,0,0.06)`,
              minWidth: 220,
              zIndex: isActive ? 50 : 10,
              marginTop: -16 // slight offset above the anchor
            }}
          >
            <h4 style={{ margin: '0 0 12px 0', fontSize: 14, fontWeight: 700, color: SC.textDark, borderBottom: `1px solid ${SC.cardBorder}`, paddingBottom: 8 }}>
              {hotspot.name}
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {Object.entries(metrics).map(([key, val]) => (
                <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <span style={{ color: SC.textMuted, fontWeight: 500 }}>{key}</span>
                  <span style={{
                    color: key === 'Status' ? (val === 'Normal' ? SC.success : SC.warning) : SC.textDark,
                    fontWeight: 700
                  }}>
                    {val}
                  </span>
                </div>
              ))}
            </div>

            {/* Tooltip Arrow */}
            <div style={{
              position: 'absolute',
              bottom: -6,
              left: '50%',
              transform: 'translateX(-50%) rotate(45deg)',
              width: 12,
              height: 12,
              backgroundColor: 'rgba(255, 255, 255, 0.95)',
              borderRight: `1px solid rgba(0,0,0,0.06)`,
              borderBottom: `1px solid rgba(0,0,0,0.06)`,
            }} />
          </div>
        )
      })}
    </div>
  )
}
