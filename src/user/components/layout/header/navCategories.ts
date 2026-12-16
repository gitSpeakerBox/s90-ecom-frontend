import { COLLECTIONS_DATA, ALL_COLLECTION_CONFIGS, isCollectionPathActive } from '../../../../shared/data/collections'
import type { CollectionItem } from '../../../../shared/data/collections'
import { clothesCollectionCards, jerseyCollectionCards, shoesCollectionCards } from '../../../../shared/data/collectionBanners'
import {
  landingClothesHeroSlides,
  landingHeroSlides,
  landingShoesHeroSlides,
  landingData,
  type LandingHeroSlideItem,
} from '../../../../shared/data/landing'
import { PRODUCT_TYPE_META } from '../../../../shared/data/productTypes'
import { createdTime } from '../../../../shared/utils/createdAt'
import type { ProductType } from '../../../../shared/types/product'

/**
 * Data for the header's product-type navigation (desktop mega menu and mobile
 * drawer rows). Everything is read from what the storefront already loaded
 * once at start-up (UserApp: `GET /api/categories`, `GET /api/banners`), so
 * hovering or expanding never sends a request. Components re-render through
 * `useCollectionsVersion()` / `useBannersVersion()` when that data is refreshed.
 *
 * Explicit mapping per product type, no fallthrough between types:
 *
 *   jerseys → jersey categories, hero placement home-jerseys, /jerseys
 *   shoes   → shoe categories,   hero placement home-shoes,   /shoes
 *   clothes → clothes categories, hero placement home-clothes, /clothes
 */

export type NavSectionId = 'jerseys' | 'shoes' | 'clothes'

export interface NavSection {
  id: NavSectionId
  type: ProductType
  /** Main collection page. */
  path: '/jerseys' | '/shoes' | '/clothes'
  /** Header label key (`nav.*`). */
  labelKey: string
  /** "All Jerseys" style link key. */
  allKey: string
  /** CTA label key ("SHOP JERSEYS"). */
  shopKey: string
  /** Hero slides of the Home placement for this type (filled from the banners API). */
  heroSlides: LandingHeroSlideItem[]
}

export const NAV_SECTIONS: Record<NavSectionId, NavSection> = {
  jerseys: {
    id: 'jerseys',
    type: 'jersey',
    path: PRODUCT_TYPE_META.jersey.path,
    labelKey: PRODUCT_TYPE_META.jersey.navKey,
    allKey: 'megaMenu.allJerseys',
    shopKey: 'megaMenu.shopJerseys',
    heroSlides: landingHeroSlides,
  },
  shoes: {
    id: 'shoes',
    type: 'shoe',
    path: PRODUCT_TYPE_META.shoe.path,
    labelKey: PRODUCT_TYPE_META.shoe.navKey,
    allKey: 'megaMenu.allShoes',
    shopKey: 'megaMenu.shopShoes',
    heroSlides: landingShoesHeroSlides,
  },
  clothes: {
    id: 'clothes',
    type: 'clothes',
    path: PRODUCT_TYPE_META.clothes.path,
    labelKey: PRODUCT_TYPE_META.clothes.navKey,
    allKey: 'megaMenu.allClothes',
    shopKey: 'megaMenu.shopClothes',
    heroSlides: landingClothesHeroSlides,
  },
}

export const NAV_SECTION_ORDER: NavSectionId[] = ['jerseys', 'shoes', 'clothes']

export const isNavSectionId = (id: string): id is NavSectionId =>
  Object.prototype.hasOwnProperty.call(NAV_SECTIONS, id)

/**
 * Active menu categories of a section: the backend's categories of that type
 * that are listed in the menu (`showInMenu`), in their Admin menu order, with
 * inactive ones left out. Each slug appears once.
 */
export function navCategories(id: NavSectionId): CollectionItem[] {
  const seen = new Set<string>()
  return COLLECTIONS_DATA[id].items.filter((c) => {
    if (seen.has(c.link) || !isCollectionPathActive(c.link)) return false
    seen.add(c.link)
    return true
  })
}

/**
 * The featured hero banner of a section: its active Home hero slides (the API
 * returns only active ones) ordered as the Admin set them — lowest display
 * order first — and, between equal display orders, the most recently created.
 */
export function featuredHero(id: NavSectionId): LandingHeroSlideItem | undefined {
  const slides = NAV_SECTIONS[id].heroSlides.filter((s) => Boolean(s.image?.trim()))
  if (slides.length === 0) return undefined
  return slides
    .map((slide, index) => ({ slide, index }))
    .sort(
      (a, b) =>
        (a.slide.displayOrder ?? 0) - (b.slide.displayOrder ?? 0) ||
        (createdTime(b.slide.createdAt) ?? 0) - (createdTime(a.slide.createdAt) ?? 0) ||
        a.index - b.index
    )[0].slide
}

export interface NavCategoryNode {
  item: CollectionItem
  /** Sub-categories (backend `parentId`), in menu order. */
  children: CollectionItem[]
}

const configOf = (item: CollectionItem) => ALL_COLLECTION_CONFIGS.find((c) => c.slug === item.id)

/**
 * The section's menu categories as a one-level tree: a category whose parent
 * is also listed becomes that parent's sub-category; every other category is a
 * top-level row. Each category appears once.
 */
export function navCategoryTree(id: NavSectionId): NavCategoryNode[] {
  const items = navCategories(id)
  const idOf = new Map(items.map((item) => [item, configOf(item)?.id]))
  const listedIds = new Set([...idOf.values()].filter(Boolean))
  const parentOf = (item: CollectionItem) => {
    const parentId = configOf(item)?.parentId
    return parentId && parentId !== idOf.get(item) && listedIds.has(parentId) ? parentId : undefined
  }
  return items
    .filter((item) => !parentOf(item))
    .map((item) => ({
      item,
      children: items.filter((child) => child !== item && parentOf(child) === idOf.get(item)),
    }))
}

/**
 * Thumbnail of a category row: the image set in Admin › Categories, else an
 * Admin sub banner already linked to that category, else none (placeholder).
 */
export function categoryThumbnail(item: CollectionItem): string | undefined {
  const own = configOf(item)?.image?.trim()
  if (own) return own
  const slug = item.id
  const banner =
    [...jerseyCollectionCards, ...shoesCollectionCards, ...clothesCollectionCards].find(
      (card) => card.categorySlug === slug && card.image?.trim()
    )?.image ??
    [...landingData.jerseysBanners.tiles, ...landingData.shoesBanners.tiles, ...landingData.clothesBanners.tiles].find(
      (tile) => tile.categorySlug === slug && tile.image?.trim()
    )?.image
  return banner || undefined
}

/** Splits a list into two columns (left gets the extra item); no item is repeated. */
export function splitColumns<T>(items: T[]): [T[], T[]] {
  const half = Math.ceil(items.length / 2)
  return [items.slice(0, half), items.slice(half)]
}
