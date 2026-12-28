import { CLOTHES_SIZES } from '../../../shared/types/product'
import type { ClothesProduct, JerseyProduct, ShoeProduct, Product, ProductType } from '../../../shared/types/product'
import type { ProductFacets } from '../../services/productService'

export interface FilterOption {
  label: string
  value: string
  hex?: string
  count?: number
}

export type SectionContentType =
  | 'checkbox'
  | 'size-toggle'
  | 'color-swatch'
  | 'price-range'
  | 'sort-radio'

export interface FilterSectionConfig {
  id: string
  label: string
  type: SectionContentType
  options?: FilterOption[]
  minPrice?: number
  maxPrice?: number
  step?: number
}

export const SORT_OPTIONS: FilterOption[] = [
  { label: 'Featured', value: 'featured' },
  { label: 'Newest', value: 'newest' },
  { label: 'Price: Low to High', value: 'price-asc' },
  { label: 'Price: High to Low', value: 'price-desc' },
]

export const JERSEY_FILTER_CONFIG: FilterSectionConfig[] = [
  {
    id: 'team',
    label: 'TEAM',
    type: 'checkbox',
    options: [], // filled from the loaded products (catalogFilterSections)
  },
  {
    id: 'season',
    label: 'SEASON',
    type: 'checkbox',
    options: [
      { label: '2024/25', value: '24/25' },
      { label: 'Retro / Heritage', value: 'retro' },
    ],
  },
  {
    id: 'size',
    label: 'SIZE',
    type: 'size-toggle',
    options: [
      { label: 'XS', value: 'XS' },
      { label: 'S', value: 'S' },
      { label: 'M', value: 'M' },
      { label: 'L', value: 'L' },
      { label: 'XL', value: 'XL' },
      { label: 'XXL', value: 'XXL' },
    ],
  },
  {
    id: 'color',
    label: 'COLOR',
    type: 'color-swatch',
    options: [
      { label: 'White', value: 'white', hex: '#ffffff' },
      { label: 'Navy', value: 'navy', hex: '#0f2942' },
      { label: 'Red', value: 'red', hex: '#dc2626' },
      { label: 'Pink', value: 'pink', hex: '#f472b6' },
      { label: 'Yellow', value: 'yellow', hex: '#eab308' },
      { label: 'Blue', value: 'blue', hex: '#2563eb' },
      { label: 'Black', value: 'black', hex: '#111111' },
      { label: 'Gray', value: 'gray', hex: '#6b7280' },
    ],
  },
  {
    id: 'price',
    label: 'PRICE',
    type: 'price-range',
    minPrice: 200,
    maxPrice: 400,
    step: 5,
  },
  {
    id: 'sort',
    label: 'SORT BY',
    type: 'sort-radio',
    options: SORT_OPTIONS,
  },
]

export const SHOE_FILTER_CONFIG: FilterSectionConfig[] = [
  {
    id: 'type',
    label: 'TYPE',
    type: 'checkbox',
    options: [
      { label: 'Casual', value: 'casual' },
      { label: 'Formal', value: 'formal' },
      { label: 'Sneakers', value: 'sneakers' },
      { label: 'Loafers', value: 'loafers' },
    ],
  },
  {
    id: 'size',
    label: 'SIZE',
    type: 'size-toggle',
    options: [
      { label: '39', value: '39' },
      { label: '40', value: '40' },
      { label: '41', value: '41' },
      { label: '42', value: '42' },
      { label: '43', value: '43' },
      { label: '44', value: '44' },
      { label: '45', value: '45' },
    ],
  },
  {
    id: 'color',
    label: 'COLOR',
    type: 'color-swatch',
    options: [
      { label: 'Black', value: 'black', hex: '#111111' },
      { label: 'White', value: 'white', hex: '#ffffff' },
      { label: 'Brown', value: 'brown', hex: '#6f4e37' },
      { label: 'Tan', value: 'tan', hex: '#d2b48c' },
      { label: 'Grey', value: 'grey', hex: '#6b7280' },
      { label: 'Blue', value: 'blue', hex: '#2563eb' },
      { label: 'Beige', value: 'beige', hex: '#d9cdb8' },
      { label: 'Red', value: 'red', hex: '#dc2626' },
    ],
  },
  {
    id: 'brand',
    label: 'BRAND',
    type: 'checkbox',
    options: [], // filled from the loaded products (catalogFilterSections)
  },
  {
    id: 'price',
    label: 'PRICE',
    type: 'price-range',
    minPrice: 300,
    maxPrice: 800,
    step: 10,
  },
  {
    id: 'sort',
    label: 'SORT BY',
    type: 'sort-radio',
    options: SORT_OPTIONS,
  },
]

