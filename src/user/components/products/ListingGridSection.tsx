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
  /** Leading cards visible without scrolling (the grid is at the top of the page). */
  eagerCount?: number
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
  eagerCount,
}) => {
  const { language, t } = useLocale()

  const retryLabel = language === 'ar'
    ? t('common.retry', { defaultValue: 'إعادة المحاولة' })
    : t('common.retry', { defaultValue: 'Try again' })
  const loadingLabel = language === 'ar'
    ? t('common.loadingProducts', { defaultValue: 'جاري تحميل المنتجات...' })
    : t('common.loadingProducts', { defaultValue: 'Loading products...' })

  if (error && products.length === 0) {
    return (
      <div className="product-grid-wrapper">
        <div className="product-grid-section">
          <div className="product-grid-empty" role="alert">
            <p className="product-grid-empty-title">{error}</p>
            {onRetry && (
              <button type="button" className="product-grid-empty-clear-btn" onClick={onRetry}>
                {retryLabel}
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
              {loadingLabel}
            </p>
          </div>
        </div>
      </div>
    )
  }

  // Earlier products stay visible while loading, and after a failed request.
  return (
    <div className="listing-results" aria-busy={isLoading}>
      {error && (
        <div className="product-grid-wrapper">
          <div className="listing-results-error" role="alert">
            <span>{error}</span>
            {onRetry && (
              <button type="button" className="product-grid-empty-clear-btn" onClick={onRetry}>
                {retryLabel}
              </button>
            )}
          </div>
        </div>
      )}
      {isLoading && (
        <div className="listing-results-loading" role="status">
          {loadingLabel}
        </div>
      )}
      <div className={isLoading ? 'listing-results-grid is-loading' : 'listing-results-grid'}>
        <ProductGrid
          products={products}
          emptyMessage={emptyMessage}
          onClearAll={onClearAll}
          eagerCount={eagerCount}
        />
      </div>
    </div>
  )
}
