import { useSyncExternalStore } from 'react'
import { apiRequest } from '../api/client'
import i18n from '../i18n'
import {
  jerseysPageHeroSlides,
  landingData,
  landingClothesHeroSlides,
  landingHeroSlides,
  landingShoesHeroSlides,
  shoesPageHeroSlides,
  clothesPageHeroSlides,
  type LandingHeroSlideItem,
} from '../data/landing'
import { NEUTRAL_CARD_BG, clothesCollectionCards, jerseyCollectionCards, shoesCollectionCards, type CollectionBannerCard } from '../data/collectionBanners'
import type { BannerTile } from '../types/landing'
import { categoryTitleKey } from './categoryService'
import type { ProductType } from '../types/product'
import { PRODUCT_TYPE_META } from '../data/productTypes'

/**
 * Hero and sub banners from MongoDB (`GET /api/banners`, Admin: `/api/admin/banners`).
 *
 * The backend's `placement` (saved from the Admin form's Banner Type + Home
 * Placement) decides the storefront section. Active banners fill the existing
 * arrays the storefront already renders, in place and in display order:
 *
 *   hero home-jerseys       → Home page slider (jerseys slides)   landingHeroSlides
 *   hero home-shoes         → Home page slider (shoes slides)     landingShoesHeroSlides
 *   hero home-clothes       → Home page slider (clothes slides)   landingClothesHeroSlides
 *   hero jerseys-page       → /jerseys hero                        jerseysPageHeroSlides
 *   hero shoes-page         → /shoes hero                          shoesPageHeroSlides
 *   hero clothes-page       → /clothes hero                        clothesPageHeroSlides
 *   sub  home-jerseys-strip → Home page jerseys category row       landingData.jerseysBanners.tiles
 *   sub  home-shoes-strip   → Home page shoes category row         landingData.shoesBanners.tiles
 *   sub  home-clothes-strip → Home page clothes category row       landingData.clothesBanners.tiles
 *   sub  jerseys-page-cards → /jerseys collection cards            jerseyCollectionCards
 *   sub  shoes-page-cards   → /shoes collection cards              shoesCollectionCards
 *   sub  clothes-page-cards → /clothes collection cards            clothesCollectionCards
 *
 * The three Home hero placements are shown together in ONE slider (Landing).
 * A Home hero banner represents a product type (its placement), has no
 * category and opens /jerseys, /shoes or /clothes; its headline is the product
 * type's name. A product-page hero banner opens its category's page. The
 * destination is resolved by the backend (`href`).
 */

export type HeroPlacement = 'home-jerseys' | 'home-shoes' | 'home-clothes' | 'jerseys-page' | 'shoes-page' | 'clothes-page'
export type SubPlacement =
  | 'home-jerseys-strip'
  | 'home-shoes-strip'
  | 'home-clothes-strip'
  | 'jerseys-page-cards'
  | 'shoes-page-cards'
  | 'clothes-page-cards'

/** Product type each Home hero placement represents (same mapping as the backend). */
export const HOME_HERO_PRODUCT_TYPE: Record<'home-jerseys' | 'home-shoes' | 'home-clothes', ProductType> = {
  'home-jerseys': 'jersey',
  'home-shoes': 'shoe',
  'home-clothes': 'clothes',
}

/** Product type of each product-page hero placement. */
export const PAGE_HERO_PRODUCT_TYPE: Record<'jerseys-page' | 'shoes-page' | 'clothes-page', ProductType> = {
  'jerseys-page': 'jersey',
  'shoes-page': 'shoe',
  'clothes-page': 'clothes',
}

const isHomeHero = (placement: ApiBanner['placement']): placement is keyof typeof HOME_HERO_PRODUCT_TYPE =>
  Object.prototype.hasOwnProperty.call(HOME_HERO_PRODUCT_TYPE, placement)

type PartialText = { en?: string; ar?: string }

export interface ApiBanner {
  id: string
  kind: 'hero' | 'sub'
  placement: HeroPlacement | SubPlacement
  image: { url: string; publicId?: string }
  content: { text?: PartialText; eyebrow?: PartialText; title?: PartialText; buttonLabel?: PartialText }
  categoryId?: string | null
  category: { id: string; slug: string; name: { en: string; ar: string }; type: ProductType; isActive: boolean } | null
  link?: string
  /** Destination resolved by the backend (Home → /jerseys | /shoes | /clothes; else the category page or link). */
  href?: string | null
  displayOrder: number
  isActive: boolean
  createdAt?: string
}

/** Translation key of a banner's own text (both languages registered from the API). */
export const bannerTextKey = (id: string) => `hero.custom.${id}.text`
const bannerEyebrowKey = (id: string) => `hero.custom.${id}.eyebrow`
const bannerTitleKey = (id: string) => `hero.custom.${id}.title`
const bannerButtonKey = (id: string) => `hero.custom.${id}.buttonLabel`

/** Registers an optional localized banner text (Arabic falls back to English when only English was entered). */
function registerText(key: string, value: PartialText | undefined): boolean {
  const en = value?.en?.trim() ?? ''
  const ar = value?.ar?.trim() || en
  i18n.addResource('en', 'translation', key, en)
  i18n.addResource('ar', 'translation', key, ar)
  return Boolean(en || ar)
}

/* ───────────── Change notifications (re-render storefront pages) ───────────── */

type Listener = () => void
const listeners = new Set<Listener>()
let version = 0
const subscribe = (l: Listener) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const getVersion = () => version

