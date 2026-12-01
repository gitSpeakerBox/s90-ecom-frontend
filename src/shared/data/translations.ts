export interface LocalizedProductData {
  name: string
  category: string
  description?: string
}

/**
 * Arabic product translations keyed by product ID or slug.
 * In a production Sanity CMS setup, these would be localized fields (title.en, title.ar, category.en, category.ar).
 */
// Sample product translations removed: Arabic product text comes from the backend / Admin › Products.
export const arabicProductTranslations: Record<string, LocalizedProductData> = {}

