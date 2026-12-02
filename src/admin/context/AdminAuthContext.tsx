import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { errorMessage, onUnauthorized, setCsrfToken } from '../../shared/api/client'
import {
  getAdminSession,
  loginAdmin,
  logoutAdmin,
  type AdminSession,
  type AdminUser,
} from '../services/adminAuthService'

export type AdminAuthStatus = 'checking' | 'authenticated' | 'unauthenticated'

interface AdminAuthContextValue {
  status: AdminAuthStatus
  user: AdminUser | null
  permissions: string[]
  bootError: string | null
  login: (email: string, password: string) => Promise<AdminSession>
  logout: () => Promise<void>
  retrySession: () => Promise<void>
  hasPermission: (permission: string) => boolean
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null)

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AdminAuthStatus>('checking')
  const [session, setSession] = useState<AdminSession | null>(null)
  const [bootError, setBootError] = useState<string | null>(null)

  const checkSession = useCallback(async () => {
    setStatus('checking')
    setBootError(null)
    try {
      const current = await getAdminSession()
      if (current) {
        setSession(current)
        setStatus('authenticated')
      } else {
        setSession(null)
        setStatus('unauthenticated')
      }
    } catch (err) {
      setSession(null)
      setBootError(errorMessage(err))
      setStatus('unauthenticated')
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    getAdminSession()
      .then((current) => {
        if (cancelled) return
        if (current) {
          setSession(current)
          setStatus('authenticated')
        } else {
          setSession(null)
          setStatus('unauthenticated')
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setSession(null)
        setBootError(errorMessage(err))
        setStatus('unauthenticated')
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    onUnauthorized('admin', () => {
      setCsrfToken('admin', null)
      setSession(null)
      setStatus('unauthenticated')
    })
    return () => onUnauthorized('admin', null)
  }, [])

  const login = useCallback(async (email: string, password: string): Promise<AdminSession> => {
    const next = await loginAdmin(email, password)
    setSession(next)
    setBootError(null)
    setStatus('authenticated')
    return next
  }, [])

  const logout = useCallback(async (): Promise<void> => {
    await logoutAdmin()
    setSession(null)
    setStatus('unauthenticated')
  }, [])

  const hasPermission = useCallback(
    (permission: string) => Boolean(session?.permissions.includes(permission)),
    [session]
  )

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      status,
      user: session?.user ?? null,
      permissions: session?.permissions ?? [],
      bootError,
      login,
      logout,
      retrySession: checkSession,
      hasPermission,
    }),
    [status, session, bootError, login, logout, checkSession, hasPermission]
  )

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext)
  if (!ctx) throw new Error('useAdminAuth must be used inside <AdminAuthProvider>')
  return ctx
}
