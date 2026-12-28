import type { OrderStatus } from '../../shared/types/order'
import { getProductById } from '../../shared/data/products'
import { isProductAvailable } from '../../shared/services/productAvailability'
import { PRODUCT_TYPE_META } from '../../shared/data/productTypes'
import type { DateRange, Granularity, ProductSalesRow, SalesSummary, SeriesPoint } from '../types/admin'
import { formatMonth, formatShortDate, toISODate } from '../utils/format'
import { API_ORDER_STATUS } from './orderAdminService'
import type { ApiSalesSummary } from './orderReportService'

/**
 * Dashboard figures, shaped for the cards and charts. Nothing is calculated
 * here: every number comes from the server report (orderReportService →
 * GET /api/admin/reports/sales), which covers every matching order and counts
 * revenue by the one shared rule. Revenue = order total (subtotal − discount +
 * shipping); product and category revenue = order line totals.
 */

const NOT_IN_CATALOG: Record<ProductSalesRow['type'], string> = { jerseys: 'Jerseys', shoes: 'Shoes', clothes: 'Clothes' }

export function toSalesSummary(r: ApiSalesSummary): SalesSummary {
  const t = r.totals
  return {
    revenue: t.revenue,
    orders: t.orders,
    paidOrders: t.paidOrders,
    units: t.units,
    averageOrderValue: t.averageOrderValue,
    itemsPerOrder: t.orders ? t.units / t.orders : 0,
    jerseyRevenue: r.categoryRevenue.jersey,
    shoeRevenue: r.categoryRevenue.shoe,
    clothesRevenue: r.categoryRevenue.clothes,
  }
}

function bucketKey(date: Date, g: Granularity): string {
  return g === 'day' ? toISODate(date) : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** Continuous time series across the whole range: the server's buckets, zero-filled where there were no orders. */
export function toTimeSeries(r: ApiSalesSummary, range: DateRange, g: Granularity): SeriesPoint[] {
  const byKey = new Map(r.series.map((p) => [p.key, p]))
  const points: SeriesPoint[] = []
  const cursor = new Date(range.start.getFullYear(), range.start.getMonth(), g === 'day' ? range.start.getDate() : 1)
  while (cursor <= range.end) {
    const key = bucketKey(cursor, g)
    const p = byKey.get(key)
    points.push({
      key,
      label: g === 'day' ? formatShortDate(cursor) : formatMonth(cursor),
      revenue: p?.revenue ?? 0,
      orders: p?.orders ?? 0,
      jerseys: p?.categoryRevenue.jersey ?? 0,
      shoes: p?.categoryRevenue.shoe ?? 0,
      clothes: p?.categoryRevenue.clothes ?? 0,
    })
    if (g === 'day') cursor.setDate(cursor.getDate() + 1)
    else cursor.setMonth(cursor.getMonth() + 1)
  }
  return points
}

/** Orders per fulfilment status, in pipeline order. */
export function toStatusBreakdown(r: ApiSalesSummary): { status: OrderStatus; count: number }[] {
  return (Object.keys(API_ORDER_STATUS) as OrderStatus[]).map((status) => ({ status, count: r.statusCounts[API_ORDER_STATUS[status]] ?? 0 }))
}

/**
 * Top products from the server, keyed by product ID. A product still in the
 * catalog shows its catalog name, image and category; one no longer available
 * keeps the name and image of its latest order line (the order snapshot).
 */
export function toProductRows(r: ApiSalesSummary): ProductSalesRow[] {
  return r.topProducts.map((p) => {
    const found = getProductById(p.productId)
    const product = found && isProductAvailable(found) ? found : undefined
    const type = PRODUCT_TYPE_META[p.productType].sectionId
    return {
      slug: p.productId,
      name: product?.name ?? p.name.en,
      image: product?.images[0] ?? p.image ?? '',
      type,
      category: product?.category ?? `${NOT_IN_CATALOG[type]} (not in catalog)`,
      units: p.units,
      revenue: p.revenue,
      orders: p.orders,
    }
  })
}