/**
 * Clothes: sizes XXS–4XL (the jersey letter sizes), colours and brands. Colour and brand options (and
 * the sizes actually offered) come from the products' own data — see
 * catalogFilterSections; no colour, brand or season list is invented.
 */
export const CLOTHES_FILTER_CONFIG: FilterSectionConfig[] = [
  {
    id: 'size',
    label: 'SIZE',
    type: 'size-toggle',
    options: CLOTHES_SIZES.map((size) => ({ label: size, value: size })),
  },
  {
    id: 'color',
    label: 'COLOR',
    type: 'color-swatch',
    options: [], // filled from the products' colour family (catalogFilterSections)
  },
  {
    id: 'brand',
    label: 'BRAND',
    type: 'checkbox',
    options: [], // filled from the loaded products (catalogFilterSections)
  },
  {
    id: 'price',
    label: 'PRICE',
    type: 'price-range',
    step: 5,
  },
  {
    id: 'sort',
    label: 'SORT BY',
    type: 'sort-radio',
    options: SORT_OPTIONS,
  },
]

/** Filter sections per product type (explicit; no fallthrough between types). */
export const FILTER_CONFIG_BY_TYPE: Record<ProductType, FilterSectionConfig[]> = {
  jersey: JERSEY_FILTER_CONFIG,
  shoe: SHOE_FILTER_CONFIG,
  clothes: CLOTHES_FILTER_CONFIG,
}

/** Swatch colours already used by the Jerseys / Shoes filters, by colour name. */
const KNOWN_SWATCHES: Record<string, string> = Object.fromEntries(
  [...JERSEY_FILTER_CONFIG, ...SHOE_FILTER_CONFIG]
    .filter((s) => s.type === 'color-swatch')
    .flatMap((s) => s.options ?? [])
    .filter((o) => o.hex)
    .map((o) => [o.value.toLowerCase(), o.hex as string])
)

/** Swatch for a colour family: a product's own hex, a known swatch, or the CSS colour name. */
function swatchFor(value: string, products: Product[]): string | undefined {
  const own = products.find((p) => (p.colorFamily || '').toLowerCase() === value && p.colorHex)?.colorHex
  if (own) return own
  if (KNOWN_SWATCHES[value]) return KNOWN_SWATCHES[value]
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('color', value)) return value
  return undefined
}

/**
 * The price range of a `price` filter value, in QAR (the currency product prices
 * are stored and queried in): "250-300", "min-250", "max-300", and the older
 * "under-150" / "over-200" forms of saved links.
 */
export function parsePriceFilter(price: string | undefined): { min?: number; max?: number } {
  if (!price || price === 'all') return {}
  if (price === 'under-150') return { max: 149.99 }
  if (price === 'over-200') return { min: 200.01 }
  const single = /^(min|max|over|under)-(\d+(?:\.\d+)?)$/.exec(price)
  if (single) return single[1] === 'min' || single[1] === 'over' ? { min: Number(single[2]) } : { max: Number(single[2]) }
  const range = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(price)
  if (range && Number(range[1]) <= Number(range[2])) return { min: Number(range[1]), max: Number(range[2]) }
  return {}
}

/**
 * Price slider bounds in QAR: the range of the products themselves (server facets
 * when loaded), rounded outwards to the slider step. Until then Jerseys and Shoes
 * use their usual ranges and Clothes the loaded products' range.
 */
