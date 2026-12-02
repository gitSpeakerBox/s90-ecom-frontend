/**
 * Product-level availability (block / unblock).
 *
 * A blocked (or draft) product is hidden from every customer-facing product
 * query (listings, collections, search, related products, detail URLs) and
 * cannot be added to or bought from the cart. Admin views still see it.
 *
 * Availability is backed by MongoDB (`product.status`). Any leftover legacy
 * localStorage block key is cleared on load so stale client state never
 * diverges from the backend database.
 */

import type { Product } from '../types/product'
import { getCatalogVersion, subscribeCatalog } from '../data/products'

const LEGACY_STORAGE_KEY = 's90_blocked_product_ids'

try {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(LEGACY_STORAGE_KEY)
  }
} catch {
  // ignore
}

/** Products loaded from the backend carry their status; blocked products are never sent to the storefront. */
export function isProductBlocked(product: Pick<Product, 'id' | 'status'>): boolean {
  return product.status === 'blocked'
}

/** True when customers may see and buy the product. */
export function isProductAvailable(product: Pick<Product, 'id' | 'status'>): boolean {
  return !isProductBlocked(product) && (product.status === undefined || product.status === 'active')
}

/** For React's useSyncExternalStore: re-render when catalog availability changes. */
export function subscribeProductAvailability(listener: () => void): () => void {
  return subscribeCatalog(listener)
}

export function getProductAvailabilityVersion(): number {
  return getCatalogVersion()
}
