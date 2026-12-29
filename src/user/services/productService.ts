import type { JerseySizeType, Product, ProductType } from '../../shared/types/product'
import { ApiError, apiRequest } from '../../shared/api/client'
import {
  mapApiProduct,
  mapApiProductCard,
  type ApiDataResponse,
  type ApiPaginatedResponse,
  type ApiProductCardResponse,
  type ApiProductResponse,
} from '../../shared/api/productMapper'
import {
  allProducts,
  getProductsByType,
  getProductBySlug,
  getProductById,
  upsertCatalogProducts,
} from '../../shared/data/products'
import { isProductAvailable } from '../../shared/services/productAvailability'
import { getLocalizedProduct } from '../../shared/services/productLocalization'

export { allJerseys, allShoes, allClothes, allProducts } from '../../shared/data/products'

/** Search words per product type (English and Arabic), so "clothes" / "ملابس" finds clothing. */
const SEARCH_TYPE_TERMS: Record<ProductType, string> = {
  jersey: 'jersey jerseys kit kits shirt shirts football soccer قميص قمصان اطقم طقم',
  shoe: 'shoe shoes sneakers sneaker loafer loafers footwear حذاء احذية جزمة جزم سنيكرز لوفر',
  clothes: 'clothes clothing apparel wear ملابس الملابس',
}

/*
 * The storefront never downloads the whole catalogue up front. Listing pages
 * ask the server for one filtered, sorted page (fetchStorefrontProducts), the
 * product page for one product (fetchStorefrontProductBySlug), and cart and
 * wishlist only for the products they hold (ensureStorefrontProducts). Every
 * product received is kept in the shared in-memory store for lookups by slug.
 */

/* ───────────── Products of the cart and the wishlist ───────────── */

/** How long an answer about a cart / wishlist product is trusted before it is asked again. */
export const PRODUCT_FRESH_MS = 5 * 60 * 1000
/** When the server last answered for a slug (the product, or "not offered"). */
const checkedAt = new Map<string, number>()
const isFresh = (slug: string) => Date.now() - (checkedAt.get(slug) ?? -Infinity) < PRODUCT_FRESH_MS

/** Slugs the server last answered 404 for (deleted, blocked or draft): asked again when stale. */
const missingSlugs = new Set<string>()
/** Slugs whose last request failed (offline, server error): requested again on the next call. */
const failedSlugs = new Set<string>()
/** Requests in flight, so a slug is never requested twice at the same time. */
const slugLookups = new Map<string, Promise<void>>()

const lookupListeners = new Set<() => void>()
let lookupVersion = 0
function notifyLookups(): void {
  lookupVersion += 1
  lookupListeners.forEach((listener) => listener())
}

/** For useSyncExternalStore: re-render when a product lookup starts or ends. */
export function subscribeProductLookups(listener: () => void): () => void {
  lookupListeners.add(listener)
  return () => {
    lookupListeners.delete(listener)
  }
}

export function getProductLookupVersion(): number {
  return lookupVersion
}

/** True once the server has answered that this product is not offered to customers (404). */
export function isStorefrontProductMissing(slug: string): boolean {
  return missingSlugs.has(slug)
}

/** True when the last request for this product failed (it is requested again next time). */
export function isStorefrontProductLookupFailed(slug: string): boolean {
  return failedSlugs.has(slug)
}

/** True while this product is neither loaded nor answered as missing nor failed. */
export function isStorefrontProductPending(slug: string): boolean {
  return !getProductBySlug(slug) && !failedSlugs.has(slug) && !checkedAt.has(slug)
}

/** The most products one batch request may name (the server's limit). */
const BATCH_SIZE = 50

/**
 * Those of the named products that customers can see, in one request
 * (`GET /api/products/batch`); they are stored like any full product.
 */
