import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../shared/api/client'
import { getCatalogVersion, subscribeCatalog } from '../../shared/data/products'
import type { Product, ProductType } from '../../shared/types/product'
import {
  fetchStorefrontProducts,
  fetchProductFacets,
  getCatalogProducts,
  type PaginatedResult,
  type ProductFacets,
  type ProductFilterOptions,
} from '../services/productService'
import { parsePriceFilter } from '../components/products/filterConfig'

const FILTER_KEYS = ['team', 'brand', 'season', 'type', 'size', 'color', 'price'] as const
const EMPTY_FILTER_STATE: ProductFilterOptions = {
  team: 'all',
  brand: 'all',
  season: 'all',
  type: 'all',
  size: 'all',
  color: 'all',
  price: 'all',
}

interface ListingFetchState {
  requestKey: string
  /** Product type and category of the result: earlier products are only kept within the same listing. */
  scope: string
  status: 'loaded' | 'error'
  result: PaginatedResult<Product>
  errorMessage: string | null
}

export interface UseStorefrontListingOptions {
  productType?: ProductType
  fixedCategory?: string
  defaultSort?: string
  limit?: number
  enabled?: boolean
}

function parseFilterParam(raw: string | null, isPrice: boolean): string | string[] {
  if (!raw || raw === 'all') return 'all'
  if (isPrice) return raw
  if (raw.includes(',')) {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s !== 'all')
    return parts.length > 0 ? parts : 'all'
  }
  return raw
}

function parseFiltersFromParams(params: URLSearchParams): ProductFilterOptions {
  return {
    team: parseFilterParam(params.get('team'), false),
    brand: parseFilterParam(params.get('brand'), false),
    season: parseFilterParam(params.get('season'), false),
    type: parseFilterParam(params.get('type'), false),
    size: parseFilterParam(params.get('size'), false),
    color: parseFilterParam(params.get('color'), false),
    price: parseFilterParam(params.get('price'), true) as string,
  }
}

function parseSortFromParams(params: URLSearchParams, defaultSort: string): string {
  return params.get('sort') || defaultSort
}

function parsePageFromParams(params: URLSearchParams): number {
  const raw = Number.parseInt(params.get('page') || '1', 10)
  return Number.isFinite(raw) && raw >= 1 ? raw : 1
}

function serializeFilterValue(value: string | string[] | number | undefined): string | null {
  if (value === undefined || value === null || value === 'all') return null
  if (Array.isArray(value)) {
    const clean = value.map((v) => String(v).trim()).filter((v) => v && v !== 'all')
    return clean.length > 0 ? clean.join(',') : null
  }
  const str = String(value).trim()
  return str && str !== 'all' ? str : null
}

function buildListingSearchParams(
  base: URLSearchParams,
  filters: ProductFilterOptions,
  sort: string,
  page: number,
  defaultSort: string
): URLSearchParams {
  const next = new URLSearchParams(base)

  for (const key of FILTER_KEYS) {
    const serialized = serializeFilterValue(filters[key])
    if (serialized) {
      next.set(key, serialized)
    } else {
      next.delete(key)
    }
  }

  if (sort && sort !== defaultSort) {
    next.set('sort', sort)
  } else {
    next.delete('sort')
  }

  if (page > 1) {
    next.set('page', String(page))
  } else {
    next.delete('page')
  }

  return next
}

function toFilterArray(value: string | string[] | number | undefined): string[] | undefined {
  if (value === undefined || value === null || value === 'all') return undefined
  const raw = Array.isArray(value) ? value : [String(value)]
  const items = raw
    .flatMap((v) => String(v).split(','))
    .map((v) => v.trim())
    .filter((v) => v && v !== 'all')
  return items.length > 0 ? items : undefined
}

