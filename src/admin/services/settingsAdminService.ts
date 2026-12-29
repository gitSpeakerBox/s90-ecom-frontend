import { apiRequest } from '../../shared/api/client'

/**
 * Admin › Settings › Shipping & Delivery, backed by the Settings API (MongoDB
 * `settings` › `shipping`). Each delivery country has its own configuration:
 * name, flag, currency (code, symbol, rate from QAR, decimals), shipping
 * charge, delivery days and active status.
 *   GET    /api/admin/settings/shipping                  every country + known currencies
 *   POST   /api/admin/settings/shipping/countries        add a country
 *   PATCH  /api/admin/settings/shipping/countries/:code  edit a country
 *   DELETE /api/admin/settings/shipping/countries/:code  delete a country
 *   PATCH  /api/admin/settings/shipping/currencies/:code switch a currency on / off
 *   PUT    /api/admin/settings/shipping                  free-shipping quantity (whole setting)
 * Changing settings needs the admin role; the server validates everything again.
 */

export interface AdminShippingRow {
  countryCode: string
  /** flag-icons code (the ISO code in lower case). */
  flag: string
  name: { en: string; ar: string }
  dialCode?: string
  currency: string
  currencySymbol: string
  /** Units of `currency` per 1 QAR. */
  exchangeRate: number
  currencyDecimals: number
  fee: number
  /** Hidden countries are not offered to customers. */
  isActive: boolean
  /** False while the list is the initial one (not saved yet). */
  saved: boolean
  /** Estimated delivery days (saved, or example values until saved). */
  deliveryDays: { min: number; max: number } | null
  /** False while the delivery days are example values (not saved yet). */
  deliveryDaysSaved: boolean
}

/** A currency offered in the form (selecting it pre-fills symbol, rate and decimals). */
export interface KnownCurrency {
  code: string
  name: string
  symbol: string
  exchangeRate: number
  decimals: number
}

/** One currency in the Currencies card. */
export interface StoreCurrency {
  code: string
  name: string
  symbol: string
  /** Units of `code` per 1 QAR. */
  exchangeRate: number
  decimals: number
  /** Offered in the storefront's currency menu. */
  enabled: boolean
  /** Active countries whose customers see it by default. */
  countries: string[]
}

export interface AdminShippingSettings {
  saved: boolean
  updatedAt: string | null
  /** Free shipping from this many units in the cart (store rule: 3). */
  freeShippingMinQuantity: number
  rates: AdminShippingRow[]
  currencies: KnownCurrency[]
  currencyList: StoreCurrency[]
}

/** Longest delivery estimate accepted (same limit as the server). */
export const DELIVERY_DAYS_MAX = 60

export async function loadAdminShippingSettings(): Promise<AdminShippingSettings> {
  const res = await apiRequest<{ data: AdminShippingSettings }>('/api/admin/settings/shipping', { scope: 'admin' })
  return res.data
}

/* ───────────────────────────── Country form ───────────────────────────── */

/** Fields of the Add / Edit country form, as typed. */
export interface CountryFormValues {
  countryCode: string
  nameEn: string
  nameAr: string
  dialCode: string
  currency: string
  currencySymbol: string
  exchangeRate: string
  currencyDecimals: string
  fee: string
  daysMin: string
  daysMax: string
  isActive: boolean
}

export type CountryFormErrors = Partial<Record<keyof CountryFormValues, string>>

export const EMPTY_COUNTRY_FORM: CountryFormValues = {
  countryCode: '',
  nameEn: '',
  nameAr: '',
  dialCode: '',
  currency: '',
  currencySymbol: '',
  exchangeRate: '',
  currencyDecimals: '2',
  fee: '',
  daysMin: '',
  daysMax: '',
  isActive: true,
}

export function formFromRow(r: AdminShippingRow): CountryFormValues {
  return {
    countryCode: r.countryCode,
    nameEn: r.name.en,
    nameAr: r.name.ar ?? '',
    dialCode: r.dialCode ?? '',
    currency: r.currency,
    currencySymbol: r.currencySymbol,
    exchangeRate: String(r.exchangeRate),
    currencyDecimals: String(r.currencyDecimals),
    fee: String(r.fee),
    daysMin: r.deliveryDays ? String(r.deliveryDays.min) : '',
    daysMax: r.deliveryDays ? String(r.deliveryDays.max) : '',
    isActive: r.isActive,
  }
}

const PRICE_PATTERN = /^\d+(\.\d{1,2})?$/
const RATE_PATTERN = /^\d+(\.\d{1,6})?$/
const ARABIC_LETTERS = /\p{Script=Arabic}/u

/** A charge must be a non-negative number with up to 2 decimals. */
export function validateShippingFee(raw: string): string | undefined {
  const value = raw.trim()
  if (!value) return 'Enter the shipping charge (0 for free shipping).'
  if (!PRICE_PATTERN.test(value)) return 'Use a non-negative number with up to 2 decimals (e.g. 40 or 12.50).'
  if (Number(value) > 100_000) return 'The charge must be 100,000 or less.'
  return undefined
}

