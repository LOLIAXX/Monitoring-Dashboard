# Monitoring & Trends — Grafana-Parity Design Brief

**Status:** Approved; implementation in progress
**Date:** 2026-07-14
**Surface:** `/monitoring/trends`
**Implementation status:** Mapping/data contracts, the shared viewer toolbar, URL-backed time controls, the native trend workspace, and compare-mode foundations are implemented. Native multi-panel Grafana rendering remains a later phase.

## 1. Feature summary

Redesign Monitoring & Trends as a single operational workspace where a user selects a site, substation, or main-substation scope and receives the matching Grafana dashboard as a native Sonergy view. The page must preserve Grafana's viewer capabilities—especially calendar-based time selection, timezone, refresh, zoom, panel inspection, and export—without exposing Grafana editing controls.

The same workspace will include a Compare mode. Compare mode allows up to five sites, substations, or main-substation scopes to be overlaid against one shared metric and time range.

### Primary user action

Select an operational scope, choose a time range, and understand its current and historical performance. When investigation requires context, switch to Compare and evaluate up to five scopes on the same chart and summary table.

### Success criteria

- Every active web-app scope resolves deterministically to the intended Grafana dashboard.
- Selecting a scope changes the dashboard content, not only the page label.
- Calendar, quick-range, timezone, refresh, and chart zoom actions change the actual query range.
- A URL can reproduce the selected scope, mode, metric, and time range.
- Up to five mixed scopes can be compared without confusing units or time alignment.
- Unmapped dashboards and unsupported panels are visible operational states, never silent fallbacks to mock data.

## 2. Confirmed product decisions

- The existing Sonergy visual language remains: precise, calm, industrial, light-first, and information-dense.
- Grafana viewer controls are in scope; dashboard editing and dashboard-building controls are not.
- Web-app `Post` names map to Grafana `Substation` dashboard names.
- Comparison lives inside Monitoring & Trends, rather than being a separate primary experience.
- Compare mode accepts mixed scope types and has a maximum of five selected scopes.
- Grafana authentication remains server-side. Tokens must never be sent to the browser.

## 3. Current-state findings

The current code provides a useful starting point but does not yet satisfy the requested behavior:

- `/monitoring/trends` classifies records into Sites, Substations, and Main Substation using name rules.
- The current selector contains approximately 49 site names, 23 `Post` substations, and 11 `JK` main-substation entries in mock data.
- Current quick ranges are visual state only; `timeRange` is not passed to `/monitoring/trends`.
- The trend request currently omits the API's supported `from` and `to` parameters.
- Resolution is only partially mapped and the chart is limited to 48 points.
- The main trend view mixes live results with mock KPI, top-consumer, and power-quality content.
- `/monitoring/comparison` is a static “Coming Soon” placeholder.
- The repository contains `factory-overview` and `production-site` Grafana exports.
- The `production-site` dashboard uses a `site_id` Grafana variable and explicitly excludes names containing `Post`, `JK`, and `Sub_main`.
- The backend can fetch metadata for a known Grafana UID and proxy datasource queries, but it cannot yet securely list/search dashboards or resolve a scope name to a UID.

Mock data should not remain visible as if it were live data after this redesign. Development fixtures may remain available behind an explicit development flag.

## 4. Design direction

### Visual lane

**Color strategy:** Restrained. Blue indicates selection and primary interaction. Green, amber, and red remain reserved for real operational state. Comparison series receive a stable, color-blind-conscious palette and are not reused as status colors.

**Scene sentence:** An energy manager reviews the page on a desktop monitor in a brightly lit control room or office, focused on identifying a load change quickly without losing context.

**Interaction references:**

- Grafana: time picker, refresh model, drag-to-zoom, legend interactions, panel inspection.
- Datadog: multi-entity comparison and stable series identity.
- Linear: compact toolbar hierarchy, keyboard clarity, and restrained state transitions.

### Product styling rules

- Preserve the current single sans-serif UI family and compact type scale.
- Use one quiet page surface with bounded sections; avoid nested card grids.
- Put operational controls in one persistent toolbar, not several disconnected control cards.
- Use 6–14 px radii for controls and sections; reserve pills for tags and compact segmented modes.
- Motion is limited to 150–250 ms state transitions, chart updates, popovers, and loading feedback.
- All motion has a reduced-motion alternative.
- Body text and controls target WCAG AA contrast; status cannot depend on color alone.

