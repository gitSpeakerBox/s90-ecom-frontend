import { useEffect, useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, apiRequest } from '../../../shared/api/client'
import { formatPrice } from '../../../shared/utils/formatters'
import { useLocale } from '../../context/LocaleContext'
import { linkHeaders, linkPaymentStatus, payLabelKey, rememberedLinkToken, rememberLinkToken, startLinkPayment, useOnlinePayment } from '../../services/paymentService'
import { usePayment } from './usePayment'
import './PaymentLink.css'

/** GET /api/payments/link — what a payment link shows (no name, address, email or phone). */
interface PaymentLinkSummary {
  orderNumber: string
  items: { name: { en: string; ar: string }; size: string; quantity: number; lineTotal: number; options: string[]; badges: { en: string; ar: string }[] }[]
  subtotal: number
  discount: number
  shippingFee: number
  total: number
  currency: string
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded' | 'cancelled'
  linkStatus: 'active' | 'paid' | 'expired' | 'cancelled'
  expiresAt: string
}

type State = { kind: 'loading' } | { kind: 'error'; reason: 'notFound' | 'closed' | 'failed' } | { kind: 'ready'; data: PaymentLinkSummary }

/**
 * /pay#token (and the older /pay/:token) — the page a customer opens from a
 * payment or recovery link. It shows the order and the amount due, in the
 * order's own currency, and takes the online payment when it is available; the
 * payment status comes from the server only (opening the link never marks it paid).
 */
export function PaymentLink() {
  const { token: pathToken } = useParams()
  const hashToken = useLocation().hash.slice(1)
  const given = pathToken || hashToken
  useEffect(() => {
    if (given) rememberLinkToken(given)
  }, [given])
  // Coming back from the payment page the address carries no token: this tab remembers it.
  const token = given || rememberedLinkToken()
  return <LinkedOrder key={token} token={token} />
}

function LinkedOrder({ token }: { token: string }) {
  const { t, language } = useLocale()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const returned = useSearchParams()[0].get('payment')
  const online = useOnlinePayment()
  const payment = usePayment(online && token ? () => linkPaymentStatus(token) : null, () => startLinkPayment(token), returned === 'return')
  const paymentState = payment.status?.state

  useEffect(() => {
    let cancelled = false
    if (!token) return
    apiRequest<{ data: PaymentLinkSummary }>('/api/payments/link', { headers: linkHeaders(token) })
      .then((res) => !cancelled && setState({ kind: 'ready', data: res.data }))
      .catch((err: unknown) => {
        if (cancelled) return
        const status = err instanceof ApiError ? err.status : 0
        setState({ kind: 'error', reason: status === 404 ? 'notFound' : status === 409 ? 'closed' : 'failed' })
      })
    return () => {
      cancelled = true
    }
    // Read again once the server has settled the payment.
  }, [token, paymentState])

  if (state.kind === 'loading' && token) {
    return (
      <main className="paylink">
        <p className="paylink-muted" role="status">
          {t('payLink.loading')}
        </p>
      </main>
    )
  }
  if (state.kind !== 'ready') {
    // A used-up recovery link shows nothing about the order, only that it was paid.
    const paidNow = paymentState === 'paid'
    const message = !token
      ? t('payLink.reopen')
      : paidNow
        ? t('payLink.paidMessage')
        : state.kind === 'error' && state.reason !== 'failed'
          ? t(state.reason === 'notFound' ? 'payLink.notFound' : 'payLink.closedMessage')
          : t('payLink.loadError')
    return (
      <main className="paylink">
        <h1 className="paylink-title">{t('payLink.title')}</h1>
        <p className={`paylink-note paylink-note--${paidNow ? 'ok' : 'warn'}`} role="alert">
          {message}
        </p>
      </main>
    )
  }

  const d = state.data
  const money = (n: number) => formatPrice(n, language, d.currency, { alreadyConverted: true })
  const paid = d.paymentStatus === 'paid' || paymentState === 'paid'
  const status = paid ? 'paid' : d.linkStatus
  const localized = (v: { en: string; ar: string }) => (language === 'ar' && v.ar) || v.en

  return (
    <main className="paylink">
      <h1 className="paylink-title">{t('payLink.title')}</h1>
      <div className="paylink-card">
        <div className="paylink-head">
          <span className="paylink-order">{t('payLink.order', { number: d.orderNumber })}</span>
          <span className={`paylink-status paylink-status--${status}`}>{t(`payLink.status.${status}`)}</span>
        </div>
        <p className="paylink-muted">{t('payLink.intro')}</p>
        <ul className="paylink-items">
          {d.items.map((item, i) => (
            <li key={i}>
              <div>
                <div className="paylink-item-name">{localized(item.name)}</div>
                <div className="paylink-muted">
                  {[t('payLink.size', { size: item.size }), t('payLink.qty', { count: item.quantity }), ...item.options, ...item.badges.map(localized)].join(' · ')}
                </div>
              </div>
              <span className="paylink-amount">{money(item.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="paylink-totals">
          <div>
            <dt>{t('payLink.subtotal')}</dt>
            <dd>{money(d.subtotal)}</dd>
          </div>
          <div>
            <dt>{t('payLink.shipping')}</dt>
            <dd>{d.shippingFee === 0 ? t('payLink.free') : money(d.shippingFee)}</dd>
          </div>
          {d.discount > 0 && (
            <div>
              <dt>{t('payLink.discount')}</dt>
              <dd>− {money(d.discount)}</dd>
            </div>
          )}
          <div className="is-total">
            <dt>{t('payLink.total')}</dt>
            <dd>{money(d.total)}</dd>
          </div>
        </dl>
        <p className={`paylink-note${paid ? ' paylink-note--ok' : status === 'active' ? '' : ' paylink-note--warn'}`} role="status">
          {paid
            ? t('payLink.paidMessage')
            : status !== 'active'
              ? t('payLink.closedMessage')
              : !online
                ? t('payLink.pendingMessage')
                : returned === 'cancelled' && paymentState === 'open'
                  ? t('payment.state.cancelled')
                  : t(`payment.state.${paymentState ?? 'none'}`)}
        </p>
        {payment.payError && (
          <p className="paylink-note paylink-note--warn" role="alert">
            {payment.payError}
          </p>
        )}
        {!paid && status === 'active' && payment.status?.canPay && (
          <button type="button" className="paylink-btn" onClick={payment.pay} disabled={payment.busy}>
            {payment.busy ? t('payment.redirecting') : t(payLabelKey(paymentState))}
          </button>
        )}
        {status === 'active' && (
          <p className="paylink-muted">
            {t('payLink.expires', { date: new Intl.DateTimeFormat(language === 'ar' ? 'ar' : 'en-GB', { dateStyle: 'medium' }).format(new Date(d.expiresAt)) })}
          </p>
        )}
      </div>
    </main>
  )
}
