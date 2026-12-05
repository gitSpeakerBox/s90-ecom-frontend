import type { Order, OrderStatus } from '../../shared/types/order'
import { ApiError, apiRequest } from '../../shared/api/client'
import { DUMMY_ORDERS } from '../../shared/data/orders'
import { findProductById, findProductBySlug } from './productService'
import type { OrderLineChoice } from './checkoutCouponService'

/**
 * Hydrate orders with catalog product details if missing.
 */
function hydrateOrder(order: Order): Order {
  const updatedItems = order.items.map((item) => {
    const product = findProductBySlug(item.productSlug)
    return {
      ...item,
      productName: item.productName || product?.name || item.productSlug,
      productImage: item.productImage || product?.images?.[0] || '/images/products/jerseys/jersey1.png',
      category: item.category || (product?.productType === 'shoe' ? 'shoes' : 'jerseys'),
    }
  })

  return {
    ...order,
    items: updatedItems,
  }
}

/* ───────────── Customer order history (server, session-protected) ───────────── */

interface ApiOrderItem {
  productId: string
  productType: 'jersey' | 'shoe'
  name: { en: string; ar: string }
  image?: string
  size: string
  quantity: number
  lineTotal: number
  options: { code: 'authentic_version' | 'name_number' | 'shorts' | 'track'; label: string; value?: string; price: number }[]
  badges: { type: 'normal' | 'sponsor'; name: { en: string; ar: string }; price: number }[]
}

export interface ApiCustomerOrder {
  orderNumber: string
  createdAt: string
  status: 'processing' | 'packed' | 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled'
  statusHistory: { status: ApiCustomerOrder['status']; changedAt: string }[]
  paymentMethod: 'card' | 'apple_pay' | 'cash_on_delivery' | 'payment_link'
  /** Sent to the Admin only (GET /api/admin/orders). */
  paymentStatus?: Order['paymentStatus']
  paymentLink?: Order['paymentLink'] | null
  source?: 'storefront' | 'admin_manual'
  contact: { email: string }
  shippingAddress: {
    fullName: string
    phone: { dialCode: string; number: string }
    countryCode: string
    region?: string
    city: string
    street: string
    postalCode?: string
  }
  items: ApiOrderItem[]
  subtotal: number
  discount: { amount: number; couponCode?: string; couponName?: { en: string; ar: string } }
  shippingFee: number
  total: number
  currency: string
}

const STATUS_STEPS: { api: ApiCustomerOrder['status']; status: OrderStatus; titleKey: string }[] = [
  { api: 'processing', status: 'Processing', titleKey: 'orders.status.processing' },
  { api: 'packed', status: 'Packed', titleKey: 'orders.status.packed' },
  { api: 'shipped', status: 'Shipped', titleKey: 'orders.status.shipped' },
  { api: 'out_for_delivery', status: 'Out for delivery', titleKey: 'orders.status.outForDelivery' },
  { api: 'delivered', status: 'Delivered', titleKey: 'orders.status.delivered' },
]

const PAYMENT_LABELS: Record<ApiCustomerOrder['paymentMethod'], string> = {
  card: 'Card',
  apple_pay: 'Apple Pay',
  cash_on_delivery: 'Cash on delivery',
  payment_link: 'Link Payment',
}

