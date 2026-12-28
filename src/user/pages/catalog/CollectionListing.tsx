import React, { useState, useMemo, useRef } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronRight, ChevronLeft } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import {
  ProductHeader,
  FilterDrawer,
  Pagination,
} from '../../components/products'
import { ListingGridSection } from '../../components/products/ListingGridSection'
import { useProductFilterChips } from '../../hooks/useProductFilterChips'
import { useStorefrontListing } from '../../hooks/useStorefrontListing'
import { getLocalizedCategory } from '../../services/productService'
import type { ProductFilterOptions } from '../../services/productService'
import { getCollectionBySlug, isCollectionSlugActive } from '../../../shared/data/collections'
import { useCollectionsVersion } from '../../../shared/services/collectionAvailability'
import { NotFound } from '../errors/NotFound'
import { usePageMeta, pageTitle } from '../../hooks/usePageMeta'
import { metaDescription } from '../../../shared/utils/pageMeta'
import './CollectionListing.css'

/** Inactive collections (Admin › Collections) are not available to customers. */
export const CollectionListing: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>()
  // Re-check once the backend's categories (and their Active status) are loaded.
  const categoriesVersion = useCollectionsVersion()
  if (!isCollectionSlugActive(slug)) return <NotFound />
  return <CollectionListingContent categoriesVersion={categoriesVersion} />
}

const CollectionListingContent: React.FC<{ categoriesVersion: number }> = ({ categoriesVersion }) => {
  const { t, language, currency } = useLocale()
  const { slug = '' } = useParams<{ slug: string }>()

  const collectionInfo = useMemo(() => {
    void categoriesVersion
    return getCollectionBySlug(slug)
  }, [slug, categoriesVersion])

  const {
    filterState,
    setFilterState,
    sort,
    setCurrentPage,
    paginatedData,
    filterOptionProducts,
    filterFacets,
    isLoading,
    error,
    retry,
    handlePageChange,
    handleApplyFilters,
    handleClearAllFilters: handleClearAll,
  } = useStorefrontListing({
    productType: collectionInfo.type,
    fixedCategory: collectionInfo.slug || slug,
  })

  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const filtersButtonRef = useRef<HTMLButtonElement>(null)

  const activeFilters: ProductFilterOptions = useMemo(() => {
    return {
      ...filterState,
      category: collectionInfo.category,
    }
  }, [filterState, collectionInfo.category])

  const { chips, handleRemoveChip } = useProductFilterChips({
    filterState,
    setFilterState,
    setCurrentPage,
    currency,
    t,
  })

  const handleApplyDrawer = (
    newFilters: ProductFilterOptions,
    newSort: string
  ) => {
    const { category: _discardCat, ...rest } = newFilters
    handleApplyFilters(rest, newSort)

    setTimeout(() => {
      const grid = document.getElementById('catalog-grid')
      if (grid) {
        grid.scrollIntoView({ behavior: 'smooth' })
      }
    }, 50)
  }

  // Explicit per product type (EN / AR from the locale files).
  const parentLabel = t(`productTypes.${collectionInfo.type}`)

  const collectionTitle = useMemo(() => {
    if (collectionInfo.titleKey) {
      const translated = t(collectionInfo.titleKey)
      if (translated && translated !== collectionInfo.titleKey) {
        return translated
      }
    }
    return getLocalizedCategory(collectionInfo.category, language)
  }, [collectionInfo.titleKey, collectionInfo.category, language, t])

  usePageMeta({
    title: pageTitle(collectionTitle),
    description: metaDescription(t('footer.brandDescription')),
  })

  const isRTL = language === 'ar'
  const ChevronIcon = isRTL ? ChevronLeft : ChevronRight

  return (
    <div className="collection-listing-page">
      {/* Breadcrumb + Collection Heading */}
      <div className="collection-breadcrumb-wrapper">
        <nav
          className="collection-breadcrumb"
          aria-label={t('common.breadcrumb', { defaultValue: 'Breadcrumb' })}
        >
          <ol className="collection-breadcrumb-list">
           
            <li className="collection-breadcrumb-sep" aria-hidden="true">
              <ChevronIcon size={14} />
            </li>
            <li className="collection-breadcrumb-item">
              <Link to={collectionInfo.parentPath} className="collection-breadcrumb-link">
                {parentLabel}
              </Link>
            </li>
            <li className="collection-breadcrumb-sep" aria-hidden="true">
              <ChevronIcon size={14} />
            </li>
            <li className="collection-breadcrumb-item collection-breadcrumb-current" aria-current="page">
              {collectionTitle}
            </li>
          </ol>
        </nav>
        <h1 className="collection-heading">{collectionTitle}</h1>
      </div>

      {/* Product Section */}
      <section
        className="product-area-section"
        id="catalog-grid"
        aria-label={t('common.products')}
      >
        <div className="product-area-container">
          {/* Heading Row with Active Filters */}
          <ProductHeader
            totalCount={paginatedData.total}
            activeFiltersCount={chips.length}
            onOpenFilters={() => setIsDrawerOpen(true)}
            filtersButtonRef={filtersButtonRef}
            chips={chips}
            onRemoveChip={handleRemoveChip}
            onClearAll={handleClearAll}
          />

          {/* Product Grid */}
          <ListingGridSection
            products={paginatedData.items}
            isLoading={isLoading}
            error={error}
            emptyMessage={t('filters.emptyMessage')}
            onClearAll={handleClearAll}
            onRetry={retry}
            eagerCount={4}
          />

          {/* Working Pagination */}
          <Pagination
            currentPage={paginatedData.page}
            totalPages={paginatedData.totalPages}
            onPageChange={handlePageChange}
          />
        </div>
      </section>

      {/* Filter Drawer */}
      <FilterDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        pageType={collectionInfo.type}
        products={filterOptionProducts}
        facets={filterFacets}
        activeFilters={activeFilters}
        sort={sort}
        onApply={handleApplyDrawer}
        triggerButtonRef={filtersButtonRef}
      />
    </div>
  )
}

