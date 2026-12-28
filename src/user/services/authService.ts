/**
 * Authentication Service for S90 Stores (storefront customers).
 *
 * Email + password sign-in, registration, sign-out and session restore use the
 * backend API (see s90ecom-backend/docs/AUTH-API.md):
 * - the session is an HttpOnly cookie set by the server — nothing about the
 *   session (token, user, password) is stored in localStorage or read from it;
 * - the CSRF token for state-changing requests is kept in memory only and is
 *   recovered from GET /api/auth/me after a page reload;
 * - errors are the server's real answers, translated by error code.
 *
 * Google, Apple and phone (SMS code) sign-in: Firebase verifies the
 * identity in the browser (see firebaseAuth.ts) and the ID token is exchanged
 * once at POST /api/auth/firebase for the same cookie session. When the
 * server needs one more detail — the name of a new phone account, or the
 * password of an existing account to connect — the token is kept in memory
 * only until the customer completes that step (completeFirebaseSignIn).
 *
 * Password recovery is not enabled on the server yet (no reset endpoints):
 * those methods reject with `auth/password-reset-unavailable` and never
 * report a reset as sent.
 */

import { ApiError, apiRequest, setCsrfToken } from '../../shared/api/client'
import i18n from '../i18n'
import {
  appleSignIn,
  completeAppleRedirect,
  confirmPhoneCode,
  FirebaseAuthFailure,
  googleIdToken,
  hasAppleRedirect,
  hasPendingPhoneCode,
  sendPhoneCode,
  type AppleSignIn,
} from './firebaseAuth'
import type { SignInMethod } from '../../shared/types/auth'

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

/** Ways an account can sign in (shared with Admin › Users). */
export type { SignInMethod }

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

const PASSWORD_RESET_UNAVAILABLE_MESSAGE =
  'Password reset is not available online yet. Please contact S90 Stores customer service to recover your account.'

/**
 * Password recovery is not available yet: the server has no reset endpoints and
 * no email / SMS delivery. The Forgot Password page shows the notice up front
 * while this is false (instead of forms that can only fail). Set it to true only
 * when the reset endpoints below are implemented.
 */
export const PASSWORD_RESET_AVAILABLE = false

/** Password recovery: the server has no reset endpoints yet, so every step fails honestly. */
function passwordResetUnavailable(): never {
  throw new AuthError(
    'auth/password-reset-unavailable',
    i18n.t('auth.errors.api.passwordResetUnavailable', { defaultValue: PASSWORD_RESET_UNAVAILABLE_MESSAGE })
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
  'REQUEST_TIMEOUT',
  'VALIDATION_ERROR',
  'CSRF_TOKEN_INVALID',
  'ORIGIN_NOT_ALLOWED',
  'FIREBASE_TOKEN_INVALID',
  'FIREBASE_NOT_CONFIGURED',
  'SIGN_IN_METHOD_NOT_ALLOWED',
  'GOOGLE_EMAIL_UNVERIFIED',
  'PROFILE_REQUIRED',
  'LINK_PASSWORD_REQUIRED',
  'LINK_PASSWORD_INVALID',
  'ACCOUNT_LINK_UNAVAILABLE',
  'APPLE_EMAIL_MISSING',
  'AUTH_PROVIDER_UNAVAILABLE',
  'INTERNAL_ERROR',
])

/** Codes whose message depends on the sign-in method (key suffix _google / _apple / _phone). */
const PER_METHOD_CODES = new Set(['LINK_PASSWORD_REQUIRED', 'ACCOUNT_LINK_UNAVAILABLE'])

/** Firebase error codes with a translated message (locales: auth.errors.firebase.*). */
const FIREBASE_MESSAGES: Record<string, string> = {
  'auth/not-configured': 'Google and phone sign-in are not available right now. Please sign in with your email address.',
  'auth/operation-not-allowed': 'This sign-in method is not available right now. Please sign in with your email address.',
  'auth/invalid-verification-code': 'The verification code is incorrect. Please check it and try again.',
  'auth/code-expired': 'This verification code has expired. Please request a new code.',
  'auth/missing-verification-id': 'Please request a verification code for this phone number first.',
  'auth/invalid-phone-number': 'Please enter a valid phone number',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/quota-exceeded': 'Verification codes cannot be sent right now. Please try again later or sign in with your email address.',
  'auth/captcha-check-failed': 'The security check failed. Please reload the page and try again.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Please allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'Google sign-in is not available on this website address.',
  'auth/network-request-failed': 'Could not reach the server. Check your connection and try again.',
  'auth/session-expired': 'Your sign-in has expired. Please sign in again.',
  'auth/unknown': 'Something went wrong. Please try again.',
}