async function fetchProductBatch(by: 'ids' | 'slugs', values: string[]): Promise<Product[]> {
  const res = await apiRequest<ApiDataResponse<ApiProductResponse[]>>('/api/products/batch', {
    query: { [by]: values.join(',') },
    scope: 'customer',
  })
  const products = res.data.map(mapApiProduct)
  upsertCatalogProducts(products)
  return products
}

const inBatches = <T>(list: T[]): T[][] => Array.from({ length: Math.ceil(list.length / BATCH_SIZE) }, (_, i) => list.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE))

/**
 * Loads only the products these slugs name (cart lines, wishlist entries),
 * together in one request. A product answered in the last five
 * minutes, or being requested, is not requested again; older answers (also
 * "not offered") are refreshed while the product stays on screen. Never rejects: a failed
 * request is marked (isStorefrontProductLookupFailed) and retried next call.
 */
export async function ensureStorefrontProducts(slugs: readonly string[]): Promise<void> {
  const wanted = [...new Set(slugs)].filter((slug) => slug && !isFresh(slug))
  const inFlight = wanted.flatMap((slug) => {
    const running = slugLookups.get(slug)
    return running ? [running] : []
  })
  const started = wanted
    .filter((slug) => !slugLookups.has(slug))
    .map((slug) => {
      let finish!: () => void
      slugLookups.set(slug, new Promise<void>((resolve) => (finish = resolve)))
      failedSlugs.delete(slug)
      return { slug, finish }
    })
  if (started.length > 0) notifyLookups()

  const loads = inBatches(started).map(async (batch) => {
    try {
      const found = await fetchProductBatch('slugs', batch.map((b) => b.slug))
      const offered = new Set(found.map((p) => p.slug.toLowerCase()))
      for (const { slug } of batch) {
        checkedAt.set(slug, Date.now())
        if (offered.has(slug.toLowerCase())) missingSlugs.delete(slug)
        else missingSlugs.add(slug)
      }
    } catch {
      // A product already shown stays shown when only its refresh fails.
      for (const { slug } of batch) if (!getProductBySlug(slug)) failedSlugs.add(slug)
    } finally {
      for (const { slug, finish } of batch) {
        slugLookups.delete(slug)
        finish()
      }
    }
  })
  await Promise.all([...loads, ...inFlight])
  if (started.length > 0) notifyLookups()
}

/** Product IDs the server answered 404 for: not requested again this session. */
const missingIds = new Set<string>()
const idLookups = new Map<string, Promise<void>>()

/**
 * Loads only the products these IDs name (lines of the customer's orders),
 * together in one request, so order lines can link to their product
 * pages. Products already loaded or known to be gone are skipped. Never
 * rejects: a product that cannot be loaded simply has no link.
 */
export async function ensureStorefrontProductsById(ids: readonly string[]): Promise<void> {
  const wanted = [...new Set(ids)].filter((id) => id && !getProductById(id) && !missingIds.has(id))
  const inFlight = wanted.flatMap((id) => {
    const running = idLookups.get(id)
    return running ? [running] : []
  })
  const started = wanted
    .filter((id) => !idLookups.has(id))
    .map((id) => {
      let finish!: () => void
      idLookups.set(id, new Promise<void>((resolve) => (finish = resolve)))
      return { id, finish }
    })

  const loads = inBatches(started).map(async (batch) => {
    try {
      const found = new Set((await fetchProductBatch('ids', batch.map((b) => b.id))).map((p) => p.id))
      for (const { id } of batch) if (!found.has(id)) missingIds.add(id)
    } catch {
      // No link this time; asked again on the next call.
    } finally {
      for (const { id, finish } of batch) {
        idLookups.delete(id)
        finish()
      }
    }
  })
  await Promise.all([...loads, ...inFlight])
}

/* ───────────── Filter options of a listing page ───────────── */

type CatalogType = ProductType

/** One filter option with the number of products it matches. */
export interface FacetOption {
  value: string
  count: number
}

