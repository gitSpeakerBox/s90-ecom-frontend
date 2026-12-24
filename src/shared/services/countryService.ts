import { useSyncExternalStore } from 'react'
import { apiRequest } from '../api/client'
import { COUNTRIES, type Country } from '../data/countries'
import { CALLING_CODES } from '../data/callingCodes'
import { registerCurrencies } from './currencyService'

/**
 * Storefront countries: the delivery countries an admin added and enabled in
 * Admin › Settings › Shipping & Delivery (MongoDB `settings` › `shipping`),
 * loaded from GET /api/settings/shipping/countries. They drive the navbar
 * country / currency selector, the display currency of every price, the
 * checkout delivery country and its shipping charge and delivery days.
 *
 * Each country's currency (code, symbol, rate from QAR, decimals) comes with
 * it and is registered with the currency service, so prices in a newly added
 * currency convert with the admin's saved rate. The static list in
 * shared/data/countries.ts only adds phone digits and regions for the
 * countries it knows; it never decides which countries are offered.
 */

interface ApiCountry {
  code: string
  name: { en: string; ar: string }
  flag: string
  dialCode?: string
  currency: { code: string; symbol: string; exchangeRate: number; decimals: number }
}

type State = {
  status: 'loading' | 'loaded' | 'error'
  countries: Country[]
  /** Admin › Settings › International Access: phone fields offer every country. Off until loaded. */
  internationalAccess: boolean
}

let state: State = { status: 'loading', countries: [], internationalAccess: false }
const listeners = new Set<() => void>()
const setState = (next: State) => {
  state = next
  listeners.forEach((l) => l())
}

function toCountry(c: ApiCountry): Country {
  const known = COUNTRIES.find((k) => k.code === c.code)
  return {
    name: c.name.en,
    nameAr: c.name.ar || undefined,
    code: c.code,
    flag: c.flag || c.code.toLowerCase(),
    currency: c.currency.code,
    currencySymbol: c.currency.symbol,
    dialCode: c.dialCode ?? known?.dialCode,
    // Phone length and regions are only known for the built-in countries.
    ...(known?.phoneDigits !== undefined && (!c.dialCode || c.dialCode === known.dialCode) ? { phoneDigits: known.phoneDigits } : {}),
    ...(known?.regions ? { regions: known.regions } : {}),
  }
}

/** Loads the active countries (and their currencies) from the server. */
export async function loadStorefrontCountries(): Promise<Country[]> {
  try {
    const res = await apiRequest<{ data: { configured: boolean; internationalAccess?: boolean; countries: ApiCountry[] } }>('/api/settings/shipping/countries')
    const list = res.data.countries
    registerCurrencies(
      list.map((c) => ({
        code: c.currency.code,
        symbol: c.currency.symbol,
        rateFromBase: c.currency.exchangeRate,
        decimals: c.currency.decimals,
      }))
    )
    const countries = list.map(toCountry)
    setState({ status: 'loaded', countries, internationalAccess: res.data.internationalAccess === true })
    return countries
  } catch (err) {
    setState({ status: 'error', countries: state.countries, internationalAccess: state.internationalAccess })
    throw err
  }
}

export function useStorefrontCountries(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state
  )
}

/** Country name in the shopper's language: the admin's names first, then the translations. */
export function countryDisplayName(
  country: Pick<Country, 'code' | 'name' | 'nameAr'>,
  language: string,
  t: (key: string, options?: Record<string, unknown>) => string
): string {
  if (language === 'ar') return country.nameAr || t(`topBar.countries.${country.code}`, { defaultValue: country.name })
  return country.name
}

let worldCache: Country[] | null = null

/**
 * Every country with a calling code (shared/data/callingCodes.ts), named by
 * the browser in English and Arabic, sorted by English name. Phone digit
 * counts are known only for the built-in countries; the others use the
 * general 7–15 digit check.
 */
function worldPhoneCountries(): Country[] {
  if (worldCache) return worldCache
  const names = (lang: string) => {
    try {
      return new Intl.DisplayNames([lang], { type: 'region' })
    } catch {
      return null
    }
  }
  const en = names('en')
  const ar = names('ar')
  worldCache = Object.entries(CALLING_CODES)
    .map(([code, dialCode]) => {
      const known = COUNTRIES.find((k) => k.code === code)
      const nameAr = ar?.of(code)
      return {
        name: en?.of(code) ?? code,
        ...(nameAr && nameAr !== code ? { nameAr } : {}),
        code,
        flag: code.toLowerCase(),
        currency: known?.currency ?? '',
        dialCode,
        ...(known?.dialCode === dialCode && known.phoneDigits !== undefined ? { phoneDigits: known.phoneDigits } : {}),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
  return worldCache
}

/**
 * Phone dial-code choices (phone sign-in, sign-up, checkout contact), one
 * option per dial code (countries can share one): the countries the admin
 * added first, then — when International Access is on — every other country.
 * Only the phone fields use this; delivery countries, currencies and the
 * shopping country stay the admin's list.
 */
export function phoneDialCountries(countries: Country[], internationalAccess = false): (Country & { dialCode: string })[] {
  const seen = new Set<string>()
  const codes = new Set<string>()
  const out: (Country & { dialCode: string })[] = []
  const add = (c: Country) => {
    if (!c.dialCode || seen.has(c.dialCode) || codes.has(c.code)) return
    seen.add(c.dialCode)
    codes.add(c.code)
    out.push(c as Country & { dialCode: string })
  }
  countries.forEach(add)
  if (internationalAccess) worldPhoneCountries().forEach(add)
  return out
}
