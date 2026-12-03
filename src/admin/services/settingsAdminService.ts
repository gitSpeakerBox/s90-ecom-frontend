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
}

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

/** Units for free shipping: a whole number from 1 to 99. */
export function validateMinQuantity(raw: string): string | undefined {
  const value = raw.trim()
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 99) return 'Enter a whole number of items from 1 to 99.'
  return undefined
}

/** Saves every country's charge (in its own currency) and the free-shipping quantity; the server validates them again. */
export async function saveShippingSettings(current: AdminShippingSettings, fees: Record<string, string>, minQuantity: string): Promise<AdminShippingSettings> {
  const res = await apiRequest<{ data: AdminShippingSettings }>('/api/admin/settings/shipping', {
    method: 'PUT',
    scope: 'admin',
    body: {
      value: {
        rates: current.rates.map((r) => ({
          countryCode: r.countryCode,
          currency: r.currency,
          fee: Math.round(Number((fees[r.countryCode] ?? '').trim()) * 100) / 100,
        })),
        freeShippingMinQuantity: Number(minQuantity.trim()),
      },
    },
  })
  return res.data
}