## 5. Information architecture

### Primary modes

1. **Dashboard** — one selected scope, with the matched Grafana dashboard's viewer panels represented natively in Sonergy.
2. **Compare** — two to five selected scopes overlaid for one compatible metric and time range.

The mode belongs in the page toolbar and persists in the URL. It is not a separate navigation destination.

### Proposed desktop structure

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ Monitoring & Trends        [Dashboard | Compare]      Mapping/Live status   │
├─────────────────────────────────────────────────────────────────────────────┤
│ Scope picker │ Dashboard variable(s) │ Time range ▾ │ Refresh ▾ │ Refresh ↻ │
│              │ Metric/interval when applicable │ Timezone ▾ │ More ▾        │
├─────────────────────────────────────────────────────────────────────────────┤
│ Breadcrumb / selected scopes / exact absolute range / data freshness       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│ Dashboard mode: matched Grafana panel layout                               │
│ or                                                                          │
│ Compare mode: primary overlay chart + comparison statistics + data table   │
│                                                                             │
├─────────────────────────────────────────────────────────────────────────────┤
│ Query errors, unsupported-panel notices, or empty-state guidance           │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Hierarchy

- The selected scope and time range are the strongest context.
- The primary chart or highest-priority Grafana panel receives the most area.
- KPIs support the chart; they do not become oversized hero metrics.
- Mapping status, freshness, query warnings, and partial failures stay visible but quiet.
- The existing page-local 290 px right selector is replaced by a searchable scope popover/drawer. This returns horizontal space to charts and makes multi-select possible.

## 6. Scope and dashboard selection

### Scope model

Use a single normalized domain type throughout the frontend:

```ts
type MonitoringScopeType = 'factory' | 'site' | 'substation' | 'main_substation'

interface MonitoringScope {
  id: number | string
  type: MonitoringScopeType
  displayName: string
  normalizedName: string
  targetId?: number
  grafanaDashboardUid?: string
  grafanaDashboardTitle?: string
  mappingStatus: 'matched' | 'ambiguous' | 'unmapped' | 'unavailable'
}
```

### Scope picker behavior

- Trigger label shows the selected scope in Dashboard mode and `N scopes` in Compare mode.
- Popover groups results into Factory, Sites, Substations, and Main Substation.
- Search is case-insensitive and ignores repeated whitespace, `_`, and `-` differences.
- Rows show scope type, operational status, mapping status, and optional location.
- Dashboard mode is single-select.
- Compare mode uses checkboxes and a sticky `Compare selected (N/5)` action.
- A sixth selection is blocked with direct guidance: `You can compare up to 5 scopes.`
- The current choice remains visible when search returns no other matches.

## 7. Grafana dashboard matching contract

Dashboard matching must occur on the backend because dashboard discovery requires the Grafana service token.

### Normalization

Apply the same normalization to web-app names and Grafana dashboard titles:

1. Trim leading and trailing whitespace.
2. Apply Unicode normalization.
3. Convert to case-folded lowercase.
4. Replace `_` and `-` with spaces.
5. Collapse repeated whitespace.
6. Preserve letter suffixes such as `10A` as part of the identifier.

### Explicit alias rule

For `substation` scopes only, replace the leading web-app token `post` with `substation` before matching.

| Web-app scope | Expected Grafana title | Normalized match key |
|---|---|---|
| `Post 1` | `Substation 1` | `substation 1` |
| `Post 10A` / `Post 10a` | `Substation 10A` | `substation 10a` |
| `Post 14B` | `Substation 14B` | `substation 14b` |

### Matching order

1. Explicit administrator mapping stored by stable scope ID.
2. Exact normalized alias match (`Post` → `Substation`).
3. Exact normalized title match.
4. Approved mapping registry entry committed with the application.
5. Otherwise mark the scope `unmapped`.

Do not use fuzzy matching automatically. A fuzzy result can be returned as an administrator diagnostic suggestion, but must not silently select a possibly incorrect industrial dashboard.

### Scope-specific behavior

