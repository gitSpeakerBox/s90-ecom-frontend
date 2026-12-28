import { Link, useSearchParams } from 'react-router-dom'
import { formatPrice } from '../../../shared/utils/formatters'
import { useAuth } from '../../context/AuthContext'
import { useLocale } from '../../context/LocaleContext'
import { orderPaymentStatus, payLabelKey, startOrderPayment } from '../../services/paymentService'
import { usePayment } from './usePayment'
import './PaymentLink.css'

/**
 * /checkout/return?order=… — where the payment page sends the customer back,
 * and where an unpaid order can be paid. What the address says never counts:
 * the state shown is the server's.
 */
export function PaymentReturn() {
  const [params] = useSearchParams()
  const orderNumber = (params.get('order') ?? '').trim().toUpperCase()
  const cancelled = params.get('result') === 'cancelled'
  const { t, language } = useLocale()
  const { user, status: auth } = useAuth()
  // Asked once the session (and its CSRF token) has been restored.
  const fetchStatus = orderNumber && auth !== 'restoring' ? () => orderPaymentStatus(orderNumber) : null
  const { status, loadError, payError, busy, pay, refresh } = usePayment(fetchStatus, () => startOrderPayment(orderNumber), !cancelled)

  const state = status?.state
  const tone = state === 'paid' ? ' paylink-note--ok' : state === 'failed' || state === 'review' || state === 'expired' || state === 'unconfirmed' ? ' paylink-note--warn' : ''
  const message = !state ? null : cancelled && state === 'open' ? t('payment.state.cancelled') : t(`payment.state.${state}`)

  return (
    <main className="paylink">
      <h1 className="paylink-title">{t('payment.title')}</h1>
      <div className="paylink-card" aria-live="polite">
        {orderNumber && (
          <div className="paylink-head">
            <span className="paylink-order">{t('payLink.order', { number: orderNumber })}</span>
            {status?.amount != null && status.currency && (
              <span className="paylink-amount">{formatPrice(status.amount, language, status.currency, { alreadyConverted: true })}</span>
            )}
          </div>
        )}
        {!orderNumber || loadError === 'notFound' ? (
          <p className="paylink-note paylink-note--warn" role="alert">
            {t('payment.notFound')}
          </p>
        ) : loadError ? (
          <p className="paylink-note paylink-note--warn" role="alert">
            {t('payment.loadError')}
          </p>
        ) : !status ? (
          <p className="paylink-muted" role="status">
            {t('payment.checking')}
          </p>
        ) : (
          <p className={`paylink-note${tone}`} role="status">
            {message}
          </p>
        )}
        {payError && (
          <p className="paylink-note paylink-note--warn" role="alert">
            {payError}
          </p>
        )}
        {status?.canPay && (
          <button type="button" className="paylink-btn" onClick={pay} disabled={busy}>
            {busy ? t('payment.redirecting') : t(payLabelKey(state))}
          </button>
        )}
        {(loadError === 'failed' || state === 'processing' || state === 'open' || state === 'action_required' || state === 'unconfirmed') && (
          <button type="button" className="paylink-btn paylink-btn--secondary" onClick={refresh}>
            {t('payment.checkAgain')}
          </button>
        )}
        <Link className="paylink-btn paylink-btn--secondary" to={user && orderNumber ? `/track-order/${orderNumber}` : '/'}>
          {user ? t('payment.viewOrder') : t('common.continueShopping', { defaultValue: 'Continue Shopping' })}
        </Link>
      </div>
    </main>
  )
}
