import type { ProductType } from '../types/product'

/**
 * Per product type storefront metadata, kept in one explicit map so no code
 * path has to guess (a missing type is a type error, never a silent fallthrough
 * to jerseys or shoes).
 */
export interface ProductTypeMeta {
  /** Catalog page of the type. */
  path: '/jerseys' | '/shoes' | '/clothes'
  /** Section id on the Home page (anchor `/#<sectionId>`). */
  sectionId: 'jerseys' | 'shoes' | 'clothes'
  /** Header / breadcrumb label key. */
  navKey: 'nav.jerseys' | 'nav.shoes' | 'nav.clothes'
  /** Collections heading key. */
  headingKey: 'collections.headings.jerseys' | 'collections.headings.shoes' | 'collections.headings.clothes'
  /** Slug suffix used when a category slug is derived from a category name. */
  slugSuffix: '-jerseys' | '-shoes' | '-clothes'
}

export const PRODUCT_TYPE_META: Record<ProductType, ProductTypeMeta> = {
  jersey: {
    path: '/jerseys',
    sectionId: 'jerseys',
    navKey: 'nav.jerseys',
    headingKey: 'collections.headings.jerseys',
    slugSuffix: '-jerseys',
  },
  shoe: {
    path: '/shoes',
    sectionId: 'shoes',
    navKey: 'nav.shoes',
    headingKey: 'collections.headings.shoes',
    slugSuffix: '-shoes',
  },
  clothes: {
    path: '/clothes',
    sectionId: 'clothes',
    navKey: 'nav.clothes',
    headingKey: 'collections.headings.clothes',
    slugSuffix: '-clothes',
  },
}
