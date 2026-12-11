import { LOADED_ORDERS } from '../../shared/data/orders'
import type { Order, OrderStatus } from '../../shared/types/order'
import type { PaymentStatus } from '../types/admin'
import { createdTime } from '../../shared/utils/createdAt'
import { apiRequest } from '../../shared/api/client'
import { fromApiOrder, type ApiCustomerOrder } from '../../shared/services/orderMapping'

/**
 * Admin adapter over the orders loaded from the backend (LOADED_ORDERS in
 * src/shared/data/orders.ts). Status and payment updates are saved by the
 * server and the updated order replaces the loaded one.
 */

export function listOrders(): Order[] {
  return LOADED_ORDERS
}

/**
 * Loads the orders saved in MongoDB (GET /api/admin/orders) into the order
 * store the Orders page, reports and the detail drawer read.
 */
export async function loadAdminOrders(): Promise<void> {
  const res = await apiRequest<{ data: ApiCustomerOrder[] }>('/api/admin/orders', { scope: 'admin' })
  const orders = res.data.map(fromApiOrder).filter((o): o is Order => o !== null)
  LOADED_ORDERS.splice(0, LOADED_ORDERS.length, ...orders)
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
 * Derived — the order records have no payment-status field. Cash on Delivery
 * is treated as unpaid until delivery; every other method as paid at checkout.
 */
export function getPaymentStatus(order: Order): PaymentStatus {
  const cod = /cash on delivery/i.test(order.paymentMethod)
  if (order.paymentStatus) {
    // Recorded by the server: only a confirmed payment counts as paid.
    if (order.paymentStatus === 'paid') return 'Paid'
    if (cod) return order.status === 'Delivered' ? 'Paid' : 'Unpaid (COD)'
    return 'Awaiting payment'
  }
  return cod && order.status !== 'Delivered' ? 'Unpaid (COD)' : 'Paid'
}

export function orderUnits(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0)
}

export function isOpenOrder(order: Order): boolean {
  return order.status !== 'Delivered'
}

const API_STATUS: Record<OrderStatus, ApiCustomerOrder['status']> = {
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
    body: { status: API_STATUS[status] },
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
export async function saveOrderPayment(order: Order, paymentStatus: 'paid' | 'failed'): Promise<Order> {
  const res = await apiRequest<{ data: ApiCustomerOrder }>(`/api/admin/orders/${encodeURIComponent(order.id)}/payment`, {
    method: 'PATCH',
    scope: 'admin',
    body: { paymentStatus },
  })
  const updated = fromApiOrder(res.data)
  if (!updated) throw new Error('The payment was recorded but the order could not be displayed. Reload the Orders page.')
  const i = LOADED_ORDERS.findIndex((o) => o.id === order.id)
  if (i >= 0) LOADED_ORDERS[i] = updated
  return updated
}