- **Factory:** map to `factory-overview`.
- **Production site:** use the `production-site` dashboard and pass its site ID through the Grafana `site_id` variable unless an explicit site-specific dashboard exists.
- **Substation/Post:** resolve the individual dashboard by the alias rule above.
- **Main substation/JK:** first attempt exact normalized title matching. Any title convention that differs from the web-app `JK …` name must be added as an explicit alias after dashboard discovery; it must not be guessed.
- **Sub_main:** classify explicitly as `main_substation` rather than allowing it to disappear from all selector groups.

### Required backend discovery response

Expose a sanitized, permission-protected endpoint such as:

```text
GET /monitoring/grafana/dashboard-directory
```

Return only UID, title, URL path, tags, variable names, supported time settings, refresh options, and summarized panel metadata. Never return datasource credentials, Grafana tokens, raw secure headers, or secrets embedded in panel JSON.

Cache the directory briefly (recommended: 60 seconds) and provide an administrative cache refresh path. Normal viewer refresh must not re-scan the full Grafana directory.

## 8. Grafana viewer-control parity

The controls below are part of the shared workspace toolbar. A control appears only when it is meaningful for the selected dashboard or chart.

### Time range picker

The time-range trigger displays a readable relative label and the exact absolute range on hover/focus.

The popover contains:

- **Quick ranges:** Last 5m, 15m, 30m, 1h, 3h, 6h, 12h, 24h, 2d, 7d, 30d, and 90d.
- **Calendar ranges:** Today, Yesterday, This week, This month, and This year.
- **Absolute range:** two calendars, From/To date fields, From/To time fields, and Apply/Cancel.
- **Recently used:** the five most recent ranges stored locally per user/browser.
- **Timezone:** Browser time, UTC, and the dashboard-configured timezone when present.

Calendar behavior:

- Desktop shows two adjacent months; narrower layouts show one month.
- Keyboard navigation supports arrow keys, Page Up/Down, Home/End, Enter, and Escape.
- The range is not queried until Apply, except for quick-range selections.
- Invalid or reversed ranges are blocked inline.
- Display labels use the selected timezone; API values use ISO 8601 UTC timestamps.
- The selected range is encoded in `from` and `to` URL parameters.

### Refresh controls

- Manual refresh button with visible pending and last-refreshed state.
- Auto-refresh menu: Off, 5s, 10s, 30s, 1m, 5m, 15m, 30m, and 1h.
- Auto-refresh pauses when the tab is hidden and resumes with one immediate refresh when visible.
- Auto-refresh is disabled for fixed historical absolute ranges unless the user explicitly enables it.
- Requests are cancelled when scope, range, or metric changes.
- No overlapping refresh requests.

### Resolution / interval

- Default is `Auto`, calculated from time span and chart pixel width.
- Manual options: raw, 1s, 5s, 10s, 30s, 1m, 5m, 15m, 30m, 1h, 6h, and 1d, limited by backend support.
- The UI explains when a requested resolution is promoted to a coarser interval to protect performance.
- The target is roughly 500–1,000 points per series and a hard backend limit of 2,000 points per series.

### Chart and panel viewer actions

- Drag across a time-series chart to zoom into that interval.
- `Back` and `Reset zoom` restore prior ranges.
- Crosshair and synchronized hover across compatible time-series panels.
- Tooltip modes: Single series and All series.
- Legend show/hide, series toggle, and isolate-one-series interaction.
- Panel fullscreen.
- View data table.
- Download current panel data as CSV using the active range, timezone, filters, and resolution.
- Copy a link to the current view.
- Open the corresponding dashboard or panel in Grafana, subject to user access.
- Panel/query errors offer Retry and technical details without exposing secrets.

Grafana share snapshots, annotations, alert editing, panel editing, dashboard variables intended only for authors, and dashboard JSON editing are out of scope.

## 9. Dashboard mode

### Source of truth

The resolved Grafana dashboard supplies:

- Panel order and relative layout.
- Panel title and description.
- Panel visualization type.
- Query targets and dashboard variables.
- Units, decimals, min/max, thresholds, and color rules.
- Dashboard default time range, timezone, and refresh interval.

Sonergy renders the panels natively so the experience remains part of the web app rather than embedding the entire Grafana interface.

### Initial supported panel types

The repository already demonstrates timeseries, stat, gauge, bar gauge, and pie data. The implementation should formalize renderers for:

