import { useId } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import { useLatestProducts } from '../../hooks/useLatestProducts'
import type { ProductType } from '../../../shared/types/product'
import { ListingGridSection } from '../products/ListingGridSection'
// Same container as the Jerseys / Shoes pages' product listing (product-area-container).
import '../products/ProductHeader.css'
import './LatestProducts.css'

/** Products shown per section: one row of 4 on desktop. */
export const LATEST_PRODUCTS_COUNT = 4

interface LatestProductsProps {
  type: ProductType
  heading: string
  /** "View all" target (the type's catalogue page). */
  viewAllTo: string
}

/**
 * Homepage: the newest products of one type (server-sorted by creation date),
 * shown with the storefront's product cards. While loading, placeholders of
 * the cards' size (and the View all link) keep the layout steady; an error offers Try again; with no
 * products the section is not shown (like the sub-banner rows).
 */
export function LatestProducts({ type, heading, viewAllTo }: LatestProductsProps) {
  const { t } = useLocale()
  const headingId = useId()
  const latest = useLatestProducts(type, LATEST_PRODUCTS_COUNT)

  if (latest.status === 'ready' && latest.products.length === 0) return null

  return (
    <section className="latest-products" aria-labelledby={headingId} data-product-type={type}>
      <div className="product-area-container">
        <h2 id={headingId} className="latest-products__heading">
          {heading}
        </h2>

        {latest.status === 'loading' ? (
          <div className="product-grid-wrapper" role="status" aria-live="polite">
            <span className="latest-products__sr-only">
              {t('common.loadingProducts', { defaultValue: 'Loading products...' })}
            </span>
            <div className="product-grid-container" aria-hidden="true">
              {Array.from({ length: LATEST_PRODUCTS_COUNT }, (_, i) => (
                <div key={i} className="latest-products__placeholder">
                  <div className="latest-products__placeholder-image" />
                  <div className="latest-products__placeholder-details">
                    <div className="latest-products__placeholder-line" />
                    <div className="latest-products__placeholder-line latest-products__placeholder-line--short" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <ListingGridSection
            products={latest.products}
            isLoading={false}
            error={latest.error}
            onRetry={latest.retry}
          />
        )}

        {latest.status !== 'error' && (
          <div className="latest-products__footer">
            <Link to={viewAllTo} className="latest-products__view-all">
              <span>{t('collections.viewAll', { defaultValue: 'View all' })}</span>
              <ArrowRight size={14} className="latest-products__view-all-arrow" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  )
}
