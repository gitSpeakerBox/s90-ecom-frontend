import { isCollectionActive } from '../services/collectionAvailability'
import type { ProductType } from '../types/product'
import { PRODUCT_TYPE_META, type ProductTypeMeta } from './productTypes'

export interface CollectionItem {
  id: string
  labelKey: string
  link: string
  category: string
}

export interface CollectionGroup {
  id: 'jerseys' | 'shoes' | 'clothes'
  titleKey: string
  viewAllLink: string
  viewAllKey: string
  items: CollectionItem[]
}

export interface CollectionConfig {
  slug: string
  category: string
  type: ProductType
  parentPath: ProductTypeMeta['path']
  parentLabelKey: string
  titleKey: string
  aliases?: string[]
  /** Category image set in Admin › Categories (Cloudinary URL). Optional. */
  image?: string
  /** MongoDB ID of the category (categories loaded from the backend). */
  id?: string
  /** Parent category ID (backend `parentId`), for a sub-category. */
  parentId?: string | null
  /** Listed in the header menu (backend `showInMenu`). */
  showInMenu?: boolean
  menuOrder?: number
  /** Products assigned to the category (Admin listing). */
  productCount?: number
  /** When the record was created in the Admin (ISO 8601). Unset for catalog / demo records. */
  createdAt?: string
}

// Sample menu entries removed: categories come from the backend / Admin › Categories.
export const JERSEY_COLLECTIONS: CollectionItem[] = []

// Sample menu entries removed: categories come from the backend / Admin › Categories.
export const SHOE_COLLECTIONS: CollectionItem[] = []

// Filled from the backend categories of type `clothes`.
export const CLOTHES_COLLECTIONS: CollectionItem[] = []

export const COLLECTIONS_DATA: {
  jerseys: CollectionGroup
  shoes: CollectionGroup
  clothes: CollectionGroup
} = {
  jerseys: {
    id: 'jerseys',
    titleKey: 'collections.headings.jerseys',
    viewAllLink: '/jerseys',
    viewAllKey: 'collections.viewAllJerseys',
    items: JERSEY_COLLECTIONS,
  },
  shoes: {
    id: 'shoes',
    titleKey: 'collections.headings.shoes',
    viewAllLink: '/shoes',
    viewAllKey: 'collections.viewAllShoes',
    items: SHOE_COLLECTIONS,
  },
  clothes: {
    id: 'clothes',
    titleKey: 'collections.headings.clothes',
    viewAllLink: '/clothes',
    viewAllKey: 'collections.viewAllClothes',
    items: CLOTHES_COLLECTIONS,
  },
}

// Sample categories removed: categories come from the backend / Admin › Categories.
export const ALL_COLLECTION_CONFIGS: CollectionConfig[] = []

export function getCollectionBySlug(slug: string): CollectionConfig {
  const normalized = (slug || '').toLowerCase().trim()
  const found = ALL_COLLECTION_CONFIGS.find(
    (c) => c.slug === normalized || (c.aliases && c.aliases.includes(normalized))
  )
  if (found) return found

  // Fallback for slugs not (yet) known from the backend: an explicit
  // "-clothes" slug is Clothes; otherwise the previous jersey / shoe guess.
  const isClothes = normalized.endsWith('-clothes') || normalized === 'clothes'
  const isJersey =
    !isClothes &&
    (normalized.includes('jersey') ||
      normalized.includes('kit') ||
      normalized.includes('shirt') ||
      normalized.includes('club') ||
      normalized.includes('national'))
  const type: ProductType = isClothes ? 'clothes' : isJersey ? 'jersey' : 'shoe'
  const meta = PRODUCT_TYPE_META[type]

  const baseCategory = normalized
    .replace(/-shoes$/, '')
    .replace(/-jerseys$/, '')
    .replace(/-kits$/, '')
    .replace(/-clothes$/, '')

  return {
    slug: normalized,
    category: baseCategory,
    type,
    parentPath: meta.path,
    parentLabelKey: meta.navKey,
    titleKey: meta.headingKey,
  }
}

export function getCollectionSlugForCategory(type: ProductType, category: string): string {
  const normalized = (category || '').toLowerCase().trim()
  const found = ALL_COLLECTION_CONFIGS.find(
    (c) =>
      c.type === type &&
      (c.category === normalized ||
        c.slug === normalized ||
        (c.aliases && c.aliases.includes(normalized)))
  )
  if (found) return found.slug

  const suffix = PRODUCT_TYPE_META[type].slugSuffix
  return normalized.endsWith(suffix) ? normalized : `${normalized}${suffix}`
}

/**
 * Whether a collection (by slug or alias) is active, i.e. visible to
 * customers. Admin › Collections can deactivate a collection; see
 * shared/services/collectionAvailability.
 */
export function isCollectionSlugActive(slug: string): boolean {
  const normalized = (slug || '').toLowerCase().trim()
  const known = ALL_COLLECTION_CONFIGS.some((c) => c.slug === normalized || c.aliases?.includes(normalized))
  // Once the backend's categories are loaded, a slug that is not one of them is not a category.
  if (!known && COLLECTIONS_STATE.loaded) return false
  return isCollectionActive(getCollectionBySlug(slug).slug)
}

/** Set by shared/services/categoryService when categories arrive from the backend. */
export const COLLECTIONS_STATE = { loaded: false }

/**
 * Same check for a storefront link. Links that are not collection pages
 * (e.g. "/jerseys") are always treated as active.
 */
/** The category a "/collection/<slug>" link points to (slug or alias), if it is a known category. */
export function collectionForPath(path: string | undefined): CollectionConfig | undefined {
  const match = /^\/collections?\/([^/?#]+)/.exec(path ?? '')
  if (!match) return undefined
  const slug = decodeURIComponent(match[1]).toLowerCase()
  return ALL_COLLECTION_CONFIGS.find((c) => c.slug === slug || c.aliases?.includes(slug))
}

export function isCollectionPathActive(path: string | undefined): boolean {
  const match = /^\/collections?\/([^/?#]+)/.exec(path ?? '')
  return match ? isCollectionSlugActive(decodeURIComponent(match[1])) : true
}