/** Filter options and counts of one product type (`GET /api/products/filters?type=…`). */
export interface ProductFacets {
  type: CatalogType
  total: number
  options: Record<'team' | 'brand' | 'season' | 'type' | 'size' | 'color', FacetOption[]>
  price: { min: number; max: number } | null
}

const FACETS_TTL_MS = 5 * 60 * 1000
const facetCache: Partial<Record<CatalogType, { at: number; data: ProductFacets }>> = {}
const facetLoads: Partial<Record<CatalogType, Promise<ProductFacets>>> = {}

/**
 * The filter drawer's options and counts for one product type, computed by the
 * server (no product data is downloaded for them). Kept for five minutes; a
 * failure is not kept, so a later visit tries again.
 */
export function fetchProductFacets(type: CatalogType): Promise<ProductFacets> {
  const cached = facetCache[type]
  if (cached && Date.now() - cached.at < FACETS_TTL_MS) return Promise.resolve(cached.data)
  const running = facetLoads[type]
  if (running) return running
  const load = apiRequest<ApiDataResponse<ProductFacets>>('/api/products/filters', { query: { type }, scope: 'customer' })
    .then((res) => {
      facetCache[type] = { at: Date.now(), data: res.data }
      return res.data
    })
    .finally(() => {
      delete facetLoads[type]
    })
  facetLoads[type] = load
  return load
}

/**
 * Fetches a single active product by slug from `GET /api/products/slug/:slug`.
 * Returns `null` when the product does not exist or is blocked/draft (`404`).
 */
export async function fetchStorefrontProductBySlug(
  slug: string,
  signal?: AbortSignal
): Promise<Product | null> {
  if (!slug) return null
  try {
    const res = await apiRequest<ApiDataResponse<ApiProductResponse>>(
      `/api/products/slug/${encodeURIComponent(slug)}`,
      { scope: 'customer', signal }
    )
    const product = mapApiProduct(res.data)
    checkedAt.set(slug, Date.now())
    missingSlugs.delete(slug)
    upsertCatalogProducts([product])
    return product
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      checkedAt.set(slug, Date.now())
      missingSlugs.add(slug)
      notifyLookups()
      return null
    }
    throw err
  }
}

export interface StorefrontProductQuery {
  type?: ProductType
  category?: string
  q?: string
  /** Men / women / kids: jerseys by size type, shoes by gender (as saved in Admin › Products). */
  gender?: JerseySizeType
  sizes?: string[]
  teams?: string[]
  brands?: string[]
  colors?: string[]
  /** Jersey season filter. */
  seasons?: string[]
  /** Shoe type filter. */
  styles?: string[]
  minPrice?: number
  maxPrice?: number
  featured?: boolean
  sort?: SortOption | string
  page?: number
  limit?: number
  view?: 'card' | 'full'
  signal?: AbortSignal
}

const SUPPORTED_SORTS = new Set(['featured', 'newest', 'price-asc', 'price-desc'])

function toCsvParam(values?: string[]): string | undefined {
  if (!values || values.length === 0) return undefined
  const clean = values.map((v) => v.trim()).filter((v) => v && v !== 'all')
  return clean.length > 0 ? clean.join(',') : undefined
}

/**
 * Fetches server-filtered, sorted, and paginated active products from `GET /api/products`.
 * `view: 'card'` (default): listing summaries (`isSummary`), not stored in the shared
 * catalog so they never replace a full product. `view: 'full'`: complete products, stored.
 */
