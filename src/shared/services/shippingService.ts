import { useEffect, useState, useSyncExternalStore } from 'react'
import { apiRequest } from '../api/client'
import { convertCurrency } from './currencyService'
import { formatPrice } from '../utils/formatters'
import { BASE_CURRENCY } from '../constants/currency'

/**
 * Country-wise shipping charges (Admin › Settings › Shipping & Delivery).
 *
 * Source of truth: the `shipping` setting in MongoDB (GET /api/settings/shipping).
 * Each charge is stored in its delivery country's own currency (as configured
 * per country, e.g. QA → QAR, IN → INR) and is never mixed with another:
 * when the customer's display currency is that currency the charge is shown
 * exactly as saved; otherwise it is converted with the same rates as the prices.
 * The server re-calculates the charge for the delivery country
 * (POST /api/checkout/quote with `countryCode`). Nothing is stored in localStorage.
 */

/** Estimated delivery time, in days (Admin › Settings › Shipping & Delivery). */
export interface DeliveryDays {
  min: number
  max: number
}

export interface ShippingRate {
  countryCode: string
  currency: string
  fee: number
  /** Saved estimated delivery days; absent when none were saved for the country. */
  deliveryDays?: DeliveryDays
  /** Hidden countries (false) are not shipped to. */
  isActive?: boolean
}

export interface ShippingSettings {
  rates: ShippingRate[]
  /** Free shipping from this many units in the cart (store rule: 3). */
  freeShippingMinQuantity: number
}

/** Used only until the settings have loaded; the saved setting (and the server) decide. */
const DEFAULT_FREE_SHIPPING_MIN_QUANTITY = 3

type State = { status: 'loading' | 'loaded' | 'error'; settings: ShippingSettings | null }

let state: State = { status: 'loading', settings: null }
const listeners = new Set<() => void>()
const setState = (next: State) => {
  state = next
  listeners.forEach((l) => l())
}

/** Loads the saved shipping settings (null value = not configured yet). */
export async function loadShippingSettings(): Promise<void> {
  try {
    const res = await apiRequest<{ data: { value: ShippingSettings | null } }>('/api/settings/shipping')
    const value = res.data.value
    setState({
      status: 'loaded',
      settings: value ? { rates: value.rates ?? [], freeShippingMinQuantity: value.freeShippingMinQuantity ?? DEFAULT_FREE_SHIPPING_MIN_QUANTITY } : null,
    })
  } catch (err) {
    setState({ status: 'error', settings: state.settings })
    throw err
  }
}

/** Current settings outside React (e.g. Admin › Manual Order totals). */
export function getShippingState(): State {
  return state
}

export function useShippingSettings(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state
  )
}

/** Shipping for one delivery country, as the cart and checkout show it. */
export type ShippingInfo =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | {
      status: 'ok'
      countryCode: string
      /** Currency the charge is set in. */
      currency: string
      /** Charge in `currency` (0 with free shipping). */
      fee: number
      freeShipping: boolean
    }

/** Units needed for free shipping (from the saved setting). */
export function freeShippingMinQuantity(s: State): number {
  return s.settings?.freeShippingMinQuantity ?? DEFAULT_FREE_SHIPPING_MIN_QUANTITY
}

/** The saved rate of an active (not hidden) delivery country. */
function activeRate(s: State, countryCode: string): ShippingRate | undefined {
  return s.settings?.rates.find((r) => r.countryCode === countryCode && r.isActive !== false)
}

/**
 * Quantity rule (same as the server): 1–2 units in the whole cart pay the
 * delivery country's charge, 3 or more ship free.
 */
export function shippingFromSettings(s: State, countryCode: string, totalQuantity: number): ShippingInfo {
  if (s.status === 'loading' && !s.settings) return { status: 'loading' }
  const rate = activeRate(s, countryCode)
  if (!rate) return { status: 'unavailable' }
  const freeShipping = totalQuantity >= freeShippingMinQuantity(s)
  return { status: 'ok', countryCode: rate.countryCode, currency: rate.currency, fee: freeShipping ? 0 : rate.fee, freeShipping }
}

/** Saved delivery days for a delivery country (ISO code), or null when none are saved. */
export function deliveryDaysFor(s: State, countryCode: string): DeliveryDays | null {
  const d = activeRate(s, countryCode)?.deliveryDays
  return d && Number.isInteger(d.min) && Number.isInteger(d.max) && d.min >= 1 && d.max >= d.min ? d : null
}

