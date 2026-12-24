import type {
  ClothesProduct,
  ClothesSize,
  ClothesVariant,
  JerseyCategory,
  JerseyProduct,
  JerseySize,
  JerseyVariant,
  Product,
  ProductType,
  ShoeCategory,
  ShoeProduct,
  ShoeSize,
  ShoeVariant,
  ShoeWidth,
} from '../types/product'

export interface ApiLocalizedText {
  en: string
  ar?: string
}

export interface ApiImageAsset {
  url: string
  publicId?: string
  alt?: ApiLocalizedText
  width?: number
  height?: number
}

export interface ApiProductVariant {
  size: string
  sku?: string
  isAvailable: boolean
  chestInches?: string
  sizeUs?: number
  sizeUk?: number
  width?: string
}

export interface ApiPricedOption {
  enabled: boolean
  price: number
}

export interface ApiProductCustomization {
  nameNumber: ApiPricedOption
  /** Default jersey version (no surcharge). Absent on responses from before it existed = enabled. */
  stadium?: { enabled: boolean }
  authenticVersion: ApiPricedOption
  shorts: ApiPricedOption
  /** Absent on responses from before it existed = disabled. */
  track?: ApiPricedOption
}

export interface ApiProductAttributes {
  material?: string
  color?: string
  colorFamily?: string
  colorHex?: string
  fit?: string
  upperMaterial?: string
  liningMaterial?: string
  soleMaterial?: string
  closureType?: string
}

export interface ApiCategorySummary {
  id: string
  slug: string
  name: ApiLocalizedText
  type: ProductType
}

export interface ApiBadgeSummary {
  id: string
  type: 'normal' | 'sponsor'
  name: ApiLocalizedText
  image?: ApiImageAsset
  price: number
  style: 'light' | 'dark' | 'sale' | 'gold' | 'green'
}

export interface ApiProductResponse {
  id: string
  type: ProductType
  /** Jerseys: men | women | kids (absent on products saved before = men). */
  sizeType?: 'men' | 'women' | 'kids' | null
  /** Shoes: men | women | kids (optional; absent when the admin chose none). */
  gender?: 'men' | 'women' | 'kids' | null
  status: 'draft' | 'active' | 'blocked'
  slug: string
  sku: string
  name: { en: string; ar: string }
  description?: ApiLocalizedText
  features: ApiLocalizedText[]
  brand?: string
  team?: string
  categoryIds?: string[]
  badgeIds?: string[]
  categories?: ApiCategorySummary[]
  badges?: ApiBadgeSummary[]
  images: ApiImageAsset[]
  variants: ApiProductVariant[]
  price: number
  originalPrice?: number
  currency: string
  attributes: ApiProductAttributes
  customization: ApiProductCustomization
  isFeatured: boolean
  createdAt: string
  updatedAt: string
}

