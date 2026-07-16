import type { NextConfig } from 'next'

function getBackendUrl(): string {
  // BACKEND_URL is server-only. Browser code always calls /api/backend, so a
  // stale NEXT_PUBLIC_* value can no longer disconnect a built frontend.
  const configured = process.env.BACKEND_URL?.trim() || 'http://127.0.0.1:8010'
  const url = new URL(configured)

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('BACKEND_URL must use http:// or https://')
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error('BACKEND_URL must be an origin without a path, query, or hash')
  }

  return url.origin
}

const backendUrl = getBackendUrl()

const nextConfig: NextConfig = {
  // The FastAPI admin collection endpoints are defined with trailing slashes
  // (for example, /users/). Preserve those paths through the same-origin
  // rewrite so Next does not redirect to /users and make FastAPI redirect the
  // browser outside /api/backend, which would discard the Authorization header.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [{
      source: '/api/backend/:path*',
      destination: `${backendUrl}/:path*`,
    }]
  },
}

export default nextConfig
