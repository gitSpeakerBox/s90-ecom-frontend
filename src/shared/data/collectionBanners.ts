export interface CollectionBannerCard {
  id: string
  /** When the record was created in the Admin (ISO 8601). Unset for catalog / demo records. */
  createdAt?: string
  title: string
  titleLines?: [string, string]
  titleKey: string
  titleLine1Key?: string
  titleLine2Key?: string
  description: string
  descriptionKey: string
  image: string
  imageAlt: string
  to: string
  bgGradient: string
  bgCardClass: string
  categoryValue: string
  /** Category (collection slug) the card links to (Admin › Sub Banners); stored separately from its type. */
  categorySlug?: string
}

export const NEUTRAL_CARD_BG = '#f5f6f8'

// Sample sub banners removed: banners come from the backend / Admin › Sub Banners.
export const jerseyCollectionCards: CollectionBannerCard[] = []

// Sample sub banners removed: banners come from the backend / Admin › Sub Banners.
export const shoesCollectionCards: CollectionBannerCard[] = []

/** /clothes page cards (Admin › Sub Banners, section "Clothes page": clothes-page-cards). */
export const clothesCollectionCards: CollectionBannerCard[] = []

