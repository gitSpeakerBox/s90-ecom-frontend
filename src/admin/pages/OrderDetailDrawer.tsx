import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ExternalLink } from 'lucide-react'
import type { Order, OrderItemCustomization, OrderPaymentLink, OrderStatus } from '../../shared/types/order'
import { Dialog } from '../components/Dialog'
import { OrderStatusBadge, PaymentStatusBadge } from '../components/StatusBadge'
import { useAdminData } from '../context/AdminDataContext'
import {
  createRecoveryLink,
  fetchOrderPayments,
  fetchPaymentEvents,
  type AdminPaymentEvent,
  getPaymentStatus,
  orderUnits,
  releasePayment,
  resolvePaymentReview,
  saveOrderPayment,
  saveOrderStatus,
  syncOrderPayments,
  type AdminPayment,
} from '../services/orderAdminService'
import { ApiError, errorMessage } from '../../shared/api/client'
import { useAdminAuth } from '../context/AdminAuthContext'
import { ORDER_STATUSES } from '../utils/status'
import { formatDate, money, num } from '../utils/format'
import { ProductImage } from '../../shared/components/ProductImage/ProductImage'
import './OrderDetailDrawer.css'

/** Product type of an order line (explicit per type). */
const ORDER_CATEGORY_LABEL: Record<Order['items'][number]['category'], string> = { jerseys: 'Jersey', shoes: 'Shoes', clothes: 'Clothes' }

interface Props {
  order: Order | null
  onClose: () => void
  /** Opened with "Edit Order": focus the editable fields (fulfilment status). */
  editing?: boolean
}

export function OrderDetailDrawer({ order, onClose, editing = false }: Props) {
  return (
    <Dialog
      open={Boolean(order)}
      onClose={onClose}
      variant="drawer"
      title={order ? `Order ${order.id}` : ''}
      subtitle={order ? `Placed ${formatDate(order.date)} · ${num(orderUnits(order))} item(s)` : undefined}
    >
      {order && <OrderDetailBody key={order.id} order={order} editing={editing} />}
    </Dialog>
  )
}

const PAYMENT_RECORD_LABEL: Record<AdminPayment['status'], string> = {
  initiated: 'Started',
  pending: 'Pending',
  succeeded: 'Succeeded',
  failed: 'Failed',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
}

const REVIEW_TEXT: Record<string, string> = {
  paid_after_cancellation: 'Money was received after the order was cancelled. Check it and arrange a refund in Ziina if needed.',
  duplicate_payment: 'Money was received for an order already recorded as paid. Check for a double payment.',
  paid_after_manual_update: 'Paid online after the payment had been marked failed or cancelled by hand.',
  paid_after_release: 'An attempt that had been released was paid after all. Check in Ziina that the customer was not charged twice.',
  coupon_not_redeemed: 'Paid with a coupon discount after its hold had expired and the coupon was no longer available. The total was not changed.',
  amount_or_currency_mismatch: 'The provider reported a different amount or currency. The order was NOT marked paid.',
  order_missing: 'The order of this payment could not be found.',
}

const PROVIDER_LABEL: Record<string, string> = { ziina: 'Ziina', payment_link: 'Payment link' }

