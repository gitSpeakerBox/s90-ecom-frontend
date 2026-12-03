import { apiRequest } from '../../shared/api/client'

/**
 * Admin › Settings › Shipping & Delivery, backed by the Settings API:
 * GET /api/admin/settings/shipping (every delivery country with its currency
 * and charge) and PUT /api/admin/settings/shipping (admin role only).
 */

export interface AdminShippingRow {
  countryCode: string
  name: { en: string; ar: string }
  currency: string
  fee: number
  /** False while the charge is the initial value (not saved yet). */
  saved: boolean
  /** Estimated delivery days (saved, or example values until saved). */
  deliveryDays: { min: number; max: number }
  /** False while the delivery days are the example values (not saved yet). */
  deliveryDaysSaved: boolean
}

/** Delivery days as typed in the form. */
export interface DeliveryDaysInput {
  min: string
  max: string
}

/** Longest delivery estimate accepted (same limit as the server). */
export const DELIVERY_DAYS_MAX = 60

export interface AdminShippingSettings {
  saved: boolean
  updatedAt: string | null
  /** Free shipping from this many units in the cart (store rule: 3). */
  freeShippingMinQuantity: number
  rates: AdminShippingRow[]
}

export async function loadAdminShippingSettings(): Promise<AdminShippingSettings> {
  const res = await apiRequest<{ data: AdminShippingSettings }>('/api/admin/settings/shipping', { scope: 'admin' })
  return res.data
}

const PRICE_PATTERN = /^\d+(\.\d{1,2})?$/

/** A charge must be a non-negative number with up to 2 decimals. */
export function validateShippingFee(raw: string): string | undefined {
  const value = raw.trim()
  if (!value) return 'Enter the shipping charge (0 for free shipping).'
  if (!PRICE_PATTERN.test(value)) return 'Use a non-negative number with up to 2 decimals (e.g. 40 or 12.50).'
  if (Number(value) > 100_000) return 'The charge must be 100,000 or less.'
  return undefined
}

/**
 * Delivery days: whole numbers from 1 to DELIVERY_DAYS_MAX (60), minimum ≤ maximum
 * (equal values mean an exact number of days).
 */
export function validateDeliveryDays(input: DeliveryDaysInput | undefined): { min?: string; max?: string } {
  const problems: { min?: string; max?: string } = {}
  const check = (raw: string, which: 'minimum' | 'maximum') => {
    const value = raw.trim()
    if (!value) return `Enter the ${which} delivery days.`
    if (!/^\d+$/.test(value)) return 'Use a whole number of days.'
    const n = Number(value)
    if (n < 1) return 'Delivery takes at least 1 day.'
    if (n > DELIVERY_DAYS_MAX) return `Use ${DELIVERY_DAYS_MAX} days or fewer.`
    return undefined
  }
  const minProblem = check(input?.min ?? '', 'minimum')
  const maxProblem = check(input?.max ?? '', 'maximum')
  if (minProblem) problems.min = minProblem
  if (maxProblem) problems.max = maxProblem
  if (!minProblem && !maxProblem && Number(input?.min) > Number(input?.max)) {
    problems.max = 'The maximum days must be at least the minimum days.'
  }
  return problems
}

/** Units for free shipping: a whole number from 1 to 99. */
export function validateMinQuantity(raw: string): string | undefined {
  const value = raw.trim()
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 99) return 'Enter a whole number of items from 1 to 99.'
  return undefined
}

/**
 * Saves every country's charge (in its own currency) and delivery days, and the
 * free-shipping quantity, in one setting; the server validates them again.
 */
export async function saveShippingSettings(
  current: AdminShippingSettings,
  fees: Record<string, string>,
  minQuantity: string,
  days: Record<string, DeliveryDaysInput>
): Promise<AdminShippingSettings> {
  const res = await apiRequest<{ data: AdminShippingSettings }>('/api/admin/settings/shipping', {
    method: 'PUT',
    scope: 'admin',
    body: {
      value: {
        rates: current.rates.map((r) => ({
          countryCode: r.countryCode,
          currency: r.currency,
          fee: Math.round(Number((fees[r.countryCode] ?? '').trim()) * 100) / 100,
          deliveryDays: {
            min: Number((days[r.countryCode]?.min ?? '').trim()),
            max: Number((days[r.countryCode]?.max ?? '').trim()),
          },
        })),
        freeShippingMinQuantity: Number(minQuantity.trim()),
      },
    },
  })
  return res.data
}
