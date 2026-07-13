# Backend Unreachable Fix Report

Date: 2026-07-01

## 1. Root Cause

The backend was not actually down. `http://127.0.0.1:8000` responds to `/health` and `/docs`, but the live listener on port 8000 rejects browser preflight requests from the frontend origin `http://localhost:3001`:

```text
OPTIONS http://127.0.0.1:8000/health
Origin: http://localhost:3001
Result: 400 Disallowed CORS origin
```

That CORS failure is what the frontend surfaces as "Backend unreachable".

The checked source app allows `http://localhost:3001`, and an in-process FastAPI check accepts that origin. The live 8000 process appears stale or protected and could not be safely reclaimed without risking unrelated services. To avoid killing Grafana or touching database services, I started the current backend on `127.0.0.1:8001` and restarted the frontend on port 3001 with a process-only API base override to `http://127.0.0.1:8001`.

## 2. Ports and Processes Found

```text
3000: Grafana, PID 23400, left running
3001: Frontend dev server, PID 25816
8000: Existing stale/protected listener, PID 20852 in the latest check
8001: Current backend uvicorn server, PID 21248
```

Earlier `netstat -abno` output associated port 8000 with protected/system-owned entries, including `postgres.exe`/`System` labels. I did not kill it.

## 3. Effective Frontend Backend URL

Source/default configuration:

```text
frontend/.env.local: NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
frontend/lib/api.ts fallback: http://127.0.0.1:8000
frontend/next.config.ts: no proxy/rewrite
```

Current running frontend process:

```text
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8001
```

The compiled `.next` chunks for the running dev server include `http://127.0.0.1:8001`.

## 4. Backend Startup Result

Started current backend safely on:

```text
http://127.0.0.1:8001
```

I did not stop Grafana on port 3000. I did not kill the stale/protected 8000 listener.

## 5. Backend Health and Docs Result

```text
GET http://127.0.0.1:8001/health -> 200 OK, {"status":"ok"}
GET http://127.0.0.1:8001/docs -> 200 OK
GET http://127.0.0.1:8001/monitoring/health without app auth -> 401 Not authenticated
```

The 401 is expected for protected monitoring endpoints without an app bearer token.

## 6. CORS Status

Current backend on 8001 allows the frontend origin:

```text
OPTIONS http://127.0.0.1:8001/health
Origin: http://localhost:3001
Result: 200 OK
Access-Control-Allow-Origin: http://localhost:3001
```

The stale 8000 listener still rejects that origin:

```text
OPTIONS http://127.0.0.1:8000/health
Origin: http://localhost:3001
Result: 400 Disallowed CORS origin
```

## 7. Frontend Page Result

HTTP smoke checks:

```text
GET http://localhost:3001/login -> 200
GET http://localhost:3001/monitoring -> 307 redirect to /login when unauthenticated
GET http://localhost:3001/monitoring/grafana-test -> 307 redirect to /login when unauthenticated
```

This confirms the frontend server is reachable and route protection is active.

## 8. Grafana Test Endpoint Result

Unauthenticated backend endpoint check:

```text
GET http://127.0.0.1:8001/monitoring/grafana/test-dashboard?uid=webapp-api-test-mock
Result: 401 Not authenticated
```

This is expected without an app bearer token.

Seeded demo users could log in, but the accounts I tested were denied the monitoring endpoints with:

```text
403 Insufficient permissions
```

I did not change RBAC, user records, database schema, or data.

## 9. Environment Variables Needed

Current shell state:

```text
GRAFANA_URL=http://localhost:3000
GRAFANA_TOKEN is set
```

The token value was not printed.

If starting a fresh backend terminal, set these first:

```powershell
$env:GRAFANA_URL="http://localhost:3000"
$env:GRAFANA_TOKEN="PASTE_SERVICE_ACCOUNT_TOKEN_HERE"
```

## 10. Validation

Focused backend tests:

```text
tests/test_grafana_api_test.py .....
tests/test_grafana_service.py ...
8 passed, 1 warning in 0.52s
```

Frontend build was not rerun because no frontend source code was changed during this fix pass.

## 11. Files Changed

Created:

```text
backend_unreachable_fix_report.md
```

No `.env` files were edited.

There was already an uncommitted modification in `backend/app/main.py` when checked; I did not revert it. Its current CORS source includes `http://localhost:3001` and `http://127.0.0.1:3001`.

## 12. Safety Confirmations

```text
No database/schema/data changes made.
No secrets or Grafana token printed.
No .env files changed.
No existing dashboards deleted or overwritten.
No datasources changed.
No packages installed.
No commits made.
No pushes made.
Grafana on port 3000 was not killed.
```