export async function fetchStorefrontProducts(
  query: StorefrontProductQuery = {}
): Promise<PaginatedResult<Product>> {
  const sort = query.sort && SUPPORTED_SORTS.has(query.sort) ? query.sort : undefined
  const view = query.view ?? 'card'
  const res = await apiRequest<ApiPaginatedResponse<ApiProductResponse | ApiProductCardResponse>>('/api/products', {
    query: {
      type: query.type,
      category: query.category && query.category !== 'all' ? query.category : undefined,
      q: query.q?.trim() || undefined,
      gender: query.gender,
      sizes: toCsvParam(query.sizes),
      teams: toCsvParam(query.teams),
      brands: toCsvParam(query.brands),
      colors: toCsvParam(query.colors),
      seasons: toCsvParam(query.seasons),
      styles: toCsvParam(query.styles),
      minPrice: query.minPrice !== undefined ? query.minPrice : undefined,
      maxPrice: query.maxPrice !== undefined ? query.maxPrice : undefined,
      featured: query.featured,
      sort,
      page: query.page ?? 1,
      limit: query.limit ?? 12,
      view,
    },
    scope: 'customer',
    signal: query.signal,
  })

  let items: Product[]
  if (view === 'card') {
    items = (res.data as ApiProductCardResponse[]).map(mapApiProductCard)
  } else {
    items = (res.data as ApiProductResponse[]).map(mapApiProduct)
    upsertCatalogProducts(items)
  }

  return {
    items,
    total: res.pagination.total,
    totalPages: Math.max(1, res.pagination.totalPages),
    page: res.pagination.page,
    limit: res.pagination.limit,
  }
}

/**
 * Searches active storefront products through `GET /api/products?q=...`.
 */
export async function searchStorefrontProducts(
  query: string,
  signal?: AbortSignal,
  limit: number = 24,
  /** Header search tabs: product type and (jerseys / shoes) gender. */
  filters: { type?: ProductType; gender?: JerseySizeType } = {}
): Promise<Product[]> {
  const trimmed = query.trim()
  // Without words, only a chosen category is browsed.
  if (!trimmed && !filters.type) return []
  const result = await fetchStorefrontProducts({
    q: trimmed || undefined,
    type: filters.type,
    gender: filters.gender,
    page: 1,
    limit,
    view: 'card',
    signal,
  })
  return result.items
}

/**
 * The newest active products of one type (`GET /api/products?type=…&sort=newest&limit=…`):
 * sorted by the server by creation date, newest first, and limited to `limit`
 * (one page; never the whole catalogue).
 */
export async function fetchLatestStorefrontProducts(
  type: ProductType,
  limit: number,
  signal?: AbortSignal
): Promise<Product[]> {
  const result = await fetchStorefrontProducts({
    type,
    sort: 'newest',
    page: 1,
    limit,
    view: 'card',
    signal,
  })
  return result.items.slice(0, limit)
}

/**
 * Fetches related active products from `GET /api/products` excluding the current slug.
 */
export async function fetchRelatedStorefrontProducts(
  type: ProductType,
  excludeSlug: string,
  signal?: AbortSignal,
  limit: number = 6,
  category?: string
): Promise<Product[]> {
  const load = async (inCategory?: string) => {
    const result = await fetchStorefrontProducts({
      type,
      category: inCategory,
      page: 1,
      limit: Math.min(100, limit + 4),
      sort: 'featured',
      view: 'card',
      signal,
    })
    return result.items.filter((p) => p.slug !== excludeSlug)
  }
  const related = category ? await load(category) : []
  if (related.length < limit) {
    const seen = new Set(related.map((p) => p.slug))
    related.push(...(await load()).filter((p) => !seen.has(p.slug)))
  }
  return related.slice(0, limit)
}

/**
 * Returns the full catalog product array for a given type.
 * Use this in page components and hooks instead of importing
 * directly from catalogData or jerseys/shoes data files.
 */
export function getCatalogProducts(type: ProductType): Product[] {
  const source: Product[] = getProductsByType(type)
  return source.filter(isProductAvailable)
}

export interface ProductFilterOptions {
  category?: string
  team?: string | string[]
  season?: string | string[]
  size?: string | string[]
  color?: string | string[]
  brand?: string | string[]
  type?: string | string[]
  price?: string
  [key: string]: string | string[] | number | undefined
}