const stampDate = (iso: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', year: 'numeric' }).format(new Date(iso))
const stampTime = (iso: string) => new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

/**
 * Server order → the storefront's Order shape. Returns null for cancelled
 * orders: the order pages have no "Cancelled" state yet (no cancellation flow
 * exists), so they are not shown rather than shown with a wrong status.
 */
export function fromApiOrder(o: ApiCustomerOrder): Order | null {
  const current = STATUS_STEPS.findIndex((s) => s.api === o.status)
  if (current < 0) return null
  return {
    id: o.orderNumber,
    createdAt: o.createdAt,
    date: o.createdAt.slice(0, 10),
    status: STATUS_STEPS[current].status,
    paymentMethod: PAYMENT_LABELS[o.paymentMethod] ?? o.paymentMethod,
    shippingAddress: {
      fullName: o.shippingAddress.fullName,
      street: o.shippingAddress.street,
      city: o.shippingAddress.city,
      country: o.shippingAddress.countryCode,
      ...(o.shippingAddress.region ? { region: o.shippingAddress.region } : {}),
      ...(o.shippingAddress.postalCode ? { postalCode: o.shippingAddress.postalCode } : {}),
      phone: `${o.shippingAddress.phone.dialCode} ${o.shippingAddress.phone.number}`,
    },
    customerEmail: o.contact.email,
    ...(o.paymentStatus ? { paymentStatus: o.paymentStatus } : {}),
    ...(o.paymentLink ? { paymentLink: o.paymentLink } : {}),
    ...(o.source === 'admin_manual' ? { source: 'admin-manual' as const } : {}),
    currency: o.currency,
    subtotal: o.subtotal,
    shippingFee: o.shippingFee,
    ...(o.discount.amount > 0 ? { discount: o.discount.amount, couponCode: o.discount.couponCode ?? o.discount.couponName?.en } : {}),
    total: o.total,
    items: o.items.map((item) => {
      const codes = new Set(item.options.map((opt) => opt.code))
      return {
        productSlug: findProductById(item.productId)?.slug ?? '',
        productName: item.name.en,
        productImage: item.image ?? '',
        size: item.size,
        quantity: item.quantity,
        // Unit price including options and badges (the order line's own snapshot).
        price: Math.round((item.lineTotal / item.quantity) * 100) / 100,
        category: item.productType === 'shoe' ? 'shoes' : 'jerseys',
        ...(item.productType === 'jersey'
          ? {
              customization: {
                version: codes.has('authentic_version') ? 'authentic' : 'stadium',
                shorts: codes.has('shorts'),
                track: codes.has('track'),
                badges: item.badges.filter((b) => b.type === 'normal').map((b) => b.name.en),
                sponsorBadges: item.badges.filter((b) => b.type === 'sponsor').map((b) => b.name.en),
              },
            }
          : {}),
      }
    }),
    timeline: STATUS_STEPS.map((step, i) => {
      const change = [...o.statusHistory].reverse().find((h) => h.status === step.api)
      return {
        status: step.status,
        titleKey: step.titleKey,
        completed: i <= current,
        isCurrent: i === current,
        ...(change ? { date: stampDate(change.changedAt), time: stampTime(change.changedAt) } : {}),
      }
    }),
  }
}

/**
 * The signed-in customer's orders, newest first. The server identifies the
 * customer from the session cookie, so only their own orders can ever be
 * returned. Rejects with the API error (401 when not signed in).
 */
export async function getOrders(): Promise<Order[]> {
  const orders: Order[] = []
  for (let page = 1; ; page++) {
    const res = await apiRequest<{ data: ApiCustomerOrder[]; pagination: { totalPages: number } }>('/api/account/orders', {
      query: { page, limit: 50 },
    })
    for (const o of res.data) {
      const mapped = fromApiOrder(o)
      if (mapped) orders.push(hydrateOrder(mapped))
    }
    if (page >= res.pagination.totalPages) break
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
    const mapped = fromApiOrder(res.data)
    return mapped ? hydrateOrder(mapped) : null
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

/**
 * Saves a new order to the order store (currently the in-memory demo orders:
 * there is no backend yet, so the order lasts until the page is reloaded).
 * Async like the other functions, so a real API can replace it.
 */
export async function createOrder(order: Order): Promise<Order> {
  if (DUMMY_ORDERS.some((o) => o.id.toLowerCase() === order.id.toLowerCase())) {
    throw new Error(`Order ${order.id} already exists.`)
  }
  DUMMY_ORDERS.unshift(order)
  return Promise.resolve(order)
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
  paymentMethod: 'card' | 'apple_pay'
  /** Currency the customer was shopping in (informational; amounts are in QAR). */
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
}

/**
 * Places a storefront order (POST /api/checkout/orders). The backend prices
 * it, applies the coupon, saves it with a sequential order number awaiting
 * payment and answers what it saved. Rejects with the API error (e.g. a
 * coupon the customer can no longer use: `details.field === 'couponId'`).
 */
export async function placeOrder(request: CheckoutOrderRequest): Promise<PlacedOrder> {
  const res = await apiRequest<{ data: Omit<PlacedOrder, 'id'> & { orderNumber: string } }>('/api/checkout/orders', { method: 'POST', body: request })
  const { orderNumber, ...rest } = res.data
  return { id: orderNumber, ...rest }
}