/** Firebase codes that share a message. */
const FIREBASE_ALIASES: Record<string, string> = {
  'auth/missing-verification-code': 'auth/invalid-verification-code',
  'auth/invalid-verification-id': 'auth/missing-verification-id',
  'auth/missing-phone-number': 'auth/invalid-phone-number',
  'auth/invalid-app-credential': 'auth/captcha-check-failed',
  'auth/missing-app-credential': 'auth/captcha-check-failed',
  'auth/admin-restricted-operation': 'auth/operation-not-allowed',
  'auth/billing-not-enabled': 'auth/quota-exceeded',
  'auth/invalid-api-key': 'auth/not-configured',
  'auth/api-key-not-valid': 'auth/not-configured',
  'auth/configuration-not-found': 'auth/not-configured',
  'auth/web-storage-unsupported': 'auth/popup-blocked',
  'auth/timeout': 'auth/network-request-failed',
}

/** The customer closed the Google window: not an error worth a message. */
const CANCELLED_CODES = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])

/**
 * Apple sign-in: Firebase codes with an Apple-specific message (locales:
 * auth.errors.apple.*). Unlike Google, closing the Apple window is reported.
 */
const APPLE_MESSAGES: Record<string, string> = {
  cancelled: 'Apple sign-in was cancelled. Please try again.',
  popupBlocked: 'Your browser blocked the sign-in popup. Please try again.',
  accountExists: 'An account already exists with a different sign-in method.',
  notEnabled: 'Apple sign-in is not enabled. Please contact support.',
  network: 'Network error. Check your internet connection.',
  invalidCredential: 'Authentication failed. Please try again.',
  unauthorizedDomain: 'This website domain is not authorized for authentication.',
  nonce: 'Authentication verification failed. Please try again.',
  tooManyRequests: 'Too many attempts. Please wait a few minutes and try again.',
  failed: 'Apple sign-in failed. Please try again.',
}

const APPLE_CODE_KEYS: Record<string, keyof typeof APPLE_MESSAGES> = {
  'auth/popup-closed-by-user': 'cancelled',
  'auth/cancelled-popup-request': 'cancelled',
  'auth/user-cancelled': 'cancelled',
  'auth/popup-blocked': 'popupBlocked',
  'auth/web-storage-unsupported': 'popupBlocked',
  'auth/account-exists-with-different-credential': 'accountExists',
  'auth/credential-already-in-use': 'accountExists',
  'auth/email-already-in-use': 'accountExists',
  'auth/operation-not-allowed': 'notEnabled',
  'auth/admin-restricted-operation': 'notEnabled',
  'auth/not-configured': 'notEnabled',
  'auth/invalid-api-key': 'notEnabled',
  'auth/api-key-not-valid': 'notEnabled',
  'auth/configuration-not-found': 'notEnabled',
  'auth/network-request-failed': 'network',
  'auth/timeout': 'network',
  'auth/invalid-credential': 'invalidCredential',
  'auth/invalid-oauth-client-id': 'invalidCredential',
  'auth/invalid-oauth-provider': 'notEnabled',
  'auth/unauthorized-domain': 'unauthorizedDomain',
  'auth/missing-or-invalid-nonce': 'nonce',
  'auth/too-many-requests': 'tooManyRequests',
}

function appleError(err: unknown): AuthError {
  const code = (err as { code?: unknown } | null)?.code
  // Server answers (token not accepted, account rules, network to the API) keep their own messages.
  if (err instanceof AuthError || err instanceof ApiError || typeof code !== 'string' || !code.startsWith('auth/')) {
    return toAuthError(err)
  }
  const key = APPLE_CODE_KEYS[code] ?? 'failed'
  return new AuthError(`auth/apple-${key}`, i18n.t(`auth.errors.apple.${key}`, { defaultValue: APPLE_MESSAGES[key] }))
}

function firebaseError(code: string): AuthError {
  if (CANCELLED_CODES.has(code)) return new AuthError('auth/cancelled', '')
  const key = FIREBASE_MESSAGES[code] ? code : (FIREBASE_ALIASES[code] ?? 'auth/unknown')
  return new AuthError(key, i18n.t(`auth.errors.firebase.${key.slice(5)}`, { defaultValue: FIREBASE_MESSAGES[key] }))
}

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
  // Firebase SDK errors (FirebaseError) and our own carry an `auth/...` code.
  const firebaseCode = (err as { code?: unknown } | null)?.code
  if (err instanceof FirebaseAuthFailure || (typeof firebaseCode === 'string' && firebaseCode.startsWith('auth/'))) {
    return firebaseError(String(firebaseCode))
  }
  if (!(err instanceof ApiError)) {
    return new AuthError('auth/unknown', i18n.t('auth.errors.api.unknown', { defaultValue: 'Something went wrong. Please try again.' }))
  }
  const method = (err.details as { method?: unknown } | null)?.method
  const key =
    PER_METHOD_CODES.has(err.code) && (method === 'google' || method === 'apple' || method === 'phone') ? `${err.code}_${method}` : err.code
  const message = TRANSLATED_CODES.has(err.code) ? i18n.t(`auth.errors.api.${key}`, { defaultValue: err.message }) : err.message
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

