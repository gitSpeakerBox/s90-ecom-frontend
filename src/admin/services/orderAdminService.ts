import { LOADED_ORDERS } from '../../shared/data/orders'
import type { Order, OrderStatus } from '../../shared/types/order'
import type { PaymentStatus } from '../types/admin'
import { createdTime } from '../../shared/utils/createdAt'
import { apiRequest } from '../../shared/api/client'
import { fromApiOrder, type ApiCustomerOrder } from '../../shared/services/orderMapping'

/**
 * Admin adapter over the orders loaded from the backend (LOADED_ORDERS in
 * src/shared/data/orders.ts, filled by orderNotificationService). Status and
 * payment updates are saved by the server and the updated order replaces the
 * loaded one.
 */

/** One order by its order number (GET /api/admin/orders/:orderNumber), as the server sent it. */
export async function fetchAdminOrder(orderNumber: string): Promise<ApiCustomerOrder> {
  const res = await apiRequest<{ data: ApiCustomerOrder }>(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, { scope: 'admin' })
  return res.data
}

/** One payment record of an order (GET /api/admin/orders/:orderNumber → payments). */
export interface AdminPayment {
  id: string
  provider: string
  status: 'initiated' | 'pending' | 'succeeded' | 'failed' | 'refunded' | 'cancelled'
  amount: number
  currency: string
  reference?: string
  createdAt: string
  paidAt?: string
  failureReason?: string
  reviewReason?: string
  settledAmount?: number
  settledCurrency?: string
  feeAmount?: number
  isTest?: boolean
  needsReconciliation?: boolean
  releasedAt?: string
  reviewResolvedAt?: string
}

/** One entry of Orders › Needs attention. */
export interface AttentionItem {
  orderNumber: string
  paymentId: string
  problem: string
  amount: number
  currency: string
  since: string
}

export async function fetchPaymentAttention(): Promise<AttentionItem[]> {
  const res = await apiRequest<{ data: AttentionItem[] }>('/api/admin/orders/attention', { scope: 'admin' })
  return res.data
}

/** Admin only actions; each returns the order with its payment records. */
async function paymentAction(order: Order, action: 'release' | 'resolve', body: object): Promise<AdminPayment[]> {
  const res = await apiRequest<{ data: ApiCustomerOrder & { payments?: AdminPayment[] } }>(
    `/api/admin/orders/${encodeURIComponent(order.id)}/payment/${action}`,
    { method: 'POST', scope: 'admin', body, timeoutMs: 60_000 }
  )
  const updated = fromApiOrder(res.data)
  const i = LOADED_ORDERS.findIndex((o) => o.id === order.id)
  if (updated && i >= 0) LOADED_ORDERS[i] = updated
  return res.data.payments ?? []
}

export const releasePayment = (order: Order, reason: string) => paymentAction(order, 'release', { reason, confirmNoPayment: true })
export const resolvePaymentReview = (order: Order, paymentId: string, reason: string) => paymentAction(order, 'resolve', { paymentId, reason })

/** A new recovery link. The address is shown once; creating another one ends it. */
export async function createRecoveryLink(orderNumber: string): Promise<{ url: string; expiresAt: string }> {
  const res = await apiRequest<{ data: { url: string; expiresAt: string } }>(`/api/admin/orders/${encodeURIComponent(orderNumber)}/recovery-link`, {
    method: 'POST',
    scope: 'admin',
    body: {},
  })
  return res.data
}

export async function fetchOrderPayments(orderNumber: string): Promise<AdminPayment[]> {
  const res = await apiRequest<{ data: { payments?: AdminPayment[] } }>(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, { scope: 'admin' })
  return res.data.payments ?? []
}

/** Asks the server to read the order's unconfirmed payments from Ziina again, and replaces the loaded order. */
export async function syncOrderPayments(order: Order): Promise<AdminPayment[]> {
  const res = await apiRequest<{ data: ApiCustomerOrder & { payments?: AdminPayment[] } }>(
    `/api/admin/orders/${encodeURIComponent(order.id)}/payment/sync`,
    { method: 'POST', scope: 'admin', body: {}, timeoutMs: 60_000 }
  )
  const updated = fromApiOrder(res.data)
  const i = LOADED_ORDERS.findIndex((o) => o.id === order.id)
  if (updated && i >= 0) LOADED_ORDERS[i] = updated
  return res.data.payments ?? []
}

/** Adds an order the server just created to the top of the store. */
export function addSavedOrder(order: Order): void {
  const i = LOADED_ORDERS.findIndex((o) => o.id === order.id)
  if (i >= 0) LOADED_ORDERS.splice(i, 1)
  LOADED_ORDERS.unshift(order)
}

/** An order's creation time: `createdAt` when set (Admin-created), else its order date. */
export function orderCreatedTime(o: Order): number {
  return createdTime(o.createdAt) ?? createdTime(o.date) ?? 0
}

/** Newest first by creation time; same-time orders by ID (higher = newer). */
export function sortByDateDesc(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => orderCreatedTime(b) - orderCreatedTime(a) || b.id.localeCompare(a.id))
}

