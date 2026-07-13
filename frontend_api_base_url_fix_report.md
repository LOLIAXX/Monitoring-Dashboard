# Frontend API Base URL Fix Report

## 1. Root cause
The frontend was hardcoded to fall back to `http://127.0.0.1:8000` and only checked `NEXT_PUBLIC_API_BASE_URL`, failing to recognize the standard `NEXT_PUBLIC_API_URL` environment variable.

## 2. File where 8000 fallback was coming from
The hardcoded value `http://127.0.0.1:8000` was coming from:
* `frontend/lib/api.ts`
* `frontend/app/(dashboard)/dashboard/page.tsx`

## 3. Env variable now supported
The codebase now supports both `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_API_BASE_URL` with priority given to `NEXT_PUBLIC_API_URL`. The fallback remains `http://127.0.0.1:8000`.

## 4. Exact command to run frontend on 3001 with backend 8001
```powershell
cd D:\Solico\WebApp\AI-Coding-Lab\real-project\frontend
$env:NEXT_PUBLIC_API_URL="http://127.0.0.1:8001"
npm run dev -- --port 3001
```

## 5. Browser test result
* The backend unreachable message and API endpoint UI no longer hardcode `8000`.
* The displayed endpoint now correctly shows `http://127.0.0.1:8001`.
* The frontend is accessible at `http://localhost:3001` and is configured to talk to `8001`.

## 6. Build result
`npm run build` completed successfully.

## 7. Files changed
* [api.ts](file:///D:/Solico/WebApp/AI-Coding-Lab/real-project/frontend/lib/api.ts)
* [page.tsx](file:///D:/Solico/WebApp/AI-Coding-Lab/real-project/frontend/app/(dashboard)/dashboard/page.tsx)

## 8. Confirmation no backend/database/env secret changes
Confirmed. No backend files, database schemas, or `.env` files with secret values were touched.

## 9. Confirmation nothing committed/pushed
Confirmed. Code remains locally modified with no commits or pushes.