/* ───────────── Google / phone sign-in (Firebase) ───────────── */

/** The extra step the server asked for before it can sign the customer in. */
export type SignInFollowUp = 'profile' | 'password'

/** Which follow-up step (if any) an error from the Firebase exchange asks for. */
export function followUpOf(err: unknown): SignInFollowUp | null {
  const code = err instanceof AuthError ? err.code : null
  if (code === 'PROFILE_REQUIRED') return 'profile'
  if (code === 'LINK_PASSWORD_REQUIRED' || code === 'LINK_PASSWORD_INVALID') return 'password'
  return null
}

/**
 * Errors after which the same token can be sent again: with the missing detail,
 * or after a failure on the way to / inside the server (the token stays valid
 * for the server's 10-minute window, and an SMS code cannot be used twice).
 */
const KEEP_PENDING = new Set([
  'PROFILE_REQUIRED',
  'LINK_PASSWORD_REQUIRED',
  'LINK_PASSWORD_INVALID',
  'VALIDATION_ERROR',
  'NETWORK_ERROR',
  'REQUEST_TIMEOUT',
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
])

/** Sign-in methods that go through Firebase. */
export type FirebaseMethod = 'google' | 'apple' | 'phone'

interface PendingFirebaseSignIn {
  idToken: string
  method: FirebaseMethod
  /** Apple: the name Apple shared (first authorization only), sent as a hint for a new account. */
  nameHint?: { firstName?: string; lastName?: string }
  dialCode?: string
  /** Phone sign-in: the verified number (E.164), so "Verify" can retry the server step for it. */
  phoneNumber?: string
}

/** Token of a sign-in waiting for its follow-up step. Memory only: a reload starts over. */
let pendingSignIn: PendingFirebaseSignIn | null = null

/** The Apple sign-in in progress (one at a time). */
let appleInFlight: Promise<AuthUser | null> | null = null
/** The Apple redirect result being read for this page load (read once). */
let appleRedirectResult: Promise<{ user: AuthUser; returnTo: string } | null> | null = null
/** Destination of a redirect sign-in that is waiting for a follow-up step. */
let appleReturnTo: string | null = null

/** E.164 number for Firebase (national trunk zeros dropped: +974 5512 3456 → +97455123456). */
export function toE164(dialCode: string, phone: string): string {
  return `${dialCode}${phone.replace(/\D/g, '').replace(/^0+/, '')}`
}

async function exchangeFirebaseToken(
  pending: PendingFirebaseSignIn,
  extra: { firstName?: string; lastName?: string; password?: string } = {}
): Promise<AuthUser> {
  try {
    // A name typed in the follow-up step wins over Apple's hint; the server never changes an existing account's name.
    const name = extra.firstName ? {} : (pending.nameHint ?? {})
    const res = await apiRequest<{ data: ApiSession }>('/api/auth/firebase', {
      method: 'POST',
      body: { idToken: pending.idToken, ...(pending.dialCode ? { dialCode: pending.dialCode } : {}), ...name, ...extra },
    })
    pendingSignIn = null
    return startSession(res.data)
  } catch (err) {
    const error = toAuthError(err)
    pendingSignIn = KEEP_PENDING.has(error.code) ? pending : null
    throw error
  }
}