/**
 * Status that marks an order as "new": placed but not yet actioned by the
 * store. The order data has no unread/seen flag, so newness is derived from
 * the existing status field — an order stops being new once it is packed.
 */
export const NEW_ORDER_STATUS: OrderStatus = 'Processing'

/**
 * Single source for the new-order notification (sidebar + Orders page).
 * Derived from the live order list on every call and de-duplicated by order
 * ID, so an order is never counted twice.
 */
export function listNewOrders(): Order[] {
  const byId = new Map<string, Order>()
  for (const o of LOADED_ORDERS) {
    if (o.status === NEW_ORDER_STATUS && !byId.has(o.id)) byId.set(o.id, o)
  }
  return sortByDateDesc(Array.from(byId.values()))
}

export function earliestOrderDate(): string | undefined {
  return LOADED_ORDERS.reduce<string | undefined>((min, o) => (!min || o.date < min ? o.date : min), undefined)
}

/**
 * The Admin label of an order's payment — the one rule every Admin screen uses
 * (badges, order details, Sales Reports, the Orders payment filter; the server's
 * PAYMENT_STATE in orderReport.service mirrors it).
 *
 * Recorded payment status (from the server) decides; the payment method only
 * tells a pending Cash on Delivery order from a pending online payment:
 * paid → Paid · failed → Payment failed · refunded → Refunded ·
 * cancelled → Payment cancelled · pending → Awaiting payment (online) or
 * Unpaid (Cash on Delivery), shown as Paid once a COD order is delivered
 * (cash collected at the door — the same rule as revenue).
 *
 * Orders stored before payment status was recorded keep the old rule: COD is
 * unpaid until delivered, every other method was paid at checkout.
 */
export function getPaymentStatus(order: Order): PaymentStatus {
  const cod = /cash on delivery/i.test(order.paymentMethod)
  switch (order.paymentStatus) {
    case 'paid':
      return 'Paid'
    case 'failed':
      return 'Payment failed'
    case 'refunded':
      return 'Refunded'
    case 'cancelled':
      return 'Payment cancelled'
    case 'pending':
      if (!cod) return 'Awaiting payment'
      return order.status === 'Delivered' ? 'Paid' : 'Unpaid (Cash on Delivery)'
    default:
      return cod && order.status !== 'Delivered' ? 'Unpaid (Cash on Delivery)' : 'Paid'
  }
}

export function orderUnits(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0)
}

/** Admin status label → the server's status value (also used by report filters). */
export const API_ORDER_STATUS: Record<OrderStatus, Exclude<ApiCustomerOrder['status'], 'cancelled'>> = {
  Processing: 'processing',
  Packed: 'packed',
  Shipped: 'shipped',
  'Out for delivery': 'out_for_delivery',
  Delivered: 'delivered',
}

/**
 * Saves a new fulfilment status in MongoDB (PATCH /api/admin/orders/:orderNumber/status)
 * and replaces the order in the store with the server's copy. The customer's
 * order pages read the same record, so they show the new status.
 */
export async function saveOrderStatus(order: Order, status: OrderStatus): Promise<Order> {
  const res = await apiRequest<{ data: ApiCustomerOrder }>(`/api/admin/orders/${encodeURIComponent(order.id)}/status`, {
    method: 'PATCH',
    scope: 'admin',
    body: { status: API_ORDER_STATUS[status] },
  })
  const updated = fromApiOrder(res.data)
  if (!updated) throw new Error('The order was updated but could not be displayed. Reload the Orders page.')
  const i = LOADED_ORDERS.findIndex((o) => o.id === order.id)
  if (i >= 0) LOADED_ORDERS[i] = updated
  return updated
}

/**
 * Records the outcome of an order's pending payment (PATCH /api/admin/orders/:orderNumber/payment):
 * "paid" redeems the order's checkout coupon for its customer; "failed" releases it.
 */
export async function saveOrderPayment(
  order: Order,
  paymentStatus: 'paid' | 'failed',
  details: { note?: string; acknowledgeOpenAttempt?: boolean } = {}
): Promise<Order> {
  const res = await apiRequest<{ data: ApiCustomerOrder }>(`/api/admin/orders/${encodeURIComponent(order.id)}/payment`, {
    method: 'PATCH',
    scope: 'admin',
    body: { paymentStatus, ...details },
  })
  const updated = fromApiOrder(res.data)
  if (!updated) throw new Error('The payment was recorded but the order could not be displayed. Reload the Orders page.')
  const i = LOADED_ORDERS.findIndex((o) => o.id === order.id)
  if (i >= 0) LOADED_ORDERS[i] = updated
  return updated
}

/** One entry of an order's payment history (GET /api/admin/orders/:orderNumber/payment-events). */
export interface AdminPaymentEvent {
  id: string
  at: string
  subject: string
  action: string
  source: string
  actor?: string
  fromStatus?: string
  toStatus?: string
  providerStatus?: string
  reviewReason?: string
  reason?: string
}

export async function fetchPaymentEvents(orderNumber: string): Promise<AdminPaymentEvent[]> {
  const res = await apiRequest<{ data: AdminPaymentEvent[] }>(`/api/admin/orders/${encodeURIComponent(orderNumber)}/payment-events`, { scope: 'admin' })
  return res.data
}
