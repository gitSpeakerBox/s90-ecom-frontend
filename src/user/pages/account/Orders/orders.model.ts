import type { Order, OrderItemCustomization, OrderStatus } from '../../../../shared/types/order'

/**
 * Customer Orders page (/orders, /track-order and their /:orderId details):
 * types, constants and pure helpers. No React, no API calls.
 */

export type Translate = (key: string, options?: Record<string, unknown>) => string

export type OrderStatusFilter = OrderStatus | 'all'
export type OrderCategoryTab = 'all' | 'jerseys' | 'shoes' | 'clothes'

/** Delivery steps, in order (the progress tracker and the timeline). */
export const ORDER_STEPS: OrderStatus[] = [
  'Processing',
  'Packed',
  'Shipped',
  'Out for delivery',
  'Delivered',
]

export const ORDERS_PER_PAGE = 5

export const STATUS_COLOR_MAP: Record<OrderStatus, string> = {
  Processing: '#d97706',
  Packed: '#6366f1',
  Shipped: '#2563eb',
  'Out for delivery': '#ea580c',
  Delivered: '#16a34a',
}

export interface StatusChipConfig {
  status: OrderStatusFilter
  labelKey: string
  defaultLabel: string
}

export const STATUS_FILTER_CHIPS: StatusChipConfig[] = [
  { status: 'all', labelKey: 'orders.status.all', defaultLabel: 'All' },
  { status: 'Processing', labelKey: 'orders.status.processing', defaultLabel: 'Processing' },
  { status: 'Packed', labelKey: 'orders.status.packed', defaultLabel: 'Packed' },
  { status: 'Shipped', labelKey: 'orders.status.shipped', defaultLabel: 'Shipped' },
  { status: 'Out for delivery', labelKey: 'orders.status.outForDelivery', defaultLabel: 'Out for delivery' },
  { status: 'Delivered', labelKey: 'orders.status.delivered', defaultLabel: 'Delivered' },
]

export const CATEGORY_TABS: { tab: OrderCategoryTab; labelKey: string }[] = [
  { tab: 'all', labelKey: 'orders.tabs.all' },
  { tab: 'jerseys', labelKey: 'orders.tabs.jerseys' },
  { tab: 'shoes', labelKey: 'orders.tabs.shoes' },
]

/* ── URL ?status= value ───────────────────────────────────────────────── */

export const normalizeStatusParam = (param: string | null): OrderStatusFilter => {
  if (!param) return 'all'
  const clean = param.toLowerCase().replace(/[-_ ]+/g, '')
  if (clean === 'processing') return 'Processing'
  if (clean === 'packed') return 'Packed'
  if (clean === 'shipped') return 'Shipped'
  if (clean === 'outfordelivery') return 'Out for delivery'
  if (clean === 'delivered') return 'Delivered'
  return 'all'
}

export const statusToParam = (status: OrderStatusFilter): string | null => {
  switch (status) {
    case 'Processing':
      return 'processing'
    case 'Packed':
      return 'packed'
    case 'Shipped':
      return 'shipped'
    case 'Out for delivery':
      return 'out-for-delivery'
    case 'Delivered':
      return 'delivered'
    default:
      return null
  }
}

/* ── Filtering and counts ─────────────────────────────────────────────── */

/** Search text as matched: lower case, first '#' removed (order numbers are shown as #S90-…). */
export const normalizeSearch = (search: string): string => search.toLowerCase().replace('#', '')

/** Order number, product name or product slug contains the (normalized) query. */
export function matchesSearch(order: Order, query: string): boolean {
  const matchId = order.id.toLowerCase().includes(query)
  const matchItem = order.items.some(
    (i) =>
      i.productName.toLowerCase().includes(query) ||
      i.productSlug.toLowerCase().includes(query)
  )
  return matchId || matchItem
}

const hasCategory = (order: Order, category: Exclude<OrderCategoryTab, 'all'>) =>
  order.items.some((i) => i.category === category)

/** Counts on the All / Jerseys / Shoes / Clothes tabs (they respect the search). */
export function categoryCounts(orders: Order[], search: string): Record<OrderCategoryTab, number> {
  const query = normalizeSearch(search)
  const pool = query ? orders.filter((order) => matchesSearch(order, query)) : orders
  return {
    all: pool.length,
    jerseys: pool.filter((o) => hasCategory(o, 'jerseys')).length,
    shoes: pool.filter((o) => hasCategory(o, 'shoes')).length,
    clothes: pool.filter((o) => hasCategory(o, 'clothes')).length,
  }
}

