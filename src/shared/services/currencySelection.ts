import type { Country } from '../data/countries'
import { currencyInfo } from './currencyService'

/**
 * Display currency chosen in the top bar. Product prices are kept in QAR and
 * shown converted; checkout sends the chosen currency and the server prices and
 * charges the order in it.
 */

/*
 * Which currencies can be chosen is decided by Admin › Settings › Currencies,
 * as sent by GET /api/settings/shipping/countries (countryService). There is no
 * list of them here.
 */

/** The visitor's own choice (saved only when picked in the dropdown). */
export const STORAGE_KEY_CURRENCY = 's90_currency'

const isCurrencyCode = (code: unknown): code is string => typeof code === 'string' && /^[A-Z]{3}$/.test(code)
/** A code prices can really be shown in: well formed, with a usable rate. */
const isUsable = (code: unknown): code is string => isCurrencyCode(code) && (currencyInfo(code)?.rateFromBase ?? 0) > 0

export function readSavedCurrency(): string | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_CURRENCY)?.trim().toUpperCase()
    return isCurrencyCode(saved) ? saved : null
  } catch {
    return null
  }
}

export function saveCurrency(code: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_CURRENCY, code)
  } catch {
    // localStorage unavailable: the choice lasts for this visit only
  }
}

export interface CurrencyOption {
  code: string
  symbol: string
}

/**
 * Currency selected automatically for a visitor (no choice saved yet): the one
 * the server sends for the visitor's country (Admin › Settings), provided it is
 * switched on. Otherwise (unknown or unlisted country, currency off, or the
 * list not loaded yet) QAR, the store currency. It is only a starting point:
 * every enabled currency can be picked in any country.
 */
export function defaultCurrencyFor(visitorCountry: string | null, adminCountries: Country[], enabled: CurrencyOption[]): string {
  const code = visitorCountry?.toUpperCase()
  const mapped = adminCountries.find((c) => c.code === code)?.currency?.toUpperCase()
  return isUsable(mapped) && enabled.some((c) => c.code === mapped) ? mapped : 'QAR'
}
