# Grafana WebApp Safe API Test Report

## 1. Files changed

- `backend/app/core/config.py`
- `backend/app/api/routes/monitoring.py`
- `backend/app/schemas/monitoring.py`
- `backend/app/services/grafana.py`
- `backend/tests/test_grafana_api_test.py`
- `backend/tests/test_grafana_service.py`
- `frontend/lib/monitoringApi.ts`
- `frontend/app/(monitoring)/monitoring/grafana-test/page.tsx`
- `grafana_webapp_safe_api_test_report.md`

## 2. Backend endpoint added

Added:

```text
GET /monitoring/grafana/test-dashboard
```

Query parameter:

```text
uid=webapp-api-test-mock
```

Default UID:

```text
webapp-api-test-mock
```

The route uses the existing monitoring permission pattern:

```text
energy:read
```

## 3. Frontend test page added

Added:

```text
/monitoring/grafana-test
```

The page lives under the existing protected monitoring layout. It is not part of the CEO Factory Overview page.

## 4. Required env variables

The backend reads these optional environment variables:

```text
GRAFANA_URL
GRAFANA_TOKEN
```

They are not required at app startup. If either is missing, the endpoint returns a safe response:

```json
{
  "configured": false,
  "reachable": false,
  "message": "Grafana URL or token is not configured"
}
```

No `.env` file was edited.

## 5. Security rule

The Grafana token stays backend-only. The frontend sends only the app auth token to the backend through the existing API helper. The frontend does not read, store, or call with `GRAFANA_TOKEN`.

## 6. Grafana API call used

The backend performs one read-only Grafana API operation:

```text
GET {GRAFANA_URL}/api/dashboards/uid/{uid}
```

It sends:

```text
Authorization: Bearer {GRAFANA_TOKEN}
```

## 7. Sanitized data returned

The endpoint returns only:

- `configured`
- `reachable`
- `message`
- dashboard `uid`
- dashboard `title`
- dashboard relative `url`
- `panel_count`
- panel `id`
- panel `title`
- panel `type`
- panel `gridPos` with `x`, `y`, `w`, `h`
- panel datasource label

It does not return raw dashboard JSON, panel queries, targets, datasource objects, or the Grafana token.

## 8. How to test

1. Configure the backend environment with:

```text
GRAFANA_URL=https://your-grafana-host
GRAFANA_TOKEN=your-server-side-token
```

2. Start the backend and frontend.
3. Open:

```text
http://localhost:3000/monitoring/grafana-test
```

4. Use the default UID or enter another dashboard UID.
5. Click:

```text
Load dashboard metadata
```

Expected safe states:

- Missing env: page shows `Grafana URL or token is not configured`.
- Configured and dashboard exists: page shows dashboard metadata and panel cards.
- Dashboard missing: page shows a clear dashboard-not-found message.
- Unauthorized token: page shows a clear unauthorized/forbidden message.
- Connection failure: page shows a clear unreachable message.

## 9. Known limitations

- This is a metadata-only test. It does not fetch or render dashboard data series.
- Grafana iframes are not embedded.
- No Grafana write operations are available.
- The frontend displays only the dashboard URL returned by the backend summary.

## 10. No Grafana writes/deletes

Confirmed: no Grafana create, update, delete, datasource, or dashboard write endpoint was added.

## 11. No secrets printed/committed

Confirmed: no Grafana token value was printed, returned to the frontend, written to logs, or committed.

## 12. No database/env/schema/package changes

Confirmed:

- No database data was changed.
- No database schema or migration was changed.
- No existing env file was changed.
- No package was installed.
- No package manifest or lockfile was changed.

## 13. No commit/push

Confirmed: nothing was committed or pushed.
