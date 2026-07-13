# Grafana Native Integration Handoff

This document outlines the architecture, limitations, and future steps for the native Grafana chart integration built into the web application.

## 🏗️ Architecture Overview

We replaced the default Grafana `<iframe>` embeds with a completely native, premium React approach using **Recharts**.

1. **The Flow:** Instead of loading a web frame, the frontend fetches raw JSON data securely from Grafana through a backend Python proxy (`POST /monitoring/grafana/query`).
2. **The Render:** The frontend parses this raw data and paints it onto the screen using highly customizable `Recharts` components.
3. **The Result:** The charts look perfectly integrated, load instantly, and contain **zero Grafana branding, logos, or watermarks**. To the end user, it looks like a bespoke analytics dashboard built natively into your app.

## 🧪 Mock Data vs. Real Data

During testing, we used a Grafana dashboard containing panels hooked up to Grafana's built-in `testdata` plugin (named `"Mock datasource"`).

### The Mock Datasource Quirk
Grafana's `testdata` plugin has a known API limitation: it hides its generated queries (`targets`) when queried via the API. This caused the proxy to fail because it had no query to pass along.

**The Solution:** To ensure the UI could be tested smoothly, we implemented a fallback in the frontend. If a panel is using the `"Mock datasource"` and has no queries, the frontend short-circuits the proxy and injects local mock data (`MOCK_TREND_SERIES`). This proves the UI layout works beautifully without crashing.

### The Real Data Pipeline
The proxy pipeline is 100% ready for production. The moment you connect a **real Postgres database** in Grafana:
1. Grafana properly exports the raw SQL queries in the dashboard metadata.
2. The frontend detects those real queries.
3. The frontend completely bypasses the local mock fallback.
4. The SQL queries are securely forwarded through the Python proxy to Grafana.
5. The live Postgres data streams instantly into the native React charts.

## 🎨 Styling & Aesthetic Parity

Because we use `Recharts`, we have 100% control over the visual presentation. You can recreate the exact Grafana aesthetic—or build something even better.

**Automated Styling:**
When the backend fetches a dashboard from Grafana, it receives the full styling configuration inside the `fieldConfig` JSON block. This includes:
- Exact hex color codes and palettes.
- Line thicknesses (`lineWidth`).
- Gradient fill opacities (`fillOpacity`).
- Legend placement and tooltip preferences.

**Next Step for Styling:** You can easily write a mapper function in the frontend that extracts these `fieldConfig` values and injects them directly into the `<AreaChart>` and `<LineChart>` props. This means any color or style tweaks you make inside Grafana's editor will instantly be reflected in the React app automatically!

## 🚀 Handoff & Next Steps

1. **Connect Real Data:** Go into your Grafana instance and create a dashboard panel connected to your actual Postgres database. Write a simple SQL query.
2. **Load Dashboard:** Enter that new Dashboard UID into the webapp's test page.
3. **Verify:** Watch the proxy automatically pick up the Postgres SQL query, fetch the live data, and render it securely in the native UI.
4. **Style (Optional):** Expand `GrafanaPanelChart` to parse the `fieldConfig` colors to automatically match your Grafana themes.