/** Whole number of days from 1 to DELIVERY_DAYS_MAX. */
function validateDayCount(raw: string, which: 'minimum' | 'maximum'): string | undefined {
  const value = raw.trim()
  if (!value) return `Enter the ${which} delivery days.`
  if (!/^\d+$/.test(value)) return 'Use a whole number of days.'
  const n = Number(value)
  if (n < 1) return 'Delivery takes at least 1 day.'
  if (n > DELIVERY_DAYS_MAX) return `Use ${DELIVERY_DAYS_MAX} days or fewer.`
  return undefined
}

/** Units for free shipping: a whole number from 1 to 99. */
export function validateMinQuantity(raw: string): string | undefined {
  const value = raw.trim()
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 99) return 'Enter a whole number of items from 1 to 99.'
  return undefined
}

/**
 * Same rules as the server: unique ISO country code, English name, optional
 * Arabic name, ISO currency code with symbol / rate / decimals (shared
 * currencies must match the country already using them), charge and days.
 */
export function validateCountryForm(v: CountryFormValues, all: AdminShippingRow[], editingCode?: string): CountryFormErrors {
  const e: CountryFormErrors = {}
  const code = v.countryCode.trim().toUpperCase()
  if (!editingCode) {
    if (!/^[A-Z]{2}$/.test(code)) e.countryCode = 'Use the 2-letter ISO country code, e.g. KW.'
    else if (all.some((r) => r.countryCode === code)) e.countryCode = `${code} is already in the list. Edit it instead.`
  }
  if (!v.nameEn.trim()) e.nameEn = 'Enter the country name in English.'
  else if (v.nameEn.trim().length > 60) e.nameEn = 'Use 60 characters or fewer.'
  if (v.nameAr.trim() && !ARABIC_LETTERS.test(v.nameAr)) e.nameAr = 'Use Arabic characters for the Arabic name.'
  else if (v.nameAr.trim().length > 60) e.nameAr = 'Use 60 characters or fewer.'
  if (v.dialCode.trim() && !/^\+\d{1,4}$/.test(v.dialCode.trim())) e.dialCode = 'Use + followed by 1–4 digits, e.g. +965.'

  const currency = v.currency.trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) e.currency = 'Use the 3-letter ISO currency code, e.g. KWD.'
  if (!v.currencySymbol.trim()) e.currencySymbol = 'Enter the currency symbol.'
  else if (v.currencySymbol.trim().length > 8) e.currencySymbol = 'Use 8 characters or fewer.'
  const rate = v.exchangeRate.trim()
  if (!rate) e.exchangeRate = 'Enter how much 1 QAR is in this currency.'
  else if (!RATE_PATTERN.test(rate) || Number(rate) <= 0) e.exchangeRate = 'Use a number greater than 0 (up to 6 decimals).'
  else if (currency === 'QAR' && Number(rate) !== 1) e.exchangeRate = 'QAR is the catalog currency: its rate is always 1.'
  if (!/^[0-3]$/.test(v.currencyDecimals.trim())) e.currencyDecimals = 'Enter 0–3 decimals.'

  // One currency, one rate: compare with another country already using it.
  const other = all.find((r) => r.currency === currency && r.countryCode !== (editingCode ?? code))
  if (other && !e.exchangeRate && Number(rate) !== other.exchangeRate) {
    e.exchangeRate = `${currency} is used by ${other.name.en} at 1 QAR = ${other.exchangeRate} ${currency}; use the same rate.`
  }
  if (other && !e.currencySymbol && v.currencySymbol.trim() !== other.currencySymbol) {
    e.currencySymbol = `${currency} is used by ${other.name.en} with the symbol “${other.currencySymbol}”; use the same symbol.`
  }
  if (other && !e.currencyDecimals && Number(v.currencyDecimals) !== other.currencyDecimals) {
    e.currencyDecimals = `${currency} is used by ${other.name.en} with ${other.currencyDecimals} decimals; use the same.`
  }

  const feeProblem = validateShippingFee(v.fee)
  if (feeProblem) e.fee = feeProblem
  const minProblem = validateDayCount(v.daysMin, 'minimum')
  const maxProblem = validateDayCount(v.daysMax, 'maximum')
  if (minProblem) e.daysMin = minProblem
  if (maxProblem) e.daysMax = maxProblem
  if (!minProblem && !maxProblem && Number(v.daysMin) > Number(v.daysMax)) e.daysMax = 'The maximum days must be at least the minimum days.'

  // At least one country must stay visible to customers.
  if (!v.isActive && !all.some((r) => r.isActive && r.countryCode !== (editingCode ?? code))) {
    e.isActive = 'At least one country must stay active.'
  }
  return e
}

