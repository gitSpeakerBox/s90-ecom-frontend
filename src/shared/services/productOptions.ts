import type { Product } from '../types/product'
import { JERSEY_OPTION_PRICES, type JerseyAddOn, type JerseyVersion } from '../../user/constants/jerseyOptions'

/**
 * Per-product purchase options set in Admin › Products (stored in MongoDB),
 * read by the product page, the cart flow and Admin › Orders › Manual Order.
 *
 * - Sizes: `availableSizes` lists the sizes offered; a size whose variant has
 *   `inStock: false` is shown but cannot be selected (the same rule the
 *   Quick Add modal and product cards already use). Stock is unlimited.
 * - Version: Stadium (default, product price) and/or Authentic (+ its price).
 * - Add-on: Shorts or Track, each with its own price, offered only when enabled.
 * - Name & number personalisation: the jersey's `customization` flags.
 *
 * Products loaded from the API always carry these settings. Displayed prices
 * come from that stored product data; the server re-prices every cart line
 * (POST /api/checkout/quote) and never accepts a price from the browser.
 */

export function isSizeAvailable(product: Product, size: string | number): boolean {
  return !product.variants.some((v) => String(v.size) === String(size) && v.inStock === false)
}

/** Offered sizes a customer can choose (as strings). */
export function selectableSizes(product: Product): string[] {
  return (product.availableSizes as (string | number)[]).map(String).filter((s) => isSizeAvailable(product, s))
}

export function allowsNameNumber(product: Product): boolean {
  return product.productType === 'jersey' && Boolean(product.customization?.customNameAllowed || product.customization?.customNumberAllowed)
}

/** The shorts add-on for a jersey, or null when it isn't offered. */
export function shortsOptionFor(product: Product): { price: number } | null {
  if (product.productType !== 'jersey') return null
  if (!product.shorts) return { price: JERSEY_OPTION_PRICES.shorts }
  return product.shorts.enabled ? { price: product.shorts.price } : null
}

/** The track add-on for a jersey, or null when it isn't offered. */
export function trackOptionFor(product: Product): { price: number } | null {
  if (product.productType !== 'jersey' || !product.track?.enabled) return null
  return { price: product.track.price }
}

/** Shorts / Track add-ons the customer can choose from (enabled ones only, in display order). */
export function addOnOptionsFor(product: Product): { id: JerseyAddOn; price: number }[] {
  const options: { id: JerseyAddOn; price: number }[] = []
  const shorts = shortsOptionFor(product)
  const track = trackOptionFor(product)
  if (shorts) options.push({ id: 'shorts', price: shorts.price })
  if (track) options.push({ id: 'track', price: track.price })
  return options
}

/** Whether the Stadium version is sold (default: yes). */
export function stadiumOffered(product: Product): boolean {
  return product.productType === 'jersey' && product.stadiumEnabled !== false
}

/** The Authentic version and its surcharge, or null when it isn't offered. */
export function authenticOptionFor(product: Product): { price: number } | null {
  if (product.productType !== 'jersey') return null
  // Products without the setting (not loaded from the API) keep the earlier standard offer.
  if (product.authenticEnabled === undefined) return { price: JERSEY_OPTION_PRICES.authentic }
  return product.authenticEnabled ? { price: product.authenticPrice ?? 0 } : null
}

/**
 * The version selected by default: Stadium when offered, else Authentic when
 * offered, else none (a jersey without version options sells at its price).
 */
export function defaultVersionFor(product: Product): JerseyVersion | null {
  if (product.productType !== 'jersey') return null
  if (stadiumOffered(product)) return 'stadium'
  return authenticOptionFor(product) ? 'authentic' : null
}

/** Name & number price saved for the product (Admin › Products). */
export function nameNumberPriceFor(product: Product): number {
  if (product.productType !== 'jersey') return 0
  // Products loaded from the API always carry their saved price; the standard
  // price only applies to products without the setting (not from the API).
  if (product.nameNumberPrice !== undefined) return product.nameNumberPrice
  return JERSEY_OPTION_PRICES.personalisation
}

/** What the customer chose for one jersey (no prices: they are derived from the product). */
export interface JerseySelection {
  version?: JerseyVersion
  addOn?: JerseyAddOn
  /** True when a name or number is printed. */
  personalised?: boolean
}

/**
 * Price of one item with the chosen options, from the product's stored settings.
 * Returns null when a chosen option is not offered (any more).
 */
export function itemPriceFor(product: Product, selection: JerseySelection, extraBadgesTotal = 0): number | null {
  let price = product.price
  if (product.productType !== 'jersey') return selection.version || selection.addOn || selection.personalised ? null : price
  const version = selection.version ?? defaultVersionFor(product)
  if (version === 'stadium' && !stadiumOffered(product)) return null
  if (version === 'authentic') {
    const authentic = authenticOptionFor(product)
    if (!authentic) return null
    price += authentic.price
  }
  if (selection.addOn) {
    const addOn = addOnOptionsFor(product).find((o) => o.id === selection.addOn)
    if (!addOn) return null
    price += addOn.price
  }
  if (selection.personalised) {
    if (!allowsNameNumber(product)) return null
    price += nameNumberPriceFor(product)
  }
  return Math.round((price + extraBadgesTotal) * 100) / 100
}
