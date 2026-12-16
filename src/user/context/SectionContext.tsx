/* oxlint-disable react/only-export-components */
import React, { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { getCatalogVersion, subscribeCatalog } from '../../shared/data/products'
import { findProductBySlug } from '../services/productService'
import { getCollectionBySlug } from '../../shared/data/collections'
import { PRODUCT_TYPE_META } from '../../shared/data/productTypes'

export type CatalogSection = 'jerseys' | 'shoes' | 'clothes'

export interface SectionContextValue {
  /**
   * The effective section to display in Collections:
   * 'jerseys', 'shoes', 'clothes', or null (no section).
   */
  activeSection: CatalogSection | null
  lastVisitedSection: CatalogSection | null
  setSection: (section: CatalogSection | null) => void
}

const SectionContext = createContext<SectionContextValue | undefined>(undefined)

export function detectSectionFromPath(pathname: string): CatalogSection | null {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/'

  if (normalized === '/jerseys' || normalized.startsWith('/jerseys/')) {
    return 'jerseys'
  }

  if (normalized === '/shoes' || normalized.startsWith('/shoes/')) {
    return 'shoes'
  }

  if (normalized === '/clothes' || normalized.startsWith('/clothes/')) {
    return 'clothes'
  }

  if (normalized.startsWith('/collection/') || normalized.startsWith('/collections/')) {
    const slug = normalized.replace(/^\/collections?\//, '').split('/')[0]
    if (slug) {
      const coll = getCollectionBySlug(slug)
      if (coll?.type) return PRODUCT_TYPE_META[coll.type].sectionId
    }
  }

  if (normalized.startsWith('/product/')) {
    const slug = normalized.replace('/product/', '').split('/')[0]
    if (slug) {
      const prod = findProductBySlug(slug)
      if (prod?.productType) return PRODUCT_TYPE_META[prod.productType].sectionId
    }
  }

  return null
}

export const SectionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation()
  const catalogVersion = useSyncExternalStore(subscribeCatalog, getCatalogVersion)

  const activeSection = useMemo(() => {
    void catalogVersion
    return detectSectionFromPath(location.pathname)
  }, [location.pathname, catalogVersion])

  const value = useMemo(
    () => ({
      activeSection,
      lastVisitedSection: activeSection,
      setSection: () => {},
    }),
    [activeSection]
  )

  return <SectionContext.Provider value={value}>{children}</SectionContext.Provider>
}

export function useSection(): SectionContextValue {
  const context = useContext(SectionContext)
  if (!context) {
    throw new Error('useSection must be used within a SectionProvider')
  }
  return context
}