/** API field path → form field (server validation messages). */
export const COUNTRY_FIELD_OF_PATH: Record<string, keyof CountryFormValues> = {
  countryCode: 'countryCode',
  'name.en': 'nameEn',
  'name.ar': 'nameAr',
  dialCode: 'dialCode',
  currency: 'currency',
  currencySymbol: 'currencySymbol',
  exchangeRate: 'exchangeRate',
  currencyDecimals: 'currencyDecimals',
  fee: 'fee',
  'deliveryDays.min': 'daysMin',
  'deliveryDays.max': 'daysMax',
  deliveryDays: 'daysMax',
  isActive: 'isActive',
}

function countryBody(v: CountryFormValues) {
  return {
    name: { en: v.nameEn.trim(), ar: v.nameAr.trim() },
    ...(v.dialCode.trim() ? { dialCode: v.dialCode.trim() } : {}),
    currency: v.currency.trim().toUpperCase(),
    currencySymbol: v.currencySymbol.trim(),
    exchangeRate: Number(v.exchangeRate.trim()),
    currencyDecimals: Number(v.currencyDecimals.trim()),
    fee: Math.round(Number(v.fee.trim()) * 100) / 100,
    deliveryDays: { min: Number(v.daysMin.trim()), max: Number(v.daysMax.trim()) },
    isActive: v.isActive,
  }
}

/** Adds a country (no `editingCode`) or saves an existing one; resolves with the saved list. */
export async function saveCountry(values: CountryFormValues, editingCode?: string): Promise<AdminShippingSettings> {
  const res = editingCode
    ? await apiRequest<{ data: AdminShippingSettings }>(`/api/admin/settings/shipping/countries/${encodeURIComponent(editingCode)}`, {
        method: 'PATCH',
        scope: 'admin',
        body: countryBody(values),
      })
    : await apiRequest<{ data: AdminShippingSettings }>('/api/admin/settings/shipping/countries', {
        method: 'POST',
        scope: 'admin',
        body: { countryCode: values.countryCode.trim().toUpperCase(), ...countryBody(values) },
      })
  return res.data
}

export async function deleteCountry(code: string): Promise<AdminShippingSettings> {
  const res = await apiRequest<{ data: AdminShippingSettings }>(`/api/admin/settings/shipping/countries/${encodeURIComponent(code)}`, {
    method: 'DELETE',
    scope: 'admin',
  })
  return res.data
}

/** Switches a currency on or off for the storefront; resolves with the saved settings. */
export async function saveCurrencyEnabled(code: string, enabled: boolean): Promise<AdminShippingSettings> {
  const res = await apiRequest<{ data: AdminShippingSettings }>(`/api/admin/settings/shipping/currencies/${encodeURIComponent(code)}`, {
    method: 'PATCH',
    scope: 'admin',
    body: { enabled },
  })
  return res.data
}

/** Saves the free-shipping quantity together with the countries as listed. */
export async function saveFreeShippingQuantity(current: AdminShippingSettings, minQuantity: string): Promise<AdminShippingSettings> {
  const res = await apiRequest<{ data: AdminShippingSettings }>('/api/admin/settings/shipping', {
    method: 'PUT',
    scope: 'admin',
    body: {
      value: {
        rates: current.rates.map((r) => ({
          countryCode: r.countryCode,
          name: { en: r.name.en, ar: r.name.ar ?? '' },
          ...(r.dialCode ? { dialCode: r.dialCode } : {}),
          currency: r.currency,
          currencySymbol: r.currencySymbol,
          exchangeRate: r.exchangeRate,
          currencyDecimals: r.currencyDecimals,
          fee: r.fee,
          ...(r.deliveryDays ? { deliveryDays: r.deliveryDays } : {}),
          isActive: r.isActive,
        })),
        freeShippingMinQuantity: Number(minQuantity.trim()),
      },
    },
  })
  return res.data
}

/* ───────────── International Access ───────────── */

export interface InternationalAccessSetting {
  enabled: boolean
  /** Null until an admin saves the setting (it is off until then). */
  updatedAt: string | null
}

/** Admin › Settings › International Access (MongoDB settings › international_access). */
export async function loadInternationalAccess(): Promise<InternationalAccessSetting> {
  const res = await apiRequest<{ data: { value: { enabled: boolean } | null; updatedAt: string | null } }>('/api/admin/settings/international_access', {
    scope: 'admin',
  })
  return { enabled: res.data.value?.enabled === true, updatedAt: res.data.updatedAt }
}

export async function saveInternationalAccess(enabled: boolean): Promise<InternationalAccessSetting> {
  const res = await apiRequest<{ data: { value: { enabled: boolean } | null; updatedAt: string | null } }>('/api/admin/settings/international_access', {
    method: 'PUT',
    scope: 'admin',
    body: { value: { enabled } },
  })
  return { enabled: res.data.value?.enabled === true, updatedAt: res.data.updatedAt }
}
