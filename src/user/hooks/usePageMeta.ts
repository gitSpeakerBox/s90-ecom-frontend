import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { applyPageMeta, resetPageMeta, type PageMetaInput } from '../../shared/utils/pageMeta'
import { BRAND_NAME } from '../../shared/constants/brand'

/**
 * Canonical path of the current address: the path (the old `/collections/…`
 * alias points to `/collection/…`, no trailing slash) plus `?page=N` on later
 * listing pages. Filters, sort, `category`, `country` and tracking parameters
 * are left out, so every variant of a page names one URL.
 */
export function canonicalPathOf(pathname: string, search: string): string {
  let path = pathname.replace(/^\/collections\//, '/collection/')
  if (path.length > 1) path = path.replace(/\/+$/, '')
  const page = Number(new URLSearchParams(search).get('page'))
  return Number.isInteger(page) && page > 1 ? `${path}?page=${page}` : path
}

/** "<page> | S90 Stores". */
export const pageTitle = (page: string): string => `${page} | ${BRAND_NAME}`

/**
 * Sets the page's metadata while the page is shown (see shared/utils/pageMeta),
 * with the canonical URL of the current address unless `noindex`. Pass `null`
 * to leave the metadata alone. On leaving the page, index.html's metadata is
 * restored, so nothing of this page (e.g. a product's data) stays behind.
 */
export function usePageMeta(meta: Omit<PageMetaInput, 'canonicalPath'> | null): void {
  const { pathname, search } = useLocation()
  const canonicalPath = canonicalPathOf(pathname, search)
  const key = meta ? JSON.stringify(meta) : null

  useEffect(() => {
    if (key === null) return
    applyPageMeta({ ...(JSON.parse(key) as PageMetaInput), canonicalPath })
    return resetPageMeta
  }, [key, canonicalPath])
}
