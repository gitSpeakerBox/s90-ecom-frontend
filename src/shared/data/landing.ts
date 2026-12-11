import type { LandingPageData } from '../types/landing'

export interface LandingHeroSlideItem {
  id: string
  /** When the record was created in the Admin (ISO 8601). Unset for catalog / demo records. */
  createdAt?: string
  image: string
  eyebrowKey: string
  titleKey: string
  textKey: string
  buttonLabelKey: string
  to: string
  imageAltKey?: string
  /** 'shop-all': the button also clears the catalog filters (Jerseys / Shoes pages). */
  action?: 'shop-all'
  /**
   * Category (collection slug, Admin › Categories) the banner links to. When
   * set, `to` is that category's page. Stored separately from the banner type.
   */
  categorySlug?: string
}

/** Hero slider on the /jerseys page (previously defined inside JerseysHome). */
// Sample hero banners removed: banners come from the backend / Admin › Hero Banners.
export const jerseysPageHeroSlides: LandingHeroSlideItem[] = []

/** Hero slider on the /shoes page (previously defined inside ShoesHome). */
// Sample hero banners removed: banners come from the backend / Admin › Hero Banners.
export const shoesPageHeroSlides: LandingHeroSlideItem[] = []

// Sample hero banners removed: banners come from the backend / Admin › Hero Banners.
export const landingHeroSlides: LandingHeroSlideItem[] = []

// Sample hero banners removed: banners come from the backend / Admin › Hero Banners.
export const landingShoesHeroSlides: LandingHeroSlideItem[] = []

// Banner sections, filled from the backend (shared/services/bannerService).
// Hardcoded announcement, trust and footer texts were removed: never shown, and
// they stated shipping and service terms the business had not set.
export const landingData: LandingPageData = {
  jerseysHero: {
    id: 'jerseys-hero',
    category: 'jerseys',
    slides: [],
  },
  jerseysBanners: {
    id: 'jerseys-banners',
    tiles: [],
  },
  shoesHero: {
    id: 'shoes-hero',
    category: 'shoes',
    slides: [],
  },
  shoesBanners: {
    id: 'shoes-banners',
    tiles: [],
  },
}