- Time series / area / line.
- Stat / KPI.
- Gauge.
- Bar gauge.
- Bar chart.
- Pie/donut.
- Table.

An unknown panel type is not dropped. Render an `Unsupported Grafana panel` placeholder containing panel title, type, and an `Open in Grafana` action. Track unsupported types so parity can be extended deliberately.

### Dashboard variables

- Viewer-relevant Grafana variables appear between the scope picker and time picker.
- The `production-site` `site_id` variable is controlled by the selected Sonergy site and is not shown as a duplicate selector.
- Hidden, constant, datasource, and authoring-only variables remain hidden.
- Ad hoc filters are out of scope unless a production dashboard already depends on one for viewer operation.

## 10. Compare mode

### Selection rules

- Minimum two and maximum five scopes.
- Mixed types are allowed: site, substation, and main substation.
- Factory-wide comparison may be added only if its metric definition is compatible with the selected entities.
- A scope retains the same stable series color everywhere in the compare view.
- Removed scopes can be restored through Undo until the next query-changing action.

### Metric compatibility

Comparison uses canonical metrics rather than panel titles:

- Active power (kW).
- Energy (kWh).
- Demand (kW), when available.
- Voltage (V/kV), when available across all selected scopes.
- Current (A), when available across all selected scopes.
- Power factor.
- Frequency (Hz).
- Load factor (%), when supported.

The metric menu shows availability across selected scopes. Metrics missing from any scope are disabled by default with an explanation. An optional `Show partial series` switch may enable them while clearly identifying missing scopes.

Never overlay incompatible dimensions, such as kW and kWh, on one axis.

### Compare layout

1. Compact selected-scope chips with type and mapping state.
2. Shared metric, time, timezone, refresh, and interval toolbar.
3. Primary synchronized overlay chart.
4. Summary strip: latest, average, minimum, maximum, total where meaningful, and change over range.
5. Ranked comparison table with one row per scope.

The table columns are: Scope, Type, Latest, Average, Peak, Minimum, Change, Data coverage, and Last sample. Columns use the active metric's unit and can sort without re-querying.

### Time alignment

- All comparison series use one absolute UTC range and one bucket interval.
- Missing buckets remain gaps; do not interpolate operational telemetry by default.
- Tooltip timestamps display in the selected timezone.
- Coverage percentage and last-sample age make sparse/stale series visible.
- Loading or failure of one series does not remove successful series.

## 11. URL and state model

The complete analytical view must be shareable and restorable:

```text
/monitoring/trends
  ?mode=dashboard|compare
  &scopes=site:17,substation:31
  &metric=active_power
  &from=now-6h
  &to=now
  &tz=browser
  &interval=auto
  &refresh=30s
```

Rules:

- URL query state is authoritative after initial load.
- Invalid or inaccessible scope IDs are removed with a visible notice.
- User defaults may seed missing parameters but must not overwrite a shared URL.
- Compare selections persist through a mode switch during the session.
- Local storage may remember recent ranges and last-used mode, not Grafana credentials or raw query payloads.

## 12. Loading, empty, error, and edge states

| State | Required treatment |
|---|---|
| Directory loading | Scope-picker skeleton rows; existing chart remains visible when possible. |
| Dashboard resolving | Inline `Matching Grafana dashboard…` status near the scope context. |
| Matched | Quiet check status with exact Grafana dashboard title available in details. |
| Unmapped scope | Explain that no dashboard title matched; show expected normalized title and contact/admin guidance. Never show mock values. |
| Ambiguous match | List candidate titles for an administrator; viewer cannot guess between them. |
| Grafana unavailable | Preserve the selected scope and time state; show Retry and connection details. |
| No telemetry | Keep axes/range context and explain that no samples exist in the selected interval. |
| Partial panel failure | Successful panels remain usable; failed panel gets its own retry state. |
| Compare has fewer than two scopes | Guided empty state with the scope picker open action. |
| Compare partial failure | Render successful series and identify failed scopes in chart legend and table. |
| Stale data | Show last sample and age; do not label stale data as Live. |
| Unsupported Grafana panel | Preserve position with type/title and Open in Grafana. |
| Permission denied | Explain whether the Sonergy scope or Grafana dashboard is inaccessible. |
| Excessive range/detail | Promote interval or request confirmation before an expensive raw query. |

