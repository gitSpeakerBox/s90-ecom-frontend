import { apiRequest } from '../api/client'
import type { ProductType } from '../types/product'
import i18n from '../i18n'
import {
  ALL_COLLECTION_CONFIGS,
  COLLECTIONS_STATE,
  CLOTHES_COLLECTIONS,
  JERSEY_COLLECTIONS,
  SHOE_COLLECTIONS,
  type CollectionConfig,
  type CollectionItem,
} from '../data/collections'
import { replaceCollectionStatuses } from './collectionAvailability'
import { PRODUCT_TYPE_META } from '../data/productTypes'

/**
 * Categories from MongoDB (`GET /api/categories`, Admin: `GET /api/admin/categories`).
 *
 * They fill the existing collection list (`ALL_COLLECTION_CONFIGS`) and the
 * header menus in place, so every page that already reads them (header,
 * collection pages, banners, Admin) shows the real categories. Names are
 * registered as translations (`collections.custom.<slug>`) for both languages.
 */

export interface ApiCategory {
  id: string
  slug: string
  name: { en: string; ar: string }
  type: ProductType
  image?: { url: string; publicId?: string }
  isActive: boolean
  showInMenu: boolean
  menuOrder: number
  parentId?: string | null
  createdAt?: string
  /** Admin listing only. */
  productCount?: number
}

export const categoryTitleKey = (slug: string) => `collections.custom.${slug}`

function toConfig(c: ApiCategory): CollectionConfig {
  return {
    id: c.id,
    slug: c.slug,
    category: c.slug,
    type: c.type,
    parentPath: PRODUCT_TYPE_META[c.type].path,
    parentLabelKey: PRODUCT_TYPE_META[c.type].navKey,
    titleKey: categoryTitleKey(c.slug),
    aliases: [],
    ...(c.image?.url ? { image: c.image.url } : {}),
    ...(c.parentId ? { parentId: c.parentId } : {}),
    ...(c.createdAt ? { createdAt: c.createdAt } : {}),
    showInMenu: c.showInMenu,
    menuOrder: c.menuOrder,
    ...(c.productCount !== undefined ? { productCount: c.productCount } : {}),
  }
}

/** Replaces the category list (in place) with the given backend categories. */
export function applyCategories(list: ApiCategory[]): void {
  for (const c of list) {
    i18n.addResource('en', 'translation', categoryTitleKey(c.slug), c.name.en)
    i18n.addResource('ar', 'translation', categoryTitleKey(c.slug), c.name.ar)
  }
  const configs = list.map(toConfig)
  ALL_COLLECTION_CONFIGS.splice(0, ALL_COLLECTION_CONFIGS.length, ...configs)

  const menuItems = (type: ProductType): CollectionItem[] =>
    configs
      .filter((c) => c.type === type && c.showInMenu !== false)
      .sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0))
      .map((c) => ({ id: c.slug, labelKey: c.titleKey, link: `/collection/${c.slug}`, category: c.category }))
  JERSEY_COLLECTIONS.splice(0, JERSEY_COLLECTIONS.length, ...menuItems('jersey'))
  SHOE_COLLECTIONS.splice(0, SHOE_COLLECTIONS.length, ...menuItems('shoe'))
  CLOTHES_COLLECTIONS.splice(0, CLOTHES_COLLECTIONS.length, ...menuItems('clothes'))

  COLLECTIONS_STATE.loaded = true
  // Active / inactive comes from MongoDB; this also re-renders subscribed views.
  replaceCollectionStatuses(list.filter((c) => !c.isActive).map((c) => c.slug))
}

/** Storefront: active categories. */
export async function loadStorefrontCategories(): Promise<void> {
  const res = await apiRequest<{ data: ApiCategory[] }>('/api/categories')
  applyCategories(res.data)
}

/** Admin: every category, with product counts. */
export async function loadAdminCategories(): Promise<ApiCategory[]> {
  const res = await apiRequest<{ data: ApiCategory[] }>('/api/admin/categories', { scope: 'admin' })
  applyCategories(res.data)
  return res.data
}

/** Category options of a product type for forms (Admin › Products). */
export function categoryConfigsOfType(type: ProductType): CollectionConfig[] {
  return ALL_COLLECTION_CONFIGS.filter((c) => c.type === type && Boolean(c.id))
}
