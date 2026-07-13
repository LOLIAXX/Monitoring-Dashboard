'use client'

import { useState, useRef, useEffect } from 'react'
import { NAVY_HOTSPOTS, NAVY_THEME } from '@/lib/factoryNavyHotspots'
import styles from './FactoryOverviewNavyHotspots.module.css'

interface Props {
  hotspotData?: Record<string, Record<string, string>>
}

// Some hardcoded coordinates for tiny light nodes around the substation equipment
const LIGHT_NODES = [
  { cx: 935, cy: 752 },
  { cx: 980, cy: 748 },
  { cx: 1025, cy: 745 },
  { cx: 955, cy: 780 },
  { cx: 1045, cy: 775 },
  { cx: 1010, cy: 805 },
]

export default function FactoryOverviewNavyHotspots({ hotspotData = {} }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const [themeActive, setThemeActive] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  // Trigger the light-to-navy transition shortly after mount
  useEffect(() => {
    const t = setTimeout(() => setThemeActive(true), 100)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPinnedId(null)
      }
    }
    window.addEventListener('click', handleClickOutside)
    return () => window.removeEventListener('click', handleClickOutside)
  }, [])

  useEffect(() => {
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setPinnedId(null)
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [])

  const currentActiveId = pinnedId || activeId
  const isSubstationActive = currentActiveId === 'main_substation'
  const subConfig = NAVY_HOTSPOTS[0] // We know it's the only one fully specified for now

  return (
    <div className={styles.container} ref={containerRef}>
      {/* Layer 1: Base Light */}
      <img
        src="/factory-overview/factory_light_base.webp"
        alt="Factory Light Base"
        className={`${styles.layer} ${styles.layerLight} ${themeActive ? styles.layerLightHidden : ''}`}
      />

      {/* Layer 2: Navy Overlay */}
      <img
        src="/factory-overview/factory_navy_idle.webp"
        alt="Factory Navy Idle"
        className={`${styles.layer} ${styles.layerNavy} ${themeActive ? styles.layerNavyActive : ''} ${isSubstationActive ? styles.layerNavyDimmed : ''}`}
      />

      {/* Layer 3: Substation Focus Mask */}
      <img
        src="/factory-overview/factory_navy_idle.webp"
        alt="Substation Highlight"
        className={`${styles.layer} ${styles.substationTarget} ${isSubstationActive ? styles.substationTargetActive : ''}`}
      />

      {/* Layer 4a: Substation Glow Overlay */}
      <img
        src="/factory-overview/substation_navy_glow_overlay.png"
        alt="Substation Glow"
        className={`${styles.layer} ${styles.glowOverlay} ${isSubstationActive ? styles.glowOverlayActive : ''}`}
      />

      {/* Layer 4b: SVG Interactions & Lines */}
      <svg
        viewBox="0 0 1672 941"
        className={`${styles.layer} ${styles.svgLayer}`}
      >
        {NAVY_HOTSPOTS.map((hotspot) => {
          const isActive = currentActiveId === hotspot.id
          const points = hotspot.polygonPx.map(p => `${p.x},${p.y}`).join(' ')

          return (
            <g key={hotspot.id}>
              {/* Invisible Hit Area */}
              <polygon
                points={points}
                className={styles.hitArea}
                onMouseEnter={() => setActiveId(hotspot.id)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(hotspot.id)}
                onBlur={() => setActiveId(null)}
                onClick={() => setPinnedId(pinnedId === hotspot.id ? null : hotspot.id)}
                tabIndex={0}
                aria-label={`Highlight ${hotspot.name}`}
              />

              {/* Glowing Perimeter */}
              <polygon
                points={points}
                className={`${styles.perimeter} ${isActive ? styles.perimeterActive : ''}`}
              />

              {/* Animated Light Nodes */}
              {hotspot.id === 'main_substation' && LIGHT_NODES.map((node, i) => (
                <circle
                  key={i}
                  cx={node.cx}
                  cy={node.cy}
                  r="3"
                  className={`${styles.node} ${isActive ? styles.nodeActive : ''}`}
                  style={{ animationDelay: `${i * 0.2}s` }}
                />
              ))}

              {/* Callout Line */}
              <line
                x1={hotspot.calloutPointPx.x}
                y1={hotspot.calloutPointPx.y}
                x2={hotspot.popupAnchorPx.x}
                y2={hotspot.popupAnchorPx.y}
                className={`${styles.calloutLine} ${isActive ? styles.calloutLineActive : ''}`}
              />
            </g>
          )
        })}
      </svg>

      {/* Layer 5: HTML Popup Cards */}
      {NAVY_HOTSPOTS.map((hotspot) => {
        const isActive = currentActiveId === hotspot.id
        const metrics = hotspotData[hotspot.id] || hotspot.sampleMetrics

        return (
          <div
            key={`popup-${hotspot.id}`}
            className={`${styles.popupCard} ${isActive ? styles.popupCardActive : ''}`}
            style={{
              left: `${(hotspot.popupAnchorPx.x / 1672) * 100}%`,
              top: `${(hotspot.popupAnchorPx.y / 941) * 100}%`,
            }}
          >
            <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
              {hotspot.name}
            </h4>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginBottom: 16, letterSpacing: '0.02em', textTransform: 'uppercase' }}>
              Main Distribution Hub
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {Object.entries(metrics).map(([key, val]) => (
                <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
                  <span style={{ color: 'rgba(255,255,255,0.8)', fontWeight: 500 }}>{key}</span>
                  <span style={{
                    color: key === 'Status' ? (val === 'Normal' ? '#34d399' : '#fbbf24') : '#fff',
                    fontWeight: 700
                  }}>
                    {val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
