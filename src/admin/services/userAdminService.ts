import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../shared/api/client'
import type { SignInMethod } from '../../shared/types/auth'
import { forgetReused, reuse } from './reuse'

/**
 * Admin › Users, backed by the Users API (the same MongoDB `users` collection
 * that registration and sign-in write to):
 * - GET   /api/admin/users?kind=customers|staff
 * - PATCH /api/admin/users/:id/status { status: 'active' | 'blocked' } (admin role)
 * - PATCH /api/admin/users/:id/role   { role: 'customer' | 'admin' }    (admin role)
 * Blocking is enforced by the server on every storefront request.
 */

export type SignInMethodLabel = 'Email' | 'Phone Number' | 'Google' | 'Apple'

export const SIGN_IN_LABELS: Record<SignInMethod, SignInMethodLabel> = {
  email: 'Email',
  phone: 'Phone Number',
  google: 'Google',
  apple: 'Apple',
}

export type UserKind = 'customers' | 'staff'
export type AccountStatus = 'active' | 'blocked'

export interface AdminUser {
  id: string
  name: string
  email: string | null
  /** "+974 55123456", or null when no phone is linked. */
  phone: string | null
  roles: string[]
  status: AccountStatus
  blocked: boolean
  signInMethods: SignInMethod[]
  /** Registration date (ISO). */
  createdAt: string | null
  lastLoginAt: string | null
}

interface AdminUserResponse {
  id: string
  name: string
  email: string | null
  phone: { dialCode: string; number: string } | null
  roles: string[]
  status: AccountStatus
  signInMethods: SignInMethod[]
  createdAt: string | null
  lastLoginAt: string | null
}

function toAdminUser(u: AdminUserResponse): AdminUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone ? `${u.phone.dialCode} ${u.phone.number}`.trim() : null,
    roles: u.roles,
    status: u.status,
    blocked: u.status === 'blocked',
    signInMethods: u.signInMethods.filter((m): m is SignInMethod => m in SIGN_IN_LABELS),
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  }
}

export async function listUsers(kind: UserKind): Promise<AdminUser[]> {
  const res = await apiRequest<{ data: AdminUserResponse[] }>(`/api/admin/users?kind=${kind}`, { scope: 'admin' })
  return res.data.map(toAdminUser)
}

/**
 * How many customer accounts there are, from the list's paging total (one
 * record is sent, not the whole list). Reused briefly between Dashboard visits.
 */
export function useCustomerCount(adminId: string): number | null {
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    let current = true
    reuse(`customer-count|${adminId}`, () =>
      apiRequest<{ pagination: { total: number } }>('/api/admin/users?kind=customers&limit=1', { scope: 'admin' }).then((r) => r.pagination.total)
    ).then(
      (total) => {
        if (current) setCount(total)
      },
      () => {
        // Shown as unknown ('—'), never as zero.
      }
    )
    return () => {
      current = false
    }
  }, [adminId])
  return count
}

/** Blocks or unblocks a customer account; returns the saved record. */
export async function setCustomerStatus(id: string, status: AccountStatus): Promise<AdminUser> {
  const res = await apiRequest<{ data: AdminUserResponse }>(`/api/admin/users/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    scope: 'admin',
    body: { status },
  })
  forgetReused()
  return toAdminUser(res.data)
}

export type AssignableRole = 'customer' | 'admin'

/** Makes an account Customer or Admin; resolves only once the server has saved it. */
export async function setUserRole(id: string, role: AssignableRole): Promise<AdminUser> {
  const res = await apiRequest<{ data: AdminUserResponse }>(`/api/admin/users/${encodeURIComponent(id)}/role`, {
    method: 'PATCH',
    scope: 'admin',
    body: { role },
  })
  forgetReused()
  return toAdminUser(res.data)
}

export interface AdminUsersState {
  users: AdminUser[]
  status: 'loading' | 'ready' | 'error'
  error: string | null
  reload: () => Promise<void>
}

/** Loads one user list from the server (on mount, and again on reload()). */
export function useAdminUsers(kind: UserKind): AdminUsersState {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [status, setStatus] = useState<AdminUsersState['status']>('loading')
  const [error, setError] = useState<string | null>(null)

  const apply = useCallback((result: Promise<AdminUser[]>, isCurrent: () => boolean = () => true) => {
    return result.then(
      (data) => {
        if (!isCurrent()) return
        setUsers(data)
        setStatus('ready')
        setError(null)
      },
      (err: unknown) => {
        if (!isCurrent()) return
        setStatus('error')
        setError(err instanceof Error ? err.message : 'Could not load users.')
      }
    )
  }, [])

  const reload = useCallback(() => apply(listUsers(kind)), [apply, kind])

  useEffect(() => {
    let current = true
    void apply(listUsers(kind), () => current)
    return () => {
      current = false
    }
  }, [apply, kind])

  return { users, status, error, reload }
}