export interface ApiPaginationMeta {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface ApiPaginatedResponse<T> {
  data: T[]
  pagination: ApiPaginationMeta
}

export interface ApiDataResponse<T> {
  data: T
}

/** The fit saved for the product, as entered; none when it was left empty (never a made-up default). */
function savedFit(raw: string | undefined): string | undefined {
  return raw?.trim() || undefined
}

/**
 * Converts a backend `ProductResponse` or `ProductDetailResponse` into the
 * frontend `Product` union used by both the Admin Dashboard and storefront.
 */
export function mapApiProduct(api: ApiProductResponse): Product {
  const images = (api.images ?? []).map((img) => img.url).filter(Boolean)
  const imageAssets = (api.images ?? []).map((img) => ({
    url: img.url,
    publicId: img.publicId ?? '',
  }))
  const categoryIds = api.categoryIds ?? api.categories?.map((c) => c.id) ?? []
  const badgeIds = api.badgeIds ?? api.badges?.map((b) => b.id) ?? []
  const primaryCategory = api.categories?.[0]
  const categories = api.categories?.map((c) => c.name.en) ?? []
  const badges = api.badges?.map((b) => b.name.en) ?? []
  const hasAvailableSize = (api.variants ?? []).some((v) => v.isAvailable)

  const base = {
    id: api.id,
    _id: api.id,
    name: api.name.en,
    nameAr: api.name.ar,
    slug: api.slug,
    sku: api.sku,
    brand: api.brand ?? '',
    team: api.team ?? '',
    brandOrTeam:
      api.type === 'jersey'
        ? api.team || api.brand || ''
        : api.brand || api.team || '',
    description: api.description?.en ?? '',
    descriptionAr: api.description?.ar ?? '',
    features: (api.features ?? []).map((f) => f.en).filter(Boolean),
    images,
    imageAssets,
    color: api.attributes?.color ?? '',
    colorFamily: api.attributes?.colorFamily,
    colorHex: api.attributes?.colorHex,
    price: api.price,
    ...(api.originalPrice !== undefined ? { originalPrice: api.originalPrice } : {}),
    currency: api.currency || 'QAR',
    badges,
    stockQuantity: hasAvailableSize ? 100 : 0,
    inStock: hasAvailableSize,
    rating: 0,
    reviewCount: 0,
    isFeatured: Boolean(api.isFeatured),
    featured: Boolean(api.isFeatured),
    ...(primaryCategory ? { categorySlug: primaryCategory.slug } : {}),
    createdAt: api.createdAt,
    status: api.status,
    categoryIds,
    badgeIds,
    ...(api.categories ? { resolvedCategories: api.categories } : {}),
    ...(api.badges ? { resolvedBadges: api.badges } : {}),
  }

  if (api.type === 'jersey') {
    const variants: JerseyVariant[] = (api.variants ?? []).map((v) => ({
      id: `${api.id}-${v.size.toLowerCase()}`,
      sku: v.sku ?? '',
      size: v.size as JerseySize,
      chestInches: v.chestInches ?? '',
      stockQuantity: v.isAvailable ? 100 : 0,
      inStock: v.isAvailable,
    }))
    const nameNumberEnabled = Boolean(api.customization?.nameNumber?.enabled)
    const shortsEnabled = Boolean(api.customization?.shorts?.enabled)
    const authenticEnabled = Boolean(api.customization?.authenticVersion?.enabled)
    const trackEnabled = Boolean(api.customization?.track?.enabled)
    return {
      ...base,
      _type: 'jerseyProduct',
      productType: 'jersey',
      team: api.team ?? '',
      category: (primaryCategory?.name.en ?? '') as JerseyCategory,
      categories: categories as JerseyCategory[],
      availableSizes: variants.map((v) => v.size),
      sizeType: api.sizeType ?? 'men',
      variants,
      fit: savedFit(api.attributes?.fit),
      material: api.attributes?.material ?? '',
      customization: {
        playerPrintingAvailable: nameNumberEnabled,
        customNameAllowed: nameNumberEnabled,
        customNumberAllowed: nameNumberEnabled,
        patchOptions: [],
      },
      nameNumberPrice: nameNumberEnabled ? (api.customization?.nameNumber?.price ?? 0) : 0,
      stadiumEnabled: api.customization?.stadium?.enabled !== false,
      authenticEnabled,
      authenticPrice: authenticEnabled ? (api.customization?.authenticVersion?.price ?? 0) : 0,
      shorts: {
        enabled: shortsEnabled,
        price: shortsEnabled ? (api.customization?.shorts?.price ?? 0) : 0,
      },
      track: {
        enabled: trackEnabled,
        price: trackEnabled ? (api.customization?.track?.price ?? 0) : 0,
      },
    } satisfies JerseyProduct
  }

  if (api.type === 'clothes') {
    // Clothes sizes stay strings (jersey letter sizes, XXS–4XL); never converted to numbers.
    const variants: ClothesVariant[] = (api.variants ?? []).map((v) => ({
      id: `${api.id}-${v.size.toLowerCase()}`,
      sku: v.sku ?? '',
      size: v.size as ClothesSize,
      stockQuantity: v.isAvailable ? 100 : 0,
      inStock: v.isAvailable,
    }))
    return {
      ...base,
      _type: 'clothesProduct',
      productType: 'clothes',
      category: primaryCategory?.name.en ?? '',
      categories,
      availableSizes: variants.map((v) => v.size),
      variants,
      ...(api.attributes?.material?.trim() ? { material: api.attributes.material.trim() } : {}),
      fit: savedFit(api.attributes?.fit),
    } satisfies ClothesProduct
  }

  if (api.type !== 'shoe') throw new Error(`Unsupported product type: ${String(api.type)}`)
  const variants: ShoeVariant[] = (api.variants ?? []).map((v) => {
    const n = Number(v.size) as ShoeSize
    return {
      id: `${api.id}-${v.size}`,
      sku: v.sku ?? '',
      size: n,
      sizeEu: n,
      sizeUs: v.sizeUs ?? n - 32.5,
      sizeUk: v.sizeUk ?? n - 33.5,
      ...(v.width ? { width: v.width as ShoeWidth } : {}),
      stockQuantity: v.isAvailable ? 100 : 0,
      inStock: v.isAvailable,
    }
  })
  return {
    ...base,
    _type: 'shoeProduct',
    productType: 'shoe',
    ...(api.gender ? { gender: api.gender } : {}),
    category: (primaryCategory?.name.en ?? '') as ShoeCategory,
    categories: categories as ShoeCategory[],
    availableSizes: variants.map((v) => v.size),
    variants,
    construction: {
      upperMaterial: api.attributes?.upperMaterial ?? '',
      liningMaterial: api.attributes?.liningMaterial ?? '',
      soleMaterial: api.attributes?.soleMaterial ?? '',
      closureType: api.attributes?.closureType ?? '',
    },
    fit: savedFit(api.attributes?.fit),
  } satisfies ShoeProduct
}

/** A product as listing endpoints return it with `view=card` (backend ProductCardResponse). */
export interface ApiProductCardResponse {
  id: string
  slug: string
  type: ProductType
  name: { en: string; ar: string }
  team?: string
  brand?: string
  price: number
  originalPrice?: number
  currency: string
  /** URL of the first image. */
  image?: string
  /** Sizes customers can choose. */
  availableSizes: string[]
  isFeatured: boolean
  badges: ApiBadgeSummary[]
}

/**
 * Maps a listing card to a Product marked `isSummary` (enough for product
 * cards, search results and related products). Options such as Authentic,
 * badges or Shorts are not included: load the full product where they are needed.
 */
export function mapApiProductCard(card: ApiProductCardResponse): Product {
  const product = mapApiProduct({
    id: card.id,
    type: card.type,
    status: 'active',
    slug: card.slug,
    sku: '',
    name: card.name,
    features: [],
    ...(card.brand ? { brand: card.brand } : {}),
    ...(card.team ? { team: card.team } : {}),
    badges: card.badges,
    images: card.image ? [{ url: card.image }] : [],
    variants: card.availableSizes.map((size) => ({ size, isAvailable: true })),
    price: card.price,
    ...(card.originalPrice !== undefined ? { originalPrice: card.originalPrice } : {}),
    currency: card.currency,
    attributes: {},
    // Not part of a card: options are loaded with the full product (Stadium on, paid options off).
    customization: { nameNumber: { enabled: false, price: 0 }, authenticVersion: { enabled: false, price: 0 }, shorts: { enabled: false, price: 0 } },
    isFeatured: card.isFeatured,
    createdAt: '',
    updatedAt: '',
  } satisfies ApiProductResponse)
  return { ...product, isSummary: true }
}