export type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest'

export interface PaginatedResult<T> {
  items: T[]
  total: number
  totalPages: number
  page: number
  limit: number
}

/**
 * Combined and deduplicated list of all products across the catalog.
 * Used by search and findProductBySlug.
 */
export const allSearchableProducts: Product[] = allProducts

/**
 * Find single product across both catalog datasets by slug
 */
export function findProductBySlug(slug: string): Product | undefined {
  const product = getProductBySlug(slug)
  return product && isProductAvailable(product) ? product : undefined
}

/**
 * True when a product with this slug exists in the catalog, INCLUDING blocked
 * products. Use only to decide whether a saved cart/wishlist entry should be
 * kept (blocked entries are hidden, not deleted, so they return on unblock).
 */
export function productSlugExists(slug: string): boolean {
  return Boolean(getProductBySlug(slug))
}

/**
 * Normalize string for search: lowercase, remove accents, normalize Arabic alef, teh marbuta, etc.
 */
export function normalizeSearchText(text: string): string {
  if (!text) return ''
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ة]/g, 'ه')
    .replace(/[ى]/g, 'ي')
    .replace(/[ـ]/g, '')
    .trim()
}

/**
 * Dynamically search products by product names, team names, brands, categories, or keywords.
 * Supports both English and Arabic queries.
 */