export function useStorefrontListing({
  productType,
  fixedCategory,
  defaultSort = 'featured',
  limit = 12,
  enabled = true,
}: UseStorefrontListingOptions) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [retryNonce, setRetryNonce] = useState(0)
  const [fetchState, setFetchState] = useState<ListingFetchState | null>(null)
  const catalogVersion = useSyncExternalStore(subscribeCatalog, getCatalogVersion)

  const filterState = useMemo(() => parseFiltersFromParams(searchParams), [searchParams])
  const sort = useMemo(
    () => parseSortFromParams(searchParams, defaultSort),
    [searchParams, defaultSort]
  )
  const currentPage = useMemo(() => parsePageFromParams(searchParams), [searchParams])

  const querySpec = useMemo(() => {
    const priceRange = parsePriceFilter(filterState.price)
    return {
      type: productType,
      category: fixedCategory && fixedCategory !== 'all' ? fixedCategory : undefined,
      teams: toFilterArray(filterState.team),
      brands: toFilterArray(filterState.brand),
      sizes: toFilterArray(filterState.size),
      colors: toFilterArray(filterState.color),
      seasons: toFilterArray(filterState.season),
      styles: toFilterArray(filterState.type),
      minPrice: priceRange.min,
      maxPrice: priceRange.max,
      sort,
      page: currentPage,
      limit,
    }
  }, [
    productType,
    fixedCategory,
    filterState.team,
    filterState.brand,
    filterState.size,
    filterState.color,
    filterState.season,
    filterState.type,
    filterState.price,
    sort,
    currentPage,
    limit,
  ])

  const requestKey = useMemo(
    () => `${JSON.stringify(querySpec)}:${retryNonce}`,
    [querySpec, retryNonce]
  )

  const scope = `${querySpec.type ?? ''}|${querySpec.category ?? ''}`

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()

    fetchStorefrontProducts({
      ...querySpec,
      view: 'card',
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) return
        setFetchState({
          requestKey,
          scope,
          status: 'loaded',
          result,
          errorMessage: null,
        })
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return
        }
        // A failed request keeps the products already shown for this listing.
        setFetchState((previous) => ({
          requestKey,
          scope,
          status: 'error',
          result:
            previous && previous.scope === scope
              ? previous.result
              : { items: [], total: 0, totalPages: 1, page: querySpec.page, limit: querySpec.limit },
          errorMessage: errorMessage(err),
        }))
      })

    return () => {
      controller.abort()
    }
  }, [enabled, querySpec, requestKey, scope])

  const isCurrentReady = fetchState !== null && fetchState.requestKey === requestKey
  const isLoading = enabled && !isCurrentReady

  // Filter options and counts come from the server (GET /api/products/filters),
  // loaded after the page's own products are shown.
  const isPageShown = isCurrentReady && fetchState.status === 'loaded'
  const [facets, setFacets] = useState<ProductFacets | null>(null)
  useEffect(() => {
    if (!enabled || !productType || !isPageShown) return
    let active = true
    fetchProductFacets(productType)
      .then((data) => {
        if (active) setFacets(data)
      })
      .catch(() => {
        // The drawer then offers the options of the products already loaded.
      })
    return () => {
      active = false
    }
  }, [enabled, productType, isPageShown])
  const filterFacets = facets && facets.type === productType ? facets : null
  const error =
    enabled && isCurrentReady && fetchState.status === 'error' ? fetchState.errorMessage : null

  const paginatedData: PaginatedResult<Product> = useMemo(() => {
    if (isCurrentReady && fetchState.status === 'loaded') {
      return fetchState.result
    }
    // While the next page or filter loads, the previous products stay on screen.
    if (fetchState && fetchState.scope === scope) return { ...fetchState.result, page: currentPage }
    return { items: [], total: 0, totalPages: 1, page: currentPage, limit }
  }, [isCurrentReady, fetchState, scope, currentPage, limit])

  const filterOptionProducts = useMemo(() => {
    void catalogVersion
    if (!productType) return paginatedData.items
    const catalog = getCatalogProducts(productType)
    if (catalog.length === 0) return paginatedData.items
    if (paginatedData.items.length === 0) return catalog
    const seen = new Set(catalog.map((p) => p.id))
    const extras = paginatedData.items.filter((p) => !seen.has(p.id))
    return extras.length > 0 ? [...catalog, ...extras] : catalog
  }, [catalogVersion, productType, paginatedData.items])

  const setFilterState: React.Dispatch<React.SetStateAction<ProductFilterOptions>> = useCallback(
    (updater) => {
      setSearchParams((prevParams) => {
        const current = parseFiltersFromParams(prevParams)
        const nextFilters = typeof updater === 'function' ? updater(current) : updater
        const currentSort = parseSortFromParams(prevParams, defaultSort)
        return buildListingSearchParams(prevParams, nextFilters, currentSort, 1, defaultSort)
      })
    },
    [defaultSort, setSearchParams]
  )

  const handleSortChange = useCallback(
    (newSort: string) => {
      setSearchParams((prevParams) => {
        const current = parseFiltersFromParams(prevParams)
        return buildListingSearchParams(prevParams, current, newSort, 1, defaultSort)
      })
    },
    [defaultSort, setSearchParams]
  )

  const handlePageChange = useCallback(
    (page: number) => {
      setSearchParams((prevParams) => {
        const current = parseFiltersFromParams(prevParams)
        const currentSort = parseSortFromParams(prevParams, defaultSort)
        return buildListingSearchParams(prevParams, current, currentSort, page, defaultSort)
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [defaultSort, setSearchParams]
  )

  const setCurrentPage: React.Dispatch<React.SetStateAction<number>> = useCallback(
    (updater) => {
      setSearchParams((prevParams) => {
        const current = parsePageFromParams(prevParams)
        const nextPage = Math.max(1, typeof updater === 'function' ? updater(current) : updater)
        const next = new URLSearchParams(prevParams)
        if (nextPage > 1) {
          next.set('page', String(nextPage))
        } else {
          next.delete('page')
        }
        return next
      })
    },
    [setSearchParams]
  )

  const handleApplyFilters = useCallback(
    (newFilters: ProductFilterOptions, newSort: string) => {
      setSearchParams((prevParams) =>
        buildListingSearchParams(prevParams, newFilters, newSort, 1, defaultSort)
      )
    },
    [defaultSort, setSearchParams]
  )

  const handleClearAllFilters = useCallback(() => {
    setSearchParams((prevParams) => {
      const currentSort = parseSortFromParams(prevParams, defaultSort)
      return buildListingSearchParams(prevParams, EMPTY_FILTER_STATE, currentSort, 1, defaultSort)
    })
  }, [defaultSort, setSearchParams])

  // A page number past the end (old link, or products removed) goes to the last page.
  const lastPage = isPageShown && fetchState.result.total > 0 ? fetchState.result.totalPages : null
  useEffect(() => {
    if (lastPage === null || currentPage <= lastPage) return
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (lastPage > 1) next.set('page', String(lastPage))
        else next.delete('page')
        return next
      },
      { replace: true }
    )
  }, [lastPage, currentPage, setSearchParams])

  const retry = useCallback(() => {
    setRetryNonce((n) => n + 1)
  }, [])

  return {
    filterState,
    setFilterState,
    sort,
    currentPage,
    setCurrentPage,
    paginatedData,
    filterOptionProducts,
    filterFacets,
    isLoading,
    error,
    retry,
    handleSortChange,
    handlePageChange,
    handleApplyFilters,
    handleClearAllFilters,
  }
}
