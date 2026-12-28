import type { JerseyProduct, Product, ProductType } from '../../../../shared/types/product'
import { PRODUCT_TYPE_META, type ProductTypeMeta } from '../../../../shared/data/productTypes'
import { visibleBadgesFor } from '../../../../shared/services/badgeService'
import type { ProductKind } from '../../../components/products/options/productSelection.model'

/**
 * Product page model: types and pure functions (no React, no requests).
 * Product data comes from the storefront API (productService); the rules here
 * only derive what the page shows. The option choices, their price and the
 * cart line are shared with Quick Add (components/products/options).
 */

/** Result of loading one product by slug. */
export interface ProductFetchResult {
  slug: string
  nonce: number
  status: 'loaded' | 'not-found' | 'error'
  product: Product | null
  errorText: string | null
}

/** Related products, tied to the product they were loaded for. */
export interface RelatedProductsState {
  productKey: string
  items: Product[]
}

/** Collapsible information rows (shared by the desktop and mobile layouts). */
export type ProductSectionKey = 'description' | 'sizing' | 'care' | 'shipping' | 'reviews' | 'returns'

export const COLLAPSED_SECTIONS: Record<ProductSectionKey, boolean> = {
  description: false,
  sizing: false,
  care: false,
  shipping: false,
  reviews: false,
  returns: false,
}

/** Listing page for the breadcrumb and "View all" (explicit per product type). */
export function catalogPathFor(type: ProductType | null): ProductTypeMeta['path'] {
  return PRODUCT_TYPE_META[type ?? 'jersey'].path
}

/** Key identifying a product for its related-products request. */
export function relatedKeyFor(product: Product | undefined): string {
  return product ? `${product.productType}:${product.slug}` : ''
}

/**
 * Gallery: the product's own images only. Without any, the main image shows
 * the neutral placeholder (ProductImage); other products' photos are never borrowed.
 */
export function galleryImagesOf(product: Product | null): string[] {
  return (product?.images ?? []).filter(Boolean)
}

/**
 * schema.org Product data of a product page, from the stored product only:
 * name / description as shown (EN or AR), its https images, SKU, brand (when
 * one is saved — a jersey's team is not a brand), the catalog price in its own
 * currency (QAR) and availability from its sizes. Deliberately left out: rating
 * and reviews (the store has none: `rating` / `reviewCount` are placeholders),
 * stock counts (placeholders), discounts / sale prices, and option prices.
 * Returns null when the price is not a real positive amount.
 */
export function productStructuredData(
  raw: Product,
  shown: { name: string; description: string },
  url: string
): Record<string, unknown> | null {
  if (!Number.isFinite(raw.price) || raw.price <= 0 || !/^[A-Z]{3}$/.test(raw.currency ?? '')) return null
  const images = galleryImagesOf(raw).filter((src) => /^https:\/\//i.test(src))
  const description = shown.description.replace(/\s+/g, ' ').trim()
  const brand = raw.brand?.trim()
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: shown.name,
    ...(description ? { description } : {}),
    ...(images.length ? { image: images } : {}),
    ...(raw.sku ? { sku: raw.sku } : {}),
    ...(brand ? { brand: { '@type': 'Brand', name: brand } } : {}),
    url,
    offers: {
      '@type': 'Offer',
      url,
      price: raw.price.toFixed(2),
      priceCurrency: raw.currency,
      availability: raw.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  }
}

/** Index after moving `step` images, wrapping around (unchanged when 0 or 1 image). */
export function wrapImageIndex(index: number, step: 1 | -1, count: number): number {
  if (count <= 1) return index
  return (index + step + count) % count
}

/**
 * This jersey's own comparison photos only. Without one, the neutral
 * placeholder is shown: another club's photo is never used in its place.
 */
export function comparisonImagesOf(jersey: JerseyProduct | null): { stadium: string; authentic: string } {
  return {
    stadium: jersey?.comparisonImages?.stadiumImage || '',
    authentic: jersey?.comparisonImages?.authenticImage || '',
  }
}

/**
 * Label above the title: the first ACTIVE text badge (Admin › Badges), its Admin
 * label first, else the badge name. Image badges are patches the customer can
 * add (Select Badges), not labels.
 */
export function topBadgeLabel(product: Product | undefined, language: string, kind: ProductKind): string {
  const badge = product ? visibleBadgesFor(product).find((b) => !b.image) : undefined
  if (badge) {
    return (badge.label[language === 'ar' ? 'ar' : 'en'] || badge.name).toUpperCase()
  }
  if (kind.isJersey && kind.jerseyProduct?.category) {
    return kind.jerseyProduct.category.toUpperCase()
  }
  return 'SERIES'
}

/** Subtitle under the title: the season (jerseys), the upper material (shoes) or the material / category (clothes). */
export function productSubtitle(product: Product | null, kind: ProductKind): string {
  if (!product) return ''
  if (kind.isJersey) {
    const match = product.name.match(/\d{4}\/\d{2,4}|\d{4}/)
    return match ? `Season ${match[0]}` : (kind.jerseyProduct?.team || 'Official Kit')
  }
  if (kind.isClothes) {
    return kind.clothesProduct?.material || kind.clothesProduct?.category || ''
  }
  return kind.shoeProduct?.construction?.upperMaterial || 'Handcrafted Collection'
}
