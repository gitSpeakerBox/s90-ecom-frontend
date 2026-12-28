import { ApiError, apiRequest, errorMessage } from '../../shared/api/client'
import {
  mapApiProduct,
  type ApiDataResponse,
  type ApiPaginatedResponse,
  type ApiProductResponse,
} from '../../shared/api/productMapper'
import { allProducts, getProductsByType, replaceCatalog, upsertCatalogProducts } from '../../shared/data/products'
import { CLOTHES_SIZES, JERSEY_LETTER_SIZES as SHARED_LETTER_SIZES } from '../../shared/types/product'
import type {
  JerseySize,
  JerseySizeType,
  Product,
  ProductType,
} from '../../shared/types/product'
import { isProductBlocked } from '../../shared/services/productAvailability'
import { getBadgeById, getBadgeByName, listBadges } from '../../shared/services/badgeService'
import type { BadgeDefinition } from '../../shared/types/badge'
import {
  allowsNameNumber,
  authenticOptionFor,
  isSizeAvailable,
  shortsOptionFor,
  stadiumOffered,
  trackOptionFor,
} from '../../shared/services/productOptions'
import { getLocalizedProduct } from '../../shared/services/productLocalization'
import { isCollectionActive } from '../../shared/services/collectionAvailability'
import { categoryConfigsOfType } from '../../shared/services/categoryService'
import { collectionName } from './collectionAdminService'
import { slugify } from '../utils/format'

/**
 * Admin adapter for the backend Product API (`/api/admin/products`).
 *
 * Products, status changes (block/unblock), and Cloudinary images are persisted
 * in MongoDB + Cloudinary through the centralized API client.
 */

const OBJECT_ID_RE = /^[a-f\d]{24}$/i

export function listProducts(): Product[] {
  return allProducts
}

/** Products per page of the catalogue load (the API's maximum). */
const ADMIN_PAGE_SIZE = 100
/** Pages of the catalogue requested at the same time after the first one. */
const ADMIN_PAGE_CONCURRENCY = 4

/**
 * Loads every admin product (all statuses) from MongoDB and refreshes the catalog store.
 *
 * The Admin still needs the whole catalogue in memory: the Products table sorts by
 * name, type, category and status and counts blocked / draft products, Categories
 * counts products, Manual Order searches by team or brand, and new slugs / SKUs are
 * checked against every product — the API sorts only by newest / featured / price
 * and has no counts per status. What is done here: page 1 tells how many pages
 * there are, the others are requested a few at a time instead of one after
 * another, kept in page order, and a product seen on two pages (a product added
 * while loading shifts the pages) is kept once.
 */
export async function fetchAdminProducts(): Promise<Product[]> {
  const loadPage = (page: number) =>
    apiRequest<ApiPaginatedResponse<ApiProductResponse>>('/api/admin/products', {
      query: { page, limit: ADMIN_PAGE_SIZE, sort: 'newest' },
      scope: 'admin',
    })

  const first = await loadPage(1)
  const totalPages = Math.max(1, first.pagination.totalPages)
  const pages: ApiProductResponse[][] = [first.data]
  const rest = Array.from({ length: totalPages - 1 }, (_, i) => i + 2)
  for (let i = 0; i < rest.length; i += ADMIN_PAGE_CONCURRENCY) {
    const batch = await Promise.all(rest.slice(i, i + ADMIN_PAGE_CONCURRENCY).map(loadPage))
    pages.push(...batch.map((res) => res.data))
  }

  const seen = new Set<string>()
  const collected: Product[] = []
  for (const item of pages.flat()) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    collected.push(withCategoryNames(mapApiProduct(item)))
  }

  replaceCatalog(collected, { loaded: true })
  return collected
}

/**
 * Admin responses carry only category IDs: fill in the category name and slug
 * from the categories loaded from the backend (Products list, filters, search).
 */
