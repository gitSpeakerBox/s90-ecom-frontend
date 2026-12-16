import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ExternalLink } from 'lucide-react'
import type { Order, OrderItemCustomization, OrderPaymentLink, OrderStatus } from '../../shared/types/order'
import { Dialog } from '../components/Dialog'
import { OrderStatusBadge, PaymentStatusBadge } from '../components/StatusBadge'
import { useAdminData } from '../context/AdminDataContext'
import { getPaymentStatus, orderUnits, saveOrderPayment, saveOrderStatus } from '../services/orderAdminService'
import { errorMessage } from '../../shared/api/client'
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

function OrderDetailBody({ order, editing }: { order: Order; editing: boolean }) {
  const { commit } = useAdminData()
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
      commit(() => {}, `Order ${order.id} marked as ${nextStatus}.`)
    } catch (err) {
      setStatusError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }
  const [paymentSaving, setPaymentSaving] = useState(false)
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const recordPayment = async (outcome: 'paid' | 'failed') => {
    setPaymentSaving(true)
    setPaymentError(null)
    try {
      await saveOrderPayment(order, outcome)
      commit(() => {}, outcome === 'paid' ? `Payment received for order ${order.id}.` : `Payment of order ${order.id} marked as failed.`)
    } catch (err) {
      setPaymentError(errorMessage(err))
    } finally {
      setPaymentSaving(false)
    }
  }
  // A recorded online payment still pending can be confirmed (or marked failed) here until a payment provider does it.
  const paymentPending = order.paymentStatus === 'pending' && !/cash on delivery/i.test(order.paymentMethod)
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
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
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
          {paymentPending && (
            <>
              <dt>Record payment</dt>
              <dd>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="adm-btn adm-btn--primary" disabled={paymentSaving} aria-busy={paymentSaving} onClick={() => recordPayment('paid')}>
                    Mark as paid
                  </button>
                  <button type="button" className="adm-btn" disabled={paymentSaving} onClick={() => recordPayment('failed')}>
                    Payment failed
                  </button>
                </div>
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

      <div className="adm-dialog-section">
        <h3 className="adm-dialog-section__title">Items</h3>
        <ul className="adm-order-items">
          {order.items.map((item, i) => (
            <li key={`${item.productSlug}-${item.size}-${i}`}>
              <ProductImage src={item.productImage} alt="" className="adm-thumb" placeholderClassName="adm-thumb adm-thumb--placeholder" iconSize={16} />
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
