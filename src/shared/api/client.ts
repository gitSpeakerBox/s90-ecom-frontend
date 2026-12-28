/**
 * Central API client for the S90 Stores backend.
 *
 * - Authentication is a server-side session in an HttpOnly cookie, so every
 *   request is sent with `credentials: 'include'` and no token is ever stored
 *   in JavaScript or localStorage.
 * - State-changing requests carry the session's CSRF token in the
 *   X-CSRF-Token header. The token is kept in memory only (set after sign-in or
 *   GET …/me) and is recovered from the server after a page reload.
 * - Errors are thrown as ApiError with the backend's error code, message and
 *   field details, so callers never treat a failed call as a success.
 * - Every request has a time limit (DEFAULT_TIMEOUT_MS, ApiError
 *   REQUEST_TIMEOUT) so a stalled call cannot leave a page loading forever;
 *   a caller's AbortSignal still cancels it (rejected with an AbortError).
 * - Only GET requests are tried again, once by default and only when the
 *   server could not be reached. POST, PUT, PATCH and DELETE (orders,
 *   payments, sign-in, saves) are never repeated automatically.
 * - Messages of failures without an API answer (network, time-out) are in the
 *   page's language (locales: apiErrors.*).
 *
 * Base URL: VITE_API_URL (e.g. https://api.s90sport.com). Empty by default:
 * requests go to /api on the same origin; in development Vite proxies /api to
 * the backend (see vite.config.ts).
 */

import i18n from '../i18n'

const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

export type ApiScope = 'customer' | 'admin'

export interface ApiFieldIssue {
  path?: string
  file?: string
  message: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }

  /** Field-level problems (validation errors), if the backend sent any. */
  get issues(): ApiFieldIssue[] {
    return Array.isArray(this.details) ? (this.details as ApiFieldIssue[]).filter((d) => d && typeof d.message === 'string') : []
  }
}

const csrfTokens: Record<ApiScope, string | null> = { customer: null, admin: null }
type SessionEndedHandler = (error: ApiError) => void
const unauthorizedHandlers: Record<ApiScope, SessionEndedHandler | null> = { customer: null, admin: null }

/** Remembers (in memory only) the CSRF token returned by sign-in, refresh or …/me. */
export function setCsrfToken(scope: ApiScope, token: string | null): void {
  csrfTokens[scope] = token
}

/**
 * Called when a request of this scope shows the session is gone: 401 (missing
 * or expired) or 403 ACCOUNT_BLOCKED (the server has ended every session of a
 * blocked account).
 */
export function onUnauthorized(scope: ApiScope, handler: SessionEndedHandler | null): void {
  unauthorizedHandlers[scope] = handler
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /** JSON-serialisable body, or FormData for file uploads. */
  body?: unknown
  query?: Record<string, string | number | boolean | undefined>
  /** Whose session (and CSRF token) the request uses. */
  scope?: ApiScope
  signal?: AbortSignal
  /** Extra request headers (e.g. Idempotency-Key). */
  headers?: Record<string, string>
  /**
   * Milliseconds before the request is given up (ApiError REQUEST_TIMEOUT).
   * Default DEFAULT_TIMEOUT_MS; file uploads (FormData) have no default limit;
   * 0 turns the limit off.
   */
  timeoutMs?: number
  /**
   * GET only: extra attempts after a network failure or an unreachable server
   * (default DEFAULT_GET_RETRIES). Ignored for POST, PUT, PATCH and DELETE,
   * which are never repeated automatically.
   */
  retries?: number
}

/** Default time limit of a request (the server answers far faster when it is reachable). */
export const DEFAULT_TIMEOUT_MS = 30_000
/** Default extra attempts of a GET whose server could not be reached. */
export const DEFAULT_GET_RETRIES = 1
/** Pause before a GET is tried again. */
const RETRY_DELAY_MS = 600

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) if (value !== undefined && value !== '') params.set(key, String(value))
  const qs = params.toString()
  return `${BASE_URL}${path}${qs ? `?${qs}` : ''}`
}

/**
 * Message of a client-side failure (no answer from the API), in the page's
 * language: the storefront's English or Arabic (locales: apiErrors.*), the
 * Admin's English (it sets <html lang="en">).
 */
function clientMessage(key: 'network' | 'timeout' | 'server' | 'unknown', fallback: string, options?: Record<string, unknown>): string {
  const lng = typeof document !== 'undefined' && document.documentElement.lang === 'ar' ? 'ar' : 'en'
  return i18n.t(`apiErrors.${key}`, { lng, defaultValue: fallback, ...options })
}

