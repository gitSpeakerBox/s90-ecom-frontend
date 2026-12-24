import { apiRequest } from '../../shared/api/client'
import type { ProductType } from '../../shared/types/product'
import { REELS_PER_PRODUCT_PAGE, type Reel } from '../../shared/types/reel'

/**
 * Media for a product page: the active images and videos uploaded in
 * Admin › Reels Management for the product's category (its product type),
 * newest first (`GET /api/reels?category=…`).
 */
export async function fetchCategoryReels(category: ProductType, signal?: AbortSignal): Promise<Reel[]> {
  const res = await apiRequest<{ data: Reel[] }>('/api/reels', {
    query: { category, limit: REELS_PER_PRODUCT_PAGE },
    scope: 'customer',
    signal,
  })
  return Array.isArray(res.data) ? res.data : []
}
