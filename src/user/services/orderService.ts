import type { Order } from '../../shared/types/order'
import { fromApiOrder, fromCustomerApiOrder, type ApiCustomerOrder } from '../../shared/services/orderMapping'
import { ApiError, apiRequest } from '../../shared/api/client'
import { ensureStorefrontProductsById, findProductBySlug } from './productService'
import { invalidateRewards } from './rewardsService'
import { PRODUCT_TYPE_META } from '../../shared/data/productTypes'
import type { OrderLineChoice } from './checkoutCouponService'

/**
 * Hydrate orders with catalog product details if missing. A line without an
 * image keeps it empty (the page shows the neutral placeholder): another
 * product's photo is never put in its place.
 */
function hydrateOrder(order: Order): Order {
  const updatedItems = order.items.map((item) => {
    const product = findProductBySlug(item.productSlug)
    return {
      ...item,
      productName: item.productName || product?.name || item.productSlug,
      productImage: item.productImage || product?.images?.[0] || '',
      category: item.category || (product ? PRODUCT_TYPE_META[product.productType].sectionId : 'jerseys'),
    }
  })

  return {
    ...order,
    items: updatedItems,
  }
}

/* ───────────── Customer order history (server, session-protected) ───────────── */

// The server order shape and its mapping are shared with the Admin (src/shared/services/orderMapping).
export { fromApiOrder, type ApiCustomerOrder }

/**
 * The signed-in customer's orders, newest first. The server identifies the
 * customer from the session cookie, so only their own orders can ever be
 * returned. Rejects with the API error (401 when not signed in).
 */
export async function getOrders(): Promise<Order[]> {
  const received: ApiCustomerOrder[] = []
  for (let page = 1; ; page++) {
    const res = await apiRequest<{ data: ApiCustomerOrder[]; pagination: { totalPages: number } }>('/api/account/orders', {
      query: { page, limit: 50 },
    })
    received.push(...res.data)
    if (page >= res.pagination.totalPages) break
  }
  // Only the products named in these orders, so their lines link to the product pages.
  await ensureStorefrontProductsById(received.flatMap((o) => o.items.map((item) => item.productId)))
  const orders: Order[] = []
  for (const o of received) {
    const mapped = fromCustomerApiOrder(o)
    if (mapped) orders.push(hydrateOrder(mapped))
  }
  return orders
}

/**
 * One of the signed-in customer's orders by order number (e.g. 'S90-100245').
 * Another customer's order is answered by the server exactly like a missing
 * one, so null is returned for both.
 */
export async function getOrderById(id: string): Promise<Order | null> {
  const orderNumber = id?.trim()
  if (!orderNumber) return null
  try {
    const res = await apiRequest<{ data: ApiCustomerOrder }>(`/api/account/orders/${encodeURIComponent(orderNumber.toUpperCase())}`)
    await ensureStorefrontProductsById(res.data.items.map((item) => item.productId))
    const mapped = fromCustomerApiOrder(res.data)
    return mapped ? hydrateOrder(mapped) : null
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

/** What the storefront checkout sends when the customer places an order (choices only, never a price). */
export interface CheckoutOrderRequest {
  contact: { email: string; phone?: { dialCode: string; number: string } }
  shippingAddress: {
    fullName: string
    phone: { dialCode: string; number: string }
    countryCode: string
    region?: string
    city: string
    street: string
    postalCode?: string
  }
  /** What was chosen per line. The order API prices each line from MongoDB. */
  items: OrderLineChoice[]
  /** Coupon chosen in the Order Summary; the server re-checks it and calculates its discount. */
  couponId?: string
  /** Coupon applied by typing its code (sent instead of couponId); re-checked by the server likewise. */
  couponCode?: string
  paymentMethod: 'card' | 'apple_pay'
  /** Currency the customer is shopping in: the server prices the payment in it (Qatar deliveries: QAR). */
  displayCurrency?: string
}

/** The order the backend confirms it created (amounts in QAR, calculated by the server). */
export interface PlacedOrder {
  id: string
  subtotal: number
  discount: { amount: number; couponId: string | null; couponName: { en: string; ar: string } | null }
  shippingFee: number
  total: number
  currency: string
  paymentStatus: 'pending'
  /** What the customer pays, in the currency they were shown. */
  displayCurrency?: string
  displayTotal?: number
  /** Guests only: proves this browser placed the order, to pay it online. */
  accessToken?: string
}

/**
 * Places a storefront order (POST /api/checkout/orders). The backend prices
 * it, applies the coupon, saves it with a sequential order number awaiting
 * payment and answers what it saved. Rejects with the API error (e.g. a
 * coupon the customer can no longer use: `details.field === 'couponId'`).
 * `idempotencyKey`: the same key for a retry of the same order, so a repeat
 * (double submit, lost response) answers the order already placed instead of
 * placing a second one.
 */
export async function placeOrder(request: CheckoutOrderRequest, idempotencyKey?: string): Promise<PlacedOrder> {
  const res = await apiRequest<{ data: Omit<PlacedOrder, 'id'> & { orderNumber: string } }>('/api/checkout/orders', {
    method: 'POST',
    body: request,
    // More time than other requests (the server may prepare the online payment); never
    // retried automatically. After a time-out, "Place order" again sends the same
    // Idempotency-Key, so the server answers the order it may already have placed.
    timeoutMs: 60_000,
    ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
  })
  if (!res?.data?.orderNumber) throw new Error('Unexpected answer to the order request.')
  // The order may have reserved a voucher or counted towards one.
  invalidateRewards()
  const { orderNumber, ...rest } = res.data
  return { id: orderNumber, ...rest }
}
