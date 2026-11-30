export interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  ctaText: string;
  ctaLink: string;
  tagline: string;
  image: string;
  alt: string;
}

export interface HeroSliderData {
  id: string;
  category: 'jerseys' | 'shoes';
  slides: HeroSlide[];
}

export interface BannerTile {
  id: string;
  /** When the record was created in the Admin (ISO 8601). Unset for catalog / demo records. */
  createdAt?: string;
  image?: string;
  alt?: string;
  title?: string;
  isDarkTile?: boolean;
  link?: string;
  /** Category (collection slug) the tile links to; stored separately from its type. */
  categorySlug?: string;
}

export interface BannerStripData {
  id: string;
  tiles: BannerTile[];
}

export interface SubBannerItem {
  title: string;
  image: string;
  to: string;
  alt?: string;
}

export interface TrustItem {
  id: string;
  icon: 'Truck' | 'ShieldCheck' | 'Package' | 'Headset';
  title: string;
  subtitle: string;
}

export interface AnnouncementData {
  message: string;
  shippingCountry: string;
  languages: string;
}

export interface FooterLink {
  label: string;
  href: string;
}

export interface LandingPageData {
  announcement: AnnouncementData;
  jerseysHero: HeroSliderData;
  jerseysBanners: BannerStripData;
  shoesHero: HeroSliderData;
  shoesBanners: BannerStripData;
  trustItems: TrustItem[];
  footerLinks: FooterLink[];
}

