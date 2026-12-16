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
 *
 * Base URL: VITE_API_URL (e.g. https://api.s90sport.com). Empty by default:
 * requests go to /api on the same origin; in development Vite proxies /api to
 * the backend (see vite.config.ts).
 */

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
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) if (value !== undefined && value !== '') params.set(key, String(value))
  const qs = params.toString()
  return `${BASE_URL}${path}${qs ? `?${qs}` : ''}`
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET'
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

  let response: Response
  try {
    response = await fetch(buildUrl(path, options.query), { method, headers, body, credentials: 'include', signal: options.signal })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection and try again.')
  }

  if (response.status === 204) return undefined as T
  const text = await response.text()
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
      throw new ApiError(response.status, 'NETWORK_ERROR', 'Could not reach the server. Check your connection and try again.')
    }
    const apiError = new ApiError(
      response.status,
      error?.code ?? `HTTP_${response.status}`,
      error?.message ?? `The server answered ${response.status}. Please try again.`,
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
  return 'Something went wrong. Please try again.'
}
