import { detectSectionFromPath } from '../../context/SectionContext'
import type { CatalogSection } from '../../context/SectionContext'

export interface NavItem {
  id: 'jerseys' | 'shoes' | 'clothes' | 'collections' | 'myOrders'
  path: string
}

/** Catalog links, always in this order. */
const CATALOG_LINKS: NavItem[] = [
  { id: 'jerseys', path: '/jerseys' },
  { id: 'shoes', path: '/shoes' },
  { id: 'clothes', path: '/clothes' },
]

const MY_ORDERS: NavItem = { id: 'myOrders', path: '/track-order' }

/**
 * Returns the navigation links for the desktop navbar and mobile drawer.
 *
 * Rules:
 * - On "/" and My Orders pages (/track-order, /orders, /track-order/:id):
 *   ONLY JERSEYS, SHOES, CLOTHES, MY ORDERS (no collections link).
 * - On /jerseys, /shoes and /clothes (and product / collection pages of that type):
 *   JERSEYS, SHOES, CLOTHES, COLLECTIONS (of that section), MY ORDERS.
 * - On any other page with no known section (cart, wishlist, login, etc.):
 *   ONLY JERSEYS, SHOES, CLOTHES, MY ORDERS.
 */
export function getNavLinks(pathname: string, productSection?: CatalogSection | null): NavItem[] {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/'

  // Force no collections on landing, track-order, and orders pages
  if (
    normalized === '/' ||
    normalized === '/track-order' ||
    normalized.startsWith('/track-order/') ||
    normalized === '/orders' ||
    normalized.startsWith('/orders/')
  ) {
    return [...CATALOG_LINKS, MY_ORDERS]
  }

  const section = productSection !== undefined ? productSection : detectSectionFromPath(pathname)

  switch (section) {
    case 'jerseys':
    case 'shoes':
    case 'clothes':
      return [...CATALOG_LINKS, { id: 'collections', path: `/${section}?collection=all` }, MY_ORDERS]
    default:
      // All other pages with no known section (cart, wishlist, login, etc.)
      return [...CATALOG_LINKS, MY_ORDERS]
  }
}
