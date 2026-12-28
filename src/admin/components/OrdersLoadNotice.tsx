import { CircleAlert, ShoppingBag } from 'lucide-react'
import type { LoadState } from '../hooks/useAdminQuery'
import { EmptyState } from './EmptyState'

/**
 * Order-loading feedback shared by the Dashboard and Sales Reports. `state`
 * is the page's report request (useAdminQuery); Retry repeats it.
 */

interface OrdersLoadNoticeProps {
  state: LoadState
  /** Shown after the error when the report has not loaded, e.g. "Revenue figures are unavailable." */
  unavailable: string
  /** Shown after the error when earlier figures are still shown, e.g. "The figures below are from the last successful load and may be outdated." */
  stale: string
}

/** Error banner with Retry, shown whenever the latest request failed. */
export function OrdersLoadNotice({ state, unavailable, stale }: OrdersLoadNoticeProps) {
  const { loading, error, loaded, retry } = state
  if (!error) return null
  return (
    <div className="adm-form-errors" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <CircleAlert size={16} aria-hidden="true" />
        {loaded ? `Orders could not be refreshed: ${error} ${stale}` : `Orders could not be loaded: ${error} ${unavailable}`}
      </span>
      <button type="button" className="adm-btn adm-btn--sm" onClick={retry} disabled={loading}>
        Retry
      </button>
    </div>
  )
}

/**
 * Empty state for order-based cards and tables while the report is not
 * available: loading, or the request failed. Never an "empty" list or a zero —
 * no figures were received, so none can be said to exist. Null once loaded.
 */
export function OrdersUnavailableState({ state }: { state: LoadState }) {
  if (state.loaded) return null
  return state.error ? (
    <EmptyState icon={CircleAlert} title="Order data unavailable" text="The orders could not be loaded. Use Retry above." />
  ) : (
    <EmptyState icon={ShoppingBag} title="Loading orders…" />
  )
}
