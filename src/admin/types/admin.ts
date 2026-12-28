import type { OrderStatus } from '../../shared/types/order'

/** Date-range presets offered by admin filters. */
export type DatePreset = 'today' | '7d' | '30d' | '90d' | '12m' | 'all' | 'custom'

/** Inclusive calendar range (start at 00:00, end at 23:59:59.999 local time). */
export interface DateRange {
  start: Date
  end: Date
}

export type Granularity = 'day' | 'month'

/**
 * Admin payment label (see getPaymentStatus): from the server's record when the
 * order has one; otherwise derived from the payment method (legacy orders).
 * "Awaiting payment" = an online payment (card, Apple Pay, payment link) not confirmed yet.
 */
export type PaymentStatus = 'Paid' | 'Awaiting payment' | 'Unpaid (Cash on Delivery)' | 'Payment failed' | 'Refunded' | 'Payment cancelled'

/** Visual tone shared by badges and status indicators. */
export type Tone = 'neutral' | 'success' | 'info' | 'warning' | 'violet' | 'orange' | 'danger'

export interface StatusMeta {
  label: string
  tone: Tone
  /** Chart colour for this status (validated categorical slot). */
  color: string
}

export type OrderStatusMap = Record<OrderStatus, StatusMeta>

export interface SeriesPoint {
  key: string
  label: string
  revenue: number
  orders: number
  jerseys: number
  shoes: number
  clothes: number
}

export interface SalesSummary {
  /** Total of the orders that count as revenue (paid; see salesReportService.countsAsRevenue). */
  revenue: number
  /** Every order in the period, paid or not. */
  orders: number
  /** Orders in the period that count as revenue. */
  paidOrders: number
  units: number
  averageOrderValue: number
  itemsPerOrder: number
  jerseyRevenue: number
  shoeRevenue: number
  clothesRevenue: number
}

export interface ProductSalesRow {
  slug: string
  name: string
  image: string
  type: 'jerseys' | 'shoes' | 'clothes'
  category: string
  units: number
  revenue: number
  orders: number
}
