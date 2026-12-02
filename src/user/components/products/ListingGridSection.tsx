import React from 'react'
import { useLocale } from '../../context/LocaleContext'
import type { Product } from '../../../shared/types/product'
import { ProductGrid } from './ProductGrid'

interface ListingGridSectionProps {
  products: Product[]
  isLoading: boolean
  error: string | null
  emptyMessage?: string
  onClearAll?: () => void
  onRetry?: () => void
}

/**
 * Wraps `ProductGrid` with uniform storefront loading and retryable error states
 * while preserving the existing grid layout and styling.
 */
export const ListingGridSection: React.FC<ListingGridSectionProps> = ({
  products,
  isLoading,
  error,
  emptyMessage,
  onClearAll,
  onRetry,
}) => {
  const { language, t } = useLocale()

  if (error) {
    return (
      <div className="product-grid-wrapper">
        <div className="product-grid-section">
          <div className="product-grid-empty" role="alert">
            <p className="product-grid-empty-title">{error}</p>
            {onRetry && (
              <button type="button" className="product-grid-empty-clear-btn" onClick={onRetry}>
                {language === 'ar'
                  ? t('common.retry', { defaultValue: 'إعادة المحاولة' })
                  : t('common.retry', { defaultValue: 'Try again' })}
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (isLoading && products.length === 0) {
    return (
      <div className="product-grid-wrapper">
        <div className="product-grid-section">
          <div className="product-grid-empty" role="status" aria-live="polite">
            <p className="product-grid-empty-subtitle">
              {language === 'ar'
                ? t('common.loadingProducts', { defaultValue: 'جاري تحميل المنتجات...' })
                : t('common.loadingProducts', { defaultValue: 'Loading products...' })}
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <ProductGrid
      products={products}
      emptyMessage={emptyMessage}
      onClearAll={onClearAll}
    />
  )
}