/** The order's payment records, with anything that needs a person's attention. */
function OrderPayments({ order }: { order: Order }) {
  const { commitOrders } = useAdminData()
  const [payments, setPayments] = useState<AdminPayment[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const canManage = useAdminAuth().hasPermission('payments:manage')
  const [reason, setReason] = useState('')
  const [noPayment, setNoPayment] = useState(false)
  const [acting, setActing] = useState(false)
  const act = async (run: () => Promise<AdminPayment[]>, done: string) => {
    setActing(true)
    setError(null)
    try {
      setPayments(await run())
      setReason('')
      setNoPayment(false)
      commitOrders(done)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setActing(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    fetchOrderPayments(order.id)
      .then((list) => !cancelled && setPayments(list))
      .catch((err: unknown) => !cancelled && setError(errorMessage(err)))
    return () => {
      cancelled = true
    }
  }, [order.id])

  const check = async () => {
    setChecking(true)
    setError(null)
    try {
      setPayments(await syncOrderPayments(order))
      commitOrders(`Payments of order ${order.id} checked with Ziina.`)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setChecking(false)
    }
  }

  // Without payment records there is still a history to read (e.g. payment changed by hand).
  if (!error && !payments?.length && !canManage) return null
  const unconfirmed = payments?.some((p) => p.provider === 'ziina' && p.status !== 'succeeded')
  const underReview = payments?.filter((p) => p.reviewReason && !p.reviewResolvedAt) ?? []
  // (The server refuses a cancelled order.)
  const online = order.paymentStatus !== 'paid' && !/cash on delivery/i.test(order.paymentMethod)
  // Something an Admin can release: an unreleased attempt, or an online payment marked failed or cancelled.
  const releasable =
    online && (order.paymentStatus === 'failed' || order.paymentStatus === 'cancelled' || (payments?.some((p) => p.provider === 'ziina' && p.status !== 'succeeded' && !p.releasedAt) ?? false))
  const reasonOk = reason.trim().length >= 5

  return (
    <div className="adm-dialog-section">
      <h3 className="adm-dialog-section__title">Payments</h3>
      {payments?.map((p) => (
        <dl className="adm-detail-list" key={p.id} style={{ marginBottom: 12 }}>
          <dt>{PROVIDER_LABEL[p.provider] ?? p.provider}</dt>
          <dd>
            {PAYMENT_RECORD_LABEL[p.status] ?? p.status}
            {p.isTest ? ' (test)' : ''} · <span className="adm-num">{p.currency} {p.amount.toFixed(2)}</span>
          </dd>
          {p.reference && (
            <>
              <dt>Reference</dt>
              <dd style={{ overflowWrap: 'anywhere' }}>{p.reference}</dd>
            </>
          )}
          <dt>{p.paidAt ? 'Paid' : 'Started'}</dt>
          <dd>{new Date(p.paidAt ?? p.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</dd>
          {p.settledAmount !== undefined && (
            <>
              <dt>Settlement</dt>
              <dd className="adm-num">
                {p.settledCurrency} {p.settledAmount.toFixed(2)}
                {p.feeAmount !== undefined ? ` (fee ${p.feeAmount.toFixed(2)})` : ''}
              </dd>
            </>
          )}
          {p.failureReason && (
            <>
              <dt>Reason</dt>
              <dd>{p.failureReason.replace(/_/g, ' ')}</dd>
            </>
          )}
          {p.needsReconciliation && (
            <>
              <dt>Check needed</dt>
              <dd className="adm-field-error" role="alert">
                Ziina has not confirmed a result. Use “Check with Ziina”, or look the payment up in Ziina, before asking the customer to pay again.
              </dd>
            </>
          )}
          {p.releasedAt && (
            <>
              <dt>Released</dt>
              <dd>{new Date(p.releasedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} — still checked for a late payment</dd>
            </>
          )}
          {p.reviewReason && (
            <>
              <dt>{p.reviewResolvedAt ? 'Reviewed' : 'Review needed'}</dt>
              <dd className={p.reviewResolvedAt ? undefined : 'adm-field-error'} role={p.reviewResolvedAt ? undefined : 'alert'}>
                {REVIEW_TEXT[p.reviewReason] ?? p.reviewReason}
              </dd>
            </>
          )}
        </dl>
      ))}
      {unconfirmed && (
        <button type="button" className="adm-btn adm-btn--sm" onClick={check} disabled={checking} aria-busy={checking}>
          Check with Ziina
        </button>
      )}
      {canManage && (releasable || underReview.length > 0) && (
        <div className="adm-pay-actions">
          <label className="adm-field">
            <span className="adm-label">Reason (required)</span>
            <input className="adm-input" name="paymentReason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </label>
          {underReview.map((p) => (
            <button
              key={p.id}
              type="button"
              className="adm-btn adm-btn--sm"
              disabled={acting || !reasonOk}
              onClick={() => act(() => resolvePaymentReview(order, p.id, reason.trim()), `Review closed for order ${order.id}.`)}
            >
              Resolve review ({p.currency} {p.amount.toFixed(2)})
            </button>
          ))}
          {releasable && (
            <>
              <label className="adm-pay-actions__check">
                <input type="checkbox" checked={noPayment} onChange={(e) => setNoPayment(e.target.checked)} />
                <span>I checked in Ziina: no payment was completed for this order.</span>
              </label>
              <button
                type="button"
                className="adm-btn adm-btn--sm"
                disabled={acting || !reasonOk || !noPayment}
                onClick={() => act(() => releasePayment(order, reason.trim()), `Order ${order.id} can be paid again.`)}
              >
                Release for a new payment
              </button>
            </>
          )}
        </div>
      )}
      {error && (
        <p className="adm-field-error" role="alert" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
      {canManage && <PaymentHistory orderNumber={order.id} />}
    </div>
  )
}

/** "status_changed" → "Status changed". */
const readable = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ')

/** Read-only payment history, loaded when asked for. */
function PaymentHistory({ orderNumber }: { orderNumber: string }) {
  const [events, setEvents] = useState<AdminPaymentEvent[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      setEvents(await fetchPaymentEvents(orderNumber))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ marginTop: 12 }}>
      <button type="button" className="adm-btn adm-btn--sm" onClick={load} disabled={loading}>
        {loading ? 'Loading…' : events ? 'Refresh payment history' : 'Show payment history'}
      </button>
      {error && (
        <p className="adm-field-error" role="alert" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
      {events?.length === 0 && <p className="adm-hint" style={{ marginTop: 8 }}>No history recorded for this order.</p>}
      {events?.map((e) => (
        <dl className="adm-detail-list" key={e.id} style={{ marginTop: 12 }}>
          <dt>{new Date(e.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</dt>
          <dd>
            {readable(e.subject)}: {readable(e.action)}
          </dd>
          {e.toStatus && (
            <>
              <dt>Status</dt>
              <dd>{e.fromStatus ? `${readable(e.fromStatus)} → ${readable(e.toStatus)}` : readable(e.toStatus)}</dd>
            </>
          )}
          <dt>By</dt>
          <dd>{e.actor ?? `Automatic (${readable(e.source)})`}</dd>
          {(e.reason || e.reviewReason) && (
            <>
              <dt>Reason</dt>
              <dd>{e.reason ?? readable(e.reviewReason!)}</dd>
            </>
          )}
        </dl>
      ))}
    </div>
  )
}

const DISPATCH_STATUSES: ReadonlySet<OrderStatus> = new Set(['Shipped', 'Out for delivery', 'Delivered'])

/**
 * Why the order cannot move to `next` (null = it can). Mirrors the server's
 * rules, which decide: forward only, Delivered is final, and an online payment
 * must be confirmed before shipping (Cash on Delivery is collected at the door).
 */
function statusBlocked(order: Order, next: OrderStatus): string | null {
  if (next === order.status) return null
  if (order.status === 'Delivered') return 'Delivered orders are final.'
  if (ORDER_STATUSES.indexOf(next) < ORDER_STATUSES.indexOf(order.status)) return 'An order cannot move back.'
  const cod = /cash on delivery/i.test(order.paymentMethod)
  const payment = order.paymentStatus
  if (DISPATCH_STATUSES.has(next) && payment && payment !== 'paid' && !(cod && payment === 'pending')) {
    return payment === 'pending' ? 'Confirm the payment before shipping.' : `Payment ${payment} — cannot ship.`
  }
  return null
}

function OrderDetailBody({ order, editing }: { order: Order; editing: boolean }) {
  const { commitOrders } = useAdminData()
  const [nextStatus, setNextStatus] = useState<OrderStatus>(order.status)
  const [saving, setSaving] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)
  const statusRef = useRef<HTMLSelectElement>(null)
  // "Edit Order": after the drawer's own focus handling, move focus to the status control.
  useEffect(() => {
    if (!editing) return
    const timer = setTimeout(() => {
      statusRef.current?.scrollIntoView({ block: 'center' })
      statusRef.current?.focus()
    }, 60)
    return () => clearTimeout(timer)
  }, [editing])
  const updateStatus = async () => {
    setSaving(true)
    setStatusError(null)
    try {
      await saveOrderStatus(order, nextStatus)
      commitOrders(`Order ${order.id} marked as ${nextStatus}.`)
    } catch (err) {
      setStatusError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }
  const [paymentSaving, setPaymentSaving] = useState(false)
  const [paymentError, setPaymentError] = useState<string | null>(null)
  // A recorded payment cannot be undone, so the chosen outcome is confirmed before it is saved.
  const [confirmOutcome, setConfirmOutcome] = useState<'paid' | 'failed' | null>(null)
  const canManage = useAdminAuth().hasPermission('payments:manage')
  const [paymentNote, setPaymentNote] = useState('')
  // Set when the server says a Ziina attempt is still open: the Admin must say they have checked it.
  const [openAttempt, setOpenAttempt] = useState(false)
  const [openChecked, setOpenChecked] = useState(false)
  const recordPayment = async (outcome: 'paid' | 'failed') => {
    setPaymentSaving(true)
    setPaymentError(null)
    try {
      await saveOrderPayment(order, outcome, { note: paymentNote.trim() || undefined, ...(openChecked ? { acknowledgeOpenAttempt: true } : {}) })
      setConfirmOutcome(null)
      commitOrders(outcome === 'paid' ? `Payment received for order ${order.id}.` : `Payment of order ${order.id} marked as failed.`)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PAYMENT_ATTEMPT_OPEN') setOpenAttempt(true)
      else setConfirmOutcome(null)
      setPaymentError(errorMessage(err))
    } finally {
      setPaymentSaving(false)
    }
  }
  // A recorded online payment still pending can be confirmed (or marked failed) here until a payment provider does it.
  const paymentPending = order.paymentStatus === 'pending' && !/cash on delivery/i.test(order.paymentMethod)
  const noteOk = paymentNote.trim().length >= 5
  const addr = order.shippingAddress

  return (
    <>
      <div className="adm-dialog-section">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={getPaymentStatus(order)} />
        </div>
        <div className={`adm-status-update${editing ? ' is-editing' : ''}`}>
          <label className="adm-field">
            <span className="adm-label">Update fulfilment status</span>
            <select
              ref={statusRef}
              className="adm-select"
              name="orderStatus"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
            >
              {ORDER_STATUSES.map((s) => {
                const blocked = statusBlocked(order, s)
                return (
                  <option key={s} value={s} disabled={blocked !== null}>
                    {blocked ? `${s} (${blocked})` : s}
                  </option>
                )
              })}
            </select>
          </label>
          <button
            type="button"
            className="adm-btn adm-btn--primary"
            disabled={nextStatus === order.status || saving}
            aria-busy={saving}
            onClick={updateStatus}
          >
            {saving ? 'Saving…' : 'Update status'}
          </button>
        </div>
        {statusError ? (
          <p className="adm-field-error" role="alert" style={{ marginTop: 8 }}>
            {statusError}
          </p>
        ) : (
          <p className="adm-hint" style={{ marginTop: 8 }}>
            Saved to the order — the customer sees the new status on their Track Order page.
          </p>
        )}
      </div>

      <div className="adm-dialog-section">
        <h3 className="adm-dialog-section__title">Customer & delivery</h3>
        <dl className="adm-detail-list">
          <dt>Name</dt>
          <dd>{addr.fullName}</dd>
          <dt>Email</dt>
          {order.customerEmail ? <dd>{order.customerEmail}</dd> : <dd className="adm-muted">Not recorded on this order</dd>}
          <dt>Phone</dt>
          <dd>{addr.phone ?? '—'}</dd>
          <dt>Address</dt>
          <dd>
            {addr.street}
            <br />
            {[addr.city, addr.region, addr.country].filter(Boolean).join(', ')}
            {addr.postalCode ? ` · ${addr.postalCode}` : ''}
          </dd>
          <dt>Payment method</dt>
          <dd>{order.paymentMethod}</dd>
          <dt>Payment status</dt>
          <dd>
            {getPaymentStatus(order)}{' '}
            <span className="adm-muted">{order.paymentStatus ? '(recorded on the order)' : '(derived from payment method)'}</span>
          </dd>
          {order.displayCurrency && typeof order.displayTotal === 'number' && (
            <>
              <dt>Customer amount</dt>
              <dd className="adm-num">
                {order.displayCurrency} {order.displayTotal.toFixed(2)}
              </dd>
            </>
          )}
          {paymentPending && canManage && (
            <>
              <dt>Recovery link</dt>
              <dd>
                <RecoveryLinkField orderNumber={order.id} />
              </dd>
            </>
          )}
          {paymentPending && !canManage && (
            <>
              <dt>Record payment</dt>
              <dd className="adm-muted">Only an Admin can record or change an online payment.</dd>
            </>
          )}
          {paymentPending && canManage && (
            <>
              <dt>Record payment</dt>
              <dd>
                <label className="adm-field" style={{ marginBottom: 8 }}>
                  <span className="adm-label">Reason (required)</span>
                  <input className="adm-input" name="manualReason" value={paymentNote} maxLength={500} onChange={(e) => setPaymentNote(e.target.value)} />
                </label>
                {openAttempt && confirmOutcome && (
                  <label className="adm-pay-actions__check adm-field-error" role="alert">
                    <input type="checkbox" checked={openChecked} onChange={(e) => setOpenChecked(e.target.checked)} />
                    <span>A Ziina payment is still open or unconfirmed. I checked it in Ziina and want to record this by hand anyway.</span>
                  </label>
                )}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {confirmOutcome ? (
                    <>
                      <button
                        type="button"
                        className="adm-btn adm-btn--primary"
                        disabled={paymentSaving || !noteOk || (openAttempt && !openChecked)}
                        aria-busy={paymentSaving}
                        onClick={() => recordPayment(confirmOutcome)}
                      >
                        {confirmOutcome === 'paid' ? 'Confirm: money received' : 'Confirm: payment failed'}
                      </button>
                      <button type="button" className="adm-btn" onClick={() => setConfirmOutcome(null)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="adm-btn adm-btn--primary" disabled={paymentSaving} aria-busy={paymentSaving} onClick={() => setConfirmOutcome('paid')}>
                        Mark as paid
                      </button>
                      <button type="button" className="adm-btn" disabled={paymentSaving} onClick={() => setConfirmOutcome('failed')}>
                        Payment failed
                      </button>
                    </>
                  )}
                </div>
                {confirmOutcome && (
                  <p className="adm-hint" style={{ marginTop: 8 }} role="status">
                    This cannot be undone. Check that the amount arrived in the bank or provider account first.
                  </p>
                )}
                {paymentError ? (
                  <p className="adm-field-error" role="alert" style={{ marginTop: 8 }}>
                    {paymentError}
                  </p>
                ) : (
                  <p className="adm-hint" style={{ marginTop: 8 }}>
                    Paid uses up the order's coupon for this customer; failed gives it back.
                  </p>
                )}
              </dd>
            </>
          )}
          {order.paymentLink && (
            <>
              <dt>Payment link</dt>
              <dd>
                <PaymentLinkField link={order.paymentLink} />
              </dd>
            </>
          )}
        </dl>
      </div>

      {/* Read again when the order's payment or status changes. */}
      <OrderPayments key={`${order.paymentStatus}-${order.status}`} order={order} />

      <div className="adm-dialog-section">
        <h3 className="adm-dialog-section__title">Items</h3>
        <ul className="adm-order-items">
          {order.items.map((item, i) => (
            <li key={`${item.productSlug}-${item.size}-${i}`}>
              <ProductImage src={item.productImage} requestWidth={120} alt="" className="adm-thumb" placeholderClassName="adm-thumb adm-thumb--placeholder" iconSize={16} />
              <div style={{ minWidth: 0 }}>
                <div className="adm-cell-primary">{item.productName}</div>
                <div className="adm-cell-secondary">
                  Size {item.size} · Qty {item.quantity} · {ORDER_CATEGORY_LABEL[item.category] ?? item.category}
                </div>
                {item.customization && <div className="adm-cell-secondary">{customizationText(item.customization)}</div>}
              </div>
              <span className="adm-num adm-cell-primary">{money(item.price * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="adm-order-totals adm-num">
          <div>
            <span>Subtotal</span>
            <span>{money(order.subtotal)}</span>
          </div>
          <div>
            <span>Shipping</span>
            <span>{order.shippingFee === 0 ? 'Free' : money(order.shippingFee)}</span>
          </div>
          {order.discount ? (
            <div>
              <span>Discount{order.couponCode ? ` (${order.couponCode})` : ''}</span>
              <span>− {money(order.discount)}</span>
            </div>
          ) : null}
          <div className="is-total">
            <span>Total</span>
            <span>{money(order.total)}</span>
          </div>
        </div>
      </div>

      <div className="adm-dialog-section">
        <h3 className="adm-dialog-section__title">Timeline</h3>
        <ol className="adm-timeline">
          {order.timeline.map((step) => (
            <li
              key={step.status}
              className={`${step.completed ? 'is-done' : ''} ${step.isCurrent ? 'is-current' : ''}`}
            >
              <span className="adm-timeline__dot" aria-hidden="true">
                {step.completed && <Check size={12} strokeWidth={3} />}
              </span>
              <div>
                <div className="adm-timeline__title">
                  {step.status}
                  {step.isCurrent && <span className="adm-muted"> · current</span>}
                </div>
                <div className="adm-timeline__meta">
                  {step.completed ? [step.date, step.time].filter(Boolean).join(' · ') || 'Completed' : 'Pending'}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  )
}

/** "Authentic · Shorts · Track · Badges: UEFA" */
function customizationText(c: OrderItemCustomization): string {
  return [
    c.version === 'authentic' ? 'Authentic' : 'Stadium',
    c.shorts ? 'Shorts' : null,
    c.track ? 'Track' : null,
    c.badges.length ? `Badges: ${c.badges.join(', ')}` : null,
    c.sponsorBadges.length ? `Sponsors: ${c.sponsorBadges.join(', ')}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

const LINK_STATUS: Record<OrderPaymentLink['status'], string> = {
  active: 'Active — awaiting payment',
  paid: 'Paid',
  expired: 'Expired',
  cancelled: 'Cancelled',
}

/** Admin only: a new link for the customer to pay this order. Shown once; only its hash is stored. */
function RecoveryLinkField({ orderNumber }: { orderNumber: string }) {
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const create = async () => {
    setBusy(true)
    setError(null)
    setCopied(false)
    try {
      setLink(await createRecoveryLink(orderNumber))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link!.url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="adm-paylink">
      {link && (
        <>
          <input className="adm-input adm-paylink__url" value={link.url} readOnly aria-label="Recovery link" onFocus={(e) => e.currentTarget.select()} />
          <div className="adm-paylink__actions">
            <button type="button" className="adm-btn adm-btn--sm" onClick={copy}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <span className="adm-hint">Copy it now: it is not shown again. Expires {formatDate(link.expiresAt.slice(0, 10))}.</span>
        </>
      )}
      <button type="button" className="adm-btn adm-btn--sm" onClick={create} disabled={busy} aria-busy={busy}>
        {link ? 'Replace link' : 'Create recovery link'}
      </button>
      <span className="adm-hint">Send it only to this order's customer. A new link stops the earlier one.</span>
      {error && (
        <p className="adm-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** The payment link sent to the customer, with copy / open actions. */
function PaymentLinkField({ link }: { link: OrderPaymentLink }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="adm-paylink">
      <input className="adm-input adm-paylink__url" value={link.url} readOnly aria-label="Payment link" onFocus={(e) => e.currentTarget.select()} />
      <div className="adm-paylink__actions">
        <button type="button" className="adm-btn adm-btn--sm" onClick={copy}>
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? 'Copied' : 'Copy link'}
        </button>
        <a className="adm-btn adm-btn--sm" href={link.url} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={14} aria-hidden="true" /> Open
        </a>
      </div>
      <span className="adm-hint">
        {LINK_STATUS[link.status]} · expires {formatDate(link.expiresAt.slice(0, 10))}
      </span>
    </div>
  )
}
