import { Link } from 'react-router-dom'
import { PackageCheck } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import { formatPrice } from '../../../../shared/utils/formatters'
import type { SubmittedOrder } from '../checkoutForm'

/**
 * Confirmation shown once the server has saved the order (the cart is already
 * emptied). The order is placed; its payment is shown separately and is
 * never reported as paid here: with online payment the customer continues to
 * the payment page, and /checkout/return shows the result.
 */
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
            defaultValue: 'Thank you for your order. We have received it.',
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
          <div className="checkout-ref-row">
            <span className="checkout-ref-label">
              {t('checkout.paymentStatusLabel', { defaultValue: 'Payment' })}
            </span>
            <span className="checkout-ref-payment checkout-ref-payment--pending">
              {t('checkout.paymentPendingTitle', { defaultValue: 'Payment Pending' })}
            </span>
          </div>
          <p className="checkout-ref-note" role="status">
            {order.online
              ? t(order.redirecting ? 'payment.redirecting' : 'payment.savedPayNow')
              : t('checkout.paymentNotCollectedNotice', {
                  defaultValue: 'No payment has been collected for this order yet. Our team will contact you to arrange payment.',
                })}
          </p>
        </div>

        {order.paymentError && (
          <p className="checkout-payment-error" role="alert">
            {t(order.paymentError)}
          </p>
        )}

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
          {order.online && !order.redirecting && (
            <Link to={`/checkout/return?order=${encodeURIComponent(order.orderId)}`} className="checkout-btn-primary">
              {t('payment.payNow')}
            </Link>
          )}
          <Link to={`/track-order/${order.orderId}`} className={order.online && !order.redirecting ? 'checkout-btn-secondary' : 'checkout-btn-primary'}>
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