export function priceBoundsFor(
  pageType: ProductType,
  products: Product[],
  facets: ProductFacets | null = null
): { min: number; max: number } {
  const step = pageType === 'shoe' ? 10 : 5
  const outwards = (min: number, max: number) => {
    const lo = Math.max(0, Math.floor(min / step) * step)
    return { min: lo, max: Math.max(lo + step, Math.ceil(max / step) * step) }
  }
  const fromFacets = facets?.type === pageType ? facets.price : null
  if (fromFacets) return outwards(fromFacets.min, fromFacets.max)
  if (pageType === 'jersey') return { min: 200, max: 400 }
  if (pageType === 'shoe') return { min: 300, max: 800 }
  const prices = products.map((p) => p.price).filter((n) => Number.isFinite(n))
  return prices.length ? outwards(Math.min(...prices), Math.max(...prices)) : outwards(0, 0)
}

export function computeClothesOptionCounts(
  products: ClothesProduct[],
  sectionId: string,
  optionValue: string
): number {
  const val = optionValue.toLowerCase()
  switch (sectionId) {
    case 'brand':
      return products.filter((p) => (p.brand || p.brandOrTeam || '').toLowerCase().includes(val) || p.name.toLowerCase().includes(val)).length
    case 'size': {
      const sz = optionValue.toUpperCase()
      return products.filter((p) => p.availableSizes.map((s) => String(s).toUpperCase()).includes(sz)).length
    }
    case 'color':
      return products.filter((p) => (p.color || '').toLowerCase().includes(val) || (p.colorFamily || '').toLowerCase().includes(val)).length
    default:
      return 0
  }
}

export function computeJerseyOptionCounts(
  products: JerseyProduct[],
  sectionId: string,
  optionValue: string
): number {
  const val = optionValue.toLowerCase()
  switch (sectionId) {
    case 'team': {
      return products.filter((p) => {
        const itemTeam = (p.team || p.brandOrTeam || '').toLowerCase()
        const itemName = p.name.toLowerCase()
        return itemTeam.includes(val) || itemName.includes(val)
      }).length
    }
    case 'season': {
      return products.filter((p) => {
        const text = `${p.name} ${p.description}`.toLowerCase()
        if (val === 'retro') {
          // Same rule as the server: never the SKU.
          return /retro|\b19\d{2}\b/i.test(p.name) || /\b19\d{2}\b/.test(p.description || '') || (p.category || '').toLowerCase().includes('retro')
        }
        return text.includes(val)
      }).length
    }
    case 'size': {
      const sz = optionValue.toUpperCase()
      return products.filter((p) =>
        p.availableSizes.map(String).map((s) => s.toUpperCase()).includes(sz)
      ).length
    }
    case 'color': {
      return products.filter((p) => {
        const itemCol = (p.color || '').toLowerCase()
        const itemFam = (p.colorFamily || '').toLowerCase()
        return itemCol.includes(val) || itemFam.includes(val)
      }).length
    }
    default:
      return 0
  }
}

export function computeShoeOptionCounts(
  products: ShoeProduct[],
  sectionId: string,
  optionValue: string
): number {
  const val = optionValue.toLowerCase()
  switch (sectionId) {
    case 'type': {
      return products.filter((p) => {
        const allCategories = (p.categories || [p.category]).map((c) =>
          c.toLowerCase()
        )
        const name = p.name.toLowerCase()
        return allCategories.some((c) => c.includes(val)) || name.includes(val)
      }).length
    }
    case 'brand': {
      return products.filter((p) => {
        const brand = (p.brand || p.brandOrTeam || '').toLowerCase()
        const name = p.name.toLowerCase()
        return brand.includes(val) || name.includes(val)
      }).length
    }
    case 'size': {
      const sz = String(optionValue)
      return products.filter((p) => p.availableSizes.map(String).includes(sz))
        .length
    }
    case 'color': {
      return products.filter((p) => {
        const itemCol = (p.color || '').toLowerCase()
        const itemFam = (p.colorFamily || '').toLowerCase()
        return itemCol.includes(val) || itemFam.includes(val)
      }).length
    }
    default:
      return 0
  }
}

