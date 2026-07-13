'use client'

import { C, L } from '@/components/monitoring/monitoringColors'

export default function MonitoringDashboardStyles() {
  return (
    <style>{`
      .monitoring-overview {
        display: flex;
        width: min(100%, 1520px);
        margin: 0 auto;
        flex-direction: column;
        gap: 22px;
        padding: 2px 0 10px;
      }

      .monitoring-control-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 11px;
        width: min(100%, 880px);
      }

      .monitoring-control-row {
        display: flex;
        align-items: flex-end;
        justify-content: flex-end;
        gap: 10px;
        flex-wrap: wrap;
      }

      .monitoring-kpi-grid {
        display: grid;
        grid-template-columns: minmax(280px, 1.18fr) repeat(3, minmax(210px, 1fr));
        gap: 16px;
        align-items: stretch;
      }

      .monitoring-two-third-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.72fr) minmax(310px, 0.92fr);
        gap: 16px;
        align-items: stretch;
      }

      .monitoring-two-col-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
        align-items: stretch;
      }

      .monitoring-control-label {
        color: ${L.outline};
        font-family: ${L.monoFont};
        font-size: 9px;
        font-weight: 850;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }

      .monitoring-scope-chip,
      .monitoring-updated,
      .monitoring-mock-badge {
        display: inline-flex;
        align-items: center;
        min-height: 34px;
        border-radius: 999px;
        font-family: ${L.monoFont};
        font-size: 10px;
        font-weight: 850;
        letter-spacing: 0.045em;
        text-transform: uppercase;
        white-space: nowrap;
      }

      .monitoring-scope-chip {
        gap: 7px;
        padding: 0 12px;
        color: ${C.skyText};
        background: ${C.skyDim};
        border: 1px solid rgba(14,165,233,0.22);
      }

      .monitoring-scope-chip::before {
        content: "";
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: ${C.sky};
        box-shadow: 0 0 0 4px rgba(14,165,233,0.12);
      }

      .monitoring-refresh {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        min-height: 34px;
        border-radius: 10px;
        padding: 0 13px;
        color: #fff;
        background: ${C.gradBlue};
        border: 1px solid rgba(37,99,235,0.2);
        box-shadow: 0 1px 2px rgba(15,23,42,0.12), 0 7px 14px rgba(37,99,235,0.16);
        cursor: pointer;
        font-size: 12px;
        font-weight: 850;
        transition: transform ${C.dur.fast} ${C.ease.sharp}, box-shadow ${C.dur.base} ${C.ease.out}, filter ${C.dur.base} ${C.ease.out};
      }

      .monitoring-refresh:hover {
        filter: saturate(1.05);
        box-shadow: 0 2px 4px rgba(15,23,42,0.13), 0 10px 18px rgba(37,99,235,0.22);
      }

      .monitoring-refresh:active {
        transform: translateY(1px) scale(0.985);
      }

      .monitoring-refresh:focus-visible,
      .monitoring-card-action:focus-visible,
      .seg-btn:focus-visible {
        outline: none;
        box-shadow: ${C.ringBlue};
      }

      .monitoring-updated {
        gap: 7px;
        padding: 0 12px;
        background: rgba(255,255,255,0.74);
        border: 1px solid ${L.border};
        color: ${L.onSurfaceVar};
      }

      .monitoring-mock-badge {
        gap: 7px;
        width: fit-content;
        padding: 0 11px;
        color: ${C.amberText};
        background: ${C.amberBg};
        border: 1px solid rgba(245,158,11,0.28);
      }

      .monitoring-mock-badge::before {
        content: "";
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: ${C.amber};
      }

      .monitoring-panel {
        transition: transform ${C.dur.base} ${C.ease.out}, border-color ${C.dur.base} ${C.ease.out}, box-shadow ${C.dur.base} ${C.ease.out};
      }

      @media (hover: hover) and (pointer: fine) {
        .monitoring-panel:hover {
          transform: translateY(-1px);
          border-color: rgba(37,99,235,0.22);
          box-shadow: 0 1px 0 rgba(255,255,255,0.90) inset, 0 12px 24px rgba(15,23,42,0.075);
        }
      }

      .monitoring-kpi-card,
      .monitoring-gauge-card {
        position: relative;
        overflow: hidden;
        background:
          linear-gradient(180deg, rgba(255,255,255,0.96), rgba(248,251,255,0.92)),
          radial-gradient(circle at 12% 0%, rgba(14,165,233,0.10), transparent 44%);
        border: 1px solid rgba(148,163,184,0.28);
        box-shadow: 0 1px 0 rgba(255,255,255,0.9) inset, 0 9px 20px rgba(15,23,42,0.065);
        transition: transform ${C.dur.base} ${C.ease.out}, border-color ${C.dur.base} ${C.ease.out}, box-shadow ${C.dur.base} ${C.ease.out};
      }

      .monitoring-gauge-card {
        background:
          radial-gradient(circle at 50% 5%, rgba(16,185,129,0.16), transparent 46%),
          linear-gradient(180deg, rgba(255,255,255,0.98), rgba(241,247,255,0.94));
        border-color: rgba(16,185,129,0.28);
      }

      @media (hover: hover) and (pointer: fine) {
        .monitoring-kpi-card:hover,
        .monitoring-gauge-card:hover,
        .monitoring-data-row:hover {
          transform: translateY(-1px);
          border-color: rgba(37,99,235,0.24);
          box-shadow: 0 1px 0 rgba(255,255,255,0.90) inset, 0 12px 24px rgba(15,23,42,0.08);
        }
      }

      .monitoring-chart-plot {
        background:
          linear-gradient(rgba(100,116,139,0.12) 1px, transparent 1px),
          linear-gradient(90deg, rgba(100,116,139,0.08) 1px, transparent 1px),
          linear-gradient(180deg, rgba(248,251,255,0.86), rgba(255,255,255,0.68));
        background-size: 100% 25%, 12.5% 100%, 100% 100%;
        border: 1px solid rgba(148,163,184,0.18);
        border-radius: 12px;
        box-shadow: inset 0 1px 0 rgba(255,255,255,0.82);
      }

      .monitoring-axis-label {
        color: ${L.outline};
        font-family: ${L.monoFont};
        font-size: 9px;
        font-weight: 750;
        font-variant-numeric: tabular-nums;
      }

      .monitoring-data-row {
        border-radius: 11px;
        background: rgba(255,255,255,0.78);
        border: 1px solid rgba(148,163,184,0.20);
        box-shadow: 0 1px 0 rgba(255,255,255,0.88) inset;
        transition: transform ${C.dur.fast} ${C.ease.out}, border-color ${C.dur.base} ${C.ease.out}, background-color ${C.dur.base} ${C.ease.out}, box-shadow ${C.dur.base} ${C.ease.out};
      }

      .monitoring-rank-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 24px;
        border-radius: 999px;
        background: color-mix(in srgb, currentColor 10%, white);
        border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
        font-family: ${L.monoFont};
        font-size: 11px;
        font-weight: 900;
        font-variant-numeric: tabular-nums;
      }

      .monitoring-status-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 72px;
        min-height: 25px;
        border-radius: 999px;
        padding: 0 10px;
        color: currentColor;
        background: color-mix(in srgb, currentColor 9%, white);
        border: 1px solid color-mix(in srgb, currentColor 24%, transparent);
        font-family: ${L.monoFont};
        font-size: 10px;
        font-weight: 900;
        letter-spacing: 0.035em;
        text-transform: uppercase;
      }

      .monitoring-card-action {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(148,163,184,0.28);
        background: rgba(255,255,255,0.76);
        color: ${L.onSurfaceVar};
        cursor: pointer;
        transition: background-color ${C.dur.base} ${C.ease.out}, color ${C.dur.base} ${C.ease.out}, border-color ${C.dur.base} ${C.ease.out}, transform ${C.dur.fast} ${C.ease.sharp};
      }

      .monitoring-card-action:hover {
        background: #fff;
        color: ${C.blueText};
        border-color: rgba(37,99,235,0.28);
      }

      .monitoring-card-action:active {
        transform: scale(0.98);
      }

      @media (max-width: 1280px) {
        .monitoring-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .monitoring-two-third-grid,
        .monitoring-two-col-grid { grid-template-columns: 1fr; }
        .monitoring-control-row { justify-content: flex-start; }
      }

      @media (max-width: 760px) {
        .monitoring-overview { gap: 16px; }
        .monitoring-kpi-grid { grid-template-columns: 1fr; }
        .monitoring-share-layout { grid-template-columns: 1fr !important; }
        .monitoring-control-grid { width: 100%; }
        .monitoring-control-row { align-items: stretch; }
        .monitoring-control-row > * { max-width: 100%; }
        .seg { width: 100%; overflow-x: auto; justify-content: flex-start; }
        .seg-btn { flex: 1 0 auto; min-height: 36px; }
        .monitoring-refresh,
        .monitoring-updated,
        .monitoring-scope-chip { min-height: 40px; }
      }

      @media (prefers-reduced-motion: reduce) {
        .monitoring-panel,
        .monitoring-kpi-card,
        .monitoring-gauge-card,
        .monitoring-data-row,
        .monitoring-refresh,
        .monitoring-card-action {
          transition-duration: 0.001ms !important;
        }

        .monitoring-panel:hover,
        .monitoring-kpi-card:hover,
        .monitoring-gauge-card:hover,
        .monitoring-data-row:hover,
        .monitoring-refresh:active,
        .monitoring-card-action:active {
          transform: none !important;
        }
      }

      /* ═══════════════════════════════════════════════════════════════
         Executive Compact Dashboard — Light Theme
         Scoped entirely under .exec-dashboard.
         ═══════════════════════════════════════════════════════════════ */

      .exec-dashboard {
        display: flex;
        flex-direction: column;
        gap: 20px;
        margin: -24px -24px -24px;
        padding: 0 24px 32px;
        min-height: calc(100% + 24px);
        color: ${L.onSurface};
        background:
          radial-gradient(circle at 16% -8%, rgba(14,165,233,0.10), transparent 42%),
          radial-gradient(circle at 88% 4%, rgba(139,92,246,0.07), transparent 40%),
          linear-gradient(180deg, #F8FBFF 0%, #EEF3FA 55%, #F4F7FB 100%);
      }

      .exec-dashboard-body {
        display: flex;
        flex-direction: column;
        gap: 20px;
        width: min(100%, 1480px);
        margin: 0 auto;
      }

      /* ─── Sticky Top Bar ─────────────────────────────────────────── */

      .exec-topbar {
        position: sticky;
        top: 0;
        z-index: 30;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin: 0 -24px;
        padding: 13px 24px;
        width: calc(100% + 48px);
        background: rgba(255,255,255,0.74);
        backdrop-filter: blur(16px) saturate(150%);
        -webkit-backdrop-filter: blur(16px) saturate(150%);
        border-bottom: 1px solid rgba(148,163,184,0.24);
        box-shadow: 0 8px 20px rgba(15,23,42,0.08), 0 1px 0 rgba(255,255,255,0.6) inset;
      }

      .exec-topbar-datetime {
        display: flex;
        align-items: center;
        gap: 9px;
        flex-shrink: 0;
      }

      .exec-topbar-date {
        font-family: ${L.headFont};
        font-size: 13px;
        font-weight: 750;
        color: ${L.onSurface};
        white-space: nowrap;
      }

      .exec-topbar-dot {
        width: 3px;
        height: 3px;
        border-radius: 50%;
        background: rgba(100,116,139,0.38);
        flex-shrink: 0;
      }

      .exec-topbar-clock {
        font-family: ${L.monoFont};
        font-size: 13px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.02em;
        color: ${C.blueText};
        white-space: nowrap;
      }

      .exec-topbar-center {
        display: flex;
        align-items: center;
        flex: 1;
        justify-content: center;
        min-width: 220px;
      }

      .exec-topbar-right {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-shrink: 0;
        flex-wrap: wrap;
      }

      .exec-topbar-refresh-group {
        display: flex;
        align-items: center;
        gap: 9px;
      }

      .exec-topbar-refreshed {
        font-family: ${L.monoFont};
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.03em;
        color: ${L.outline};
        white-space: nowrap;
      }

      .exec-reload-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 13px;
        border-radius: 9px;
        border: 1px solid rgba(37,99,235,0.20);
        background: ${C.gradBlue};
        color: #fff;
        font-size: 11.5px;
        font-weight: 750;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 1px 2px rgba(15,23,42,0.12), 0 6px 14px rgba(37,99,235,0.18);
        transition:
          filter ${C.dur.base} ${C.ease.out},
          box-shadow ${C.dur.base} ${C.ease.out},
          transform ${C.dur.fast} ${C.ease.sharp};
      }

      .exec-reload-btn:hover {
        filter: saturate(1.06);
        box-shadow: 0 2px 4px rgba(15,23,42,0.13), 0 9px 18px rgba(37,99,235,0.24);
      }

      .exec-reload-btn:active {
        transform: scale(0.97);
      }

      .exec-reload-btn:focus-visible {
        outline: none;
        box-shadow: ${C.ringBlue};
      }

      /* ─── Connection Status Badge ────────────────────────────────── */

      .exec-status-badge {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 12px;
        border-radius: 999px;
        border: 1px solid rgba(245,158,11,0.28);
        background: ${C.amberBg};
        color: ${C.amberText};
      }

      .exec-status-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
        background: ${C.amber};
        box-shadow: 0 0 0 3px rgba(245,158,11,0.16);
      }

      .exec-status-badge--connected {
        border-color: rgba(16,185,129,0.28);
        background: ${C.emeraldBg};
        color: ${C.emeraldText};
      }
      .exec-status-badge--connected .exec-status-dot {
        background: ${C.emerald};
        box-shadow: 0 0 0 3px rgba(16,185,129,0.16);
      }

      .exec-status-badge--disconnected {
        border-color: rgba(244,63,94,0.28);
        background: ${C.roseBg};
        color: ${C.roseText};
      }
      .exec-status-badge--disconnected .exec-status-dot {
        background: ${C.rose};
        box-shadow: 0 0 0 3px rgba(244,63,94,0.16);
      }

      .exec-status-text {
        display: flex;
        flex-direction: column;
        line-height: 1.15;
      }

      .exec-status-label {
        font-family: ${L.monoFont};
        font-size: 10px;
        font-weight: 850;
        letter-spacing: 0.045em;
        text-transform: uppercase;
        color: inherit;
      }

      .exec-status-secondary {
        font-size: 9px;
        font-weight: 650;
        color: ${L.outline};
      }

      /* ─── Period Selector (shared: topbar) ──────────────────────── */

      .exec-period-group {
        display: flex;
        align-items: center;
        gap: 0;
        border-radius: 9px;
        border: 1px solid rgba(148,163,184,0.26);
        background: rgba(248,251,255,0.90);
        padding: 3px;
        overflow: hidden;
        flex-shrink: 0;
      }

      .exec-period-btn {
        padding: 6px 15px;
        border-radius: 7px;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        border: none;
        background: transparent;
        color: ${L.outline};
        transition:
          background-color ${C.dur.fast} ${C.ease.sharp},
          color ${C.dur.fast} ${C.ease.sharp},
          box-shadow ${C.dur.fast} ${C.ease.sharp};
        font-family: inherit;
        white-space: nowrap;
        line-height: 1.3;
      }

      .exec-period-btn:hover {
        background: rgba(255,255,255,0.88);
        color: ${L.onSurfaceVar};
      }

      .exec-period-btn[aria-pressed="true"] {
        background: #fff;
        color: ${C.blueText};
        box-shadow: 0 1px 3px rgba(15,23,42,0.10), 0 1px 1px rgba(15,23,42,0.06);
      }

      .exec-period-btn:focus-visible {
        outline: 2px solid ${C.blue};
        outline-offset: 1px;
      }

      /* ─── Main Layout: KPI row + production card below-left ──────── */

      .exec-main-grid {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .exec-kpi-row {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
        align-items: stretch;
      }

      .exec-prod-row {
        display: flex;
        justify-content: flex-start;
      }

      /* ─── KPI Card ───────────────────────────────────────────────── */

      .exec-kpi-card {
        position: relative;
        display: flex;
        flex-direction: column;
        padding: 14px 16px;
        min-height: 104px;
        border-radius: ${L.r.xl}px;
        background: linear-gradient(180deg, rgba(255,255,255,0.97), rgba(248,251,255,0.93));
        border: 1px solid rgba(148,163,184,0.24);
        box-shadow:
          0 1px 0 rgba(255,255,255,0.90) inset,
          0 3px 10px rgba(15,23,42,0.05),
          0 1px 3px rgba(15,23,42,0.04);
        overflow: hidden;
        transition:
          transform ${C.dur.base} ${C.ease.out},
          border-color ${C.dur.base} ${C.ease.out},
          box-shadow ${C.dur.base} ${C.ease.out};
      }

      .exec-kpi-card--solid {
        color: white;
        border: none;
        box-shadow: 0 4px 12px rgba(0,0,0,0.1), 0 1px 0 rgba(255,255,255,0.2) inset;
      }

      .exec-kpi-card--solid .exec-kpi-label,
      .exec-kpi-card--solid .exec-kpi-unit,
      .exec-kpi-card--solid .exec-kpi-sublabel,
      .exec-kpi-card--solid .exec-kpi-value {
        color: white !important;
      }

      .exec-kpi-card--solid .exec-kpi-label {
        opacity: 0.9;
      }

      .exec-kpi-card--solid .exec-kpi-sublabel {
        opacity: 0.8;
      }

      @media (hover: hover) and (pointer: fine) {
        .exec-kpi-card:not(.exec-kpi-card--solid):hover {
          transform: translateY(-2px);
          border-color: rgba(37,99,235,0.20);
          box-shadow:
            0 1px 0 rgba(255,255,255,0.90) inset,
            0 8px 20px rgba(15,23,42,0.08);
        }
        .exec-kpi-card--solid:hover {
          transform: translateY(-2px);
          filter: brightness(1.05);
          box-shadow: 0 8px 20px rgba(0,0,0,0.15), 0 1px 0 rgba(255,255,255,0.3) inset;
        }
      }

      .exec-kpi-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
      }

      .exec-kpi-icon-wrapper {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border-radius: 8px;
        background: rgba(255,255,255,0.2);
        backdrop-filter: blur(4px);
        margin-bottom: 8px;
      }

      .exec-kpi-label {
        display: flex;
        align-items: center;
        gap: 6px;
        font-family: ${L.monoFont};
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: ${L.outline};
      }

      .exec-kpi-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        flex-shrink: 0;
        display: inline-block;
      }

      @keyframes exec-live-pulse {
        0%, 100% { opacity: 1; }
        50%       { opacity: 0.40; }
      }

      .exec-kpi-dot--live {
        animation: exec-live-pulse 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite;
      }

      .exec-kpi-value-group {
        display: flex;
        align-items: baseline;
        gap: 5px;
        margin-top: 8px;
        margin-bottom: auto;
      }

      .exec-kpi-value {
        font-size: 30px;
        font-weight: 900;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
        color: ${L.onSurface};
        line-height: 1;
      }

      .exec-kpi-unit {
        font-family: ${L.monoFont};
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.03em;
        line-height: 1;
      }

      .exec-kpi-fill-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: auto;
        padding-top: 8px;
      }

      .exec-kpi-fill-track {
        flex: 1;
        height: 5px;
        border-radius: 3px;
        background: rgba(148,163,184,0.16);
        overflow: hidden;
        position: relative;
      }

      .exec-kpi-fill-bar {
        position: absolute;
        inset: 0 auto 0 0;
        border-radius: 3px;
        transition: width 400ms ${C.ease.sharp};
      }

      .exec-kpi-fill-pct {
        font-family: ${L.monoFont};
        font-size: 10px;
        font-weight: 850;
        letter-spacing: 0.04em;
        flex-shrink: 0;
        width: 32px;
        text-align: right;
      }

      .exec-kpi-sublabel {
        font-family: ${L.monoFont};
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.03em;
        color: ${L.outline};
        margin-top: auto;
        padding-top: 6px;
      }

      /* ─── Production Line Card (compact, left-aligned) ────────────── */

      .exec-prod-line-card {
        width: 100%;
        display: flex;
        flex-direction: column;
        padding: 16px 18px 18px;
        border-radius: ${L.r.xl}px;
        background: linear-gradient(180deg, rgba(255,255,255,0.97), rgba(248,251,255,0.93));
        border: 1px solid rgba(148,163,184,0.24);
        box-shadow:
          0 1px 0 rgba(255,255,255,0.90) inset,
          0 3px 10px rgba(15,23,42,0.05),
          0 1px 3px rgba(15,23,42,0.04);
        min-width: 0;
      }

      .exec-prod-line-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 10px;
      }

      .exec-prod-line-header-text {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }

      .exec-prod-line-title {
        font-family: ${L.headFont};
        font-size: 14.5px;
        font-weight: 850;
        color: ${L.onSurface};
        letter-spacing: -0.01em;
      }

      .exec-prod-line-subtitle {
        font-size: 11px;
        color: ${L.onSurfaceVar};
      }

      .exec-prod-line-period-chip {
        flex-shrink: 0;
        padding: 3px 9px;
        border-radius: 999px;
        font-family: ${L.monoFont};
        font-size: 9px;
        font-weight: 850;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: ${C.skyText};
        background: ${C.skyDim};
        border: 1px solid rgba(14,165,233,0.24);
        white-space: nowrap;
      }

      .exec-prod-line-chart-wrap {
        flex: 1;
        min-height: 120px;
      }

      .exec-prod-line-stats {
        display: flex;
        flex-direction: column;
        gap: 7px;
        margin-top: 10px;
        padding-top: 12px;
        border-top: 1px solid rgba(148,163,184,0.20);
      }

      .exec-prod-line-stat {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .exec-prod-line-stat-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
      }

      .exec-prod-line-stat-label {
        font-family: ${L.monoFont};
        font-size: 9.5px;
        font-weight: 750;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: ${L.outline};
        flex: 1;
      }

      .exec-prod-line-stat-value {
        font-family: ${L.monoFont};
        font-size: 12.5px;
        font-weight: 850;
        font-variant-numeric: tabular-nums;
        color: ${L.onSurface};
        white-space: nowrap;
      }

      .exec-prod-line-stat-unit {
        margin-left: 3px;
        font-size: 10px;
        font-weight: 700;
        color: ${L.outline};
      }

      /* ─── Exec Responsive ────────────────────────────────────────── */

      @media (max-width: 900px) {
        .exec-kpi-row {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .exec-prod-line-card {
          width: 100%;
        }
      }

      @media (max-width: 760px) {
        .exec-dashboard { margin: -16px -16px -16px; padding: 0 16px 28px; }
        .exec-topbar { margin: 0 -16px; width: calc(100% + 32px); padding: 12px 16px; }
        .exec-topbar-center { order: 3; width: 100%; justify-content: flex-start; }
        .exec-period-group { width: 100%; }
        .exec-period-btn { flex: 1; text-align: center; }
        .exec-kpi-row { grid-template-columns: 1fr; }
      }

      @media (prefers-reduced-motion: reduce) {
        .exec-kpi-card,
        .exec-period-btn,
        .exec-reload-btn {
          transition-duration: 0.001ms !important;
        }

        .exec-kpi-card:hover {
          transform: none !important;
        }

        .exec-kpi-dot--live {
          animation: none !important;
        }

        .exec-kpi-fill-bar {
          transition-duration: 0.001ms !important;
        }
      }

    `}</style>
  )
}
