import React from 'react'
import { useParams, Link } from 'react-router-dom'
import { useLocale } from '../../../context/LocaleContext'
import { DeliveryEstimate } from '../../../components/products/DeliveryEstimate'
import { BadgeSelector } from '../../../components/products/BadgeSelector'
import { useProductPage } from './useProductPage'
import { ProductLoadError, ProductLoading, ProductNotFound } from './components/ProductPageStatus'
import { ProductGallery, ProductImageViewer } from './components/ProductGallery'
import { ProductInformation } from './components/ProductInformation'
import {
  ProductAddOns,
  ProductPersonalisation,
  ProductStyleOptions,
} from '../../../components/products/options/ProductOptionControls'
import { ProductSizeSelector } from './components/ProductSizeSelector'
import { ProductActions } from './components/ProductActions'
import { ProductDescription, ProductMobileInformation } from './components/ProductDescription'
import { ProductSizeGuideModal } from './components/ProductSizeGuideModal'
import { hasSizeGuide } from '../../../components/products/sizeGuideAvailability'
import { ProductComparison } from './components/ProductComparison'
import { RelatedProducts } from './components/RelatedProducts'
import { ProductReels } from './components/ProductReels'
import { usePageMeta, pageTitle, canonicalPathOf } from '../../../hooks/usePageMeta'
import { absoluteUrl, metaDescription } from '../../../../shared/utils/pageMeta'
import { galleryImagesOf, productStructuredData } from './productPage.model'
import './ProductPage.css'

/** Product page (`/product/:slug`). A new slug starts with a fresh page state. */
export const ProductPage: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>()
  return <ProductPageContent key={slug} slug={slug} />
}

const ProductPageContent: React.FC<{ slug: string }> = ({ slug }) => {
  const { language, currency, country, t } = useLocale()
  const page = useProductPage(slug)
  const { rawProduct, product, kind } = page
  const { isJersey } = kind

  const notFound = !page.isLoading && !page.errorText && (!rawProduct || !product)
  usePageMeta(
    rawProduct && product
      ? {
          title: pageTitle(product.name),
          description: metaDescription(product.description) || undefined,
          image: galleryImagesOf(rawProduct)[0],
          type: 'product',
          jsonLd: productStructuredData(rawProduct, product, absoluteUrl(canonicalPathOf(`/product/${rawProduct.slug}`, ''))),
        }
      : notFound
        ? { title: pageTitle(t('common.productNotFound')), noindex: true }
        : null
  )

  if (page.isLoading) return <ProductLoading />
  if (page.errorText) return <ProductLoadError message={page.errorText} onRetry={page.retry} />
  if (!rawProduct || !product) return <ProductNotFound />

  const sectionProps = { sections: page.sections, product, rawProduct, kind }

  return (
    <div className="product-detail-page">
      {/* Top Breadcrumb */}
      <nav className="product-breadcrumb" aria-label="Breadcrumb">
        <span className="breadcrumb-separator">/</span>
        <Link to={page.catalogPath} className="breadcrumb-link">{page.catalogName.toUpperCase()}</Link>
        <span className="breadcrumb-separator">/</span>
        <span className="breadcrumb-current">{product.name.toUpperCase()}</span>
      </nav>

      {/* Main Two Column Grid */}
      <div className="product-detail-layout">
        {/* ================= LEFT COLUMN: GALLERY & EXPANDABLE ACCORDIONS ================= */}
        <div className="product-left-column">
          <ProductGallery gallery={page.gallery} productName={product.name} />

          {/* Desktop Left Column Accordions */}
          <div className="product-accordions-desktop">
            <ProductDescription {...sectionProps} />
          </div>
        </div>

        {/* ================= RIGHT COLUMN: PRODUCT INFORMATION & ACTIONS ================= */}
        <div className="product-right-column">
          <ProductInformation info={page.info} productName={product.name} />

          {isJersey && <ProductStyleOptions style={page.style} onOpenComparison={page.comparison.open} />}

          {/* Options: Select Badges — the jersey's badges from Admin › Badges (image, name, saved price) */}
          {isJersey && page.badges.selectable.length > 0 && (
            <BadgeSelector
              badges={page.badges.selectable}
              selectedIds={page.badges.selectedIds}
              onToggle={page.badges.toggle}
              language={language}
              currency={currency}
              t={t}
            />
          )}

          {isJersey && <ProductPersonalisation personalisation={page.personalisation} />}

          <ProductSizeSelector
            size={page.size}
            sizes={product.availableSizes}
            productType={kind.type}
            jerseyProduct={kind.jerseyProduct}
            {...(hasSizeGuide(rawProduct) ? { onOpenSizeGuide: page.sizeGuide.open } : {})}
          />

          {/* Estimated Delivery (saved delivery days of the customer's selected country) */}
          <DeliveryEstimate countryCode={country?.code ?? ''} t={t} />

          {isJersey && <ProductAddOns addOns={page.addOns} />}

          <ProductActions actions={page.actions} />

          {/* Mobile Product Information Toggle Row & Accordions */}
          <ProductMobileInformation {...sectionProps} />
        </div>
      </div>

      {/* ================= MEDIA ROW: IMAGES & VIDEOS OF THIS PRODUCT TYPE (Admin › Reels Management) ================= */}
      <ProductReels category={kind.type} />

      {/* ================= BOTTOM: YOU MAY ALSO LIKE SECTION ================= */}
      <RelatedProducts related={page.related} productType={kind.type} catalogPath={page.catalogPath} />

      {/* ================= FULL SCREEN IMAGE VIEWER ================= */}
      <ProductImageViewer gallery={page.gallery} productName={product.name} />

      {/* ================= MODAL: SIZE GUIDE POPUP ================= */}
      <ProductSizeGuideModal sizeGuide={page.sizeGuide} rawProduct={rawProduct} />

      <ProductComparison comparison={page.comparison} />
    </div>
  )
}