const networkError = (status = 0) =>
  new ApiError(status, 'NETWORK_ERROR', clientMessage('network', 'Could not reach the server. Check your connection and try again.'))

/** A cancellation by the caller, as fetch reports it (callers check `name === 'AbortError'`). */
function abortError(signal: AbortSignal): unknown {
  const reason: unknown = signal.reason
  return reason instanceof DOMException && reason.name === 'AbortError' ? reason : new DOMException('The request was cancelled.', 'AbortError')
}

/** Waits before a retry; a cancellation by the caller ends the wait at once. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError(signal))
    const onAbort = () => {
      clearTimeout(timer)
      reject(abortError(signal as AbortSignal))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Failures worth one more GET attempt: no answer, or a proxy saying the server is unreachable. */
const isRetryable = (err: unknown) => err instanceof ApiError && err.code === 'NETWORK_ERROR'

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET'
  // Only reads are repeated: an order, payment, sign-in or any other change is sent once.
  const retries = method === 'GET' ? Math.max(0, Math.floor(options.retries ?? DEFAULT_GET_RETRIES)) : 0
  for (let attempt = 0; ; attempt++) {
    try {
      return await sendOnce<T>(path, method, options)
    } catch (err) {
      if (attempt >= retries || !isRetryable(err) || options.signal?.aborted) throw err
      await pause(RETRY_DELAY_MS * (attempt + 1), options.signal)
    }
  }
}

/** One request: fetch, read and check the answer within the time limit. */
async function sendOnce<T>(path: string, method: NonNullable<RequestOptions['method']>, options: RequestOptions): Promise<T> {
  const scope = options.scope ?? 'customer'
  const headers: Record<string, string> = { ...options.headers, Accept: 'application/json' }
  let body: BodyInit | undefined
  if (options.body instanceof FormData) {
    body = options.body // the browser sets the multipart boundary
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }
  const csrf = csrfTokens[scope]
  if (method !== 'GET' && csrf) headers['X-CSRF-Token'] = csrf

  // Uploads can take long on a slow connection: no default limit for them.
  const timeoutMs = options.timeoutMs ?? (options.body instanceof FormData ? 0 : DEFAULT_TIMEOUT_MS)
  const external = options.signal
  if (external?.aborted) throw abortError(external)

  // One controller per attempt: aborted by the caller's signal or by the time limit.
  const controller = new AbortController()
  let timedOut = false
  const onExternalAbort = () => controller.abort(external?.reason)
  external?.addEventListener('abort', onExternalAbort, { once: true })
  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true
          controller.abort()
        }, timeoutMs)
      : undefined

  let response: Response
  let text: string
  try {
    try {
      response = await fetch(buildUrl(path, options.query), { method, headers, body, credentials: 'include', signal: controller.signal })
      text = response.status === 204 ? '' : await response.text()
    } catch (err) {
      if (timedOut) {
        throw new ApiError(0, 'REQUEST_TIMEOUT', clientMessage('timeout', 'The server is taking too long to respond. Please try again.'))
      }
      if (external?.aborted || (err instanceof DOMException && err.name === 'AbortError')) throw external ? abortError(external) : err
      throw networkError()
    }
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    external?.removeEventListener('abort', onExternalAbort)
  }

  if (response.status === 204) return undefined as T
  let payload: unknown = null
  try {
    payload = text ? JSON.parse(text) : null
  } catch {
    payload = null
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error
    // 502/503/504 without the API's error body come from a proxy (e.g. the Vite dev proxy) when the
    // backend is not running or not reachable — not from the API itself.
    if (!error && (response.status === 502 || response.status === 503 || response.status === 504)) {
      throw networkError(response.status)
    }
    const apiError = new ApiError(
      response.status,
      error?.code ?? `HTTP_${response.status}`,
      error?.message ?? clientMessage('server', 'The server could not complete the request ({{status}}). Please try again.', { status: response.status }),
      error?.details
    )
    if (response.status === 401 || apiError.code === 'ACCOUNT_BLOCKED') unauthorizedHandlers[scope]?.(apiError)
    throw apiError
  }
  return payload as T
}

/** Human-readable message for any error thrown by an API call. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return clientMessage('unknown', 'Something went wrong. Please try again.')
}