/** Exchanges an Apple sign-in at the server (name hint kept for a PROFILE_REQUIRED retry). */
function exchangeApple(signIn: AppleSignIn): Promise<AuthUser> {
  const nameHint = signIn.firstName ? { firstName: signIn.firstName, ...(signIn.lastName ? { lastName: signIn.lastName } : {}) } : undefined
  return exchangeFirebaseToken({ idToken: signIn.idToken, method: 'apple', ...(nameHint ? { nameHint } : {}) })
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

  /** Sends a verification code by SMS (Firebase Phone Authentication, invisible reCAPTCHA). */
  async sendPhoneOtp(dialCode: string, phone: string): Promise<OtpRequestResult> {
    // A new code starts a new phone sign-in.
    if (pendingSignIn?.method === 'phone') pendingSignIn = null
    try {
      await sendPhoneCode(toE164(dialCode, phone), i18n.language)
      return { success: true, message: '' }
    } catch (err) {
      throw toAuthError(err)
    }
  },

  /** Checks the SMS code, then signs in (or continues with a follow-up step). */
  async verifyPhoneOtp(dialCode: string, phone: string, code: string): Promise<AuthUser> {
    const phoneNumber = toE164(dialCode, phone)
    // Firebase already accepted the code but the server step failed (e.g. connection lost):
    // retry only that step — the code itself cannot be used a second time.
    if (pendingSignIn?.method === 'phone' && pendingSignIn.phoneNumber === phoneNumber) return exchangeFirebaseToken(pendingSignIn)
    let idToken: string
    try {
      idToken = await confirmPhoneCode(phoneNumber, code, i18n.language)
    } catch (err) {
      throw toAuthError(err)
    }
    return exchangeFirebaseToken({ idToken, method: 'phone', dialCode, phoneNumber })
  },

  /** Whether "Verify" can still succeed for this number without requesting a new code. */
  canRetryPhoneCode(dialCode: string, phone: string): boolean {
    const phoneNumber = toE164(dialCode, phone)
    return hasPendingPhoneCode(phoneNumber) || (pendingSignIn?.method === 'phone' && pendingSignIn.phoneNumber === phoneNumber)
  },

  /** Google sign-in (popup), then the server session. */
  async loginWithGoogle(): Promise<AuthUser> {
    let idToken: string
    try {
      idToken = await googleIdToken(i18n.language)
    } catch (err) {
      throw toAuthError(err)
    }
    return exchangeFirebaseToken({ idToken, method: 'google' })
  },

  /**
   * Apple sign-in. Resolves the signed-in user (popup), or null when the page
   * is being sent to Apple (redirect; finished by completeAppleRedirect).
   * A second call while one is running joins it instead of opening another window.
   */
  loginWithApple(returnTo: string): Promise<AuthUser | null> {
    appleInFlight ??= (async () => {
      let signIn: AppleSignIn | null
      try {
        signIn = await appleSignIn(i18n.language, returnTo)
      } catch (err) {
        throw appleError(err)
      }
      if (!signIn) return null
      return exchangeApple(signIn)
    })().finally(() => {
      appleInFlight = null
    })
    return appleInFlight
  },

  /** Whether this page load is the return from an Apple redirect sign-in. */
  hasAppleRedirect(): boolean {
    return appleRedirectResult !== null || hasAppleRedirect()
  },

  /**
   * Finishes an Apple redirect sign-in (once per return, even if asked twice).
   * Resolves null when no redirect was waiting.
   */
  completeAppleRedirect(): Promise<{ user: AuthUser; returnTo: string } | null> {
    appleRedirectResult ??= (async () => {
      let result: Awaited<ReturnType<typeof completeAppleRedirect>>
      try {
        result = await completeAppleRedirect(i18n.language)
      } catch (err) {
        throw appleError(err)
      }
      if (!result) return null
      appleReturnTo = result.returnTo
      return { user: await exchangeApple(result.signIn), returnTo: result.returnTo }
    })()
    return appleRedirectResult
  },

  /** Where a redirect sign-in should go once a follow-up step (name / password) is completed. */
  appleRedirectReturnTo(): string | null {
    return appleReturnTo
  },

  /** The method waiting for a follow-up step, or null. */
  pendingFirebaseMethod(): FirebaseMethod | null {
    return pendingSignIn?.method ?? null
  },

  /** Sends the follow-up detail (name for a new account, or the existing account's password) with the same sign-in. */
  async completeFirebaseSignIn(details: { firstName?: string; lastName?: string; password?: string }): Promise<AuthUser> {
    if (!pendingSignIn) throw firebaseError('auth/session-expired')
    return exchangeFirebaseToken(pendingSignIn, details)
  },

  /** Drops a sign-in waiting for its follow-up step. */
  cancelFirebaseSignIn(): void {
    pendingSignIn = null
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
    return passwordResetUnavailable()
  },

  /** Request a password reset code by phone. */
  async sendPasswordResetPhoneOtp(dialCode: string, phone: string): Promise<OtpRequestResult> {
    void dialCode
    void phone
    return passwordResetUnavailable()
  },

  /** Verify a password reset code (step 2). */
  async verifyPasswordResetPhoneOtp(dialCode: string, phone: string, otp: string): Promise<{ success: boolean; message: string }> {
    void dialCode
    void phone
    void otp
    return passwordResetUnavailable()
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
    return passwordResetUnavailable()
  },
}
