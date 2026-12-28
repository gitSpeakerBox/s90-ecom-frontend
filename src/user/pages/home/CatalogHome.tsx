import React, { useState, useMemo, useRef, useCallback } from 'react'
import { useSearchParams, Navigate } from 'react-router-dom'
import { useLocale } from '../../context/LocaleContext'
import { useBannersVersion } from '../../../shared/services/bannerService'
import { useCollectionsVersion } from '../../../shared/services/collectionAvailability'
import { HeroSlider } from '../../components/common/HeroSlider'
import type { HeroSlideItem } from '../../components/common/HeroSlider'
import {
  ProductHeader,
  FilterDrawer,
  Pagination,
} from '../../components/products'
import { AboutSection } from '../../components/common/AboutSection'
import { CollectionSubBanner } from '../../components/common/CollectionSubBanner'
import type { CollectionBannerCard } from '../../../shared/data/collectionBanners'
import type { LandingHeroSlideItem } from '../../../shared/data/landing'
import type { ProductType } from '../../../shared/types/product'
import type { ProductFilterOptions } from '../../services/productService'
import { getCollectionSlugForCategory, isCollectionPathActive } from '../../../shared/data/collections'
import { useStorefrontListing } from '../../hooks/useStorefrontListing'
import { ListingGridSection } from '../../components/products/ListingGridSection'
import { useProductFilterChips } from '../../hooks/useProductFilterChips'
import { heroTitleKey } from '../../services/landingService'
import { usePageMeta, pageTitle } from '../../hooks/usePageMeta'
import { metaDescription } from '../../../shared/utils/pageMeta'

/** Page title of each catalog page: the Home page's section name ("Football Jerseys Collection", …). */
const SECTION_TITLE_KEY: Record<ProductType, string> = {
  jersey: 'landing.jerseysSection',
  shoe: 'landing.shoesSection',
  clothes: 'landing.clothesSection',
}

export interface CatalogHomeProps {
  /** Product type listed on the page. */
  type: ProductType
  /** Page wrapper class (each page keeps its own). */
  className: string
  /** Hero slides of the page (read on every render: banners are filled in place). */
  getHeroSlides: () => LandingHeroSlideItem[]
  /** Collection cards shown above the products (read on every render). */
  getCollectionCards: () => CollectionBannerCard[]
  /** Heading of the collection cards row. */
  collectionHeading: string
}

/**
 * Catalog page of one product type (/jerseys, /shoes, /clothes): optional hero
 * slider, collection cards, the filterable / sortable / paginated product grid
 * and About. `?category=<name>` redirects to that category's page.
 */
export const CatalogHome: React.FC<CatalogHomeProps> = ({
  type,
  className,
  getHeroSlides,
  getCollectionCards,
  collectionHeading,
}) => {
  const { t, currency } = useLocale()
  const [searchParams] = useSearchParams()
  usePageMeta({
    title: pageTitle(t(SECTION_TITLE_KEY[type])),
    description: metaDescription(t('footer.brandDescription')),
  })
  // Re-render when banners (and the categories they link to) arrive from the backend.
  useBannersVersion()
  useCollectionsVersion()

  const urlCategory = searchParams.get('category') || ''
  const shouldRedirect = Boolean(urlCategory && urlCategory !== 'all')
  const redirectSlug = shouldRedirect
    ? getCollectionSlugForCategory(type, urlCategory)
    : ''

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
    productType: type,
    enabled: !shouldRedirect,
  })

  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const filtersButtonRef = useRef<HTMLButtonElement>(null)

  const activeFilters: ProductFilterOptions = useMemo(() => {
    return {
      ...filterState,
      category: 'all',
    }
  }, [filterState])

  // Consolidated filter chips hook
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

    // Smooth scroll product grid into view
    setTimeout(() => {
      const grid = document.getElementById('catalog-grid')
      if (grid) {
        grid.scrollIntoView({ behavior: 'smooth' })
      }
    }, 50)
  }

  const handleShopAllClick = useCallback(() => {
    handleClearAll()
    const grid = document.getElementById('catalog-grid')
    if (grid) {
      grid.scrollIntoView({ behavior: 'smooth' })
    }
  }, [handleClearAll])

  // Hero slides come from the hero banner data (Admin › Hero Banners);
  // blocked banners are not in the list.
  const heroSlides: HeroSlideItem[] = getHeroSlides().map((slide) => ({
    image: slide.image,
    eyebrow: t(slide.eyebrowKey),
    title: t(heroTitleKey(slide)),
    text: t(slide.textKey),
    buttonLabel: t(slide.buttonLabelKey),
    to: slide.to,
    imageAlt: slide.imageAltKey ? t(slide.imageAltKey) : undefined,
    onButtonClick: slide.action === 'shop-all' ? handleShopAllClick : undefined,
  }))

  if (shouldRedirect && redirectSlug) {
    return <Navigate to={`/collection/${redirectSlug}`} replace />
  }

  return (
    <div className={className} data-product-type={type}>
      {/* Hero Slider */}
      {/* The whole slide opens the banner's category page (drags / swipes never navigate). */}
      {heroSlides.length > 0 && <HeroSlider slides={heroSlides} wholeSlideLink />}

      {/* 4-Card Collection Sub-Banner */}
      <CollectionSubBanner
        heading={collectionHeading}
        items={getCollectionCards().filter((card) => isCollectionPathActive(card.to))}
      />

      {/* Product Section */}
      <section className="product-area-section" id="catalog-grid" aria-label={t('common.products')}>
        <div className="product-area-container">
          {/* Heading Row */}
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
          />

          {/* Pagination */}
          <Pagination
            currentPage={paginatedData.page}
            totalPages={paginatedData.totalPages}
            onPageChange={handlePageChange}
          />
        </div>
      </section>

      {/* About S90 Stores */}
      <AboutSection />

      {/* Filter Drawer */}
      <FilterDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        pageType={type}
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
