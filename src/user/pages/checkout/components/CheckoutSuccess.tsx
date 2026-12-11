import { Link } from 'react-router-dom'
import { PackageCheck } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import { formatPrice } from '../../../../shared/utils/formatters'
import type { SubmittedOrder } from '../checkoutForm'

/** Confirmation shown once the server has saved the order (the cart is already emptied). */
export function CheckoutSuccess({ order }: { order: SubmittedOrder }) {
  const { t, language } = useLocale()
  return (
    <div className="checkout-page checkout-page--success">
      <div className="checkout-success-card">
        <div className="checkout-success-badge" aria-hidden="true">
          <PackageCheck size={36} strokeWidth={1.5} />
        </div>

        <h1 className="checkout-success-title">
          {t('checkout.orderSuccessTitle', {
            defaultValue: 'Order Placed Successfully!',
          })}
        </h1>

        <p className="checkout-success-message">
          {t('checkout.orderSuccessMessage', {
            defaultValue:
              'Thank you for your order. We have received it and will keep you updated by email.',
          })}
        </p>

        <div className="checkout-success-reference-box">
          <div className="checkout-ref-row">
            <span className="checkout-ref-label">
              {t('checkout.orderIdLabel', { defaultValue: 'Order Reference' })}
            </span>
            <span className="checkout-ref-number">{order.orderId}</span>
          </div>
          <div className="checkout-ref-row">
            <span className="checkout-ref-label">
              {t('cart.total', { defaultValue: 'Total' })}
            </span>
            <span className="checkout-ref-total">
              {order.displayTotal ?? formatPrice(order.total, language, order.currency)}
            </span>
          </div>
        </div>

        <div className="checkout-success-details-grid">
          <div className="checkout-success-detail-item">
            <span className="checkout-detail-label">
              {t('checkout.step1Title', { defaultValue: 'Contact Information' })}
            </span>
            <span className="checkout-detail-val">{order.contactEmail}</span>
            <span className="checkout-detail-val">{order.contactPhone}</span>
          </div>
          <div className="checkout-success-detail-item">
            <span className="checkout-detail-label">
              {t('checkout.step2Title', { defaultValue: 'Delivery Information' })}
            </span>
            <span className="checkout-detail-val">{order.recipientName}</span>
            <span className="checkout-detail-val">{order.deliveryAddress}</span>
            {order.deliveryEstimate && (
              <span className="checkout-detail-val checkout-detail-val--delivery">
                {t('checkout.estimatedDelivery', { defaultValue: 'Estimated delivery' })}: {order.deliveryEstimate}
              </span>
            )}
          </div>
        </div>

        <div className="checkout-success-actions">
          <Link to={`/track-order/${order.orderId}`} className="checkout-btn-primary">
            {language === 'ar' ? 'تتبع طلبك' : 'TRACK ORDER'}
          </Link>
          <Link to="/" className="checkout-btn-secondary">
            {t('common.continueShopping', { defaultValue: 'Continue Shopping' })}
          </Link>
        </div>
      </div>
    </div>
  )
}
