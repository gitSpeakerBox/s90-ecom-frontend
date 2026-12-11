/**
 * Customer profile API (the signed-in customer's own account record).
 *
 * The server identifies the customer from the HttpOnly session cookie only;
 * no customer ID is ever sent from the browser. State-changing requests carry
 * the in-memory CSRF token (added by apiRequest). Nothing is cached in
 * browser storage.
 *
 * Endpoints (s90ecom-backend, /api/account — session + CSRF required):
 *   GET   /api/account/profile   → { data: ApiProfile }
 *   PATCH /api/account/profile   { firstName?, lastName?, phone? } → { data: ApiProfile }
 *   POST  /api/account/password  { currentPassword, newPassword } → 204
 *
 * These three endpoints are not on the server yet. Until they are, a 404 is
 * reported as ProfileApiUnavailable, so the page can fall back to the
 * signed-in user from GET /api/auth/me (AuthContext) and say plainly that
 * editing is not available, instead of pretending a change was saved.
 */

import { ApiError, apiRequest } from '../../shared/api/client'
import type { SignInMethod } from '../../shared/types/auth'

/** Profile as the server returns it. */
export interface ApiProfile {
  id: string
  firstName: string
  lastName?: string
  email?: string
  phone?: { dialCode: string; number: string; e164?: string }
  createdAt?: string
  emailVerified?: boolean
  phoneVerified?: boolean
  signInMethods?: SignInMethod[]
  /** False for accounts that only sign in with Google or a phone code. */
  hasPassword?: boolean
}

export interface ProfileUpdateRequest {
  firstName?: string
  lastName?: string
  phone?: { dialCode: string; number: string }
}

export interface PasswordChangeRequest {
  currentPassword: string
  newPassword: string
}

/** The endpoint does not exist on the server (yet). */
export class ProfileApiUnavailable extends Error {
  constructor() {
    super('PROFILE_API_UNAVAILABLE')
    this.name = 'ProfileApiUnavailable'
  }
}

function unavailableOr(err: unknown): unknown {
  return err instanceof ApiError && (err.status === 404 || err.status === 405) ? new ProfileApiUnavailable() : err
}

export const profileService = {
  async fetchProfile(signal?: AbortSignal): Promise<ApiProfile> {
    try {
      const res = await apiRequest<{ data: ApiProfile }>('/api/account/profile', { signal })
      return res.data
    } catch (err) {
      throw unavailableOr(err)
    }
  },

  async updateProfile(body: ProfileUpdateRequest): Promise<ApiProfile> {
    try {
      const res = await apiRequest<{ data: ApiProfile }>('/api/account/profile', { method: 'PATCH', body })
      return res.data
    } catch (err) {
      throw unavailableOr(err)
    }
  },

  async changePassword(body: PasswordChangeRequest): Promise<void> {
    try {
      await apiRequest<void>('/api/account/password', { method: 'POST', body })
    } catch (err) {
      throw unavailableOr(err)
    }
  },
}
