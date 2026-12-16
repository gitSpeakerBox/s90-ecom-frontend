import type { Product } from '../../../shared/types/product'

/**
 * Whether a size guide exists for the product type, checked explicitly per type:
 * jerseys and shoes have their measurement tables (data/sizeGuideCharts),
 * clothes have the size-chart image (CLOTHES_SIZE_CHART_SRC).
 */
export function hasSizeGuide(product: Product | null | undefined): boolean {
  return product?.productType === 'jersey' || product?.productType === 'shoe' || product?.productType === 'clothes'
}

/** Clothes size-chart image (public/images/size-guides), shown as is: never redrawn as a table. */
export const CLOTHES_SIZE_CHART_SRC = `${import.meta.env.BASE_URL}images/size-guides/size_chart.webp`
/** Intrinsic size of the image (reserves its space, so the modal does not jump while it loads). */
export const CLOTHES_SIZE_CHART_WIDTH = 1376
export const CLOTHES_SIZE_CHART_HEIGHT = 774
