import { CreditCard, Lock, ShieldCheck } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import visaLogo from '../../../assets/payment/visa.svg'
import mastercardLogo from '../../../assets/payment/mastercard.svg'
import applePayLogo from '../../../assets/payment/apple-pay.svg'
import tabbyLogo from '../../../assets/payment/tabby.svg'
import tamaraLogo from '../../../assets/payment/tamara.svg'
import type { CheckoutController } from '../useCheckout'
import { CheckoutFieldError } from './CheckoutFieldError'

interface Props {
  steps: CheckoutController['steps']
  payment: CheckoutController['payment']
  /** Lines in the cart; the order button is disabled while it is empty. */
  itemCount: number
}

const PAYMENT_LOGOS = [
  { src: visaLogo, name: 'Visa', width: '48' },
  { src: mastercardLogo, name: 'Mastercard', width: '42' },
  { src: applePayLogo, name: 'Apple Pay', width: '48' },
  { src: tabbyLogo, name: 'Tabby', width: '50' },
  { src: tamaraLogo, name: 'Tamara', width: '54' },
]

/** Step 3: payment gateway notice and the Complete Order & Pay button. */
export function PaymentStep({ steps, payment, itemCount }: Props) {
  const { t, language } = useLocale()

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
              {t('checkout.securePaymentNomod', {
                defaultValue: 'Secure encrypted payment gateway via Nomod',
              })}
            </span>
          </div>
        </div>
      </div>

      {steps.current === 3 ? (
        <div className="checkout-payment-box-wrapper">
          {/* Encrypted Gateway Box */}
          <div className="checkout-payment-box">
            <div className="checkout-payment-box-header">
              <div className="checkout-payment-box-title-wrap">
                <CreditCard size={18} className="checkout-payment-card-icon" />
                <span className="checkout-payment-box-heading">
                  {t('checkout.cardOrApplePay', {
                    defaultValue: 'Credit / Debit Card / Apple Pay',
                  })}
                </span>
              </div>

              <span className="checkout-encrypted-badge">
                <ShieldCheck size={14} className="checkout-encrypted-shield" />
                <span>{t('checkout.encrypted', { defaultValue: 'Encrypted' })}</span>
              </span>
            </div>

            <p className="checkout-payment-box-desc">
              {t('checkout.nomodRedirectNotice', {
                defaultValue:
                  'After clicking "Complete Order & Pay", you will be safely redirected to the official encrypted checkout gateway to finalize your payment.',
              })}
            </p>

            {/* Payment Brand Logos */}
            <div
              className="checkout-payment-logos-row"
              aria-label={t('checkout.acceptedPaymentMethods', {
                defaultValue: 'Accepted Payment Methods',
              })}
            >
              {PAYMENT_LOGOS.map((logo) => (
                <span key={logo.name} className="checkout-brand-badge" title={logo.name}>
                  <img
                    src={logo.src}
                    alt={logo.name}
                    className="checkout-brand-img"
                    width={logo.width}
                    height="28"
                    loading="lazy"
                  />
                </span>
              ))}
            </div>
          </div>

          <CheckoutFieldError message={payment.orderError} />

          {/* COMPLETE ORDER & PAY */}
          <button
            type="button"
            className="checkout-complete-order-btn"
            onClick={payment.onCompleteOrder}
            disabled={payment.isSubmitting || itemCount === 0}
            aria-label={`${t('checkout.completeOrderAndPay', { defaultValue: 'COMPLETE ORDER & PAY' })} (${payment.buttonTotalDisplay})`}
          >
            {payment.isSubmitting ? (
              <>
                <div className="checkout-btn-spinner" aria-hidden="true" />
                <span>
                  {t('checkout.processingPayment', {
                    defaultValue: 'Processing Secure Payment...',
                  })}
                </span>
              </>
            ) : (
              <>
                <Lock size={16} strokeWidth={2.2} />
                <span>
                  {t('checkout.completeOrderAndPay', {
                    defaultValue: 'COMPLETE ORDER & PAY',
                  })}{' '}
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

          {/* Security Guarantee Note */}
          <p className="checkout-encryption-note">
            {t('checkout.encryptionGuarantee', {
              defaultValue:
                'Your transaction and personal information are protected with end-to-end industry encryption.',
            })}
          </p>
        </div>
      ) : (
        <div className="checkout-step-locked-note">
          <p>
            {language === 'ar'
              ? 'سيتم تفعيل خيارات الدفع فور اكتمال معلومات التوصيل.'
              : 'Payment options will become available once delivery information is completed.'}
          </p>
        </div>
      )}
    </section>
  )
}
