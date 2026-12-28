import { apiRequest } from '../../shared/api/client'
import { fromApiOrder, type ApiCustomerOrder } from '../../shared/services/orderMapping'
import type { Order, OrderStatus } from '../../shared/types/order'
import type { ProductType } from '../../shared/types/product'
import type { DateRange, Granularity, PaymentStatus } from '../types/admin'
import { toISODate } from '../utils/format'
import { API_ORDER_STATUS } from './orderAdminService'
import type { PaymentMethodType } from './salesReportService'

/**
 * Admin reports calculated by the server over EVERY matching order
 * (GET /api/admin/reports/sales and /orders). The Dashboard and Sales Reports
 * read their figures from here, so they are never limited to the orders the
 * Admin happens to have loaded, and revenue is counted by one rule — the
 * server's (orderReport.service.ts, the same rule as countsAsRevenue).
 */

type ApiPaymentMethod = ApiCustomerOrder['paymentMethod']

const METHOD_OF_TYPE: Record<PaymentMethodType, ApiPaymentMethod> = {
  Card: 'card',
  'Apple Pay': 'apple_pay',
  'Cash on Delivery': 'cash_on_delivery',
  Other: 'payment_link',
}
const TYPE_OF_METHOD: Record<ApiPaymentMethod, PaymentMethodType> = {
  card: 'Card',
  apple_pay: 'Apple Pay',
  cash_on_delivery: 'Cash on Delivery',
  payment_link: 'Other',
}

/** Admin payment label → the server's paymentState filter value (same rule). */
const PAYMENT_STATE: Record<PaymentStatus, 'paid' | 'unpaid_cod' | 'awaiting' | 'failed' | 'refunded' | 'cancelled'> = {
  Paid: 'paid',
  'Unpaid (Cash on Delivery)': 'unpaid_cod',
  'Awaiting payment': 'awaiting',
  'Payment failed': 'failed',
  Refunded: 'refunded',
  'Payment cancelled': 'cancelled',
}

/** Filters of a report. `range: null` = all dates. */
export interface ReportFilters {
  range: DateRange | null
  status?: OrderStatus | 'all'
  payment?: PaymentMethodType | 'all'
  /** Customer name or order ID (Sales Reports). */
  query?: string
  /** Admin › Orders search: order ID, customer, phone, city, payment method or product name. */
  search?: string
  /** Admin › Orders payment filter (the payment status shown for an order). */
  paymentStatus?: PaymentStatus | 'all'
}

function toQuery(f: ReportFilters): Record<string, string | undefined> {
  return {
    from: f.range ? toISODate(f.range.start) : undefined,
    to: f.range ? toISODate(f.range.end) : undefined,
    status: f.status && f.status !== 'all' ? API_ORDER_STATUS[f.status] : undefined,
    paymentMethod: f.payment && f.payment !== 'all' ? METHOD_OF_TYPE[f.payment] : undefined,
    q: f.query?.trim() || undefined,
    search: f.search?.trim() || undefined,
    paymentState: f.paymentStatus && f.paymentStatus !== 'all' ? PAYMENT_STATE[f.paymentStatus] : undefined,
  }
}

/** A stable string for a set of filters (re-fetch key). */
export function reportFiltersKey(f: ReportFilters): string {
  return JSON.stringify(toQuery(f))
}

/* ── Summary ── */

type ByType = Record<ProductType, number>

export interface ApiSalesSummary {
  totals: {
    orders: number
    paidOrders: number
    revenue: number
    averageOrderValue: number
    units: number
    excludedOrders: number
    excludedAmount: number
  }
  statusCounts: Record<'processing' | 'packed' | 'shipped' | 'out_for_delivery' | 'delivered', number>
  categoryRevenue: ByType
  series: { key: string; orders: number; revenue: number; categoryRevenue: ByType }[]
  topProducts: { productId: string; name: { en: string; ar: string }; image: string | null; productType: ProductType; units: number; revenue: number; orders: number }[]
  productCount: number
  byPaymentMethod: { paymentMethod: ApiPaymentMethod; orders: number; paidOrders: number; revenue: number }[]
  store: { earliestOrderDate: string | null; latestOrderDate: string | null; orders: number; paymentMethods: ApiPaymentMethod[] }
}

