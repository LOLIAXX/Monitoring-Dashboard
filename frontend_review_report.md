# Frontend Review Report

## Executive Summary

The Sonergy frontend is built on a modern stack (Next.js 15, React 19) and demonstrates a solid structural foundation with clear route groupings (`(monitoring)` vs `(dashboard)`) and good role-based access control layouts. The design implements a premium, industrial aesthetic using a consistent color token system.

However, the codebase currently suffers from significant component bloat (specifically in the monitoring overview page), duplicated authentication logic, and critical performance bottlenecks—most notably an overarching page-level re-render triggered every second by a clock. The primary improvement direction should focus on component extraction, isolating re-renders, standardizing the design token usage, and implementing reusable hooks.

## High Priority Issues

### 1. Page-Level Re-render Every Second
* **Problem**: The `MonitoringOverviewPage` implements a clock using `setInterval` that updates a state variable (`clockStr`) every 1000ms. This causes the entire 1200+ line dashboard (including all charts, gauges, and hotspots) to re-render every second.
* **Affected file(s)**: `frontend/app/(monitoring)/monitoring/page.tsx`
* **Why it matters**: Severe performance degradation, excessive CPU usage, and battery drain on client devices. It will cause lag during interactions and animations.
* **Suggested fix**: Extract the clock into an isolated `<Clock />` client component so that only the time string re-renders, leaving the heavy dashboard components untouched.
* **Risk level**: High (Performance)

### 2. Massive Monolithic Component File
* **Problem**: `monitoring/page.tsx` is over 1,200 lines long, containing multiple complex sub-components (`GridDemandCard`, `RenewablesCard`, `PulsingDot`, `ManagerMonthlyTrendChart`, etc.).
* **Affected file(s)**: `frontend/app/(monitoring)/monitoring/page.tsx`
* **Why it matters**: It is extremely difficult to maintain, read, and test. It also prevents granular lazy loading or code-splitting of individual charts.
* **Suggested fix**: Move all sub-components into their own files inside `frontend/components/monitoring/cards/` and `frontend/components/monitoring/charts/`.
* **Risk level**: High (Code Maintainability)

### 3. Duplicated Authentication and RBAC Logic
* **Problem**: Both `MonitoringLayout` and `DashboardLayout` duplicate the exact same `useEffect` logic for fetching `/auth/me`, decoding permissions, and handling redirects.
* **Affected file(s)**: `app/(monitoring)/layout.tsx`, `app/(dashboard)/layout.tsx`
* **Why it matters**: Violates DRY principles and creates a risk where auth logic might be updated in one layout but forgotten in the other.
* **Suggested fix**: Create a shared `useAuth` hook or an `<AuthProvider>` to wrap the application, centralizing the user fetching, token validation, and redirect logic.
* **Risk level**: Medium-High (Security/Maintainability)

## Medium Priority Improvements

### 1. Inconsistent Design Token Usage
* **Problem**: `page.tsx` defines its own local `L` token object, while the rest of the application uses the exported `C` object from `monitoringColors.ts`. Furthermore, many magic RGBA values are hardcoded inline (e.g., `rgba(0,61,155,0.08)`).
* **Affected file(s)**: `frontend/app/(monitoring)/monitoring/page.tsx`
* **Why it matters**: Makes theming, dark mode implementation, or global color tweaks very error-prone.
* **Suggested fix**: Merge `L` into `monitoringColors.ts` or a unified theme file. Replace hardcoded HEX/RGBA strings with proper token references or utility functions for opacities.
* **Risk level**: Medium (Design Consistency)