/** Orders matching the category tab and the search text. */
export function filterByTabAndSearch(orders: Order[], tab: OrderCategoryTab, search: string): Order[] {
  return orders.filter((order) => {
    if (tab === 'jerseys' && !hasCategory(order, 'jerseys')) return false
    if (tab === 'shoes' && !hasCategory(order, 'shoes')) return false
    if (tab === 'clothes' && !hasCategory(order, 'clothes')) return false
    if (search && !matchesSearch(order, normalizeSearch(search))) return false
    return true
  })
}

/** Counts on the status chips (they respect the search and the category tab). */
export function statusCounts(orders: Order[]): Record<OrderStatusFilter, number> {
  return {
    all: orders.length,
    Processing: orders.filter((o) => o.status === 'Processing').length,
    Packed: orders.filter((o) => o.status === 'Packed').length,
    Shipped: orders.filter((o) => o.status === 'Shipped').length,
    'Out for delivery': orders.filter((o) => o.status === 'Out for delivery').length,
    Delivered: orders.filter((o) => o.status === 'Delivered').length,
  }
}

export function filterByStatus(orders: Order[], status: OrderStatusFilter): Order[] {
  return status === 'all' ? orders : orders.filter((order) => order.status === status)
}

/* ── Pagination ───────────────────────────────────────────────────────── */

export type PageNumberItem = number | '...'

/** Page buttons: all pages up to 7, otherwise first, last and the pages around the current one. */
export function pageNumbersFor(currentPage: number, totalPages: number): PageNumberItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, '...', totalPages]
  }
  if (currentPage >= totalPages - 3) {
    return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages]
  }
  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages]
}

/* ── Display ──────────────────────────────────────────────────────────── */

/** Index of the status in ORDER_STEPS (0 to 4). */
export const stepIndexOf = (status: OrderStatus): number => ORDER_STEPS.indexOf(status)

/** Translated status; an unknown status is shown as received. */
export function orderStatusLabel(status: OrderStatus, t: Translate): string {
  switch (status) {
    case 'Processing':
      return t('orders.status.processing')
    case 'Packed':
      return t('orders.status.packed')
    case 'Shipped':
      return t('orders.status.shipped')
    case 'Out for delivery':
      return t('orders.status.outForDelivery')
    case 'Delivered':
      return t('orders.status.delivered')
    default:
      return status
  }
}

/** "Dec 9, 2026" (English) or the Arabic month with Latin digits; an invalid date is shown as received. */
export function formatOrderDate(dateStr: string, language: string): string {
  try {
    const date = new Date(dateStr)
    if (isNaN(date.getTime())) return dateStr
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-QA-u-nu-latn' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date)
  } catch {
    return dateStr
  }
}

/** Translation key of the payment status (cash on delivery awaiting payment has its own wording). */
export function paymentStatusKey(order: Order): string {
  const status =
    order.paymentStatus === 'pending' && /cash on delivery/i.test(order.paymentMethod)
      ? 'pendingCod'
      : order.paymentStatus
  return `orders.paymentStatus.${status}`
}

/** "Pay now" is offered while the payment link is active and the order is unpaid. */
export const canPayNow = (order: Order): boolean =>
  order.paymentLink?.status === 'active' && order.paymentStatus === 'pending'

/** "Authentic · Shorts · Track · Badges: UEFA, Qatar Airways" for a jersey line. */
export function itemOptionsText(c: OrderItemCustomization, t: Translate): string {
  const badges = [...c.badges, ...c.sponsorBadges]
  return [
    t(`orders.itemOptions.${c.version === 'authentic' ? 'authentic' : 'stadium'}`),
    c.shorts ? t('orders.itemOptions.shorts') : null,
    c.track ? t('orders.itemOptions.track') : null,
    badges.length ? t('orders.itemOptions.badges', { names: badges.join(', ') }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/* ── Links (the list's filters travel in the query string) ────────────── */

const withQuery = (path: string, query: string) => (query ? `${path}?${query}` : path)

export const orderDetailPath = (orderId: string, query: string): string =>
  withQuery(`/track-order/${orderId}`, query)

export const ordersListPath = (query: string): string => withQuery('/track-order', query)
