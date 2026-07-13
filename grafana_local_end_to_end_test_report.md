# Grafana Local End-to-End Test Report

## 1. Grafana URL detected

No Grafana URL was detected from local health checks.

Checked:

```text
http://localhost:3000/api/health
http://localhost:3001/api/health
```

Both health checks failed to return a response during this run.

## 2. Grafana service status

Grafana Windows service was found:

```text
Name: Grafana
DisplayName: Grafana
Status: Paused
```

`Start-Service -Name Grafana` failed. `Resume-Service -Name Grafana` returned successfully, but the service still reported `Paused` afterward and no listener appeared on ports `3000` or `3001`.

## 3. Token availability

`GRAFANA_TOKEN` was not available in this terminal session.

`GRAFANA_URL` was not available in this terminal session.

The token value was not printed.

## 4. Test dashboard existed or was created

Not checked. The flow stopped before Grafana API access because `GRAFANA_TOKEN` was missing.

No dashboard was created.

## 5. Dashboard UID/title

Target UID:

```text
webapp-api-test-mock
```

Target title:

```text
WebApp API Test - Mock Charts
```

The dashboard could not be verified in this run because Grafana API access was blocked.

## 6. Panel list

Not verified in this run.

Expected panels if the dashboard exists or is later created:

- `Mock Active Power Trend` / `timeseries`
- `Mock Energy Consumption` / `barchart` or `timeseries`

## 7. Backend endpoint test result

Not run. The flow stopped before backend startup because `GRAFANA_TOKEN` was missing and Grafana was not reachable.

Target backend endpoint:

```text
http://127.0.0.1:8000/monitoring/grafana/test-dashboard?uid=webapp-api-test-mock
```

## 8. Frontend page test result

Not run. The flow stopped before frontend startup because `GRAFANA_TOKEN` was missing and Grafana was not reachable.

Target frontend page:

```text
http://localhost:3001/monitoring/grafana-test
```

## 9. Backend focused test result

Not run in this blocked end-to-end flow. The user instruction says to stop if `GRAFANA_TOKEN` is missing.

## 10. Frontend build result

Not run in this blocked end-to-end flow. The user instruction says to stop if `GRAFANA_TOKEN` is missing.

## 11. URLs to open

Grafana dashboard, after Grafana is running and the dashboard exists:

```text
http://localhost:3000/d/webapp-api-test-mock
```

Web app Grafana test page, after backend/frontend are running:

```text
http://localhost:3001/monitoring/grafana-test
```

## 12. Blocker

The local E2E flow is blocked by:

1. `GRAFANA_TOKEN` is not set in this terminal session.
2. Grafana is not reachable on `localhost:3000` or `localhost:3001`.
3. Grafana service remains `Paused` after service control attempts.

Run this in PowerShell after Grafana is running:

```powershell
$env:GRAFANA_URL="http://localhost:3000"
$env:GRAFANA_TOKEN="PASTE_SERVICE_ACCOUNT_TOKEN_HERE"
```

If the Grafana service cannot be started from this terminal, start it from an elevated Windows PowerShell or Windows Services console.

## 13. No secrets printed

Confirmed: no token value was printed.

## 14. No env files changed

Confirmed: no `.env` files were changed.

## 15. No database/schema/data changes

Confirmed: no database, schema, or application data changes were made.

## 16. Nothing committed/pushed

Confirmed: nothing was committed or pushed.