export function searchProducts(
  query: string,
  _lang: string = 'en',
  limit: number = 24
): Product[] {
  if (!query || !query.trim()) return []
  const normalizedQuery = normalizeSearchText(query)
  const queryTokens = normalizedQuery.split(/\s+/).filter(Boolean)
  if (queryTokens.length === 0) return []

  const scored: { product: Product; score: number }[] = []

  for (const product of allSearchableProducts) {
    if (!isProductAvailable(product)) continue
    const nameEn = normalizeSearchText(product.name || '')
    const localizedAr = getLocalizedProduct(product, 'ar')
    const nameAr = normalizeSearchText(localizedAr.name || '')
    const team = normalizeSearchText(product.team || '')
    const brand = normalizeSearchText(product.brand || '')
    const brandOrTeam = normalizeSearchText(product.brandOrTeam || '')
    const categoryEn = normalizeSearchText(product.category || '')
    const categoriesEn = normalizeSearchText((product.categories || []).join(' '))
    const categoryAr = normalizeSearchText(getLocalizedCategory(product.category || '', 'ar'))
    const productType = product.productType
    const productTypeTerms = SEARCH_TYPE_TERMS[productType] ?? ''
    const color = normalizeSearchText(`${product.color || ''} ${product.colorFamily || ''}`)
    const sku = normalizeSearchText(product.sku || '')
    const desc = normalizeSearchText(product.description || '')

    let aliases = ''
    const teamLower = (product.team || '').toLowerCase()
    const nameLower = (product.name || '').toLowerCase()

    if (teamLower.includes('barcelona') || nameLower.includes('barcelona')) {
      aliases += ' barca barça fcb برشلونة بارسا'
    }
    if (teamLower.includes('real madrid') || nameLower.includes('real madrid')) {
      aliases += ' rm madrid ريال مدريد'
    }
    if (teamLower.includes('manchester') || nameLower.includes('manchester')) {
      aliases += ' mufc man utd manchester united مانشستر يونايتد'
    }
    if (teamLower.includes('paris') || teamLower.includes('psg') || nameLower.includes('psg')) {
      aliases += ' psg paris saint germain باريس سان جيرمان'
    }
    if (teamLower.includes('miami') || nameLower.includes('miami')) {
      aliases += ' miami messi inter miami ميامي ميسي انتر ميامي'
    }
    if (teamLower.includes('nassr') || nameLower.includes('nassr')) {
      aliases += ' nassr ronaldo al nassr النصر رونالدو'
    }
    if (teamLower.includes('milan') || nameLower.includes('milan')) {
      aliases += ' ac milan ميلان اسي ميلان'
    }
    if (teamLower.includes('germany') || nameLower.includes('germany')) {
      aliases += ' germany deutschland المانيا'
    }
    if (teamLower.includes('atlas') || nameLower.includes('atlas')) {
      aliases += ' morocco maroc المغرب اسود الاطلس'
    }
    if (teamLower.includes('azzurri') || nameLower.includes('azzurri')) {
      aliases += ' italy italia ايطاليا ازوري'
    }

    if (product.productType === 'shoe') {
      const catLower = (product.category || '').toLowerCase()
      if (catLower.includes('sneaker') || nameLower.includes('sneaker')) {
        aliases += ' sneakers sneaker سنيكرز'
      }
      if (catLower.includes('loafer') || nameLower.includes('loafer')) {
        aliases += ' loafers loafer لوفر'
      }
      if (
        catLower.includes('formal') ||
        nameLower.includes('oxford') ||
        nameLower.includes('derby') ||
        nameLower.includes('monk')
      ) {
        aliases += ' formal dress shoes كلاسيك رسمي اوكسفورد'
      }
    }

    const normalizedAliases = normalizeSearchText(aliases)
    const corpus = `${nameEn} ${nameAr} ${team} ${brand} ${brandOrTeam} ${categoryEn} ${categoriesEn} ${categoryAr} ${productTypeTerms} ${color} ${sku} ${desc} ${normalizedAliases}`

    const isMatch = queryTokens.every((token) => corpus.includes(token))
    if (!isMatch) continue

    let score = 0
    if (nameEn === normalizedQuery || nameAr === normalizedQuery) {
      score += 150
    } else if (nameEn.startsWith(normalizedQuery) || nameAr.startsWith(normalizedQuery)) {
      score += 100
    } else if (nameEn.includes(normalizedQuery) || nameAr.includes(normalizedQuery)) {
      score += 80
    }

    if (team && (team === normalizedQuery || team.includes(normalizedQuery))) {
      score += 60
    }
    if (brand && (brand === normalizedQuery || brand.includes(normalizedQuery))) {
      score += 50
    }
    if (categoryEn.includes(normalizedQuery) || categoryAr.includes(normalizedQuery)) {
      score += 40
    }

    for (const token of queryTokens) {
      if (nameEn.includes(token) || nameAr.includes(token)) score += 25
      if (team.includes(token)) score += 20
      if (brand.includes(token)) score += 15
      if (categoryEn.includes(token) || categoryAr.includes(token)) score += 10
      if (normalizedAliases.includes(token)) score += 15
    }

    if (product.isFeatured || product.featured) {
      score += 3
    }

    scored.push({ product, score })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((s) => s.product)
}

// Moved to shared/ so Admin can use it without importing the storefront service.
export { getLocalizedProduct }

/**
 * Localize common category labels for display in Arabic.
 */
export function getLocalizedCategory(category: string, lang: string): string {
  if (!category) return category
  const lower = category.toLowerCase().trim()
  if (lang === 'ar') {
    if (lower === 'club' || lower === 'club-jerseys' || lower === 'club jerseys') return 'قمصان الأندية'
    if (lower === 'national' || lower === 'national-jerseys' || lower === 'national-teams' || lower === 'national team jerseys') return 'قمصان المنتخبات'
    if (lower === 'retro' || lower === 'retro-jerseys' || lower === 'retro jerseys' || lower === 'retro & classic' || lower === 'retro-classic') return 'قمصان كلاسيكية'
    if (lower === 'special' || lower === 'special-collections' || lower === 'special collections' || lower === 'special-editions' || lower === 'special editions') return 'مجموعات خاصة'
    if (lower === 'training' || lower === 'training jerseys' || lower === 'training kits' || lower === 'training-kits' || lower === 'training-jerseys') return 'قمصان التدريب'
    if (lower === 'kids' || lower === 'kids jerseys' || lower === 'kids-jerseys') return 'قمصان الأطفال'
    if (lower === 'new-season' || lower === 'new-season-jerseys' || lower === 'new season') return 'الموسم الجديد'
    if (lower === 'matchday' || lower === 'matchday-jerseys') return 'قمصان المباريات'
    if (lower === 'heritage' || lower === 'heritage-jerseys') return 'تراثي'
    if (lower === 'goalkeeper' || lower === 'goalkeeper-jerseys') return 'حراس المرمى'
    if (lower === 'limited') return 'إصدار محدود'
    if (lower === 'sneakers' || lower === 'casual-sneakers') return 'سنيكرز'
    if (lower === 'loafers' || lower === 'luxury-loafers') return 'لوفر'
    if (lower === 'casual' || lower === 'casual-shoes' || lower === 'casual shoes' || lower === 'urban' || lower === 'urban-casual') return 'أحذية كاجوال'
    if (lower === 'formal' || lower === 'formal-shoes' || lower === 'formal shoes') return 'أحذية رسمية'
    if (lower === 'leather' || lower === 'leather classics' || lower === 'leather-classics' || lower === 'leather-shoes') return 'أحذية جلدية'
    if (lower === 'new-arrivals' || lower === 'new-arrivals-shoes' || lower === 'shoes-new-arrivals') return 'وصل حديثاً'
    if (lower === 'minimalist' || lower === 'minimalist-shoes') return 'أحذية مينيمالية'
    if (lower === 'running' || lower === 'running-shoes') return 'أحذية ركض'
    if (lower === 'boots') return 'بوت'
    if (lower === 'track order') return 'تتبع الطلب'
    return category
  }

  const enMap: Record<string, string> = {
    club: 'Club Jerseys',
    'club-jerseys': 'Club Jerseys',
    national: 'National Jerseys',
    'national-jerseys': 'National Jerseys',
    'national-teams': 'National Jerseys',
    retro: 'Retro Jerseys',
    'retro-jerseys': 'Retro Jerseys',
    'retro-classic': 'Retro Jerseys',
    special: 'Special Editions',
    'special-collections': 'Special Editions',
    'special-editions': 'Special Editions',
    kids: 'Kids Jerseys',
    'kids-jerseys': 'Kids Jerseys',
    'new-season': 'New Season',
    'new-season-jerseys': 'New Season',
    matchday: 'Matchday Kits',
    'matchday-jerseys': 'Matchday Kits',
    heritage: 'Heritage Kits',
    'heritage-jerseys': 'Heritage Kits',
    goalkeeper: 'Goalkeeper Jerseys',
    'goalkeeper-jerseys': 'Goalkeeper Jerseys',
    limited: 'Limited Edition',
    training: 'Training Kits',
    'training-kits': 'Training Kits',
    'training-jerseys': 'Training Kits',
    sneakers: 'Sneakers',
    'casual-sneakers': 'Sneakers',
    loafers: 'Loafers',
    'luxury-loafers': 'Loafers',
    casual: 'Casual Shoes',
    'casual-shoes': 'Casual Shoes',
    'urban-casual': 'Casual Shoes',
    formal: 'Formal Shoes',
    'formal-shoes': 'Formal Shoes',
    leather: 'Leather Classics',
    'leather-classics': 'Leather Classics',
    'leather-shoes': 'Leather Classics',
    'new-arrivals': 'New Arrivals',
    'new-arrivals-shoes': 'New Arrivals',
    'shoes-new-arrivals': 'New Arrivals',
    minimalist: 'Minimalist Shoes',
    'minimalist-shoes': 'Minimalist Shoes',
    running: 'Running Shoes',
    'running-shoes': 'Running Shoes',
    boots: 'Boots',
  }
  return enMap[lower] || category
}


