import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ApiError, apiRequest } from '../../../shared/api/client'
import { formatPrice } from '../../../shared/utils/formatters'
import { useLocale } from '../../context/LocaleContext'
import './PaymentLink.css'

/** GET /api/payments/links/:token — what a payment link shows (no address, email or phone). */
interface PaymentLinkSummary {
  orderNumber: string
  customerName: string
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

type State = { kind: 'loading' } | { kind: 'error'; notFound: boolean } | { kind: 'ready'; data: PaymentLinkSummary }

/**
 * /pay/:token — the page a customer opens from a payment link sent with an
 * Admin manual order. It shows the order and the amount due; the order's
 * payment status comes from the server only (opening the link never marks it paid).
 */
export function PaymentLink() {
  const { token = '' } = useParams()
  const { t, language } = useLocale()
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    apiRequest<{ data: PaymentLinkSummary }>(`/api/payments/links/${encodeURIComponent(token)}`)
      .then((res) => !cancelled && setState({ kind: 'ready', data: res.data }))
      .catch((err: unknown) => !cancelled && setState({ kind: 'error', notFound: err instanceof ApiError && err.status === 404 }))
    return () => {
      cancelled = true
    }
  }, [token])

  if (state.kind === 'loading') {
    return (
      <main className="paylink">
        <p className="paylink-muted" role="status">
          {t('payLink.loading')}
        </p>
      </main>
    )
  }
  if (state.kind === 'error') {
    return (
      <main className="paylink">
        <h1 className="paylink-title">{t('payLink.title')}</h1>
        <p className="paylink-note paylink-note--warn" role="alert">
          {state.notFound ? t('payLink.notFound') : t('payLink.loadError')}
        </p>
      </main>
    )
  }

  const d = state.data
  const money = (n: number) => formatPrice(n, language, d.currency, { alreadyConverted: true })
  const paid = d.paymentStatus === 'paid'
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
        <p className="paylink-muted">{t('payLink.greeting', { name: d.customerName })}</p>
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
        <p className={`paylink-note${paid ? ' paylink-note--ok' : status === 'active' ? '' : ' paylink-note--warn'}`}>
          {paid ? t('payLink.paidMessage') : status === 'active' ? t('payLink.pendingMessage') : t('payLink.closedMessage')}
        </p>
        {status === 'active' && (
          <p className="paylink-muted">
            {t('payLink.expires', { date: new Intl.DateTimeFormat(language === 'ar' ? 'ar' : 'en-GB', { dateStyle: 'medium' }).format(new Date(d.expiresAt)) })}
          </p>
        )}
      </div>
    </main>
  )
}
