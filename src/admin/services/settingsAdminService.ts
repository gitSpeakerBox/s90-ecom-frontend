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
  /** Optional free-shipping threshold (QAR); not edited on this page and kept as saved. */
  freeShippingThreshold: number | null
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

/** Saves every country's charge (in its own currency); the server validates them again. */
export async function saveShippingSettings(current: AdminShippingSettings, fees: Record<string, string>): Promise<AdminShippingSettings> {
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
        freeShippingThreshold: current.freeShippingThreshold,
      },
    },
  })
  return res.data
}
