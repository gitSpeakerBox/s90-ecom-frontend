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

export const landingData: LandingPageData = {
  announcement: {
    message: 'COMPLIMENTARY SHIPPING ON ALL ORDERS OVER QAR 250',
    shippingCountry: 'Ship to: Qatar ▾',
    languages: 'EN / العربية',
  },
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
  trustItems: [
    {
      id: 'trust-1',
      icon: 'Truck',
      title: 'Worldwide Shipping',
      subtitle: 'Delivering to 100+ countries',
    },
    {
      id: 'trust-2',
      icon: 'ShieldCheck',
      title: 'Secure Payment',
      subtitle: 'Your data is protected',
    },
    {
      id: 'trust-3',
      icon: 'Package',
      title: 'Easy Returns',
      subtitle: 'Shop with confidence',
    },
    {
      id: 'trust-4',
      icon: 'Headset',
      title: '24/7 Support',
      subtitle: "We're always here to help",
    },
  ],
  footerLinks: [
    { label: 'About', href: '/about' },
    { label: 'Contact Us', href: '/contact' },
    { label: 'Shipping', href: '/shipping' },
    { label: 'Returns', href: '/returns' },
    { label: 'FAQs', href: '/faqs' },
  ],
}
