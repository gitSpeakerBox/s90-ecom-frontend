/**
 * Authentication Service for S90 SPORT (storefront customers).
 *
 * Email + password sign-in, registration, sign-out and session restore use the
 * backend API (see s90ecom-backend/docs/AUTH-API.md):
 * - the session is an HttpOnly cookie set by the server — nothing about the
 *   session (token, user, password) is stored in localStorage or read from it;
 * - the CSRF token for state-changing requests is kept in memory only and is
 *   recovered from GET /api/auth/me after a page reload;
 * - errors are the server's real answers, translated by error code.
 *
 * Phone OTP, Google sign-in and password recovery are not enabled on the
 * server yet: those methods still reject with `auth/backend-unavailable`.
 */

import { ApiError, apiRequest, setCsrfToken } from '../../shared/api/client'
import i18n from '../i18n'

export interface AuthUser {
  id: string
  name: string
  firstName?: string
  lastName?: string
  email?: string
  dialCode?: string
  phone?: string
  photoURL?: string
}

/** Ways an account can sign in. */
export type SignInMethod = 'email' | 'phone' | 'google'

export class AuthError extends Error {
  code: string
  /** Per-field messages from server-side validation (firstName, lastName, email, phone, password). */
  fieldErrors: Record<string, string>

  constructor(code: string, message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'AuthError'
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

const UNAVAILABLE_MESSAGE =
  'Customer accounts are not available yet. Sign-in will be enabled once the S90 SPORT server is connected.'

/** Methods the server does not offer yet (phone OTP, Google, password recovery). */
function backendUnavailable(): never {
  throw new AuthError(
    'auth/backend-unavailable',
    i18n.t('auth.errors.api.methodUnavailable', { defaultValue: UNAVAILABLE_MESSAGE })
  )
}

/* ───────────── Server responses ───────────── */

interface ApiCurrentUser {
  id: string
  firstName: string
  lastName?: string
  email?: string
  phone?: { dialCode: string; number: string; e164: string }
  roles: string[]
}

interface ApiSession {
  user: ApiCurrentUser
  csrfToken: string
  expiresAt: string
  absoluteExpiresAt: string
}

function toAuthUser(user: ApiCurrentUser): AuthUser {
  return {
    id: user.id,
    name: [user.firstName, user.lastName].filter(Boolean).join(' '),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    dialCode: user.phone?.dialCode,
    phone: user.phone?.number,
  }
}

function startSession(session: ApiSession): AuthUser {
  setCsrfToken('customer', session.csrfToken)
  return toAuthUser(session.user)
}

/* ───────────── Errors ───────────── */

/** Error codes with a translated message (locales: auth.errors.api.*). Others show the server's message. */
const TRANSLATED_CODES = new Set([
  'INVALID_CREDENTIALS',
  'ACCOUNT_BLOCKED',
  'ACCOUNT_LOCKED',
  'TOO_MANY_REQUESTS',
  'EMAIL_TAKEN',
  'PHONE_TAKEN',
  'NETWORK_ERROR',
  'VALIDATION_ERROR',
  'CSRF_TOKEN_INVALID',
  'ORIGIN_NOT_ALLOWED',
])

const FIELD_OF_PATH: Record<string, string> = {
  firstName: 'firstName',
  lastName: 'lastName',
  email: 'email',
  password: 'password',
  phone: 'phone',
  'phone.number': 'phone',
  'phone.dialCode': 'phone',
}

/** Turns any failure into an AuthError with a localized message and, where possible, field errors. */
export function toAuthError(err: unknown): AuthError {
  if (err instanceof AuthError) return err
  if (!(err instanceof ApiError)) {
    return new AuthError('auth/unknown', i18n.t('auth.errors.api.unknown', { defaultValue: 'Something went wrong. Please try again.' }))
  }
  const message = TRANSLATED_CODES.has(err.code) ? i18n.t(`auth.errors.api.${err.code}`, { defaultValue: err.message }) : err.message
  const fieldErrors: Record<string, string> = {}
  for (const issue of err.issues) {
    const field = issue.path ? FIELD_OF_PATH[issue.path] : undefined
    if (field && !fieldErrors[field]) fieldErrors[field] = issue.message
  }
  if (err.code === 'EMAIL_TAKEN') fieldErrors.email = message
  if (err.code === 'PHONE_TAKEN') fieldErrors.phone = message
  return new AuthError(err.code, message, fieldErrors)
}

export interface OtpRequestResult {
  success: boolean
  message: string
}

export const authService = {
  /**
   * Restores the session from the HttpOnly cookie (page load / refresh).
   * Resolves null when nobody is signed in; rejects with ACCOUNT_BLOCKED when
   * the account was blocked (the server has then ended the session).
   */
  async getSession(): Promise<AuthUser | null> {
    try {
      const res = await apiRequest<{ data: ApiSession }>('/api/auth/me')
      return startSession(res.data)
    } catch (err) {
      setCsrfToken('customer', null)
      if (err instanceof ApiError && err.status === 401) return null
      throw toAuthError(err)
    }
  },

  /** Email and password sign-in. */
  async loginWithEmail(email: string, password: string): Promise<AuthUser> {
    try {
      const res = await apiRequest<{ data: ApiSession }>('/api/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      })
      return startSession(res.data)
    } catch (err) {
      throw toAuthError(err)
    }
  },

  /** Ends the session on the server (and clears the cookie). */
  async logout(): Promise<void> {
    try {
      await apiRequest<void>('/api/auth/logout', { method: 'POST' })
      setCsrfToken('customer', null)
    } catch (err) {
      throw toAuthError(err)
    }
  },

  /** Request a phone verification code (sent by the backend's SMS provider). */
  async sendPhoneOtp(dialCode: string, phone: string): Promise<OtpRequestResult> {
    void dialCode
    void phone
    return backendUnavailable()
  },

  /** Verify a phone code and sign in. */
  async verifyPhoneOtp(dialCode: string, phone: string, code: string): Promise<AuthUser> {
    void dialCode
    void phone
    void code
    return backendUnavailable()
  },

  /** Google sign-in (Google OAuth, verified by the backend). */
  async loginWithGoogle(): Promise<AuthUser> {
    return backendUnavailable()
  },

  /** Registers a customer account and signs it in. */
  async signup(data: {
    firstName: string
    lastName: string
    email: string
    dialCode: string
    phone: string
    password: string
  }): Promise<AuthUser> {
    const number = data.phone.replace(/[\s-]/g, '')
    try {
      const res = await apiRequest<{ data: ApiSession }>('/api/auth/register', {
        method: 'POST',
        body: {
          firstName: data.firstName.trim(),
          ...(data.lastName.trim() ? { lastName: data.lastName.trim() } : {}),
          email: data.email.trim(),
          ...(number && data.dialCode ? { phone: { dialCode: data.dialCode, number } } : {}),
          password: data.password,
        },
      })
      return startSession(res.data)
    } catch (err) {
      throw toAuthError(err)
    }
  },

  /** Request password reset instructions by email. */
  async sendPasswordResetEmail(email: string): Promise<{ success: boolean; message: string }> {
    void email
    return backendUnavailable()
  },

  /** Request a password reset code by phone. */
  async sendPasswordResetPhoneOtp(dialCode: string, phone: string): Promise<OtpRequestResult> {
    void dialCode
    void phone
    return backendUnavailable()
  },

  /** Verify a password reset code (step 2). */
  async verifyPasswordResetPhoneOtp(dialCode: string, phone: string, otp: string): Promise<{ success: boolean; message: string }> {
    void dialCode
    void phone
    void otp
    return backendUnavailable()
  },

  /** Set a new password with a verified phone code (step 3). */
  async resetPasswordWithPhoneOtp(
    dialCode: string,
    phone: string,
    otp: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    void dialCode
    void phone
    void otp
    void newPassword
    return backendUnavailable()
  },
}

/** Account as listed in Admin › Users: public fields plus its linked sign-in methods. */
export interface AdminAccountRecord extends AuthUser {
  signInMethods: SignInMethod[]
}

/** Registered customer accounts for Admin › Users. Empty until the customer-management API exists. */
export function listAccountsWithSignIn(): AdminAccountRecord[] {
  return []
}
