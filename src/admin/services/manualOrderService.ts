import { allProducts } from '../../shared/data/products'
import { COUNTRIES } from '../../shared/data/countries'
import { PRODUCT_TYPES, type Product, type ProductType } from '../../shared/types/product'
import type { Order, OrderItemCustomization } from '../../shared/types/order'
import { isProductBlocked } from '../../shared/services/productAvailability'
import { getBadgeById } from '../../shared/services/badgeService'
import { validateEmail, validatePhoneNumber } from '../../shared/utils/authValidation'
import { authenticOptionFor, selectableSizes, shortsOptionFor, stadiumOffered, trackOptionFor } from '../../shared/services/productOptions'
import type { JerseyVersion } from '../../shared/constants/jerseyOptions'
import { calculateCartTotals } from '../../shared/services/cartTotals'
import { feeInBase, getShippingState, shippingFromSettings } from '../../shared/services/shippingService'
import type { CartTotals, CouponDefinition } from '../../shared/services/cartTotals'
import { ApiError, apiRequest } from '../../shared/api/client'
import { fromApiOrder, type ApiCustomerOrder } from '../../shared/services/orderMapping'
import { addSavedOrder } from './orderAdminService'

/**
 * Admin › Orders › Manual Order.
 *
 * Reuses the existing data and rules — nothing is duplicated:
 * - products: the catalog (shared/data/products), blocked products excluded;
 * - jersey options: JERSEY_OPTION_PRICES (same values as the product page);
 * - badges: the Admin › Badges records applicable to the jersey (visibleBadgesFor /
 *   visibleSponsorsFor), priced by their record price;
 * - totals: calculateCartTotals (same shipping rule as the cart), shown
 *   instantly while the admin edits;
 * - coupon: the code is sent with the order; the server checks it (exists,
 *   active, dates, usage limits, minimum) and calculates its discount. The
 *   browser never decides whether a code is valid or what it is worth;
 * - saving: POST /api/admin/orders. The browser sends only the choices; the
 *   server re-prices every line (product, version, Shorts, Track, badges),
 *   shipping and coupon from MongoDB and saves the order there. The saved
 *   order (with its server totals) is what the Orders page then shows.
 * All amounts are in the catalog base currency (QAR), like the stored orders.
 */

/* ── Products ── */

export function orderableProducts(): Product[] {
  return allProducts.filter((p) => !isProductBlocked(p))
}

export function findOrderableProduct(slug: string): Product | undefined {
  return orderableProducts().find((p) => p.slug === slug)
}

/** Product type filter of the product search (the products' own type, as saved in the database). */
export const PRODUCT_TYPE_FILTERS: readonly ProductType[] = PRODUCT_TYPES
export const PRODUCT_TYPE_FILTER_LABEL: Record<ProductType, string> = { jersey: 'Jerseys', shoe: 'Shoes', clothes: 'Clothes' }

/** Results listed when a type is chosen without a search text (the list scrolls). */
export const TYPE_BROWSE_LIMIT = 50

/**
 * Products whose name (or team / brand) matches the query, optionally only
 * those of one product type. With a type and no query: that type's products
 * (up to TYPE_BROWSE_LIMIT), so the admin can pick without typing.
 */
export function searchProducts(query: string, limit = 8, type: ProductType | null = null): Product[] {
  const q = query.trim().toLowerCase()
  if (!q && !type) return []
  return orderableProducts()
    .filter((p) => !type || p.productType === type)
    .filter((p) => !q || [p.name, p.brandOrTeam].some((v) => v?.toLowerCase().includes(q)))
    .slice(0, q ? limit : TYPE_BROWSE_LIMIT)
}

/* ── Jersey options ── */

export interface BadgeOption {
  id: string
  name: string
  price: number
  image?: string
}

/**
 * Badge and Sponsor Badge options for a jersey: the badges assigned to it in
 * Admin › Products that are active and have an image (Admin › Badges) — the
 * same rule the server prices by. Text-only badges are product labels, not
 * patches, so they are not offered.
 */
export function jerseyBadgeOptions(product: Product): { badges: BadgeOption[]; sponsors: BadgeOption[] } {
  const out = { badges: [] as BadgeOption[], sponsors: [] as BadgeOption[] }
  if (product.productType !== 'jersey') return out
  for (const id of new Set(product.badgeIds ?? [])) {
    const def = getBadgeById(id)
    if (!def || !def.active || !def.image) continue
    const option = { id: def.id, name: def.name, price: def.price || 0, image: def.image }
    if (def.type === 'Sponsor Badge') out.sponsors.push(option)
    else out.badges.push(option)
  }
  return out
}

/* ── Lines ── */

