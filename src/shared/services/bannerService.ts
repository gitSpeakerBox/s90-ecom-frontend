import { useSyncExternalStore } from 'react'
import { apiRequest } from '../api/client'
import i18n from '../../user/i18n'
import {
  jerseysPageHeroSlides,
  landingData,
  landingHeroSlides,
  landingShoesHeroSlides,
  shoesPageHeroSlides,
  type LandingHeroSlideItem,
} from '../../user/data/landing'
import { NEUTRAL_CARD_BG, jerseyCollectionCards, shoesCollectionCards, type CollectionBannerCard } from '../../user/data/collectionBanners'
import type { BannerTile } from '../../user/types/landing'
import { categoryTitleKey } from './categoryService'

/**
 * Hero and sub banners from MongoDB (`GET /api/banners`, Admin: `/api/admin/banners`).
 *
 * The backend's `placement` (saved from the Admin form's Banner Type + Home
 * Placement) decides the storefront section. Active banners fill the existing
 * arrays the storefront already renders, in place and in display order:
 *
 *   hero home-jerseys       → Home page, first (jerseys) slider   landingHeroSlides
 *   hero home-shoes         → Home page, second (shoes) slider    landingShoesHeroSlides
 *   hero jerseys-page       → /jerseys hero                        jerseysPageHeroSlides
 *   hero shoes-page         → /shoes hero                          shoesPageHeroSlides
 *   sub  home-jerseys-strip → Home page jerseys category row       landingData.jerseysBanners.tiles
 *   sub  home-shoes-strip   → Home page shoes category row         landingData.shoesBanners.tiles
 *   sub  jerseys-page-cards → /jerseys collection cards            jerseyCollectionCards
 *   sub  shoes-page-cards   → /shoes collection cards              shoesCollectionCards
 */

export type HeroPlacement = 'home-jerseys' | 'home-shoes' | 'jerseys-page' | 'shoes-page'
export type SubPlacement = 'home-jerseys-strip' | 'home-shoes-strip' | 'jerseys-page-cards' | 'shoes-page-cards'

export interface ApiBanner {
  id: string
  kind: 'hero' | 'sub'
  placement: HeroPlacement | SubPlacement
  image: { url: string; publicId?: string }
  content: { text?: { en?: string; ar?: string } }
  categoryId?: string | null
  category: { id: string; slug: string; name: { en: string; ar: string }; type: 'jersey' | 'shoe'; isActive: boolean } | null
  link?: string
  displayOrder: number
  isActive: boolean
  createdAt?: string
}

/** Translation key of a banner's own text (both languages registered from the API). */
export const bannerTextKey = (id: string) => `hero.custom.${id}.text`
const bannerEyebrowKey = (id: string) => `hero.custom.${id}.eyebrow`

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
  i18n.addResource('en', 'translation', bannerEyebrowKey(b.id), '')
  i18n.addResource('ar', 'translation', bannerEyebrowKey(b.id), '')
  if (b.category) {
    i18n.addResource('en', 'translation', categoryTitleKey(b.category.slug), b.category.name.en)
    i18n.addResource('ar', 'translation', categoryTitleKey(b.category.slug), b.category.name.ar)
  }
}

const targetOf = (b: ApiBanner) => (b.category ? `/collection/${b.category.slug}` : b.link || '/')

export function toHeroSlide(b: ApiBanner): LandingHeroSlideItem {
  return {
    id: b.id,
    ...(b.createdAt ? { createdAt: b.createdAt } : {}),
    image: b.image.url,
    eyebrowKey: bannerEyebrowKey(b.id),
    // Headline = the linked category's name (see landingService.heroTitleKey).
    titleKey: b.category ? categoryTitleKey(b.category.slug) : '',
    textKey: bannerTextKey(b.id),
    buttonLabelKey: 'hero.shopNow',
    to: targetOf(b),
    ...(b.category ? { categorySlug: b.category.slug } : {}),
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
  fill(jerseysPageHeroSlides, of('jerseys-page').map(toHeroSlide))
  fill(shoesPageHeroSlides, of('shoes-page').map(toHeroSlide))
  fill(landingData.jerseysBanners.tiles, of('home-jerseys-strip').map(toTile))
  fill(landingData.shoesBanners.tiles, of('home-shoes-strip').map(toTile))
  fill(jerseyCollectionCards, of('jerseys-page-cards').map(toCard))
  fill(shoesCollectionCards, of('shoes-page-cards').map(toCard))
  version++
  listeners.forEach((l) => l())
}

/** Storefront: active banners of every section (the backend returns them in display order). */
export async function loadStorefrontBanners(): Promise<void> {
  const res = await apiRequest<{ data: ApiBanner[] }>('/api/banners')
  applyStorefrontBanners(res.data)
}
