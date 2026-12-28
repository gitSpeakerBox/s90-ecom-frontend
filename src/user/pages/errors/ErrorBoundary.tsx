import { Component, type ErrorInfo, type ReactNode } from 'react'
import i18n from '../../i18n'
import '../../components/common/Button.css'
import './NotFound.css'

/**
 * Error boundaries: a page that throws while rendering shows a fallback with
 * "Try again" and "Return to home" instead of leaving a blank screen.
 *
 * - App root (src/App.tsx): last resort for the storefront and the Admin,
 *   also when a provider or a lazily loaded bundle fails. Rendered without the
 *   storefront's providers, so it reads its text from the i18n instance.
 * - Page content (Layout's <Outlet />): only the page is replaced; the header,
 *   footer, cart and session keep working, and moving to another address
 *   clears the error (`resetKey`).
 *
 * Only rendering errors reach a boundary: API errors are still handled by the
 * services and pages (messages, toasts, retry buttons) as before.
 */

/**
 * A lazily loaded bundle could not be downloaded (e.g. a new release replaced
 * it). "Unable to preload CSS" is Vite's error when the page's stylesheet is
 * the file that is missing.
 */
function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : ''
  return /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(message)
}

/**
 * Logs a caught rendering error without customer data: in development the
 * whole error and component stack; in production only the error type and
 * where it happened (messages may contain values shown on the page).
 */
function logRenderError(scope: string, error: unknown, info: ErrorInfo): void {
  if (import.meta.env.DEV) {
    console.error(`[S90] ${scope}: rendering failed`, error, info.componentStack)
    return
  }
  const name = error instanceof Error ? error.name : typeof error
  const where = info.componentStack?.trim().split('\n')[0]?.trim() ?? ''
  console.error(`[S90] ${scope}: rendering failed (${name})${where ? ` ${where}` : ''}`)
}

interface ErrorBoundaryProps {
  children: ReactNode
  /** Name used in the log line (e.g. "app", "page"). */
  scope: string
  /** When it changes (e.g. the address), a shown error is cleared. */
  resetKey?: string
  /** The fallback; `retry` renders the children again. */
  fallback: (retry: () => void, error: unknown) => ReactNode
}

interface ErrorBoundaryState {
  error: unknown
  hasError: boolean
  resetKey?: string
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, hasError: false, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { error, hasError: true }
  }

  static getDerivedStateFromProps(props: ErrorBoundaryProps, state: ErrorBoundaryState): Partial<ErrorBoundaryState> | null {
    // A new address clears the error of the previous one.
    if (props.resetKey !== state.resetKey) return { resetKey: props.resetKey, error: null, hasError: false }
    return null
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    logRenderError(this.props.scope, error, info)
  }

  private retry = () => {
    // A missing bundle cannot be fixed by rendering again: load the page anew.
    if (isChunkLoadError(this.state.error)) {
      window.location.reload()
      return
    }
    this.setState({ error: null, hasError: false })
  }

  render() {
    if (this.state.hasError) return this.props.fallback(this.retry, this.state.error)
    return this.props.children
  }
}

interface RenderErrorProps {
  retry: () => void
  /** "Return to home" target: the storefront home, or the Admin dashboard. */
  homeHref?: string
  /** Text language; by default the page's current language (Admin: English). */
  language?: 'en' | 'ar'
  /**
   * Full page load for "Return to home" (app root: the application itself may
   * be what failed). Otherwise `onHome` is used, e.g. a router navigation.
   */
  onHome?: () => void
}

/** Fallback screen, in the storefront's "page not found" style. */
export function RenderError({ retry, homeHref = '/', language, onHome }: RenderErrorProps) {
  const lng = language ?? (typeof document !== 'undefined' && document.documentElement.lang === 'ar' ? 'ar' : 'en')
  const t = (key: string, defaultValue: string) => i18n.t(key, { lng, defaultValue })
  return (
    <div className="not-found render-error" role="alert" dir={lng === 'ar' ? 'rtl' : 'ltr'} lang={lng}>
      <h1 className="not-found-title render-error-title">{t('common.renderErrorTitle', 'Something went wrong')}</h1>
      <p className="not-found-description">
        {t('common.renderErrorDesc', 'This page could not be displayed. Please try again, or return to the home page.')}
      </p>
      <div className="render-error-actions">
        <button type="button" className="btn btn-dark" onClick={retry}>
          {t('common.retry', 'Try again')}
        </button>
        <a
          className="btn btn-hero render-error-home"
          href={homeHref}
          onClick={
            onHome
              ? (event) => {
                  event.preventDefault()
                  onHome()
                }
              : undefined
          }
        >
          {t('common.returnToHome', 'Return to home')}
        </a>
      </div>
    </div>
  )
}