Loading uses skeletons shaped like the resulting content. Do not replace the entire page with a centered spinner during refresh.

## 13. Responsive behavior

### Desktop (≥ 1200 px)

- Full two-row toolbar when necessary.
- Dashboard honors the Grafana panel grid within the available width.
- Compare chart and table use the full content width.

### Tablet (768–1199 px)

- Controls wrap by functional group.
- Scope picker and calendar use anchored popovers sized to the viewport.
- Multi-column dashboard panels reduce to two columns where panel semantics allow.

### Mobile (< 768 px)

- Header controls collapse into a sticky compact bar.
- Scope selection opens a bottom sheet.
- Calendar uses one month and full-width date/time fields.
- Dashboard panels stack in priority order.
- Compare chart permits horizontal legend scrolling, while the comparison table becomes a labeled row list.
- Touch targets are at least 44 × 44 px.

## 14. Accessibility and internationalization

- All controls are keyboard reachable with visible focus.
- Popovers and dialogs use correct focus trapping/restoration and Escape behavior.
- Charts provide an equivalent accessible data table and descriptive summary.
- Series use color plus label, marker shape, and line pattern where needed.
- Chart palette is checked against common color-vision deficiencies.
- Dates use locale-aware display while query values remain ISO 8601.
- Layout supports longer translated labels without truncating critical meaning.
- Live refresh announcements are polite and do not repeatedly interrupt screen readers.
- Reduced-motion mode disables pulsing and animated chart transitions.

## 15. Proposed technical structure

Keep the route component thin and move behavior into focused modules:

```text
frontend/app/(monitoring)/monitoring/trends/page.tsx
frontend/components/monitoring/trends/
  TrendsWorkspace.tsx
  TrendsToolbar.tsx
  ScopePicker.tsx
  TimeRangePicker.tsx
  RefreshControl.tsx
  DashboardVariableControls.tsx
  GrafanaDashboardView.tsx
  GrafanaPanelRenderer.tsx
  CompareWorkspace.tsx
  ComparisonChart.tsx
  ComparisonSummary.tsx
  ComparisonTable.tsx
  MappingStatus.tsx
  states/
frontend/lib/
  grafanaDashboardDirectoryApi.ts
  grafanaDashboardMatcher.ts
  monitoringScope.ts
  trendQueryState.ts
  timeRange.ts
  comparisonApi.ts
```

Backend additions:

```text
backend/app/services/grafana.py
  - sanitized dashboard search/directory
  - metadata cache
  - server-side variable interpolation/validation

backend/app/services/grafana_dashboard_matcher.py
  - normalization and deterministic alias matching

backend/app/api/routes/monitoring.py
  - dashboard directory endpoint
  - resolve endpoint or resolved mapping in scope response
  - optional batch comparison endpoint
```

### Recommended query strategy

- Extend `fetchMonitoringTrends` to send `from`, `to`, and the calculated resolution.
- Prefer one batch comparison endpoint to five unrelated browser requests. The backend can enforce permissions, align buckets, return per-series errors, and cap cost consistently.
- Cancel obsolete requests using `AbortController`.
- Cache stable dashboard metadata separately from time-sensitive telemetry.
- Do not cache live query results beyond their refresh interval.
- Preserve Grafana units, thresholds, and transformations in a sanitized panel-view model.

## 16. Implementation phases

### Phase 1 — Mapping and data contracts

- Add secure Grafana dashboard directory discovery.
- Implement normalized matching and the `Post` → `Substation` alias.
- Define explicit handling for production-site variables, JK names, and `Sub_main`.
- Add mapping diagnostics and tests.
- Extend trend APIs/client calls with real `from`, `to`, and resolution values.

**Exit condition:** Every active scope reports matched, unmapped, or ambiguous deterministically; no scope silently loads the wrong dashboard.

### Phase 2 — Shared viewer toolbar

- Implement URL-backed mode, scope, time, timezone, interval, and refresh state.
- Build the calendar/absolute range picker and quick ranges.
- Add manual and auto-refresh with cancellation and visibility handling.
- Add copy-link behavior.

**Exit condition:** Reloading or sharing a URL restores the same query context, and every time control changes actual API requests.

### Phase 3 — Native dashboard rendering