function withCategoryNames(p: Product): Product {
  const configs = (p.categoryIds ?? [])
    .map((id) => categoryConfigsOfType(p.productType).find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
  if (configs.length === 0) return p
  const names = configs.map((c) => collectionName(c, 'en'))
  return { ...p, category: names[0], categories: names, categorySlug: configs[0].slug } as Product
}

/**
 * Puts products returned by a search into the catalogue store, as the server
 * has them now, so pricing and options work for them straight away.
 */
export function adoptProducts(items: ApiProductResponse[]): Product[] {
  const products = items.map((item) => withCategoryNames(mapApiProduct(item)))
  upsertCatalogProducts(products)
  return products
}

/** Product-level availability. Blocked products are hidden from the storefront. */
export function isBlocked(product: Product): boolean {
  return isProductBlocked(product)
}

/** Singular admin label per product type (explicit; no fallthrough). */
export const PRODUCT_TYPE_LABEL: Record<ProductType, 'Jersey' | 'Shoe' | 'Clothes'> = {
  jersey: 'Jersey',
  shoe: 'Shoe',
  clothes: 'Clothes',
}

export function productTypeLabel(product: Product): 'Jersey' | 'Shoe' | 'Clothes' {
  return PRODUCT_TYPE_LABEL[product.productType]
}

const isProductType = (value: string): value is ProductType => value === 'jersey' || value === 'shoe' || value === 'clothes'

/** Distinct category labels present on products of a type (Products page filter). */
export function categoriesFor(type: ProductType): string[] {
  const source: Product[] = getProductsByType(type)
  const set = new Set<string>()
  for (const p of source) {
    if (p.category) set.add(p.category)
    for (const c of p.categories as string[]) {
      if (c) set.add(c)
    }
  }
  return Array.from(set).sort()
}

/* ───────────────────────────── Form options ───────────────────────────── */

export const PRODUCT_TYPE_OPTIONS: { value: ProductType; label: string }[] = [
  { value: 'jersey', label: 'Jersey' },
  { value: 'shoe', label: 'Shoes' },
  { value: 'clothes', label: 'Clothes' },
]

/** Clothes sizes: the jersey letter sizes (XXS–4XL); the admin ticks the ones the product is sold in. Same list as the backend. */
export const CLOTHES_SIZE_OPTIONS: string[] = [...CLOTHES_SIZES]

/** Jersey size types (one per jersey). */
export const JERSEY_SIZE_TYPE_OPTIONS: { value: JerseySizeType; label: string }[] = [
  { value: 'men', label: 'Men’s' },
  { value: 'women', label: 'Women’s' },
  { value: 'kids', label: 'Kids’' },
]

const JERSEY_LETTER_SIZES: JerseySize[] = [...SHARED_LETTER_SIZES]
const KIDS_NUMERIC_SIZES = ['16', '18', '20', '22', '24', '26', '28'] satisfies JerseySize[]

/** Jersey sizes per size type, in display order (same lists as the backend). */
export const JERSEY_SIZES_BY_TYPE: Record<JerseySizeType, string[]> = {
  men: JERSEY_LETTER_SIZES,
  women: JERSEY_LETTER_SIZES,
  // Kids: the numeric kids' labels first, then the letter sizes.
  kids: [...KIDS_NUMERIC_SIZES, ...JERSEY_LETTER_SIZES],
}

/** Shoe sizes: numbers, optionally with one decimal (38, 42, 42.5). */
const SHOE_SIZE_PATTERN = /^\d{1,2}(\.\d)?$/

const byNumber = (a: string, b: string) => Number(a) - Number(b)

/** Shoe sizes offered as chips by default: every whole size from 30 to 60 (none ticked for a new product). */
export const SHOE_DEFAULT_SIZES: string[] = Array.from({ length: 31 }, (_, i) => String(30 + i))

/**
 * Sizes shown in the form: the jersey size type's list; for shoes the default
 * sizes 30–60 plus any other size the product has (custom half sizes such as
 * 42.5, or sizes saved earlier), sorted numerically; for clothes the jersey letter sizes (XXS–4XL).
 */
export function sizeOptionsFor(v: Pick<ProductFormValues, 'type' | 'sizeType' | 'sizes'>): string[] {
  if (v.type === 'jersey') return v.sizeType ? JERSEY_SIZES_BY_TYPE[v.sizeType] : []
  if (v.type === 'shoe') return [...new Set([...SHOE_DEFAULT_SIZES, ...v.sizes])].sort(byNumber)
  if (v.type === 'clothes') return CLOTHES_SIZE_OPTIONS
  return []
}

/**
 * Normalizes a typed shoe size ("42.0" → "42"): a whole or half size from 30 to 60.
 * `selected` are the sizes already selected for the product (a duplicate is refused).
 */
export function parseShoeSize(raw: string, selected: string[]): { size: string } | { error: string } {
  const value = raw.trim().replace(',', '.')
  if (!value) return { error: 'Enter a shoe size, e.g. 42 or 42.5.' }
  if (!/^\d{1,2}(\.[05]0?)?$/.test(value)) return { error: 'Use a whole or half size, e.g. 38, 42 or 42.5.' }
  const n = Number(value)
  if (n < 30 || n > 60) return { error: 'Shoe sizes go from 30 to 60.' }
  const size = String(n)
  if (selected.includes(size)) return { error: `Size ${size} is already selected.` }
  return { size }
}

export interface CategoryOption {
  value: string
  label: string
  active: boolean
}

/**
 * Categories of a product type from MongoDB (Admin › Categories), as
 * options whose value is the category's ObjectId. Inactive categories are
 * listed only when `keepId` is one (a product already assigned to it).
 */
export function productCategoryOptions(type: ProductType | '', keepId = ''): CategoryOption[] {
  if (!type) return []
  const configs = categoryConfigsOfType(type).filter((c) => isCollectionActive(c.slug) || c.id === keepId)
  const names = configs.map((c) => collectionName(c, 'en'))
  return configs.map((c, i) => ({
    value: c.id as string,
    label: names.indexOf(names[i]) === names.lastIndexOf(names[i]) ? names[i] : `${names[i]} (${c.slug})`,
    active: isCollectionActive(c.slug),
  }))
}

export function normalBadgeOptions(): BadgeDefinition[] {
  return listBadges('Normal Badge').filter((b) => OBJECT_ID_RE.test(b.id))
}

export function sponsorBadgeOptions(): BadgeDefinition[] {
  return listBadges('Sponsor Badge').filter((b) => OBJECT_ID_RE.test(b.id))
}

/** The product's category (MongoDB ID) when it is a known category of its type; '' otherwise. */
export function productCategoryId(p: Product): string {
  const id = p.categoryIds?.find((cid) => OBJECT_ID_RE.test(cid)) ?? ''
  return id && categoryConfigsOfType(p.productType).some((c) => c.id === id) ? id : ''
}

/* ───────────────────────────── Form values ───────────────────────────── */

export interface ProductFormImageItem {
  key: string
  previewUrl: string
  /** Existing Cloudinary publicId on the server (present for saved images and in-place replacements). */
  publicId?: string
  /** File selected in the browser to upload (new image or replacement). */
  file?: File
}

export interface ProductFormValues {
  name: string
  nameAr: string
  type: ProductType | ''
  /** Jerseys: men's, women's or kids' sizes; '' until chosen (unused for shoes and clothes). */
  sizeType: JerseySizeType | ''
  /** Shoes: men's, women's or kids' (optional; '' = none). Unused for jerseys and clothes. */
  gender: JerseySizeType | ''
  category: string
  description: string
  descriptionAr: string
  price: string
  sizes: string[]
  unavailableSizes: string[]
  images: ProductFormImageItem[]
  badge: string
  sponsorBadge: string
  nameNumber: boolean
  /** Extra price (QAR) for name & number printing; required when nameNumber is on. */
  nameNumberPrice: string
  /** Jersey versions: Stadium (default, product price) and Authentic (+ authenticPrice). */
  stadium: boolean
  authentic: boolean
  authenticPrice: string
  /** Jersey add-ons, each with its own price. */
  shorts: boolean
  shortsPrice: string
  track: boolean
  trackPrice: string
}

export type ProductFormErrors = Partial<Record<keyof ProductFormValues, string>>

export function emptyFormValues(): ProductFormValues {
  return {
    name: '',
    nameAr: '',
    type: '',
    sizeType: '',
    gender: '',
    category: '',
    description: '',
    descriptionAr: '',
    price: '',
    sizes: [],
    unavailableSizes: [],
    images: [],
    badge: '',
    sponsorBadge: '',
    nameNumber: false,
    nameNumberPrice: '',
    // New jerseys: Stadium is off until the admin enables it.
    stadium: false,
    authentic: false,
    authenticPrice: '',
    shorts: false,
    shortsPrice: '',
    track: false,
    trackPrice: '',
  }
}

/**
 * Values for a newly chosen type: category and size type cleared. Clothes start
 * like a jersey with a chosen size type: every letter size offered and available
 * (untick or mark unavailable as needed); jerseys wait for their size type, shoes start empty.
 */
export function valuesForType(values: ProductFormValues, type: ProductType | ''): ProductFormValues {
  return {
    ...values,
    type,
    sizeType: '',
    gender: '',
    category: '',
    sizes: type === 'clothes' ? [...CLOTHES_SIZE_OPTIONS] : [],
    unavailableSizes: [],
  }
}

/**
 * Values for a newly chosen jersey size type: Kids' → the kids' sizes 16–28,
 * Men's / Women's → the letter sizes; all offered and available (untick or mark unavailable as needed).
 */
export function valuesForSizeType(values: ProductFormValues, sizeType: JerseySizeType): ProductFormValues {
  const preset = sizeType === 'kids' ? KIDS_NUMERIC_SIZES : JERSEY_LETTER_SIZES
  return { ...values, sizeType, sizes: [...preset], unavailableSizes: [] }
}

/** The product's badges of one type, as saved badge IDs (from `badgeIds`; older data by name). */
function badgeIdsOfType(p: Product, type: BadgeDefinition['type']): string[] {
  return [...(p.badgeIds ?? []).map((id) => getBadgeById(id)), ...p.badges.map((name) => getBadgeByName(name))]
    .filter((b): b is BadgeDefinition => Boolean(b && b.type === type && OBJECT_ID_RE.test(b.id)))
    .map((b) => b.id)
}

/** Badge names on the product beyond the one Badge and one Sponsor Badge the form edits. */
export function extraBadgeNames(p: Product): string[] {
  const normal = badgeIdsOfType(p, 'Normal Badge')
  const sponsor = badgeIdsOfType(p, 'Sponsor Badge')
  const kept = new Set([normal[0], sponsor[0]].filter(Boolean))
  const extra = new Set<string>()
  for (const id of p.badgeIds ?? []) {
    const b = getBadgeById(id)
    if (b && !kept.has(b.id)) extra.add(b.name)
  }
  for (const name of p.badges) {
    const b = getBadgeByName(name)
    if (!b || !kept.has(b.id)) extra.add(b?.name ?? name)
  }
  return [...extra]
}

export function toFormValues(p: Product): ProductFormValues {
  const ar = getLocalizedProduct(p, 'ar')
  const sizes = (p.availableSizes as (string | number)[]).map(String)
  const shorts = shortsOptionFor(p)
  const track = trackOptionFor(p)
  const authentic = authenticOptionFor(p)
  const assets = p.imageAssets ?? p.images.map((url) => ({ url, publicId: '' }))
  return {
    name: p.name,
    nameAr: p.nameAr || (ar.name !== p.name ? ar.name : ''),
    type: p.productType,
    sizeType: p.productType === 'jersey' ? (p.sizeType ?? 'men') : '',
    gender: p.productType === 'shoe' ? (p.gender ?? '') : '',
    category: productCategoryId(p),
    description: p.description,
    descriptionAr: p.descriptionAr || (ar.description && ar.description !== p.description ? ar.description : ''),
    price: String(p.price),
    sizes,
    unavailableSizes: sizes.filter((s) => !isSizeAvailable(p, s)),
    images: assets.map((asset, i) => ({
      key: asset.publicId ? `asset-${asset.publicId}` : `img-${i}-${asset.url.slice(-16)}`,
      previewUrl: asset.url,
      ...(asset.publicId ? { publicId: asset.publicId } : {}),
    })),
    badge: badgeIdsOfType(p, 'Normal Badge')[0] ?? '',
    sponsorBadge: badgeIdsOfType(p, 'Sponsor Badge')[0] ?? '',
    nameNumber: allowsNameNumber(p),
    nameNumberPrice: allowsNameNumber(p) && p.productType === 'jersey' && p.nameNumberPrice ? String(p.nameNumberPrice) : '',
    stadium: p.productType === 'jersey' ? stadiumOffered(p) : true,
    authentic: Boolean(authentic),
    authenticPrice: authentic ? String(authentic.price) : '',
    shorts: Boolean(shorts),
    shortsPrice: shorts ? String(shorts.price) : '',
    track: Boolean(track),
    trackPrice: track ? String(track.price) : '',
  }
}

/* ───────────────────────────── Validation ───────────────────────────── */

export const PRODUCT_NAME_MAX = 120
export const MAX_PRODUCT_IMAGES = 12
export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const PRODUCT_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/avif'] as const

const ARABIC_LETTERS = /\p{Script=Arabic}/u
const PRICE_PATTERN = /^\d+(\.\d{1,2})?$/

function priceError(raw: string, label: string): string | undefined {
  const value = raw.trim()
  if (!value) return `Enter the ${label}.`
  if (!PRICE_PATTERN.test(value)) return 'Use numbers only, with up to 2 decimals (e.g. 249 or 249.50).'
  const n = Number(value)
  if (!(n > 0)) return 'The price must be greater than 0.'
  if (n > 100_000) return 'The price must be QAR 100,000 or less.'
  return undefined
}

export function validateProduct(v: ProductFormValues): ProductFormErrors {
  const e: ProductFormErrors = {}
  const name = v.name.trim()
  const nameAr = v.nameAr.trim()
  if (!name) e.name = 'Enter the product name in English.'
  else if (name.length > PRODUCT_NAME_MAX) e.name = `Use ${PRODUCT_NAME_MAX} characters or fewer.`
  if (!nameAr) e.nameAr = 'Enter the product name in Arabic.'
  else if (nameAr.length > PRODUCT_NAME_MAX) e.nameAr = `Use ${PRODUCT_NAME_MAX} characters or fewer.`
  else if (!ARABIC_LETTERS.test(nameAr)) e.nameAr = 'Use Arabic characters for the Arabic name.'
  if (!isProductType(v.type)) e.type = 'Choose the product type.'
  else {
    // A category is required; the list holds the type's active categories from MongoDB.
    const catOptions = productCategoryOptions(v.type, v.category)
    if (catOptions.length === 0) e.category = 'Add a category for this product type in Admin › Categories first.'
    else if (!v.category) e.category = 'Choose a category.'
    else if (!catOptions.some((c) => c.value === v.category)) e.category = 'Choose a category for this product type.'
    if (v.type === 'jersey' && !v.sizeType) e.sizeType = 'Choose Men’s, Women’s or Kids’ sizes.'
    const options = sizeOptionsFor(v)
    const offered = v.sizes.filter((s) => options.includes(s))
    if (v.type === 'shoe' && v.sizes.some((s) => !SHOE_SIZE_PATTERN.test(s))) e.sizes = 'Shoe sizes must be numbers, e.g. 38, 42 or 42.5.'
    else if (v.type === 'clothes' && v.sizes.some((s) => !CLOTHES_SIZE_OPTIONS.includes(s))) e.sizes = `Clothes sizes are ${CLOTHES_SIZE_OPTIONS.join(', ')}.`
    else if (offered.length === 0) e.sizes = v.type === 'shoe' ? 'Add at least one shoe size.' : 'Select at least one size.'
    else if (offered.every((s) => v.unavailableSizes.includes(s))) e.sizes = 'At least one selected size must be available.'
  }
  if (v.descriptionAr.trim()) {
    if (!ARABIC_LETTERS.test(v.descriptionAr)) e.descriptionAr = 'Use Arabic characters for the Arabic description.'
    if (!v.description.trim()) e.description = 'Enter the English description as well, or clear the Arabic description.'
  }
  const price = priceError(v.price, 'price')
  if (price) e.price = price
  if (v.images.length === 0) e.images = 'Add at least one product image.'
  else if (v.images.length > MAX_PRODUCT_IMAGES) e.images = `Use up to ${MAX_PRODUCT_IMAGES} images.`
  if (v.badge && getBadgeById(v.badge)?.type !== 'Normal Badge') e.badge = 'Choose a badge from the list.'
  if (v.sponsorBadge && getBadgeById(v.sponsorBadge)?.type !== 'Sponsor Badge') e.sponsorBadge = 'Choose a sponsor badge from the list.'
  if (v.type === 'jersey') {
    if (v.nameNumber) {
      const nameNumber = priceError(v.nameNumberPrice, 'Name & Number price')
      if (nameNumber) e.nameNumberPrice = nameNumber
    }
    if (v.authentic) {
      const authentic = priceError(v.authenticPrice, 'Authentic price')
      if (authentic) e.authenticPrice = authentic
    }
    if (v.shorts) {
      const shorts = priceError(v.shortsPrice, 'shorts price')
      if (shorts) e.shortsPrice = shorts
    }
    if (v.track) {
      const track = priceError(v.trackPrice, 'track price')
      if (track) e.trackPrice = track
    }
  }
  return e
}

export function hasProductErrors(e: ProductFormErrors): boolean {
  return Object.values(e).some(Boolean)
}

/* ───────────────────────────── API payloads ───────────────────────────── */

function buildSlug(name: string, suffix = ''): string {
  const raw = slugify(name) || 'product'
  const cleanSuffix = suffix ? `-${suffix}` : ''
  const maxBase = Math.max(1, 120 - cleanSuffix.length)
  const trimmedBase = raw.slice(0, maxBase).replace(/-+$/, '') || 'product'
  return `${trimmedBase}${cleanSuffix}`
}

function buildSku(slug: string, suffix = ''): string {
  const cleanSuffix = suffix ? `-${suffix.toUpperCase()}` : ''
  const maxBase = Math.max(1, 64 - 4 - cleanSuffix.length)
  const body = slug.toUpperCase().slice(0, maxBase).replace(/-+$/, '') || 'ITEM'
  return `ADM-${body}${cleanSuffix}`
}

function uniqueSlug(name: string): string {
  const base = buildSlug(name)
  if (!allProducts.some((p) => p.slug === base)) return base
  let i = 2
  while (allProducts.some((p) => p.slug === buildSlug(name, String(i)))) i += 1
  return buildSlug(name, String(i))
}

function uniqueSku(slug: string): string {
  const base = buildSku(slug)
  if (!allProducts.some((p) => p.sku.toUpperCase() === base)) return base
  let i = 2
  while (allProducts.some((p) => p.sku.toUpperCase() === buildSku(slug, String(i)))) i += 1
  return buildSku(slug, String(i))
}

function roundMoney(raw: string): number {
  return Math.round(Number(raw.trim()) * 100) / 100
}

function buildVariantsPayload(
  type: ProductType,
  v: ProductFormValues,
  existingProduct?: Product
) {
  const offered = sizeOptionsFor({ type, sizeType: v.sizeType, sizes: v.sizes }).filter((s) => v.sizes.includes(s))
  const existingMap =
    existingProduct && existingProduct.productType === type
      ? new Map(existingProduct.variants.map((item) => [String(item.size), item]))
      : null

  return offered.map((size) => {
    const prev = existingMap?.get(size)
    return {
      size,
      isAvailable: !v.unavailableSizes.includes(size),
      ...(prev?.sku ? { sku: prev.sku } : {}),
      ...(prev && 'chestInches' in prev && prev.chestInches ? { chestInches: prev.chestInches } : {}),
      ...(prev && 'sizeUs' in prev && prev.sizeUs !== undefined ? { sizeUs: prev.sizeUs } : {}),
      ...(prev && 'sizeUk' in prev && prev.sizeUk !== undefined ? { sizeUk: prev.sizeUk } : {}),
      ...(prev && 'width' in prev && prev.width ? { width: prev.width } : {}),
    }
  })
}

function buildCustomizationPayload(type: ProductType, v: ProductFormValues) {
  if (type === 'shoe' || type === 'clothes') {
    // Jersey options do not apply to shoes or clothes.
    return {
      nameNumber: { enabled: false, price: 0 },
      stadium: { enabled: false },
      authenticVersion: { enabled: false, price: 0 },
      shorts: { enabled: false, price: 0 },
      track: { enabled: false, price: 0 },
    }
  }
  if (type !== 'jersey') throw new Error('Choose the product type.')
  return {
    // The price the admin entered (validated again by the backend).
    nameNumber: {
      enabled: v.nameNumber,
      price: v.nameNumber ? roundMoney(v.nameNumberPrice) : 0,
    },
    stadium: { enabled: v.stadium },
    authenticVersion: {
      enabled: v.authentic,
      price: v.authentic ? roundMoney(v.authenticPrice) : 0,
    },
    shorts: {
      enabled: v.shorts,
      price: v.shorts ? roundMoney(v.shortsPrice) : 0,
    },
    track: {
      enabled: v.track,
      price: v.track ? roundMoney(v.trackPrice) : 0,
    },
  }
}

function buildDescriptionPayload(v: ProductFormValues, forUpdate: boolean) {
  const en = v.description.trim()
  const ar = v.descriptionAr.trim()
  if (!en) return forUpdate ? null : undefined
  return ar ? { en, ar } : { en }
}

function createFormDataForProduct(payload: Record<string, unknown>, files: File[]): FormData {
  const formData = new FormData()
  formData.append('data', JSON.stringify(payload))
  for (const file of files) {
    formData.append('images', file)
  }
  return formData
}

/** Creates a product in MongoDB with its images uploaded to Cloudinary. */
export async function createAdminProduct(v: ProductFormValues): Promise<Product> {
  const type = v.type as ProductType
  const slug = uniqueSlug(v.name)
  const sku = uniqueSku(slug)
  const files = v.images.map((item) => item.file).filter((f): f is File => Boolean(f))
  if (files.length === 0) {
    throw new Error('Add at least one product image.')
  }

  // Required: validateProduct only passes with a real category ID.
  if (!OBJECT_ID_RE.test(v.category)) throw new Error('Choose a category.')
  const categoryIds = [v.category]
  const badgeIds = [v.badge, v.sponsorBadge].filter((id) => OBJECT_ID_RE.test(id))
  const description = buildDescriptionPayload(v, false)

  const buildPayload = (nextSlug: string, nextSku: string) => ({
    type,
    ...(type === 'jersey' ? { sizeType: v.sizeType } : {}),
    ...(type === 'shoe' && v.gender ? { gender: v.gender } : {}),
    status: 'active',
    slug: nextSlug,
    sku: nextSku,
    name: { en: v.name.trim(), ar: v.nameAr.trim() },
    ...(description ? { description } : {}),
    categoryIds,
    badgeIds,
    variants: buildVariantsPayload(type, v),
    price: roundMoney(v.price),
    customization: buildCustomizationPayload(type, v),
  })

  try {
    const res = await apiRequest<ApiDataResponse<ApiProductResponse>>('/api/admin/products', {
      method: 'POST',
      body: createFormDataForProduct(buildPayload(slug, sku), files),
      scope: 'admin',
    })
    return mapApiProduct(res.data)
  } catch (err) {
    if (err instanceof ApiError && err.status === 409 && (err.code === 'SLUG_TAKEN' || err.code === 'SKU_TAKEN')) {
      const salt = Date.now().toString(36).slice(-4)
      const retrySlug = buildSlug(v.name, salt)
      const retrySku = buildSku(retrySlug)
      const retryRes = await apiRequest<ApiDataResponse<ApiProductResponse>>('/api/admin/products', {
        method: 'POST',
        body: createFormDataForProduct(buildPayload(retrySlug, retrySku), files),
        scope: 'admin',
      })
      return mapApiProduct(retryRes.data)
    }
    throw err
  }
}

async function appendProductImages(productId: string, files: File[]): Promise<ApiProductResponse> {
  const formData = new FormData()
  for (const file of files) {
    formData.append('images', file)
  }
  const res = await apiRequest<ApiDataResponse<ApiProductResponse>>(
    `/api/admin/products/${encodeURIComponent(productId)}/images`,
    { method: 'POST', body: formData, scope: 'admin' }
  )
  return res.data
}

async function replaceServerProductImage(
  productId: string,
  publicId: string,
  file: File
): Promise<ApiProductResponse> {
  const formData = new FormData()
  formData.append('publicId', publicId)
  formData.append('image', file)
  const res = await apiRequest<ApiDataResponse<ApiProductResponse>>(
    `/api/admin/products/${encodeURIComponent(productId)}/images`,
    { method: 'PUT', body: formData, scope: 'admin' }
  )
  return res.data
}

async function removeServerProductImage(productId: string, publicId: string): Promise<ApiProductResponse> {
  const res = await apiRequest<ApiDataResponse<ApiProductResponse>>(
    `/api/admin/products/${encodeURIComponent(productId)}/images`,
    {
      method: 'DELETE',
      query: { publicId },
      scope: 'admin',
    }
  )
  return res.data
}

async function reorderServerProductImages(productId: string, publicIds: string[]): Promise<ApiProductResponse> {
  const res = await apiRequest<ApiDataResponse<ApiProductResponse>>(
    `/api/admin/products/${encodeURIComponent(productId)}/images/order`,
    {
      method: 'PATCH',
      body: { publicIds },
      scope: 'admin',
    }
  )
  return res.data
}

/**
 * Updates product fields and synchronizes Cloudinary images (replace, add,
 * remove, reorder) against the backend product endpoints.
 */
export async function updateAdminProduct(product: Product, v: ProductFormValues): Promise<Product> {
  const type = v.type as ProductType
  const description = buildDescriptionPayload(v, true)

  const patch: Record<string, unknown> = {
    type,
    // Jerseys keep their size type; shoes and clothes have none (null clears it).
    sizeType: type === 'jersey' ? v.sizeType : null,
    // Shoes keep their gender (optional); jerseys and clothes have none (null clears it).
    gender: type === 'shoe' && v.gender ? v.gender : null,
    name: { en: v.name.trim(), ar: v.nameAr.trim() },
    description,
    variants: buildVariantsPayload(type, v, product),
    price: roundMoney(v.price),
    customization: buildCustomizationPayload(type, v),
  }

  if (!OBJECT_ID_RE.test(v.category)) throw new Error('Choose a category.')
  patch.categoryIds = [v.category]
  if (normalBadgeOptions().length > 0 || sponsorBadgeOptions().length > 0) {
    patch.badgeIds = [v.badge, v.sponsorBadge].filter((id) => OBJECT_ID_RE.test(id))
  }

  const patchRes = await apiRequest<ApiDataResponse<ApiProductResponse>>(
    `/api/admin/products/${encodeURIComponent(product.id)}`,
    {
      method: 'PATCH',
      body: patch,
      scope: 'admin',
    }
  )
  let latest = patchRes.data

  const originalPublicIds = (product.imageAssets ?? [])
    .map((a) => a.publicId)
    .filter((id): id is string => Boolean(id))

  const slots = v.images.map((item) => ({ ...item }))

  // 1. Replace any existing image slot that has a new file (avoids LAST_IMAGE on 1-image active products).
  for (const slot of slots) {
    if (!slot.publicId || !slot.file) continue
    const prevIdx = latest.images.findIndex((img) => img.publicId === slot.publicId)
    latest = await replaceServerProductImage(product.id, slot.publicId, slot.file)
    const replaced = prevIdx >= 0 ? latest.images[prevIdx] : undefined
    slot.publicId = replaced?.publicId ?? slot.publicId
    slot.file = undefined
  }

  // 2. Delete removed existing images & upload new images without ever dropping active images to 0 or exceeding 12.
  const keptPublicIds = new Set(slots.map((s) => s.publicId).filter((id): id is string => Boolean(id)))
  const removedPublicIds = originalPublicIds.filter((pid) => !keptPublicIds.has(pid))
  const newSlots = slots.filter((s) => !s.publicId && Boolean(s.file))

  const assignAddedIds = (addedCount: number, targetSlots: typeof slots, updated: ApiProductResponse) => {
    const addedAssets = updated.images.slice(-addedCount)
    targetSlots.forEach((slot, idx) => {
      slot.publicId = addedAssets[idx]?.publicId
      slot.file = undefined
    })
  }

  if (keptPublicIds.size === 0 && newSlots.length > 0) {
    // Keep one old image until at least one new image is uploaded, then delete it.
    for (const pid of removedPublicIds.slice(1)) {
      latest = await removeServerProductImage(product.id, pid)
    }
    const firstBatchCount = Math.min(newSlots.length, MAX_PRODUCT_IMAGES - latest.images.length)
    if (firstBatchCount > 0) {
      const firstBatch = newSlots.slice(0, firstBatchCount)
      latest = await appendProductImages(
        product.id,
        firstBatch.map((s) => s.file!)
      )
      assignAddedIds(firstBatchCount, firstBatch, latest)
    }
    if (removedPublicIds[0]) {
      latest = await removeServerProductImage(product.id, removedPublicIds[0])
    }
    if (firstBatchCount < newSlots.length) {
      const remaining = newSlots.slice(firstBatchCount)
      latest = await appendProductImages(
        product.id,
        remaining.map((s) => s.file!)
      )
      assignAddedIds(remaining.length, remaining, latest)
    }
  } else {
    for (const pid of removedPublicIds) {
      latest = await removeServerProductImage(product.id, pid)
    }
    if (newSlots.length > 0) {
      latest = await appendProductImages(
        product.id,
        newSlots.map((s) => s.file!)
      )
      assignAddedIds(newSlots.length, newSlots, latest)
    }
  }

  // 3. Reorder if the user moved images around.
  const desiredOrder = slots.map((s) => s.publicId).filter((id): id is string => Boolean(id))
  const serverOrder = latest.images.map((img) => img.publicId).filter((id): id is string => Boolean(id))
  const orderMatches =
    desiredOrder.length === serverOrder.length && desiredOrder.every((id, idx) => id === serverOrder[idx])
  if (desiredOrder.length > 0 && !orderMatches && desiredOrder.length === serverOrder.length) {
    latest = await reorderServerProductImages(product.id, desiredOrder)
  }

  return mapApiProduct(latest)
}

export async function setAdminProductStatus(
  product: Product,
  status: 'active' | 'blocked' | 'draft'
): Promise<Product> {
  const res = await apiRequest<ApiDataResponse<ApiProductResponse>>(
    `/api/admin/products/${encodeURIComponent(product.id)}/status`,
    {
      method: 'PATCH',
      body: { status },
      scope: 'admin',
    }
  )
  return mapApiProduct(res.data)
}

export async function deleteAdminProduct(product: Product): Promise<void> {
  await apiRequest<void>(`/api/admin/products/${encodeURIComponent(product.id)}`, {
    method: 'DELETE',
    scope: 'admin',
  })
}

/**
 * Extracts field-level errors and a top-level summary from a backend `ApiError`.
 */
export function parseProductApiError(err: unknown): {
  summary: string
  fieldErrors: ProductFormErrors
} {
  const fieldErrors: ProductFormErrors = {}
  if (err instanceof ApiError) {
    for (const issue of err.issues) {
      const path = issue.path ?? ''
      if (path === 'name.en') fieldErrors.name = issue.message
      else if (path === 'name.ar') fieldErrors.nameAr = issue.message
      else if (path === 'type') fieldErrors.type = issue.message
      else if (path === 'sizeType') fieldErrors.sizeType = issue.message
      else if (path === 'gender') fieldErrors.gender = issue.message
      else if (path.startsWith('categoryIds')) fieldErrors.category = issue.message
      else if (path.startsWith('badgeIds')) fieldErrors.badge = issue.message
      else if (path === 'price' || path === 'originalPrice') fieldErrors.price = issue.message
      else if (path === 'description.en') fieldErrors.description = issue.message
      else if (path === 'description.ar') fieldErrors.descriptionAr = issue.message
      else if (path.startsWith('variants')) fieldErrors.sizes = issue.message
      else if (path === 'images' || issue.file) fieldErrors.images = issue.file ? `${issue.file}: ${issue.message}` : issue.message
      else if (path.startsWith('customization.shorts')) fieldErrors.shortsPrice = issue.message
      else if (path.startsWith('customization.track')) fieldErrors.trackPrice = issue.message
      else if (path.startsWith('customization.nameNumber')) fieldErrors.nameNumberPrice = issue.message
      else if (path.startsWith('customization.authenticVersion')) fieldErrors.authenticPrice = issue.message
      else if (path.startsWith('customization.stadium')) fieldErrors.stadium = issue.message
    }
    const issueText = err.issues
      .map((i) => (i.file ? `${i.file}: ${i.message}` : i.path ? `${i.path}: ${i.message}` : i.message))
      .join('; ')
    return {
      summary: issueText ? `${err.message} (${issueText})` : err.message,
      fieldErrors,
    }
  }
  return { summary: errorMessage(err), fieldErrors }
}
