import type { Order } from '../../shared/types/order'
import { BASE_CURRENCY, CURRENCY_CONFIG } from '../../shared/constants/currency'
import { convertCurrency } from '../../shared/services/currencyService'
import { formatConverted } from '../utils/revenueCurrency'
import type { RevenueCurrency } from '../utils/revenueCurrency'

/**
 * Amounts of the orders shown in Sales Reports (rows of GET /api/admin/reports/orders).
 * Nothing is copied or written back: every figure is read from the stored order
 * and converted from its ORIGINAL amount on each call, so a converted value is
 * never converted again and order data never changes.
 */

/* ── Payment method ── */

/** Payment method family of the Sales Reports filter (mapped to the server's methods in orderReportService). */
export type PaymentMethodType = 'Card' | 'Apple Pay' | 'Cash on Delivery' | 'Other'

/* ── Amounts (always from the stored order) ── */

/** Discount on the order, from its stored figures: subtotal + shipping − total (never negative). */
export function orderDiscount(order: Order): number {
  const d = order.subtotal + order.shippingFee - order.total
  return d > 0.005 ? Math.round(d * 100) / 100 : 0
}

/** An original order amount (in the order's own currency) converted to the report currency, once. */
export function convertOrderAmount(order: Order, amount: number, currency: RevenueCurrency): number {
  const from = order.currency || BASE_CURRENCY
  return from === currency ? amount : convertCurrency(amount, currency, from)
}

/** Formatted original order amount with the currency CODE ("QAR 1,615.00"), converted exactly once. Used by the PDF export. */
export function formatOrderAmount(order: Order, amount: number, currency: RevenueCurrency): string {
  return formatConverted(convertOrderAmount(order, amount, currency), currency)
}

/**
 * Currency symbols for the Sales Report screen (table and order details).
 * Display only: codes, rates and conversion are unchanged, and the shared
 * storefront currency config is not touched.
 */
export const REPORT_CURRENCY_SYMBOL: Record<RevenueCurrency, string> = {
  QAR: 'ر.ق',
  AED: 'د.إ',
  SAR: 'ر.س',
  USD: '$',
  GBP: '£',
}

const FSI = '⁨' // first-strong isolate
const PDI = '⁩' // pop directional isolate

/** An amount ALREADY in `currency`, shown with its symbol: "د.إ 4,918.39", "$ 1,629.37". */
export function formatWithSymbol(amount: number, currency: RevenueCurrency): string {
  const decimals = CURRENCY_CONFIG[currency].decimals
  const number = new Intl.NumberFormat('en-QA', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(amount)
  // The symbol is isolated so an Arabic symbol never reorders the digits after it.
  return `${FSI}${REPORT_CURRENCY_SYMBOL[currency]}${PDI} ${number}`
}

/** Original order amount in the report currency with its symbol (converted exactly once). */
export function displayOrderAmount(order: Order, amount: number, currency: RevenueCurrency): string {
  return formatWithSymbol(convertOrderAmount(order, amount, currency), currency)
}

/*
 * Revenue totals and the report filters are calculated by the server over every
 * matching order (orderReportService → GET /api/admin/reports), with the one
 * revenue rule in orderReport.service.ts (COUNTS_AS_REVENUE).
 */
