import { jerseyProducts } from './jerseys';
import { shoeProducts } from './shoes';
import type {
  Product,
  JerseyProduct,
  ShoeProduct,
  ProductType,
  JerseyCategory,
  ShoeCategory,
} from '../../types/product';

export { jerseyProducts } from './jerseys';
export { shoeProducts } from './shoes';

// Canonical category product arrays
export const allJerseys: JerseyProduct[] = jerseyProducts;
export const allShoes: ShoeProduct[] = shoeProducts;

/**
 * Combined and deduplicated canonical list of all static product records across categories.
 */
const productMapBySlug = new Map<string, Product>();
const productMapById = new Map<string, Product>();

for (const p of [...allJerseys, ...allShoes]) {
  if (p.slug && !productMapBySlug.has(p.slug)) {
    productMapBySlug.set(p.slug, p);
  }
  if (p.id && !productMapById.has(p.id)) {
    productMapById.set(p.id, p);
  }
  if (p._id && !productMapById.has(p._id)) {
    productMapById.set(p._id, p);
  }
}

export const allProducts: Product[] = Array.from(productMapBySlug.values());

/**
 * Find any product by its slug (O(1) lookup).
 */
export function getProductBySlug(slug: string): Product | undefined {
  return productMapBySlug.get(slug);
}

/**
 * Find any product by its unique ID (O(1) lookup).
 */
export function getProductById(id: string): Product | undefined {
  return productMapById.get(id);
}

/**
 * Retrieve all featured products for hero sections, carousels, or homepage highlights.
 */
export function getFeaturedProducts(): Product[] {
  return allProducts.filter((p) => p.isFeatured || p.featured);
}

/**
 * Filter products by high-level category type ('jersey' | 'shoe').
 */
export function getProductsByType(type: 'jersey'): JerseyProduct[];
export function getProductsByType(type: 'shoe'): ShoeProduct[];
export function getProductsByType(type: ProductType): Product[] {
  if (type === 'jersey') return allJerseys;
  if (type === 'shoe') return allShoes;
  return [];
}

/**
 * Filter products by specific jersey or shoe category string.
 */
export function getProductsByCategory(category: JerseyCategory | ShoeCategory): Product[] {
  return allProducts.filter(
    (p) => p.category === category || (p.categories as string[])?.includes(category)
  );
}

/**
 * Registers a product created at runtime (e.g. from the Admin Dashboard) into
 * the same in-memory catalog arrays and lookup maps the storefront reads, so it
 * becomes browsable and searchable for the rest of the session. Not persisted.
 */
export function registerProduct(product: Product): void {
  if (productMapBySlug.has(product.slug) || productMapById.has(product.id)) {
    throw new Error(`A product with slug "${product.slug}" or id "${product.id}" already exists.`);
  }
  if (product.productType === 'jersey') {
    allJerseys.push(product);
  } else {
    allShoes.push(product);
  }
  allProducts.push(product);
  productMapBySlug.set(product.slug, product);
  productMapById.set(product.id, product);
  if (product._id && product._id !== product.id) {
    productMapById.set(product._id, product);
  }
}

type CatalogListener = () => void;
const catalogListeners = new Set<CatalogListener>();
let catalogVersion = 0;
let catalogLoaded = false;

function notifyCatalog(): void {
  catalogVersion += 1;
  catalogListeners.forEach((listener) => listener());
}

/** Subscribe to in-place catalog refreshes (for `useSyncExternalStore`). */
export function subscribeCatalog(listener: CatalogListener): () => void {
  catalogListeners.add(listener);
  return () => catalogListeners.delete(listener);
}

export function getCatalogVersion(): number {
  return catalogVersion;
}

export function isCatalogLoaded(): boolean {
  return catalogLoaded;
}

export function setCatalogLoaded(loaded: boolean): void {
  if (catalogLoaded === loaded) return;
  catalogLoaded = loaded;
  notifyCatalog();
}

/**
 * Replaces the whole in-memory catalog with products loaded from the backend
 * (storefront: active products; Admin: every status). The arrays and lookup
 * maps are updated in place, so every module holding a reference to them sees
 * the new data.
 */
export function replaceCatalog(products: Product[], options: { loaded?: boolean } = {}): void {
  allJerseys.length = 0;
  allShoes.length = 0;
  allProducts.length = 0;
  productMapBySlug.clear();
  productMapById.clear();
  for (const product of products) {
    if (productMapBySlug.has(product.slug) || productMapById.has(product.id)) continue;
    if (product.productType === 'jersey') allJerseys.push(product);
    else allShoes.push(product);
    allProducts.push(product);
    productMapBySlug.set(product.slug, product);
    productMapById.set(product.id, product);
    if (product._id && product._id !== product.id) {
      productMapById.set(product._id, product);
    }
  }
  if (options.loaded !== undefined) {
    catalogLoaded = options.loaded;
  }
  notifyCatalog();
}

/**
 * Moves a product between the jersey and shoe arrays after its type changes
 * in the Admin. The object itself (ID, slug, lookups) stays the same.
 */
export function moveProductToType(product: Product, type: ProductType): void {
  const from: Product[] = type === 'jersey' ? allShoes : allJerseys;
  const to: Product[] = type === 'jersey' ? allJerseys : allShoes;
  const i = from.indexOf(product);
  if (i >= 0) from.splice(i, 1);
  if (!to.includes(product)) to.push(product);
}

function replaceInArray(list: Product[], existing: Product | undefined, next: Product): void {
  if (existing) {
    const idx = list.indexOf(existing);
    if (idx >= 0) {
      list[idx] = next;
      return;
    }
  }
  if (!list.includes(next)) {
    list.push(next);
  }
}

/**
 * Merges freshly fetched storefront products into the shared in-memory lookup
 * maps and typed arrays without discarding other cached items.
 */
export function upsertCatalogProducts(products: Product[]): void {
  if (products.length === 0) return;

  for (const product of products) {
    const existing =
      (product.slug ? productMapBySlug.get(product.slug) : undefined) ||
      (product.id ? productMapById.get(product.id) : undefined) ||
      (product._id ? productMapById.get(product._id) : undefined);

    if (existing && existing.productType !== product.productType) {
      const oldArr: Product[] = existing.productType === 'jersey' ? allJerseys : allShoes;
      const oldIdx = oldArr.indexOf(existing);
      if (oldIdx >= 0) oldArr.splice(oldIdx, 1);
    }

    const targetArr: Product[] = product.productType === 'jersey' ? allJerseys : allShoes;
    replaceInArray(targetArr, existing, product);
    replaceInArray(allProducts, existing, product);

    if (existing?.slug && existing.slug !== product.slug) {
      productMapBySlug.delete(existing.slug);
    }
    if (product.slug) {
      productMapBySlug.set(product.slug, product);
    }
    if (product.id) {
      productMapById.set(product.id, product);
    }
    if (product._id && product._id !== product.id) {
      productMapById.set(product._id, product);
    }
  }

  notifyCatalog();
}
