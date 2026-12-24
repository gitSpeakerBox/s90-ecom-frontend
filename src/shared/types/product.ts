/**
 * Product domain types and interfaces for the S90 Ecommerce platform.
 * Products are loaded from the backend (MongoDB) and mapped by shared/api/productMapper.
 */

export type ProductType = 'jersey' | 'shoe' | 'clothes';

/** Every product type, in storefront order (Jerseys, Shoes, Clothes). */
export const PRODUCT_TYPES: readonly ProductType[] = ['jersey', 'shoe', 'clothes'];

/** Badges built into the catalog data. */
export type BuiltInProductBadge =
  | 'New Arrival'
  | 'Best Seller'
  | 'Sale'
  | 'Featured'
  | 'Limited Edition'
  | 'Trending';

/**
 * A product badge name. Built-in names keep autocompletion; badges created in
 * the Admin (see shared/services/badgeService) are also allowed.
 */
export type ProductBadge = BuiltInProductBadge | (string & {});

export type JerseyCategory =
  | 'Club jerseys'
  | 'National team jerseys'
  | 'Home jerseys'
  | 'Away jerseys'
  | 'Retro jerseys'
  | 'Training jerseys';

export type ShoeCategory =
  | 'Casual shoes'
  | 'Formal shoes'
  | 'Sneakers'
  | 'Loafers'
  | 'Leather shoes';

/** Jersey letter sizes (every size type), shared with Clothes. Same list as the backend's JERSEY_SIZES. */
export const JERSEY_LETTER_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'] as const;

/** Jersey sizes: letter sizes for every size type, plus numeric kids' sizes. */
export type JerseySize =
  | 'XXS' | 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL' | '3XL' | '4XL'
  | '16' | '18' | '20' | '22' | '24' | '26' | '28';

/** Men's, women's or kids' jersey sizes (Admin › Products). */
export type JerseySizeType = 'men' | 'women' | 'kids';

/** Shoe sizes are numeric and entered by the admin (e.g. 38, 42, 42.5). */
export type ShoeSize = number;

/** Clothes sizes: the jersey letter sizes (always strings; the admin picks which ones a product has). */
export const CLOTHES_SIZES = JERSEY_LETTER_SIZES;
export type ClothesSize = (typeof CLOTHES_SIZES)[number];

export type ShoeWidth = 'Narrow (B/C)' | 'Standard (D)' | 'Wide (EE)' | 'Extra Wide (EEE)';

export interface ProductRating {
  rate: number;
  count: number;
}

export interface JerseyVariant {
  id: string;
  sku: string;
  size: JerseySize;
  chestInches: string;
  stockQuantity: number;
  inStock: boolean;
  priceOffset?: number;
}

export interface JerseyCustomizationOptions {
  playerPrintingAvailable: boolean;
  customNameAllowed: boolean;
  customNumberAllowed: boolean;
  patchOptions?: string[];
}

/** Matching-shorts add-on set in Admin › Products. */
export interface JerseyShortsOption {
  enabled: boolean;
  /** Shorts price in QAR, added to the jersey only when the customer selects shorts. */
  price: number;
}

export interface JerseyComparisonImages {
  stadiumImage: string;
  authenticImage: string;
}

export interface ShoeVariant {
  id: string;
  sku: string;
  size: ShoeSize;
  sizeEu: number;
  sizeUs: number;
  sizeUk: number;
  width?: ShoeWidth;
  stockQuantity: number;
  inStock: boolean;
  priceOffset?: number;
}

export interface ClothesVariant {
  id: string;
  sku: string;
  size: ClothesSize;
  stockQuantity: number;
  inStock: boolean;
  priceOffset?: number;
}

export interface ShoeConstructionDetails {
  upperMaterial: string;
  liningMaterial: string;
  soleMaterial: string;
  closureType: string;
  constructionMethod?: string;
}

/**
 * Base product attributes shared by all catalog items.
 * Includes Sanity CMS document identifiers (`_id`, `_type`) and standard e-commerce metadata.
 */
