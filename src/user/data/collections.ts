import { isCollectionActive } from '../../shared/services/collectionAvailability'

export interface CollectionItem {
  id: string
  labelKey: string
  link: string
  category: string
}

export interface CollectionGroup {
  id: 'jerseys' | 'shoes'
  titleKey: string
  viewAllLink: string
  viewAllKey: string
  items: CollectionItem[]
}

export interface CollectionConfig {
  slug: string
  category: string
  type: 'jersey' | 'shoe'
  parentPath: '/jerseys' | '/shoes'
  parentLabelKey: string
  titleKey: string
  aliases?: string[]
  /** Category image set in Admin › Categories (Cloudinary URL). Optional. */
  image?: string
  /** MongoDB ID of the category (categories loaded from the backend). */
  id?: string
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

export const COLLECTIONS_DATA: {
  jerseys: CollectionGroup
  shoes: CollectionGroup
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
}

// Sample categories removed: categories come from the backend / Admin › Categories.
export const ALL_COLLECTION_CONFIGS: CollectionConfig[] = []

export function getCollectionBySlug(slug: string): CollectionConfig {
  const normalized = (slug || '').toLowerCase().trim()
  const found = ALL_COLLECTION_CONFIGS.find(
    (c) => c.slug === normalized || (c.aliases && c.aliases.includes(normalized))
  )
  if (found) return found

  // Intelligent fallback for unrecognized slugs
  const isJersey =
    normalized.includes('jersey') ||
    normalized.includes('kit') ||
    normalized.includes('shirt') ||
    normalized.includes('club') ||
    normalized.includes('national')

  const baseCategory = normalized
    .replace(/-shoes$/, '')
    .replace(/-jerseys$/, '')
    .replace(/-kits$/, '')

  return {
    slug: normalized,
    category: baseCategory,
    type: isJersey ? 'jersey' : 'shoe',
    parentPath: isJersey ? '/jerseys' : '/shoes',
    parentLabelKey: isJersey ? 'nav.jerseys' : 'nav.shoes',
    titleKey: isJersey ? 'collections.headings.jerseys' : 'collections.headings.shoes',
  }
}

export function getCollectionSlugForCategory(type: 'jersey' | 'shoe', category: string): string {
  const normalized = (category || '').toLowerCase().trim()
  const found = ALL_COLLECTION_CONFIGS.find(
    (c) =>
      c.type === type &&
      (c.category === normalized ||
        c.slug === normalized ||
        (c.aliases && c.aliases.includes(normalized)))
  )
  if (found) return found.slug

  if (type === 'jersey') {
    return normalized.endsWith('-jerseys') ? normalized : `${normalized}-jerseys`
  }
  return normalized.endsWith('-shoes') ? normalized : `${normalized}-shoes`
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
