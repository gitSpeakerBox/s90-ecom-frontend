import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Package } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import type { OrderStatus } from '../../../../../shared/types/order'
import { STATUS_COLOR_MAP, orderStatusLabel } from '../orders.model'

/** Back button (previous page, else the homepage) and the breadcrumb area, above every view. */
export const OrdersTopNav: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { t } = useLocale()
  return (
    <div className="orders-top-nav-bar">
      <button
        type="button"
        className="orders-history-back-btn"
        onClick={onBack}
        aria-label={t('orders.back', { defaultValue: 'Back' })}
      >
        <ArrowLeft size={15} className="orders-back-icon" aria-hidden="true" />
        <span>{t('orders.back', { defaultValue: 'Back' })}</span>
      </button>
      <div className="orders-breadcrumb-divider" aria-hidden="true" />
      <nav className="orders-breadcrumb" aria-label={t('common.breadcrumb', { defaultValue: 'Breadcrumb' })}></nav>
    </div>
  )
}

/** Coloured dot and translated status. */
export const OrderStatusBadge: React.FC<{ status: OrderStatus; cancelled?: boolean }> = ({ status, cancelled }) => {
  const { t } = useLocale()
  return (
    <div className="orders-status-badge">
      <span className="status-dot" style={{ backgroundColor: cancelled ? '#dc2626' : STATUS_COLOR_MAP[status] }} />
      <span className="status-label">{cancelled ? t('orders.status.cancelled') : orderStatusLabel(status, t)}</span>
    </div>
  )
}

export const OrdersLoading: React.FC<{ label: string }> = ({ label }) => (
  <div className="orders-loading-spinner" aria-label={label} />
)

/** The orders could not be loaded (server unreachable, session ended…), with Try again. */
export const OrdersLoadError: React.FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => {
  const { t } = useLocale()
  return (
    <div className="orders-empty-state" role="alert">
      <Package size={44} className="orders-empty-icon" />
      <h2 className="orders-empty-title">{t('orders.loadErrorTitle', { defaultValue: 'Your orders could not be loaded' })}</h2>
      <p className="orders-empty-desc">{message}</p>
      <button type="button" className="orders-action-btn dark" onClick={onRetry}>
        {t('orders.retry', { defaultValue: 'Try again' })}
      </button>
    </div>
  )
}

/** No orders match (Clear filters when a search or filter is active). */
export const OrdersEmpty: React.FC<{ onClearFilters?: () => void }> = ({ onClearFilters }) => {
  const { t } = useLocale()
  return (
    <div className="orders-empty-state">
      <Package size={44} className="orders-empty-icon" />
      <h2 className="orders-empty-title">{t('orders.empty.title')}</h2>
      <p className="orders-empty-desc">{t('orders.empty.desc')}</p>
      {onClearFilters && (
        <button type="button" className="orders-action-btn dark" onClick={onClearFilters}>
          {t('orders.empty.clearFilters', { defaultValue: 'Clear filters' })}
        </button>
      )}
    </div>
  )
}

/** The order in the URL is not one of the customer's orders. */
export const OrderNotFound: React.FC<{ orderId: string; listPath: string }> = ({ orderId, listPath }) => {
  const { t } = useLocale()
  return (
    <div className="orders-empty-state">
      <Package size={40} className="orders-empty-icon" />
      <h2 className="orders-empty-title">{t('orders.empty.title')}</h2>
      <p className="orders-empty-desc">
        {t('orders.empty.desc')} ({orderId})
      </p>
      <Link to={listPath} className="orders-action-btn dark">
        {t('orders.empty.viewAllOrders')}
      </Link>
    </div>
  )
}
