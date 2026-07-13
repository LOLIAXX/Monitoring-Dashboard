import { SC } from './stitchDesignTokens'

interface Props {
  label: string
  value: string | number
  unit?: string
  delta?: string
  sub?: string
  accentColor?: string
  variant?: 'solid' | 'glass'
  trend?: {
    value: string
    direction: 'up' | 'down' | 'neutral'
  }
  inverseTrend?: boolean
}

export default function StitchMetricCard({
  label, value, unit, delta, sub,
  accentColor = SC.blue,
  variant = 'solid',
  trend,
  inverseTrend = false
}: Props) {

  const isGlass = variant === 'glass'
  const bg = isGlass ? 'rgba(255, 255, 255, 0.65)' : '#ffffff'
  const backdrop = isGlass ? 'blur(16px)' : 'none'

  // Nicer, softer, lighter blue
  const navyGlowHex = '#60a5fa'
  const trendColor = trend?.direction === 'up'
    ? (inverseTrend ? '#ef4444' : '#10b981')
    : trend?.direction === 'down'
    ? (inverseTrend ? '#10b981' : '#ef4444')
    : '#6b7280'

  const TrendIcon = trend?.direction === 'up'
    ? () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>
    : trend?.direction === 'down'
    ? () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
    : () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line></svg>

  return (
    <>
      <style>{`
        .stitch-modern-card {
          background: ${bg};
          backdrop-filter: ${backdrop};
          border-radius: 16px;
          border: 1px solid rgba(0,0,0,0.04);
          padding: 24px;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          position: relative;
          overflow: hidden;
          transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
          cursor: default;
          box-shadow: 0 4px 12px rgba(0,0,0,0.02);
        }

        /* The hidden glowing spotlight in the top center - Half Circle */
        .stitch-modern-card::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 120px;
          background: radial-gradient(circle at top center, var(--card-glow-strong) 0%, transparent 70%);
          opacity: 0;
          transform: scaleY(0.7);
          transform-origin: top center;
          transition: all 0.6s cubic-bezier(0.16, 1, 0.3, 1);
          pointer-events: none;
          z-index: 0;
        }

        /* Subtle dynamic border line that fades in on hover at the bottom */
        .stitch-modern-card::after {
          content: '';
          position: absolute;
          bottom: 0; left: 0; right: 0;
          height: 2px;
          background: linear-gradient(90deg, transparent, ${navyGlowHex}, transparent);
          opacity: 0;
          transform: translateY(2px);
          transition: all 0.4s ease;
        }

        /* Hover States */
        .stitch-modern-card:hover {
          border-color: rgba(0,0,0,0.08);
          box-shadow: 0 12px 32px rgba(0,0,0,0.05), 0 0 0 1px var(--card-glow);
          transform: translateY(-2px);
        }
        .stitch-modern-card:hover::before {
          opacity: 1;
          transform: scaleY(1);
        }
        .stitch-modern-card:hover::after {
          opacity: 1;
          transform: translateY(0);
        }

        /* Value micro-interaction */
        .stitch-modern-val {
          transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .stitch-modern-card:hover .stitch-modern-val {
          transform: scale(1.02) translateY(-1px);
        }
      `}</style>

      <div
        className="stitch-modern-card"
        style={{
          '--card-glow': `color-mix(in srgb, ${navyGlowHex} 15%, transparent)`,
          '--card-glow-strong': `color-mix(in srgb, ${navyGlowHex} 25%, transparent)`,
        } as React.CSSProperties}
      >
        <div style={{ position: 'relative', zIndex: 1, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>

          {/* Top Row: Label centered */}
          <div style={{ marginBottom: 12 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: SC.textMuted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {label}
            </span>
          </div>

          {/* Middle Row: Massive Value + Trend */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, justifyContent: 'center' }}>
              <span className="stitch-modern-val" style={{ fontSize: 48, fontWeight: 800, color: SC.textDark, letterSpacing: '-0.04em', lineHeight: 1 }}>
                {value}
              </span>
              {unit && <span style={{ fontSize: 16, fontWeight: 600, color: SC.textMuted }}>{unit}</span>}
            </div>

            {/* Trend Indicator */}
            {trend && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: trendColor, marginTop: 4, background: `color-mix(in srgb, ${trendColor} 12%, transparent)`, padding: '4px 10px', borderRadius: 20 }}>
                <TrendIcon />
                <span style={{ fontSize: 13, fontWeight: 700 }}>{trend.value}</span>
              </div>
            )}
          </div>

          {/* Bottom Row: Delta & Sub */}
          {(delta || sub) && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 'auto', paddingTop: 8 }}>
              {delta && (
                <span style={{
                  fontSize: 11, fontWeight: 700,
                  background: `color-mix(in srgb, ${accentColor} 12%, transparent)`,
                  color: accentColor,
                  borderRadius: 6, padding: '3px 8px',
                }}>{delta}</span>
              )}
              {sub && <span style={{ fontSize: 11.5, color: SC.textMuted, fontWeight: 500 }}>{sub}</span>}
            </div>
          )}

        </div>
      </div>
    </>
  )
}