export interface BaseProduct {
  id: string;
  _id: string;
  _type: 'jerseyProduct' | 'shoeProduct' | 'clothesProduct' | 'product';
  name: string;
  slug: string;
  sku: string;
  productType: ProductType;
  brand: string;
  team?: string;
  brandOrTeam: string;
  description: string;
  shortDescription?: string;
  features?: string[];
  images: string[];
  availableSizes: string[] | number[];
  color: string;
  colorFamily?: string;
  colorHex?: string;
  price: number;
  originalPrice?: number;
  currency: string;
  /** Badge names (Normal and Sponsor Badges, see shared/services/badgeService). */
  badges: ProductBadge[];
  stockQuantity: number;
  inStock: boolean;
  rating: number;
  reviewCount: number;
  ratingDetails?: ProductRating;
  isFeatured: boolean;
  featured: boolean;
  /**
   * Admin Category (collection slug, see user/data/collections) chosen in
   * Admin › Products. When set, the product always belongs to that category.
   * Unset for catalog products, whose categories come from the rules.
   */
  categorySlug?: string;
  /** When the record was created (ISO 8601). */
  createdAt?: string;
  /** Backend publication status (products loaded from the API). Only `active` products reach the storefront. */
  status?: 'draft' | 'active' | 'blocked';
  /** Cloudinary image records matching `images` (same order); used by the Admin to replace/remove images. */
  imageAssets?: { url: string; publicId: string }[];
  /** Backend category / badge references (MongoDB IDs). */
  categoryIds?: string[];
  badgeIds?: string[];
  /** Arabic product text loaded from the backend. */
  nameAr?: string;
  descriptionAr?: string;
  /** Resolved category / badge summaries returned by storefront endpoints. */
  resolvedCategories?: { id: string; slug: string; name: { en: string; ar?: string }; type: ProductType }[];
  /**
   * Listing summary (`GET /api/products?view=card`): name, price, image, sizes and badges only.
   * Never stored in the shared catalog; the full product is loaded where options are needed.
   */
  isSummary?: boolean;
  resolvedBadges?: {
    id: string;
    type: 'normal' | 'sponsor';
    name: { en: string; ar?: string };
    image?: { url: string; publicId?: string };
    price: number;
    style: 'light' | 'dark' | 'sale' | 'gold' | 'green';
  }[];
}

/**
 * Specialized jersey product with apparel-specific sizing, fits, and match kit details.
 */
export interface JerseyProduct extends BaseProduct {
  productType: 'jersey';
  _type: 'jerseyProduct';
  category: JerseyCategory;
  categories: JerseyCategory[];
  team: string;
  availableSizes: JerseySize[];
  /** Size type of the jersey; products saved before size types existed are men's. */
  sizeType?: JerseySizeType;
  variants: JerseyVariant[];
  /** Fit as saved in Admin › Products (free text); unset when none was entered. */
  fit?: string;
  material: string;
  customization?: JerseyCustomizationOptions;
  /** Backend name & number surcharge in QAR when enabled. */
  nameNumberPrice?: number;
  /** Stadium version (default, sold at `price`). Unset = offered (products saved before this setting existed). */
  stadiumEnabled?: boolean;
  /** Backend authentic version option from MongoDB. */
  authenticEnabled?: boolean;
  authenticPrice?: number;
  /** Unset = shorts offered at the standard price (catalog behaviour before this setting existed). */
  shorts?: JerseyShortsOption;
  /** Track add-on set in Admin › Products (same shape as shorts). Unset = not offered. */
  track?: JerseyShortsOption;
  comparisonImages?: JerseyComparisonImages;
}

/**
 * Specialized shoe product with footwear sizing conversions (EU, US, UK) and construction specs.
 */
export interface ShoeProduct extends BaseProduct {
  productType: 'shoe';
  _type: 'shoeProduct';
  /** Men's, women's or kids' as set in Admin › Products; unset when none was chosen. */
  gender?: JerseySizeType;
  category: ShoeCategory;
  categories: ShoeCategory[];
  availableSizes: ShoeSize[];
  variants: ShoeVariant[];
  construction: ShoeConstructionDetails;
  /** Fit as saved in Admin › Products (free text); unset when none was entered. */
  fit?: string;
}

/**
 * Clothing product: letter sizes (the jersey letter sizes, XXS–4XL) chosen per product, no jersey options.
 */
export interface ClothesProduct extends BaseProduct {
  productType: 'clothes';
  _type: 'clothesProduct';
  /** Admin category name (free text, from the backend category). */
  category: string;
  categories: string[];
  availableSizes: ClothesSize[];
  variants: ClothesVariant[];
  /** Material and fit as saved in Admin › Products (free text); unset when none was entered. */
  material?: string;
  fit?: string;
}

/**
 * Discriminated union of all available product models.
 */
export type Product = JerseyProduct | ShoeProduct | ClothesProduct;

