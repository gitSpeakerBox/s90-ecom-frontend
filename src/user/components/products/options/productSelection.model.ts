import type { ClothesProduct, JerseyProduct, Product, ProductType, ShoeProduct } from '../../../../shared/types/product'
import type { JerseyAddOn, JerseyVersion } from '../../../../shared/constants/jerseyOptions'
import type { SelectableBadge } from '../../../../shared/services/badgeService'
import type { AddToCartPayload } from '../../../context/CartContext'

/**
 * Options a customer chooses for one item (version, badges, name & number,
 * Shorts / Track): the displayed price and the cart line. Shared by the product
 * page and the Quick Add modal. Which options exist, and their prices, come
 * from the product's stored settings (shared/services/productOptions); the
 * server re-prices every cart line and never accepts a price from the browser.
 */

export interface ProductKind {
  /** The product's type; null while no product is loaded. */
  type: ProductType | null
  isJersey: boolean
  isClothes: boolean
  jerseyProduct: JerseyProduct | null
  shoeProduct: ShoeProduct | null
  clothesProduct: ClothesProduct | null
}

/** Each type is checked explicitly: Clothes are never treated as Jerseys or Shoes. */
export function productKindOf(product: Product | null | undefined): ProductKind {
  return {
    type: product?.productType ?? null,
    isJersey: product?.productType === 'jersey',
    isClothes: product?.productType === 'clothes',
    jerseyProduct: product?.productType === 'jersey' ? product : null,
    shoeProduct: product?.productType === 'shoe' ? product : null,
    clothesProduct: product?.productType === 'clothes' ? product : null,
  }
}

/**
 * Stadium is the default; Authentic only when offered (or when it is the only version).
 * No version (null) when neither Stadium nor Authentic is enabled.
 */
export function effectiveStyleFor(
  selected: JerseyVersion,
  stadiumAvailable: boolean,
  authenticOffered: boolean
): JerseyVersion | null {
  if (authenticOffered && (selected === 'authentic' || !stadiumAvailable)) return 'authentic'
  return stadiumAvailable ? 'stadium' : null
}

export interface PriceParts {
  basePrice: number
  isJersey: boolean
  style: JerseyVersion | null
  authenticExtra: number
  badgesTotal: number
  personalised: boolean
  personalisationExtra: number
  addOn: { id: JerseyAddOn; price: number } | null
}

/** Displayed item price with the chosen options (rounded to 2 decimals). */
export function productTotalPrice(p: PriceParts): number {
  let sum = p.basePrice
  if (p.isJersey && p.style === 'authentic') {
    sum += p.authenticExtra
  }
  if (p.isJersey) {
    sum += p.badgesTotal
    if (p.personalised) {
      sum += p.personalisationExtra
    }
    if (p.addOn) {
      sum += p.addOn.price
    }
  }
  return Math.round(sum * 100) / 100
}

/** What the customer chose. `size` is null for a product sold without sizes. */
export interface BagSelection {
  size: string | number | null
  style: JerseyVersion | null
  badges: SelectableBadge[]
  personalised: boolean
  name: string
  number: string
  addOn: { id: JerseyAddOn; price: number } | null
}

/** Name & number printing was chosen but neither a name nor a number was entered. */
export function personalisationMissing(s: Pick<BagSelection, 'personalised' | 'name' | 'number'>): boolean {
  return s.personalised && !s.name.trim() && !s.number.trim()
}

/** The option notes shown on the cart line (part of the line's identity). */
export function cartNotesFor(isJersey: boolean, s: BagSelection): string[] {
  const notes: string[] = []
  if (isJersey) {
    if (s.style === 'authentic') notes.push('Authentic Player Fit')
    if (s.badges.length > 0) notes.push(`Badges: ${s.badges.map((b) => b.name.en).join(', ')}`)
    if (s.personalised) {
      notes.push(`Name: ${s.name.toUpperCase().trim() || '—'}, #${s.number.trim() || '—'}`)
    }
    if (s.addOn) notes.push(s.addOn.id === 'shorts' ? 'Includes Matching Shorts' : 'Includes Matching Track')
  }
  return notes
}

/**
 * The cart line for the chosen options. What was chosen is sent without prices:
 * the server re-prices the line from MongoDB. `price` is the displayed price.
 */
export function buildCartPayload(args: {
  /** The product as loaded (its id). */
  rawProduct: Product
  /** The product in the page language (slug and name). */
  product: Product
  kind: ProductKind
  selection: BagSelection
  price: number
  image: string | undefined
}): AddToCartPayload {
  const { rawProduct, product, kind, selection: s, price, image } = args
  const isJersey = kind.isJersey
  const customNotes = cartNotesFor(isJersey, s)
  const itemTitle = customNotes.length > 0 ? `${product.name} (${customNotes.join(' | ')})` : product.name

  return {
    productSlug: product.slug,
    ...(rawProduct.id ? { productId: rawProduct.id } : {}),
    ...(isJersey
      ? {
          selection: {
            ...(s.style ? { version: s.style } : {}),
            ...(s.addOn ? { addOn: s.addOn.id } : {}),
            ...(s.badges.length > 0 ? { badgeIds: s.badges.map((b) => b.id) } : {}),
            ...(s.personalised
              ? {
                  nameNumber: {
                    ...(s.name.trim() ? { name: s.name.toUpperCase().trim() } : {}),
                    ...(s.number.trim() ? { number: s.number.trim() } : {}),
                  },
                }
              : {}),
          },
        }
      : {}),
    size: s.size ?? undefined,
    quantity: 1,
    price,
    name: itemTitle,
    image,
    brandOrTeam: kind.jerseyProduct?.team ?? kind.shoeProduct?.brand ?? kind.clothesProduct?.brand,
    options: customNotes,
  }
}
