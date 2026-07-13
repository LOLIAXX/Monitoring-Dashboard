export interface PointPx {
  x: number
  y: number
}

export interface PointPercent {
  x: number
  y: number
}

export interface HotspotConfig {
  id: string
  name: string
  type: string
  polygonPx: PointPx[]
  polygonPercent: PointPercent[]
  centerPx: PointPx
  centerPercent: PointPercent
  popupAnchorPx: PointPx
  popupAnchorPercent: PointPercent
  sampleMetrics: Record<string, string>
}

export const FACTORY_HOTSPOTS: HotspotConfig[] = [
  {
    id: "top_long_shed",
    name: "Top Long Shed",
    type: "factory_building",
    polygonPx: [
      { x: 535, y: 217 }, { x: 575, y: 188 }, { x: 801, y: 199 },
      { x: 821, y: 234 }, { x: 801, y: 270 }, { x: 579, y: 257 },
      { x: 543, y: 242 }
    ],
    polygonPercent: [
      { x: 31.998, y: 23.061 }, { x: 34.39, y: 19.979 }, { x: 47.907, y: 21.148 },
      { x: 49.103, y: 24.867 }, { x: 47.907, y: 28.693 }, { x: 34.629, y: 27.311 },
      { x: 32.476, y: 25.717 }
    ],
    centerPx: { x: 688, y: 251 },
    centerPercent: { x: 41.148, y: 26.674 },
    popupAnchorPx: { x: 670, y: 122 },
    popupAnchorPercent: { x: 40.072, y: 12.965 },
    sampleMetrics: { "Power": "-- kW", "Energy Today": "-- kWh", "Status": "Normal" }
  },
  {
    id: "main_production_shed",
    name: "Main Production Shed",
    type: "factory_building",
    polygonPx: [
      { x: 906, y: 475 }, { x: 1147, y: 480 }, { x: 1171, y: 521 },
      { x: 1172, y: 599 }, { x: 1146, y: 630 }, { x: 947, y: 623 },
      { x: 903, y: 592 }, { x: 903, y: 550 }, { x: 926, y: 550 },
      { x: 927, y: 522 }, { x: 908, y: 510 }
    ],
    polygonPercent: [
      { x: 54.187, y: 50.478 }, { x: 68.6, y: 51.01 }, { x: 70.036, y: 55.367 },
      { x: 70.096, y: 63.656 }, { x: 68.541, y: 66.95 }, { x: 56.639, y: 66.206 },
      { x: 54.007, y: 62.912 }, { x: 54.007, y: 58.448 }, { x: 55.383, y: 58.448 },
      { x: 55.443, y: 55.473 }, { x: 54.306, y: 54.198 }
    ],
    centerPx: { x: 1035, y: 567 },
    centerPercent: { x: 61.902, y: 60.255 },
    popupAnchorPx: { x: 1110, y: 382 },
    popupAnchorPercent: { x: 66.388, y: 40.595 },
    sampleMetrics: { "Power": "-- kW", "Energy Today": "-- kWh", "Status": "Normal" }
  },
  {
    id: "main_substation",
    name: "Main Substation",
    type: "substation",
    polygonPx: [
      { x: 900, y: 771 }, { x: 1069, y: 766 }, { x: 1091, y: 828 },
      { x: 920, y: 837 }, { x: 891, y: 805 }
    ],
    polygonPercent: [
      { x: 53.828, y: 81.934 }, { x: 63.935, y: 81.403 }, { x: 65.251, y: 87.991 },
      { x: 55.024, y: 88.948 }, { x: 53.289, y: 85.547 }
    ],
    centerPx: { x: 1003, y: 812 },
    centerPercent: { x: 59.988, y: 86.291 },
    popupAnchorPx: { x: 1110, y: 705 },
    popupAnchorPercent: { x: 66.388, y: 74.92 },
    sampleMetrics: { "Load": "-- kW", "Voltage": "-- kV", "Status": "Normal" }
  }
]