/** Saved delivery days for the delivery country; updates when the settings or the country change. */
export function useDeliveryDays(countryCode: string): DeliveryDays | null {
  return deliveryDaysFor(useShippingSettings(), countryCode)
}

/**
 * Delivery window from `today`: the dates `min` and `max` days ahead, e.g.
 * { start: 'Dec 6', end: 'Dec 8' } (the year is added when the dates span two years).
 */
export function deliveryWindow(days: DeliveryDays, language: string, today: Date = new Date()): { start: string; end: string } {
  const at = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n)
  const startDate = at(days.min)
  const endDate = at(days.max)
  const options: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    ...(startDate.getFullYear() === endDate.getFullYear() ? {} : { year: 'numeric' }),
  }
  const fmt = new Intl.DateTimeFormat(language === 'ar' ? 'ar' : 'en-US', options)
  return { start: fmt.format(startDate), end: fmt.format(endDate) }
}

/** The charge in the customer's display currency (exact when it is the charge's own currency). */
export function feeInCurrency(info: ShippingInfo, displayCurrency: string): number {
  if (info.status !== 'ok') return 0
  return info.currency === displayCurrency ? info.fee : convertCurrency(info.fee, displayCurrency, info.currency)
}

/** The charge in the catalog base currency (QAR), for order totals kept in QAR. */
export function feeInBase(info: ShippingInfo): number {
  if (info.status !== 'ok') return 0
  return info.currency === BASE_CURRENCY ? info.fee : Math.round(convertCurrency(info.fee, BASE_CURRENCY, info.currency) * 100) / 100
}

export function formatShippingFee(info: ShippingInfo, language: string, displayCurrency: string): string {
  return formatPrice(feeInCurrency(info, displayCurrency), language, displayCurrency, { alreadyConverted: true })
}

interface QuoteLine {
  productId: string
  size: string
  quantity: number
  version?: string
  addOn?: string
  nameNumber?: { name?: string; number?: string }
}

type ServerShipping =
  | { ok: true; shipping: { countryCode: string; currency: string; fee: number; freeShipping: boolean } }
  | { ok: false; code: string; message: string }

/**
 * Shipping for the delivery country: calculated by the server
 * (POST /api/checkout/quote with `countryCode`) for the cart's lines, and taken
 * from the loaded settings until the server answers (or for an empty cart).
 */
export function useShipping(countryCode: string, lines: QuoteLine[], totalQuantity: number): ShippingInfo {
  const settings = useShippingSettings()
  const [server, setServer] = useState<{ key: string; info: ShippingInfo } | null>(null)
  const key = JSON.stringify([countryCode, lines, settings.status])

  useEffect(() => {
    const valid = lines.filter((l) => l.productId)
    if (!countryCode || valid.length === 0) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      apiRequest<{ data: { shipping: ServerShipping | null } }>('/api/checkout/quote', {
        method: 'POST',
        body: { items: valid, countryCode },
        signal: controller.signal,
      })
        .then((res) => {
          const s = res.data.shipping
          if (!s) return
          setServer({
            key,
            info: s.ok
              ? { status: 'ok', countryCode: s.shipping.countryCode, currency: s.shipping.currency, fee: s.shipping.fee, freeShipping: s.shipping.freeShipping }
              : { status: 'unavailable' },
          })
        })
        .catch(() => {
          // Keep the settings-based value; the order API re-calculates shipping anyway.
        })
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // `key` covers countryCode, the lines and a settings reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (server && server.key === key) return server.info
  return shippingFromSettings(settings, countryCode, totalQuantity)
}

/**
 * Delivery estimate as customers read it at checkout and on the order
 * confirmation, e.g. "Dec 6 – Dec 8 (3–5 days)" or "Dec 6 (3 days)".
 */
export function formatDeliveryEstimate(
  t: (key: string, options?: Record<string, unknown>) => string,
  days: DeliveryDays,
  language: string,
  today: Date = new Date()
): string {
  const { start, end } = deliveryWindow(days, language, today)
  return days.min === days.max
    ? t('checkout.estimatedDeliveryExact', { count: days.min, date: start, defaultValue: `${start} (${days.min} days)` })
    : t('checkout.estimatedDeliveryRange', { start, end, min: days.min, max: days.max, defaultValue: `${start} – ${end} (${days.min}–${days.max} days)` })
}
