import { ApiError, apiRequest, setCsrfToken } from '../../shared/api/client'
import type { ApiDataResponse } from '../../shared/api/productMapper'

export interface AdminUser {
  id: string
  firstName: string
  lastName?: string
  email?: string
  roles: string[]
}

export interface AdminSession {
  user: AdminUser
  csrfToken: string
  expiresAt: string
  absoluteExpiresAt: string
  permissions: string[]
}

/**
 * Restores an existing HttpOnly admin cookie session (if signed in) and recovers
 * its CSRF token into memory. Returns null when no session exists (401/403).
 */
export async function getAdminSession(): Promise<AdminSession | null> {
  try {
    const res = await apiRequest<ApiDataResponse<AdminSession>>('/api/admin/auth/me', {
      scope: 'admin',
    })
    setCsrfToken('admin', res.data.csrfToken)
    return res.data
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      setCsrfToken('admin', null)
      return null
    }
    throw err
  }
}

export async function loginAdmin(email: string, password: string): Promise<AdminSession> {
  const res = await apiRequest<ApiDataResponse<AdminSession>>('/api/admin/auth/login', {
    method: 'POST',
    body: { email: email.trim(), password },
    scope: 'admin',
  })
  setCsrfToken('admin', res.data.csrfToken)
  return res.data
}

export async function logoutAdmin(): Promise<void> {
  try {
    await apiRequest<void>('/api/admin/auth/logout', {
      method: 'POST',
      scope: 'admin',
    })
  } finally {
    setCsrfToken('admin', null)
  }
}