/** Re-renders the calling component when banners are (re)loaded. */
export function useBannersVersion(): number {
  return useSyncExternalStore(subscribe, getVersion)
}

/* ───────────── Mapping to the storefront records ───────────── */

/** Registers a banner's text and its category's name, so the storefront's `t()` resolves them in both languages. */
export function registerBannerTexts(b: ApiBanner): void {
  i18n.addResource('en', 'translation', bannerTextKey(b.id), b.content?.text?.en ?? '')
  i18n.addResource('ar', 'translation', bannerTextKey(b.id), b.content?.text?.ar ?? '')
  registerText(bannerEyebrowKey(b.id), b.content?.eyebrow)
  registerText(bannerTitleKey(b.id), b.content?.title)
  registerText(bannerButtonKey(b.id), b.content?.buttonLabel)
  if (b.category) {
    i18n.addResource('en', 'translation', categoryTitleKey(b.category.slug), b.category.name.en)
    i18n.addResource('ar', 'translation', categoryTitleKey(b.category.slug), b.category.name.ar)
  }
}

const targetOf = (b: ApiBanner) => (b.category ? `/collection/${b.category.slug}` : b.link || '/')

const hasText = (value: PartialText | undefined) => Boolean(value?.en?.trim() || value?.ar?.trim())

export function toHeroSlide(b: ApiBanner): LandingHeroSlideItem {
  const customTitle = hasText(b.content?.title)
  const homeType = b.kind === 'hero' && isHomeHero(b.placement) ? HOME_HERO_PRODUCT_TYPE[b.placement] : undefined
  const meta = homeType ? PRODUCT_TYPE_META[homeType] : undefined
  return {
    id: b.id,
    ...(b.createdAt ? { createdAt: b.createdAt } : {}),
    image: b.image.url,
    eyebrowKey: bannerEyebrowKey(b.id),
    // Headline: a saved title, else the product type's name (Home) or the category's name (product pages).
    titleKey: customTitle
      ? bannerTitleKey(b.id)
      : homeType
        ? `productTypes.${homeType}`
        : b.category
          ? categoryTitleKey(b.category.slug)
          : '',
    ...(customTitle ? { customTitle: true } : {}),
    textKey: bannerTextKey(b.id),
    buttonLabelKey: hasText(b.content?.buttonLabel) ? bannerButtonKey(b.id) : 'hero.shopNow',
    // The backend's resolved destination; the same rule locally for an older API response.
    to: b.href || (meta ? meta.path : targetOf(b)),
    // Home slides never take their headline or link from a category (an older record may still reference one).
    ...(!homeType && b.category ? { categorySlug: b.category.slug } : {}),
    ...(meta ? { section: meta.sectionId } : {}),
    displayOrder: b.displayOrder,
  }
}

export function toTile(b: ApiBanner): BannerTile {
  return {
    id: b.id,
    ...(b.createdAt ? { createdAt: b.createdAt } : {}),
    image: b.image.url,
    link: targetOf(b),
    ...(b.category ? { categorySlug: b.category.slug } : {}),
  }
}

export function toCard(b: ApiBanner): CollectionBannerCard {
  return {
    id: b.id,
    ...(b.createdAt ? { createdAt: b.createdAt } : {}),
    title: '',
    titleKey: b.category ? categoryTitleKey(b.category.slug) : '',
    description: '',
    descriptionKey: '',
    image: b.image.url,
    imageAlt: '',
    to: targetOf(b),
    bgGradient: NEUTRAL_CARD_BG,
    bgCardClass: 'card--neutral',
    categoryValue: b.category?.slug ?? '',
    ...(b.category ? { categorySlug: b.category.slug } : {}),
  }
}

const fill = <T>(target: T[], items: T[]) => {
  target.splice(0, target.length, ...items)
}

/** Replaces every storefront banner section with the given (active) banners. */
export function applyStorefrontBanners(list: ApiBanner[]): void {
  const active = list.filter((b) => b.isActive)
  active.forEach(registerBannerTexts)
  const of = (placement: ApiBanner['placement']) => active.filter((b) => b.placement === placement)
  fill(landingHeroSlides, of('home-jerseys').map(toHeroSlide))
  fill(landingShoesHeroSlides, of('home-shoes').map(toHeroSlide))
  fill(landingClothesHeroSlides, of('home-clothes').map(toHeroSlide))
  fill(jerseysPageHeroSlides, of('jerseys-page').map(toHeroSlide))
  fill(shoesPageHeroSlides, of('shoes-page').map(toHeroSlide))
  fill(clothesPageHeroSlides, of('clothes-page').map(toHeroSlide))
  fill(landingData.jerseysBanners.tiles, of('home-jerseys-strip').map(toTile))
  fill(landingData.shoesBanners.tiles, of('home-shoes-strip').map(toTile))
  fill(landingData.clothesBanners.tiles, of('home-clothes-strip').map(toTile))
  fill(jerseyCollectionCards, of('jerseys-page-cards').map(toCard))
  fill(shoesCollectionCards, of('shoes-page-cards').map(toCard))
  fill(clothesCollectionCards, of('clothes-page-cards').map(toCard))
  version++
  listeners.forEach((l) => l())
}

/** Storefront: active banners of every section (the backend returns them in display order). */
export async function loadStorefrontBanners(): Promise<void> {
  const res = await apiRequest<{ data: ApiBanner[] }>('/api/banners')
  applyStorefrontBanners(res.data)
}