export interface ManualOrderLine {
  key: string
  productSlug: string
  size: string
  quantity: number
  /** Jersey lines only. */
  version: JerseyVersion
  shorts: boolean
  track: boolean
  badgeIds: string[]
  sponsorIds: string[]
}

export const MAX_QUANTITY = 99

export function newLine(product: Product): ManualOrderLine {
  return {
    key: `${product.slug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    productSlug: product.slug,
    size: '',
    quantity: 1,
    version: 'stadium',
    shorts: false,
    track: false,
    badgeIds: [],
    sponsorIds: [],
  }
}

export interface PricedLine {
  line: ManualOrderLine
  product: Product
  isJersey: boolean
  /** Unit price: product price + selected options. */
  unitPrice: number
  lineTotal: number
  /** Human-readable options, e.g. ["Authentic", "Shorts", "Track", "Badge: UEFA"]. */
  options: string[]
  customization?: OrderItemCustomization
}

/** Prices a line from the product price and the existing option prices. */
export function priceLine(line: ManualOrderLine): PricedLine | null {
  const product = findOrderableProduct(line.productSlug)
  if (!product) return null
  const isJersey = product.productType === 'jersey'
  let unit = product.price
  const options: string[] = []
  let customization: OrderItemCustomization | undefined
  if (isJersey) {
    const { badges, sponsors } = jerseyBadgeOptions(product)
    const chosenBadges = badges.filter((b) => line.badgeIds.includes(b.id))
    const chosenSponsors = sponsors.filter((s) => line.sponsorIds.includes(s.id))
    // Versions and the Authentic price come from the product's settings (Admin › Products).
    const authentic = authenticOptionFor(product)
    const version = authentic && (line.version === 'authentic' || !stadiumOffered(product)) ? 'authentic' : 'stadium'
    if (version === 'authentic' && authentic) unit += authentic.price
    // Shorts only when the jersey offers them (Admin › Products), at its own price.
    const shorts = shortsOptionFor(product)
    const withShorts = Boolean(shorts) && line.shorts
    if (shorts && withShorts) unit += shorts.price
    // Track likewise: only when this jersey offers it.
    const track = trackOptionFor(product)
    const withTrack = Boolean(track) && line.track
    if (track && withTrack) unit += track.price
    for (const b of [...chosenBadges, ...chosenSponsors]) unit += b.price
    // The version is listed only when the jersey offers one.
    if (version === 'authentic' || stadiumOffered(product)) options.push(version === 'authentic' ? 'Authentic' : 'Stadium')
    if (withShorts) options.push('Shorts')
    if (withTrack) options.push('Track')
    for (const b of chosenBadges) options.push(`Badge: ${b.name}`)
    for (const s of chosenSponsors) options.push(`Sponsor: ${s.name}`)
    customization = {
      version,
      shorts: withShorts,
      track: withTrack,
      badges: chosenBadges.map((b) => b.name),
      sponsorBadges: chosenSponsors.map((s) => s.name),
    }
  }
  unit = Math.round(unit * 100) / 100
  return { line, product, isJersey, unitPrice: unit, lineTotal: Math.round(unit * line.quantity * 100) / 100, options, customization }
}

/* ── Totals (existing cart rule) ── */

/** Longest coupon code the order API accepts (it trims and upper-cases the code). */
export const MAX_COUPON_CODE_LENGTH = 40

/**
 * Shipping for the delivery country (by name) from Admin › Settings › Shipping
 * & Delivery, converted to QAR (manual orders are kept in QAR). Countries
 * without a configured charge get no shipping.
 */
function manualShipping(countryName: string, totalQuantity: number): { cost: number; free: boolean } {
  const code = COUNTRIES.find((c) => c.name === countryName)?.code ?? ''
  // Same quantity rule as the cart: free from 3 units.
  const info = shippingFromSettings(getShippingState(), code, totalQuantity)
  return { cost: feeInBase(info), free: info.status === 'ok' && info.freeShipping }
}

/**
 * False when the delivery country has no active shipping charge saved in
 * Admin › Settings › Shipping & Delivery (the server then refuses the order).
 */
export function manualShippingAvailable(countryName: string): boolean {
  const code = COUNTRIES.find((c) => c.name === countryName)?.code ?? ''
  return shippingFromSettings(getShippingState(), code, 1).status === 'ok'
}

export function manualOrderTotals(lines: ManualOrderLine[], coupon: CouponDefinition | null, countryName = ''): CartTotals {
  const priced = lines.map(priceLine).filter((p): p is PricedLine => p !== null)
  const sale = priced.map((p) => ({ price: p.unitPrice, quantity: p.line.quantity }))
  const units = sale.reduce((s, l) => s + l.quantity, 0)
  return calculateCartTotals(sale, coupon, manualShipping(countryName, units))
}

/* ── Customer ── */

export interface ManualOrderCustomer {
  name: string
  email: string
  country: string
  region: string
  /** ISO code of the calling-code country (follows Country, can be changed). */
  phoneCountry: string
  /** National number, without the calling code. */
  phone: string
  city: string
  address: string
  postalCode: string
}

export const PAYMENT_METHODS = ['Cash on Delivery', 'Credit Card', 'Apple Pay', 'Link Payment'] as const
export type ManualPaymentMethod = (typeof PAYMENT_METHODS)[number]

/** Payment method values of the order API. */
const API_PAYMENT_METHOD: Record<ManualPaymentMethod, string> = {
  'Cash on Delivery': 'cash_on_delivery',
  'Credit Card': 'card',
  'Apple Pay': 'apple_pay',
  'Link Payment': 'payment_link',
}

/** Shown under the payment method select. */
export const PAYMENT_METHOD_HINTS: Partial<Record<ManualPaymentMethod, string>> = {
  'Link Payment': 'A secure payment link is generated with the order. The order stays unpaid until the payment is confirmed.',
}

export function countryOptions() {
  return COUNTRIES
}

export function regionsFor(country: string): string[] {
  return COUNTRIES.find((c) => c.name === country)?.regions ?? []
}

/* ── Phone ──
 * Dialling codes and number lengths come from the shared country
 * configuration (the same rules checkout and sign-up use), so every country is
 * checked against its own length. */

export function phoneCountryFor(code: string) {
  return COUNTRIES.find((c) => c.code === code && c.dialCode)
}

export function phoneCountryCodeOf(countryName: string): string {
  return COUNTRIES.find((c) => c.name === countryName && c.dialCode)?.code ?? ''
}

/** Digits only, with one leading trunk "0" dropped (05x… → 5x…). */
export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').replace(/^0/, '')
}

function digitRule(rule: number | [number, number] | undefined): string {
  if (rule === undefined) return '7–15 digits'
  return typeof rule === 'number' ? `${rule} digits` : `${rule[0]}–${rule[1]} digits`
}

export function phoneHint(code: string): string {
  const country = phoneCountryFor(code)
  return country ? `${country.name} (${country.dialCode}): ${digitRule(country.phoneDigits)}` : ''
}

export function validateManualPhone(code: string, phone: string): string | undefined {
  const country = phoneCountryFor(code)
  if (!phone.trim()) return 'Enter the customer’s phone number.'
  if (!country) return 'Choose the calling code.'
  if (/[^\d\s()+-]/.test(phone) || /\d\+|\+.*\+/.test(phone.trim())) return 'Use numbers only (spaces and dashes are fine).'
  const digits = phoneDigits(phone)
  const result = validatePhoneNumber(digits, country.phoneDigits)
  if (result.isValid) return undefined
  const short = typeof country.phoneDigits === 'number' ? digits.length < country.phoneDigits : Array.isArray(country.phoneDigits) && digits.length < country.phoneDigits[0]
  return `${short ? 'Incomplete' : 'Too many digits for a'} ${country.name} (${country.dialCode}) number: it needs ${digitRule(country.phoneDigits)}, you entered ${digits.length}.`
}

export interface ManualOrderInput {
  customer: ManualOrderCustomer
  lines: ManualOrderLine[]
  payment: ManualPaymentMethod | ''
  couponCode: string
}

export type ManualOrderErrors = Partial<Record<keyof ManualOrderCustomer | 'products' | 'payment' | 'couponCode', string>> & {
  lines?: Record<string, string>
}

export function validateManualOrder(input: ManualOrderInput): ManualOrderErrors {
  const e: ManualOrderErrors = {}
  const c = input.customer
  if (c.name.trim().length < 2) e.name = 'Enter the customer’s full name.'
  const email = validateEmail(c.email)
  if (!email.isValid) e.email = c.email.trim() ? 'Enter a valid email address.' : 'Enter the customer’s email.'
  if (!COUNTRIES.some((x) => x.name === c.country)) e.country = 'Choose a country.'
  else if (!regionsFor(c.country).includes(c.region)) e.region = 'Choose a region / state.'
  const phone = validateManualPhone(c.phoneCountry, c.phone)
  if (phone) e.phone = phone
  if (!c.city.trim()) e.city = 'Enter the city.'
  if (c.address.trim().length < 5) e.address = 'Enter the street address.'
  if (!c.postalCode.trim()) e.postalCode = 'Enter the postal code.'
  else if (!/^[A-Za-z0-9 -]{2,12}$/.test(c.postalCode.trim())) e.postalCode = 'Use 2–12 letters, numbers, spaces or dashes.'
  if (!input.payment) e.payment = 'Choose the payment method.'
  // Whether the code exists and applies is checked by the server when the order is saved.
  if (input.couponCode.trim().length > MAX_COUPON_CODE_LENGTH) e.couponCode = `Coupon codes are at most ${MAX_COUPON_CODE_LENGTH} characters.`
  if (input.lines.length === 0) e.products = 'Add at least one product.'
  const lineErrors: Record<string, string> = {}
  for (const line of input.lines) {
    const product = findOrderableProduct(line.productSlug)
    if (!product) lineErrors[line.key] = 'This product is no longer available.'
    else if (!line.size || !selectableSizes(product).includes(line.size)) lineErrors[line.key] = 'Choose a size.'
    else if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QUANTITY) lineErrors[line.key] = `Quantity must be 1–${MAX_QUANTITY}.`
  }
  if (Object.keys(lineErrors).length) e.lines = lineErrors
  return e
}

export function hasErrors(e: ManualOrderErrors): boolean {
  return Object.keys(e).some((k) => (k === 'lines' ? Object.keys(e.lines ?? {}).length > 0 : Boolean(e[k as keyof ManualOrderErrors])))
}

/* ── Save ── */

export class ManualOrderError extends Error {
  /** Line key the server rejected, when the error is about one product. */
  readonly lineKey?: string
  /** Form field the error belongs to (e.g. couponCode), when known. */
  readonly field?: 'couponCode'
  constructor(message: string, extra: { lineKey?: string; field?: 'couponCode' } = {}) {
    super(message)
    this.lineKey = extra.lineKey
    this.field = extra.field
  }
}

let saving = false

/** The order request: choices only, never prices (the server prices everything). */
export function manualOrderRequest(input: ManualOrderInput) {
  const c = input.customer
  const country = COUNTRIES.find((x) => x.name === c.country)
  const coupon = input.couponCode.trim()
  return {
    contact: { email: c.email.trim() },
    shippingAddress: {
      fullName: c.name.trim(),
      phone: { dialCode: phoneCountryFor(c.phoneCountry)?.dialCode ?? '', number: phoneDigits(c.phone) },
      countryCode: country?.code ?? '',
      region: c.region,
      city: c.city.trim(),
      street: c.address.trim(),
      postalCode: c.postalCode.trim(),
    },
    items: input.lines.map((line) => {
      const product = findOrderableProduct(line.productSlug)
      const isJersey = product?.productType === 'jersey'
      const authentic = product ? authenticOptionFor(product) : null
      const addOns = isJersey && product ? ([line.shorts && shortsOptionFor(product) ? 'shorts' : null, line.track && trackOptionFor(product) ? 'track' : null].filter(Boolean) as ('shorts' | 'track')[]) : []
      return {
        productId: product?.id ?? '',
        size: line.size,
        quantity: line.quantity,
        ...(isJersey && product && (stadiumOffered(product) || authentic)
          ? { version: authentic && (line.version === 'authentic' || !stadiumOffered(product)) ? ('authentic' as const) : ('stadium' as const) }
          : {}),
        ...(addOns.length ? { addOns } : {}),
        badgeIds: isJersey ? [...line.badgeIds, ...line.sponsorIds] : [],
      }
    }),
    ...(coupon ? { couponCode: coupon } : {}),
    paymentMethod: input.payment ? API_PAYMENT_METHOD[input.payment] : '',
  }
}

/**
 * Validates again and creates the order on the server (POST /api/admin/orders),
 * which prices it from MongoDB. Rejects (and saves nothing) when validation
 * fails, the server refuses a choice, or a save is already in progress — so
 * one click can never create two orders.
 */
export async function placeManualOrder(input: ManualOrderInput): Promise<Order> {
  if (saving) throw new ManualOrderError('An order is already being created. Please wait.')
  saving = true
  try {
    const errors = validateManualOrder(input)
    if (hasErrors(errors)) {
      const first = Object.values(errors.lines ?? {})[0] ?? Object.values(errors).find((v) => typeof v === 'string')
      throw new ManualOrderError(`The order could not be created: ${first}`)
    }
    let saved: ApiCustomerOrder
    try {
      const res = await apiRequest<{ data: ApiCustomerOrder }>('/api/admin/orders', { method: 'POST', scope: 'admin', body: manualOrderRequest(input) })
      saved = res.data
    } catch (err) {
      if (err instanceof ApiError) {
        const details = (err.details ?? {}) as { index?: number; field?: string }
        const lineKey = typeof details.index === 'number' ? input.lines[details.index]?.key : undefined
        throw new ManualOrderError(err.message, { lineKey, field: details.field === 'couponCode' ? 'couponCode' : undefined })
      }
      throw new ManualOrderError(`The order could not be saved: ${err instanceof Error ? err.message : 'unknown error'}`)
    }
    const order = fromApiOrder(saved)
    if (!order) throw new ManualOrderError('The order was saved but could not be displayed. Reload the Orders page.')
    addSavedOrder(order)
    return order
  } finally {
    saving = false
  }
}
