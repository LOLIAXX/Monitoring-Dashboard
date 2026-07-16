import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { getToken, removeToken } from '@/lib/auth'
import { apiFetch } from '@/lib/api'

export interface UserInfo {
  id: number
  email: string
  full_name?: string | null
  is_superuser: boolean
  permissions: string[]
  roles?: string[]
  factories?: Array<{
    id: number
    code: string
    name: string
    is_active: boolean
  }>
  monitoring_sites?: Array<{
    user_id: number
    monitoring_site_id: number
    site_name: string
    access_level: string
    is_default: boolean
    granted_at: string
  }>
  site_scoped?: boolean
}

export function useAuthGuard(requireAdmin: boolean = false) {
  const router = useRouter()
  const [user, setUser] = useState<UserInfo | null>(null)
  const [denied, setDenied] = useState(false)

  useEffect(() => {
    const token = getToken()
    if (!token) {
      removeToken()
      router.replace('/login')
      return
    }

    apiFetch<UserInfo>('/auth/me', {}, token)
      .then(u => {
        if (requireAdmin) {
          const hasAccess = u.is_superuser || u.permissions?.includes('admin.access')
          if (!hasAccess) {
            setDenied(true)
            return
          }
        }
        setUser(u)
      })
      .catch(() => {
        removeToken()
        router.replace('/login')
      })
  }, [router, requireAdmin])

  return { user, denied, logout: () => { removeToken(); router.push('/login') } }
}