export function computeOptionCounts(
  products: Product[],
  pageType: ProductType,
  sectionId: string,
  optionValue: string,
  facets: ProductFacets | null = null
): number {
  // Server-computed counts (same matching rules), when loaded.
  const facetOptions = facets?.type === pageType ? facets.options[sectionId as keyof ProductFacets['options']] : undefined
  if (facetOptions) return facetOptions.find((o) => o.value.toLowerCase() === optionValue.toLowerCase())?.count ?? 0
  switch (pageType) {
    case 'jersey':
      return computeJerseyOptionCounts(products.filter((p): p is JerseyProduct => p.productType === 'jersey'), sectionId, optionValue)
    case 'shoe':
      return computeShoeOptionCounts(products.filter((p): p is ShoeProduct => p.productType === 'shoe'), sectionId, optionValue)
    case 'clothes':
      return computeClothesOptionCounts(products.filter((p): p is ClothesProduct => p.productType === 'clothes'), sectionId, optionValue)
    default:
      return 0
  }
}

/**
 * Team (jerseys) and brand (shoes, clothes) options come from the catalog (the server's
 * filter options when loaded, otherwise the products loaded), not from a fixed
 * list, so they always match it. Clothes colours and sizes are limited to the
 * values the products actually have. Sections without any option are left out.
 */
export function catalogFilterSections(
  sections: FilterSectionConfig[],
  products: Product[],
  pageType: ProductType,
  facets: ProductFacets | null = null
): FilterSectionConfig[] {
  const fromFacets = facets?.type === pageType ? facets : null
  const valuesOf = (pick: (p: Product) => string | undefined) =>
    Array.from(new Set(products.map(pick).map((v) => v?.trim()).filter((v): v is string => Boolean(v)))).sort((a, b) =>
      a.localeCompare(b)
    )
  return sections
    .map((section) => {
      if (pageType === 'clothes' && section.id === 'color') {
        const values = fromFacets
          ? fromFacets.options.color.filter((o) => o.count > 0).map((o) => o.value.toLowerCase())
          : valuesOf((p) => p.colorFamily?.toLowerCase())
        return {
          ...section,
          options: Array.from(new Set(values)).map((v) => {
            const hex = swatchFor(v, products)
            return { label: v.charAt(0).toUpperCase() + v.slice(1), value: v, ...(hex ? { hex } : {}) }
          }),
        }
      }
      if (pageType === 'clothes' && section.id === 'size') {
        const offered = fromFacets
          ? new Set(fromFacets.options.size.filter((o) => o.count > 0).map((o) => o.value.toUpperCase()))
          : new Set(products.flatMap((p) => p.availableSizes.map((s) => String(s).toUpperCase())))
        return { ...section, options: (section.options ?? []).filter((o) => offered.has(o.value.toUpperCase())) }
      }
      if (fromFacets && ((pageType === 'jersey' && section.id === 'team') || ((pageType === 'shoe' || pageType === 'clothes') && section.id === 'brand'))) {
        return { ...section, options: fromFacets.options[section.id as 'team' | 'brand'].map((o) => ({ label: o.value, value: o.value })) }
      }
      if (pageType === 'jersey' && section.id === 'team') {
        return { ...section, options: valuesOf((p) => (p.productType === 'jersey' ? p.team || p.brandOrTeam : undefined)).map((v) => ({ label: v, value: v })) }
      }
      if ((pageType === 'shoe' || pageType === 'clothes') && section.id === 'brand') {
        return { ...section, options: valuesOf((p) => p.brand || p.brandOrTeam).map((v) => ({ label: v, value: v })) }
      }
      return section
    })
    .filter((section) => !['checkbox', 'size-toggle', 'color-swatch'].includes(section.type) || (section.options?.length ?? 0) > 0)
}
