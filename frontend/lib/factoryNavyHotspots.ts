export interface PointPx {
  x: number
  y: number
}

export interface BBoxPx {
  x: number
  y: number
  width: number
  height: number
}

export interface NavyHotspotConfig {
  id: string
  name: string
  type: string
  polygonPx: PointPx[]
  focusBBoxPx: BBoxPx
  centerPx: PointPx
  calloutPointPx: PointPx
  popupAnchorPx: PointPx
  effects: {
    nonTargetFilter: string
    targetFilter: string
    targetScale: number
    glowColor: string
    transitionMs: number
  }
  sampleMetrics: Record<string, string>
}

export const NAVY_THEME = {
  name: "navy-electric",
  primary: "#4593ff",
  primarySoft: "rgba(69,147,255,0.18)",
  backgroundOverlay: "rgba(3,10,24,0.72)",
  cardBackground: "rgba(7,18,35,0.88)",
  cardBorder: "rgba(81,151,255,0.70)"
}

export const NAVY_HOTSPOTS: NavyHotspotConfig[] = [
  {
    id: "main_substation",
    name: "Electrical Substation",
    type: "substation",
    polygonPx: [
      { x: 900, y: 771 },
      { x: 1069, y: 766 },
      { x: 1091, y: 828 },
      { x: 920, y: 837 },
      { x: 891, y: 805 }
    ],
    focusBBoxPx: {
      x: 845,
      y: 628,
      width: 289,
      height: 238
    },
    centerPx: { x: 994, y: 806 },
    calloutPointPx: { x: 1008, y: 748 },
    popupAnchorPx: { x: 1040, y: 236 },
    effects: {
      nonTargetFilter: "brightness(0.45) saturate(0.65) blur(2.1px)",
      targetFilter: "brightness(1.20) contrast(1.14) saturate(1.12) drop-shadow(0 0 18px rgba(69,147,255,0.72))",
      targetScale: 1.028,
      glowColor: "#4593ff",
      transitionMs: 760
    },
    sampleMetrics: {
      "Load": "3.42 MW",
      "Voltage": "11.2 kV",
      "Capacity": "68%",
      "Status": "Normal"
    }
  }
]
