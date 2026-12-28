import React from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronRight } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import type { Order } from '../../../../../shared/types/order'
import { formatPrice } from '../../../../../shared/utils/formatters'
import { ProductImage } from '../../../../../shared/components/ProductImage/ProductImage'
import { ORDER_STEPS, formatOrderDate, orderMoney, orderStatusLabel, paymentStatusKey, stepIndexOf } from '../orders.model'
import { OrderStatusBadge } from './OrdersStatus'

/** One order in the list: number, date, status, total, item thumbnails, progress and View details. */
export const OrderCard: React.FC<{ order: Order; detailPath: string }> = ({ order, detailPath }) => {
  const { t, language } = useLocale()
  const currentStepIdx = stepIndexOf(order.status)
  // In the customer's currency at checkout (Qatar: QAR), with the order's own rate.
  const money = orderMoney(order)

  return (
    <article className="orders-card order-item-card">
      {/* Header row */}
      <div className="order-card-header">
        <div className="order-card-info">
          <span className="order-card-id">#{order.id}</span>
          <span className="order-card-date">{formatOrderDate(order.date, language)}</span>
        </div>

        <div className="order-card-header-end">
          <OrderStatusBadge status={order.status} cancelled={order.cancelled} />
          <span className="order-card-total">{formatPrice(money.total, language, money.currency, { alreadyConverted: true })}</span>
        </div>
      </div>

      {/* Thumbnails Row */}
      <div className="order-card-thumbnails">
        {order.items.map((item, idx) => (
          <div key={`${item.productSlug}-${idx}`} className="order-thumbnail-item">
            <ProductImage src={item.productImage} alt={item.productName} className="order-thumb-img" />
            <div className="order-thumb-meta">
              <span className="order-thumb-name" title={item.productName}>
                {item.productName}
              </span>
              <span className="order-thumb-sub">
                {t('orders.size')}: {item.size} • {t('orders.quantity')}: {item.quantity}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Horizontal Progress Tracker (a cancelled order has no delivery progress) */}
      {!order.cancelled && (
        <div className="orders-progress-tracker" role="region" aria-label={t('orders.progressTrackerAria')}>
          {ORDER_STEPS.map((step, idx) => {
            const isCompleted = idx <= currentStepIdx
            const isCurrent = idx === currentStepIdx
            return (
              <div
                key={step}
                className={`progress-step-item ${isCompleted ? 'completed' : ''} ${isCurrent ? 'current' : ''}`}
                aria-current={isCurrent ? 'step' : undefined}
              >
                <div className="progress-step-line" />
                <div className="progress-step-bullet">
                  {isCompleted ? <Check size={11} strokeWidth={2.8} /> : <span className="bullet-empty" />}
                </div>
                <span className="progress-step-label">{orderStatusLabel(step, t)}</span>
              </div>
            )
          })}
        </div>
      )}

      {/* Footer / Action row */}
      <div className="order-card-footer">
        {order.paymentStatus && (
          <span className="order-card-payment">
            {t('orders.paymentStatusLabel')}: <strong>{t(paymentStatusKey(order))}</strong>
          </span>
        )}
        <Link to={detailPath} className="orders-view-details-btn">
          <span>{t('orders.viewDetails')}</span>
          <ChevronRight size={15} className="orders-arrow-icon" />
        </Link>
      </div>
    </article>
  )
}