- Convert Grafana metadata into a sanitized view model.
- Implement supported panel renderers and responsive panel layout.
- Add fullscreen, synchronized hover, legend controls, view data, CSV export, zoom, and Open in Grafana.
- Remove normal-path mock telemetry.

**Exit condition:** Factory, production-site, and representative substation dashboards match their Grafana panel structure and viewer behavior.

### Phase 4 — Compare mode

- Build multi-scope picker and five-scope limit.
- Add canonical metric availability and unit validation.
- Implement batch-aligned queries, overlay chart, summary strip, and table.
- Add partial-series and coverage states.
- Redirect or retire `/monitoring/comparison` in favor of `?mode=compare`.

**Exit condition:** Two to five mixed scopes can be compared reliably with a shared range, interval, metric, and timezone.

### Phase 5 — Hardening and parity QA

- Keyboard, screen-reader, contrast, reduced-motion, and touch testing.
- Test timezones, DST boundaries, future dates, large ranges, and stale data.
- Validate dashboard names against the live Grafana directory.
- Load-test refresh intervals and five-series comparisons.
- Compare representative screens side-by-side with Grafana.

## 17. Acceptance criteria

### Dashboard matching

- `Post 1` resolves to the dashboard titled `Substation 1`.
- `Post 10A`, regardless of the letter's case in the web app, resolves to `Substation 10A`.
- Exact normalized site and main-substation titles resolve without case or separator sensitivity.
- Duplicate normalized titles produce an ambiguous state rather than choosing the first result.
- An unmapped scope never displays another scope's data or mock data.

### Viewer controls

- Quick and calendar ranges send the corresponding absolute `from` and `to` query values.
- The selected timezone changes display only and does not shift the underlying instant.
- Manual refresh cancels stale requests; auto-refresh never overlaps requests.
- Drag zoom updates the URL and can be undone/reset.
- CSV export reflects the current scope, time, filters, and interval.
- Viewer controls do not expose Grafana edit actions or credentials.

### Compare mode

- Compare cannot run with fewer than two scopes or more than five.
- Mixed scope types can be selected.
- Only dimensionally compatible series share an axis.
- All series use the same time buckets and selected timezone.
- One failed series does not fail the entire comparison.
- Data coverage and stale/missing samples are visible.

### Quality

- No normal production state uses mock telemetry.
- All essential interactions work with keyboard only.
- Desktop, tablet, and mobile layouts preserve the primary chart and scope/time context.
- Viewer errors are actionable and do not expose secrets or raw secure query content.

## 18. Testing plan

### Unit tests

- Name normalization, suffix preservation, and separator handling.
- `Post` → `Substation` aliases.
- Exact, ambiguous, and unmapped resolution.
- Relative/absolute range conversion and timezone formatting.
- Auto interval selection and maximum-point enforcement.
- Unit compatibility and comparison metric availability.

### Integration tests

- Grafana directory authentication and response sanitization.
- Production-site `site_id` variable binding.
- Substation dashboard resolution by title.
- URL state restoration.
- Abort/cancellation behavior during rapid scope changes.
- Partial comparison response handling.

### End-to-end tests

- Select a site and verify its matched dashboard/panels.
- Select `Post 10A` and verify `Substation 10A` mapping.
- Choose an absolute calendar range and confirm query timestamps.
- Enable/disable auto-refresh.
- Zoom and reset a chart.
- Compare five mixed scopes, remove one, and export CSV.
- Exercise unmapped, empty, stale, partial-failure, and Grafana-offline states.

## 19. Implementation references

During implementation, the most relevant Impeccable guidance will be:

- `layout.md` for the dense responsive workspace and panel grid.
- `harden.md` for partial failures, timezones, stale data, and edge cases.
- `adapt.md` for the toolbar, calendar, chart, and comparison table on smaller screens.
- `optimize.md` for cancellation, refresh cadence, metadata caching, and chart point limits.
- `clarify.md` for mapping, empty, and error-state language.

## 20. Remaining implementation-time verification

Before coding scope-to-dashboard fixtures, query the authenticated Grafana directory and record the exact UIDs/titles for all active `Substation …`, `JK …`, and main-substation dashboards. The naming rule for `Post` entries is confirmed; any non-identical JK/main-substation naming pattern must be captured as explicit aliases rather than inferred.