### 2. Layout Thrashing on Sidebar Toggle
* **Problem**: The sidebars (`SiteFactorySelector` and `MonitoringFeatureSidebar`) animate their width using CSS transitions (`transition: 'width 0.2s ease'`).
* **Affected file(s)**: `MonitoringFeatureSidebar.tsx`, `SiteFactorySelector.tsx`
* **Why it matters**: Animating `width` triggers browser layout recalculations (reflows) on every frame, which is computationally expensive compared to transform-based animations.
* **Suggested fix**: If the sidebar content doesn't need to strictly push the main content, consider animating `transform: translateX` for the sidebar and using a CSS grid for the layout, though the current approach is acceptable if the page is optimized.
* **Risk level**: Low-Medium (Animation Performance)

## Animation / Smoothness Plan

For an industrial control-room aesthetic, animations should be restrained and deterministic.

* **Where to add them**:
  - Card entrances on initial dashboard load (staggered fade-ins).
  - Hover states on interactive chart elements and data rows.
  - Smooth transitions for data updates when real OPC telemetry is wired up.
* **Approach**:
  - Prefer standard CSS transitions for hover states, color changes, and simple state toggles.
  - Avoid Framer Motion for basic UI; use it only if complex layout morphing is required (currently not necessary).
* **What to avoid**:
  - Bouncy, elastic easing functions. Use linear or subtle ease-out functions.
  - Over-animating continuous data updates; only animate structural changes.
* **Performance notes**: Always use `transform` and `opacity` for animations. Avoid animating `width`, `height`, `top`, `left`, or `margin`.

## Performance Optimization Plan

* **Quick wins**:
  - Extract the clock into a micro-component (fixes the 1-second re-render loop).
  - Memoize complex SVG charts using `React.memo` so they only re-render when actual data props change.
* **Component-level optimizations**:
  - `PulsingDot` uses many inline objects. When dealing with dozens of dots on a map, these should be optimized or pure components.
* **Data fetching**:
  - Transition from `useEffect` data fetching to React Server Components (where applicable) or a robust client-side library like SWR / React Query for automatic caching, deduping, and background refetching (crucial for live monitoring).
* **Bundle size**:
  - Ensure any heavy charting libraries introduced in the future are dynamically imported (`next/dynamic`) to keep the initial JS payload small.

## UI/UX Polish Plan

* **Spacing System**: Standardize the padding inside cards. Currently, some use 20px, others use 11px. Establish a strict 4-point or 8-point grid.
* **Empty/Loading States**:
  - Add skeleton loaders for the dashboard instead of relying entirely on fallback sample data or blank screens during the network request.
  - Enhance the "Select a Site" empty state with a subtle background pattern to make it feel less bare.
* **Dark Theme Readiness**: The UI currently relies on hardcoded light/dark hexes (like `#fff` or `#0F172A`). Abstract these to semantic foreground/background tokens to support a potential control-room dark mode out of the box.
* **Typography**: Ensure numeric data uses `font-variant-numeric: tabular-nums` to prevent layout shifting when live telemetry numbers change rapidly.

## Suggested Implementation Phases

Phase 1 — Safe polish, low risk
- Extract the Clock component to fix the re-render issue.
- Move inline SVG icons to `monitoringIcons.tsx`.
- Fix duplicated auth logic in layouts.

Phase 2 — Animation and interaction improvements
- Implement stagger fade-ins for cards on load.
- Add robust hover tooltips and interactive state transitions for charts.

Phase 3 — Performance optimization
- Split `page.tsx` into discrete card components (`GridDemandCard.tsx`, etc.).
- Implement `React.memo` on heavy components.
- Standardize the `L` and `C` token systems.

Phase 4 — Component refactor if needed
- Set up SWR/React Query.
- Re-write sidebar transition to use `transform` rather than `width` animation.

## Files likely to change later

* `frontend/app/(monitoring)/monitoring/page.tsx`
* `frontend/app/(monitoring)/layout.tsx`
* `frontend/app/(dashboard)/layout.tsx`
* `frontend/components/monitoring/monitoringColors.ts`
* `frontend/components/monitoring/SiteFactorySelector.tsx`
* `frontend/components/monitoring/MonitoringFeatureSidebar.tsx`

Waiting for owner approval before implementation.
