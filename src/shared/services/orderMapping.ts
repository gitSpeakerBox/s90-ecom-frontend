import type { Order, OrderStatus } from '../types/order'
import { getProductById } from '../data/products'
import { isProductAvailable } from './productAvailability'
import { PRODUCT_TYPE_META } from '../data/productTypes'
import type { ProductType } from '../types/product'

/**
 * Server order (customer API `/api/account/orders` and Admin API
 * `/api/admin/orders`, same shape) → the Order shape the storefront's Orders
 * page and the Admin's Orders pages render.
 */

/** Slug of a loaded, available product (lines link to its page); '' otherwise. */
function availableProductSlug(productId: string): string {
  const product = getProductById(productId)
  return product && isProductAvailable(product) ? product.slug : ''
}

interface ApiOrderItem {
  productId: string
  productType: ProductType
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
  /** Customer's currency at checkout and its rate (units per 1 QAR), saved by the server. */
  displayCurrency?: string
  exchangeRate?: number
  displayShippingFee?: number
  displayTotal?: number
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
 * orders, which the Admin's lists and reports leave out; customer pages use
 * fromCustomerApiOrder, which keeps them.
 */
/** The customer's own order pages also list cancelled orders, marked as such. */
export function fromCustomerApiOrder(o: ApiCustomerOrder): Order | null {
  if (o.status !== 'cancelled') return fromApiOrder(o)
  const order = fromApiOrder({ ...o, status: 'processing' })
  return order && { ...order, cancelled: true, timeline: [] }
}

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
    ...(o.displayCurrency ? { displayCurrency: o.displayCurrency } : {}),
    ...(typeof o.exchangeRate === 'number' ? { exchangeRate: o.exchangeRate } : {}),
    ...(typeof o.displayShippingFee === 'number' ? { displayShippingFee: o.displayShippingFee } : {}),
    ...(typeof o.displayTotal === 'number' ? { displayTotal: o.displayTotal } : {}),
    subtotal: o.subtotal,
    shippingFee: o.shippingFee,
    ...(o.discount.amount > 0 ? { discount: o.discount.amount, couponCode: o.discount.couponCode ?? o.discount.couponName?.en } : {}),
    total: o.total,
    items: o.items.map((item) => {
      const codes = new Set(item.options.map((opt) => opt.code))
      return {
        productSlug: availableProductSlug(item.productId),
        productName: item.name.en,
        productImage: item.image ?? '',
        size: item.size,
        quantity: item.quantity,
        // Unit price including options and badges (the order line's own snapshot).
        price: Math.round((item.lineTotal / item.quantity) * 100) / 100,
        category: PRODUCT_TYPE_META[item.productType].sectionId,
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

