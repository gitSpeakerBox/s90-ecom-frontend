import { Clock, Lock } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import type { CheckoutController } from '../useCheckout'
import { CheckoutFieldError } from './CheckoutFieldError'

interface Props {
  steps: CheckoutController['steps']
  payment: CheckoutController['payment']
  /** Lines in the cart; the order button is disabled while it is empty. */
  itemCount: number
}

/**
 * Step 3: places the order. With online payment the customer then continues to
 * the provider's payment page; without it the order is saved with its payment
 * pending and this step says so. The server alone marks an order paid.
 */
export function PaymentStep({ steps, payment, itemCount }: Props) {
  const { t, language } = useLocale()
  const online = payment.online === true
  const buttonLabel = online ? t('payment.placeAndPay') : t('checkout.placeOrder', { defaultValue: 'PLACE ORDER' })

  return (
    <section
      className={`checkout-step-card ${
        steps.current === 3 ? 'checkout-step-card--active' : 'checkout-step-card--pending'
      }`}
      aria-labelledby="step-3-title"
    >
      <div className="checkout-step-header">
        <div className="checkout-step-header-left">
          <span className="checkout-step-badge" aria-hidden="true">
            3
          </span>
          <div className="checkout-step-title-group">
            <h2 id="step-3-title" className="checkout-step-title">
              {t('checkout.step3Title', { defaultValue: 'Payment' })}
            </h2>
            <span className="checkout-step-subtitle">
              {online
                ? t('payment.stepSubtitle')
                : t('checkout.paymentNotCollectedSubtitle', {
                    defaultValue: 'No payment is collected at this step',
                  })}
            </span>
          </div>
        </div>
      </div>

      {steps.current === 3 ? (
        <div className="checkout-payment-box-wrapper">
          {/* How this order is paid */}
          <div className="checkout-payment-box">
            <div className="checkout-payment-box-header">
              <div className="checkout-payment-box-title-wrap">
                {online ? <Lock size={18} className="checkout-payment-card-icon" /> : <Clock size={18} className="checkout-payment-card-icon" />}
                <span className="checkout-payment-box-heading">
                  {online ? t('payment.onlineTitle') : t('checkout.paymentPendingTitle', { defaultValue: 'Payment Pending' })}
                </span>
              </div>
            </div>
            <p className="checkout-payment-box-desc">
              {online
                ? t('payment.onlineNotice')
                : t('checkout.onlinePaymentUnavailableNotice', {
                    defaultValue:
                      'Online card and Apple Pay payment is not available yet, so you will not be charged now. Your order will be placed with its payment pending, and our team will contact you to arrange payment.',
                  })}
            </p>
          </div>

          <CheckoutFieldError message={payment.orderError} />

          {/* PLACE ORDER */}
          <button
            type="button"
            className="checkout-complete-order-btn"
            onClick={payment.onCompleteOrder}
            disabled={payment.isSubmitting || payment.online === null || itemCount === 0}
            aria-label={`${buttonLabel} (${payment.buttonTotalDisplay})`}
          >
            {payment.isSubmitting ? (
              <>
                <div className="checkout-btn-spinner" aria-hidden="true" />
                <span>
                  {t('checkout.placingOrder', {
                    defaultValue: 'Placing your order…',
                  })}
                </span>
              </>
            ) : (
              <>
                <span>
                  {buttonLabel}{' '}
                  ({payment.buttonTotalDisplay})
                </span>
              </>
            )}
          </button>

          {/* Back link to delivery */}
          <div className="checkout-payment-back-row">
            <button
              type="button"
              className="checkout-back-link-btn"
              onClick={() => steps.goTo(2)}
            >
              {t('checkout.backToDelivery', {
                defaultValue:
                  language === 'ar'
                    ? '→ العودة إلى معلومات التوصيل'
                    : '← Back to Delivery',
              })}
            </button>
          </div>
        </div>
      ) : (
        <div className="checkout-step-locked-note">
          <p>
            {language === 'ar'
              ? 'ستتمكن من تقديم طلبك فور اكتمال معلومات التوصيل.'
              : 'You can place your order once delivery information is completed.'}
          </p>
        </div>
      )}
    </section>
  )
}