export async function fetchSalesSummary(f: ReportFilters, options: { granularity?: Granularity; top?: number } = {}): Promise<ApiSalesSummary> {
  const res = await apiRequest<{ data: ApiSalesSummary }>('/api/admin/reports/sales', {
    scope: 'admin',
    query: { ...toQuery(f), granularity: options.granularity ?? 'day', top: options.top ?? 10 },
  })
  return res.data
}

/** Payment-method filter options: the methods used by the store's orders. */
export function paymentMethodTypes(summary: ApiSalesSummary | null): PaymentMethodType[] {
  return (summary?.store.paymentMethods ?? []).map((m) => TYPE_OF_METHOD[m])
}

/* ── Orders of a report (paged on the server) ── */

/** Columns the server can sort the report's orders by. */
export type ReportSortKey = 'date' | 'id' | 'customer' | 'payment' | 'discount' | 'status' | 'total' | 'items'

interface PageInfo {
  page: number
  total: number
  totalPages: number
  /** With `counts`: orders per status over all orders (unfiltered). */
  statusCounts?: { total: number; byStatus: Record<OrderStatus, number> }
}

export interface ReportOrdersPage extends PageInfo {
  orders: Order[]
}

/** A page as the server sent it: map it with toOrders when rendering, so product links follow the catalog once it has loaded. */
export interface ApiReportOrdersPage extends PageInfo {
  apiOrders: ApiCustomerOrder[]
}

export function toOrders(apiOrders: ApiCustomerOrder[]): Order[] {
  return apiOrders.map(fromApiOrder).filter((o): o is Order => o !== null)
}

export async function fetchReportOrderPage(
  f: ReportFilters,
  options: { page: number; limit: number; sort?: ReportSortKey; dir?: 'asc' | 'desc'; counts?: boolean; background?: boolean }
): Promise<ApiReportOrdersPage> {
  const res = await apiRequest<{
    data: ApiCustomerOrder[]
    pagination: { page: number; total: number; totalPages: number }
    statusCounts?: { total: number; byStatus: Record<ApiCustomerOrder['status'], number> }
  }>('/api/admin/reports/orders', {
    scope: 'admin',
    // A timed check is not user activity: it must not keep the Admin session alive.
    ...(options.background ? { headers: { 'X-Background-Request': '1' } } : {}),
    query: { ...toQuery(f), page: options.page, limit: options.limit, sort: options.sort ?? 'date', dir: options.dir ?? 'desc', counts: options.counts ? 1 : undefined },
  })
  const counts = res.statusCounts
  return {
    apiOrders: res.data,
    page: res.pagination.page,
    total: res.pagination.total,
    totalPages: res.pagination.totalPages,
    ...(counts
      ? { statusCounts: { total: counts.total, byStatus: Object.fromEntries((Object.keys(API_ORDER_STATUS) as OrderStatus[]).map((s) => [s, counts.byStatus[API_ORDER_STATUS[s]] ?? 0])) as Record<OrderStatus, number> } }
      : {}),
  }
}

export async function fetchReportOrders(
  f: ReportFilters,
  options: { page: number; limit: number; sort?: ReportSortKey; dir?: 'asc' | 'desc'; background?: boolean }
): Promise<ReportOrdersPage> {
  const { apiOrders, ...info } = await fetchReportOrderPage(f, options)
  return { ...info, orders: toOrders(apiOrders) }
}

/** Largest page the server returns. */
const EXPORT_PAGE_SIZE = 100

/**
 * Every order of a report, in the given order, for the PDF export (fetched
 * page by page only when the Admin exports).
 */
export async function fetchAllReportOrders(f: ReportFilters, sort: ReportSortKey, dir: 'asc' | 'desc', background = false): Promise<Order[]> {
  const out: Order[] = []
  for (let page = 1; ; page++) {
    const res = await fetchReportOrders(f, { page, limit: EXPORT_PAGE_SIZE, sort, dir, background })
    out.push(...res.orders)
    if (page >= res.totalPages) return out
  }
}
