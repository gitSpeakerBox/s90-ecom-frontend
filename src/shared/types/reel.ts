import type { ProductType } from './product'

/**
 * Product page media row (Admin › Reels Management, `GET /api/reels?category=`).
 * An item is an uploaded image or video and its product category: the
 * product types (the same values as a product's own type), so an item under
 * Jerseys is shown on every jersey product page.
 */
export type ReelMediaType = 'image' | 'video'

export interface ReelMedia {
  type: ReelMediaType
  url: string
  publicId?: string
  width?: number
  height?: number
  /** Videos: seconds, and a still frame shown before playing. */
  duration?: number
  posterUrl?: string
}

export interface Reel {
  id: string
  /** Product type the item is shown for (null only on an item saved without one). */
  category: ProductType | null
  media: ReelMedia
  isActive: boolean
  createdAt?: string
  updatedAt?: string
}

/** Cards in the product page row (one row on desktop). */
export const REELS_PER_PRODUCT_PAGE = 6
