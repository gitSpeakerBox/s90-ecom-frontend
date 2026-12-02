import { ALL_COLLECTION_CONFIGS } from '../../user/data/collections'
import type { CollectionConfig } from '../../user/data/collections'
import { jerseyCollectionCards, shoesCollectionCards } from '../../user/data/collectionBanners'
import { landingData } from '../../user/data/landing'
import { allProducts } from '../../shared/data/products'
import { apiRequest } from '../../shared/api/client'
import { isCollectionActive } from '../../shared/services/collectionAvailability'
import { loadAdminCategories, type ApiCategory } from '../../shared/services/categoryService'
import type { Product } from '../../shared/types/product'
import { getText } from './localeTextService'

/**
 * Admin › Categories, backed by the Category API (`/api/admin/categories`).
 *
 * Categories are stored in MongoDB and loaded into the existing collection
 * list (src/user/data/collections.ts → ALL_COLLECTION_CONFIGS), which the
 * storefront and the other Admin pages already read. Every change is saved
 * through the API first; the list is then reloaded from the backend, so
 * nothing is kept only in the browser. Category images are uploaded to
 * Cloudinary by the backend.
 */

export type CollectionTypeLabel = 'Jerseys' | 'Shoes'

export function typeLabel(type: CollectionConfig['type']): CollectionTypeLabel {
  return type === 'jersey' ? 'Jerseys' : 'Shoes'
}

export interface CollectionView {
  config: CollectionConfig
  name: string
  nameAr: string
  type: CollectionTypeLabel
  productCount: number
  active: boolean
}

/** Products assigned to the category (Admin view: includes blocked and draft products). */
export function collectionProducts(config: CollectionConfig): Product[] {
  if (!config.id) return []
  return allProducts.filter((p) => p.productType === config.type && (p.categoryIds ?? []).includes(config.id as string))
}

export function collectionName(config: CollectionConfig, lang: 'en' | 'ar' = 'en'): string {
  return getText(config.titleKey, lang) || (lang === 'en' ? config.slug : '')
}

export function listCollections(): CollectionView[] {
  return ALL_COLLECTION_CONFIGS.map((config) => ({
    config,
    name: collectionName(config, 'en'),
    nameAr: collectionName(config, 'ar'),
    type: typeLabel(config.type),
    productCount: config.productCount ?? collectionProducts(config).length,
    active: isCollectionActive(config.slug),
  }))
}

export function getCollection(slug: string): CollectionConfig | undefined {
  return ALL_COLLECTION_CONFIGS.find((c) => c.slug === slug)
}

/** Reloads every category from the backend into the shared list. */
export async function refreshCategories(): Promise<void> {
  await loadAdminCategories()
}

/** Activates / deactivates a category in MongoDB, then reloads the list. */
export async function setActive(config: CollectionConfig, active: boolean): Promise<void> {
  if (!config.id) throw new Error('This category is not saved in the database.')
  await apiRequest<{ data: ApiCategory }>(`/api/admin/categories/${encodeURIComponent(config.id)}`, {
    method: 'PATCH',
    body: { isActive: active },
    scope: 'admin',
  })
  await refreshCategories()
}

/* ───────────────────────────── Add / Edit ───────────────────────────── */

/** Fields of the Add / Edit Category form. */
export interface CategoryInput {
  name: string
  nameAr: string
  /** Section: 'shoe' (Shoes) or 'jersey' (Jerseys); '' until chosen. */
  type: CollectionConfig['type'] | ''
  /** Preview URL: the saved Cloudinary image, a local preview of `imageFile`, or '' for none. */
  image: string
  /** New image chosen in the form, uploaded on save. */
  imageFile?: File
}

export const CATEGORY_NAME_MAX = 48
const ARABIC_LETTERS = /\p{Script=Arabic}/u

/**
 * The category's current image: the one stored for it, otherwise the image
 * its existing collection card / home-page category strip already uses.
 */
export function categoryImage(config: CollectionConfig): string {
  if (config.image) return config.image
  const path = `/collection/${config.slug}`
  const cards = config.type === 'jersey' ? jerseyCollectionCards : shoesCollectionCards
  const card = cards.find((c) => c.to === path)
  if (card?.image) return card.image
  const tiles = config.type === 'jersey' ? landingData.jerseysBanners.tiles : landingData.shoesBanners.tiles
  return tiles.find((t) => t.link === path && t.image)?.image ?? ''
}

export function validateCategory(
  input: CategoryInput,
  editing?: CollectionConfig
): Partial<Record<keyof CategoryInput, string>> {
  const errors: Partial<Record<keyof CategoryInput, string>> = {}
  const name = input.name.trim()
  const nameAr = input.nameAr.trim()
  const nameChanged = !editing || name.toLowerCase() !== collectionName(editing, 'en').toLowerCase()

  if (!name) errors.name = 'Enter the category name in English.'
  else if (name.length > CATEGORY_NAME_MAX) errors.name = `Use ${CATEGORY_NAME_MAX} characters or fewer.`
  else if (
    nameChanged &&
    ALL_COLLECTION_CONFIGS.some(
      (c) => c !== editing && c.type === input.type && collectionName(c, 'en').toLowerCase() === name.toLowerCase()
    )
  ) {
    errors.name = `A category named “${name}” already exists.`
  }

  if (!nameAr) errors.nameAr = 'Enter the category name in Arabic.'
  else if (nameAr.length > CATEGORY_NAME_MAX) errors.nameAr = `Use ${CATEGORY_NAME_MAX} characters or fewer.`
  else if (!ARABIC_LETTERS.test(nameAr)) errors.nameAr = 'Use Arabic characters for the Arabic name.'

  if (input.type !== 'shoe' && input.type !== 'jersey') errors.type = 'Choose Shoes or Jerseys.'

  return errors
}

/** JSON, or multipart (fields in `data` + the `image` file) when a new image is uploaded. */
function categoryBody(fields: Record<string, unknown>, file?: File): FormData | Record<string, unknown> {
  if (!file) return fields
  const form = new FormData()
  form.append('data', JSON.stringify(fields))
  form.append('image', file)
  return form
}

/** Creates a category in MongoDB (active, listed in its section's menu), then reloads the list. */
export async function createCategory(input: CategoryInput): Promise<void> {
  const fields = { name: { en: input.name.trim(), ar: input.nameAr.trim() }, type: input.type }
  await apiRequest<{ data: ApiCategory }>('/api/admin/categories', {
    method: 'POST',
    body: categoryBody(fields, input.imageFile),
    scope: 'admin',
  })
  await refreshCategories()
}

/**
 * Updates a category's names, type and image in MongoDB. The slug (its URL)
 * and Active status are unchanged. The backend refuses a type change while
 * products are assigned to the category.
 */
export async function updateCategory(config: CollectionConfig, input: CategoryInput): Promise<void> {
  if (!config.id) throw new Error('This category is not saved in the database.')
  const fields: Record<string, unknown> = {
    name: { en: input.name.trim(), ar: input.nameAr.trim() },
    ...(input.type && input.type !== config.type ? { type: input.type } : {}),
    // The image was removed in the form (and no new one chosen).
    ...(!input.imageFile && !input.image && config.image ? { removeImage: true } : {}),
  }
  await apiRequest<{ data: ApiCategory }>(`/api/admin/categories/${encodeURIComponent(config.id)}`, {
    method: 'PATCH',
    body: categoryBody(fields, input.imageFile),
    scope: 'admin',
  })
  await refreshCategories()
}
