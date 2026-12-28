import type { Country } from '../data/countries'
import { COUNTRIES } from '../data/countries'

/**
 * Display currency chosen in the top bar (prices only: product listings and
 * pages, cart, checkout and order summaries are shown in it). Orders are
 * still priced, stored and paid by the server in QAR; nothing here changes
 * an amount, only how it is displayed.
 */

/** The top bar's currency options, in display order. */
export const SELECTABLE_CURRENCIES = ['QAR', 'SAR', 'AED', 'KWD', 'BHD', 'OMR', 'EUR', 'GBP', 'USD'] as const
export type SelectableCurrency = (typeof SELECTABLE_CURRENCIES)[number]

/** The visitor's own choice (saved only when picked in the dropdown). */
export const STORAGE_KEY_CURRENCY = 's90_currency'

export const isSelectableCurrency = (code: unknown): code is SelectableCurrency =>
  typeof code === 'string' && (SELECTABLE_CURRENCIES as readonly string[]).includes(code.toUpperCase())

export function readSavedCurrency(): SelectableCurrency | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_CURRENCY)?.trim().toUpperCase()
    return isSelectableCurrency(saved) ? saved : null
  } catch {
    return null
  }
}

export function saveCurrency(code: SelectableCurrency): void {
  try {
    localStorage.setItem(STORAGE_KEY_CURRENCY, code)
  } catch {
    // localStorage unavailable: the choice lasts for this visit only
  }
}

/** Countries missing from both the admin list and the built-in list, by ISO code. */
const EXTRA_COUNTRY_CURRENCIES: Record<string, SelectableCurrency> = { KW: 'KWD' }

/**
 * Currency selected automatically for a visitor (no choice saved yet):
 * India → USD and Qatar → QAR; any other country → its currency from the
 * admin's countries, then the built-in countries, when that currency is one
 * of the options; otherwise (unknown country or currency) → QAR, the store
 * currency, as before.
 *
 * The server decides each country's customer currency (displayCurrencyFor in
 * the backend's setting.service: Qatar QAR, India USD, others as configured)
 * and sends it with the country list, so `adminCountries` already carry it;
 * the India / Qatar lines only cover the time before that list has loaded.
 */
export function defaultCurrencyFor(visitorCountry: string | null, adminCountries: Country[]): SelectableCurrency {
  const code = visitorCountry?.toUpperCase() ?? null
  if (code === 'IN') return 'USD'
  if (code === 'QA' || !code) return 'QAR'
  const mapped =
    adminCountries.find((c) => c.code === code)?.currency ??
    COUNTRIES.find((c) => c.code === code)?.currency ??
    EXTRA_COUNTRY_CURRENCIES[code]
  return isSelectableCurrency(mapped) ? (mapped.toUpperCase() as SelectableCurrency) : 'QAR'
}

/**
 * The one currency of a shopping market, or null where the customer may choose:
 * shoppers in Qatar always see and pay QAR, shoppers in India USD. The market
 * is the visitor's country only — a delivery country chosen at checkout never
 * changes the shopping currency.
 */
export function marketCurrency(visitorCountry: string | null): SelectableCurrency | null {
  const code = visitorCountry?.toUpperCase()
  return code === 'QA' ? 'QAR' : code === 'IN' ? 'USD' : null
}
