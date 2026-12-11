import type { Product } from '../types/product'

/**
 * Returns localized product text for Arabic, falling back to English.
 */
export function getLocalizedProduct<T extends Product>(product: T, lang: string): T {
  if (lang !== 'ar') {
    return product
  }

  const resolvedCategoryAr = product.resolvedCategories?.[0]?.name.ar
  if (product.nameAr || product.descriptionAr || resolvedCategoryAr) {
    return {
      ...product,
      name: product.nameAr || product.name,
      category: resolvedCategoryAr || product.category,
      description: product.descriptionAr || product.description,
    }
  }

  return product
}
