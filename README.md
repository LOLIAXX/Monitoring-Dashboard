# Monitoring-Dashboard

Sonergy Energy Monitoring Dashboard.

## Start the full application

From the repository root, run:

    .\solico-start.ps1

The launcher starts the API on 127.0.0.1:8010, waits for its identified
health response, starts Next.js on 127.0.0.1:3010, and then verifies that the
frontend same-origin /api/backend proxy reaches that API. If either port is
occupied by the wrong process or either health check fails, startup stops with
the relevant log path instead of leaving a disconnected frontend running.

Override ports when needed:

    .\solico-start.ps1 -BackendPort 8011 -FrontendPort 3011

BACKEND_URL is intentionally server-only. Frontend browser code always uses
the same-origin /api/backend path, which avoids browser CORS and stale
NEXT_PUBLIC configuration problems.
