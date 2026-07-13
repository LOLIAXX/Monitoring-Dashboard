
export const API_BASE_PATH = '/api/backend'

const EXPECTED_BACKEND_SERVICE = 'energy-monitoring-api'

interface BackendHealth {
  status?: unknown
  service?: unknown
}

export async function isBackendConnected(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(API_BASE_PATH + '/health', {
      cache: 'no-store',
      signal,
    })
    if (!response.ok) return false

    const health = await response.json() as BackendHealth
    return health.status === 'ok' && health.service === EXPECTED_BACKEND_SERVICE
  } catch {
    return false
  }
}

export async function apiLogin(
  email: string,
  password: string,
): Promise<{ access_token: string; token_type: string }> {
  const body = new URLSearchParams({ username: email, password })
  const res = await fetch(`${API_BASE_PATH}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Login failed' }))
    throw new Error((err as { detail?: string }).detail ?? 'Login failed')
  }
  return res.json()
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(`${API_BASE_PATH}${path}`, { ...options, headers })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }))
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  return res.json()
}
