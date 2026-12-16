import type { ReactNode } from 'react'
import { AlertCircle, ChevronDown, FileText, Menu, RefreshCw, Ruler, Star, Truck } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { SizeGuide } from '../../../../components/products/SizeGuide'
import { hasSizeGuide } from '../../../../components/products/sizeGuideAvailability'
import type { Product } from '../../../../../shared/types/product'
import type { ProductSectionKey } from '../productPage.model'
import type { ProductKind } from '../../../../components/products/options/productSelection.model'
import type { ProductPageController } from '../useProductPage'

interface Props {
  sections: ProductPageController['sections']
  /** The product in the page language. */
  product: Product
  /** The product as loaded (for the size charts). */
  rawProduct: Product
  kind: ProductKind
}

interface RowProps {
  sectionKey: ProductSectionKey
  sections: ProductPageController['sections']
  icon: ReactNode
  title: string
  children: ReactNode
}

function AccordionRow({ sectionKey, sections, icon, title, children }: RowProps) {
  const isOpen = sections.expanded[sectionKey]
  return (
    <div className={`accordion-row ${isOpen ? 'is-open' : ''}`}>
      <button
        type="button"
        className="accordion-header"
        onClick={() => sections.toggle(sectionKey)}
        aria-expanded={isOpen}
      >
        <div className="accordion-title-left">
          {icon}
          <span>{title}</span>
        </div>
        <ChevronDown size={16} className="accordion-chevron" />
      </button>
      {isOpen && <div className="accordion-body">{children}</div>}
    </div>
  )
}

/**
 * Description, size chart, care, shipping, reviews and returns. The same rows
 * (and open/closed state) are shown in the left column on desktop and under
 * "Product information" on mobile.
 */
export function ProductDescription({ sections, product, rawProduct, kind }: Props) {
  const { t, language } = useLocale()
  const { isJersey, jerseyProduct, shoeProduct, clothesProduct } = kind
  return (
    <div className="product-accordions-group">
      {/* 1. Description */}
      <AccordionRow
        sectionKey="description"
        sections={sections}
        icon={<FileText size={15} className="accordion-icon" />}
        title={t('productDetail.description').toUpperCase()}
      >
        <p>{product.description}</p>
        {/* Only details saved for the product (Admin › Products); nothing is made up when a field is empty. */}
        {isJersey && (jerseyProduct?.fit || jerseyProduct?.material || product.features?.length) ? (
          <ul className="accordion-features-list">
            {jerseyProduct?.fit && <li><strong>{t('catalog.filterGroup.fit', { defaultValue: 'Fit' })}:</strong> {jerseyProduct.fit}</li>}
            {jerseyProduct?.material && <li><strong>{t('catalog.filterGroup.material', { defaultValue: 'Material' })}:</strong> {jerseyProduct.material}</li>}
            {product.features?.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        ) : null}
        {clothesProduct && (clothesProduct.fit || clothesProduct.material || product.features?.length) ? (
          <ul className="accordion-features-list">
            {clothesProduct.fit && <li><strong>{t('catalog.filterGroup.fit', { defaultValue: 'Fit' })}:</strong> {clothesProduct.fit}</li>}
            {clothesProduct.material && <li><strong>{t('catalog.filterGroup.material', { defaultValue: 'Material' })}:</strong> {clothesProduct.material}</li>}
            {product.features?.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        ) : null}
        {shoeProduct && (shoeProduct.construction?.upperMaterial || shoeProduct.construction?.liningMaterial || shoeProduct.construction?.soleMaterial || shoeProduct.fit) ? (
          <ul className="accordion-features-list">
            {shoeProduct.construction?.upperMaterial && <li><strong>Upper:</strong> {shoeProduct.construction.upperMaterial}</li>}
            {shoeProduct.construction?.liningMaterial && <li><strong>Lining:</strong> {shoeProduct.construction.liningMaterial}</li>}
            {shoeProduct.construction?.soleMaterial && <li><strong>Sole:</strong> {shoeProduct.construction.soleMaterial}</li>}
            {shoeProduct.fit && <li><strong>Fit:</strong> {shoeProduct.fit}</li>}
          </ul>
        ) : null}
      </AccordionRow>

      {/* 2. Sizing Guide / Chart */}
      {hasSizeGuide(rawProduct) && (
        <AccordionRow
          sectionKey="sizing"
          sections={sections}
          icon={<Ruler size={15} className="accordion-icon" />}
          title={(t('productDetail.sizingChart') || t('productDetail.sizingGuide')).toUpperCase()}
        >
          {/* Men’s / Women’s / Kids tables for jerseys, the EU chart for shoes, the size-chart image for clothes. */}
          <SizeGuide product={rawProduct} language={language} t={t} />
        </AccordionRow>
      )}

      {/* 3. Care Instructions */}
      <AccordionRow
        sectionKey="care"
        sections={sections}
        icon={<AlertCircle size={15} className="accordion-icon" />}
        title={t('productDetail.careInstructions').toUpperCase()}
      >
        <p>{t('productDetail.careInstructionsContent')}</p>
      </AccordionRow>

      {/* 4. Shipping */}
      <AccordionRow
        sectionKey="shipping"
        sections={sections}
        icon={<Truck size={15} className="accordion-icon" />}
        title={t('productDetail.shipping').toUpperCase()}
      >
        <p>{t('productDetail.shippingContent')}</p>
      </AccordionRow>

      {/* 5. Reviews */}
      <AccordionRow
        sectionKey="reviews"
        sections={sections}
        icon={<Star size={15} className="accordion-icon" />}
        title={t('productDetail.reviews').toUpperCase()}
      >
        <div className="reviews-rating-banner">
          {product.reviewCount ? (
            <>
              <span className="reviews-stars">★★★★★</span>
              <span className="reviews-score">{product.rating} / 5</span>
              <span className="reviews-count">
                ({t('productDetail.reviewCount', { count: product.reviewCount, defaultValue: '{{count}} reviews' })})
              </span>
            </>
          ) : (
            <span className="reviews-count">{t('productDetail.noReviews', { defaultValue: 'No reviews yet' })}</span>
          )}
        </div>
      </AccordionRow>

      {/* 6. Returns */}
      <AccordionRow
        sectionKey="returns"
        sections={sections}
        icon={<RefreshCw size={15} className="accordion-icon" />}
        title={t('productDetail.returns').toUpperCase()}
      >
        <p>{t('productDetail.returnsContent')}</p>
      </AccordionRow>
    </div>
  )
}

/** Mobile: "Product information" toggle row that shows the same sections. */
export function ProductMobileInformation(props: Props) {
  const { t } = useLocale()
  const { sections } = props
  return (
    <div className="mobile-product-info-wrapper">
      <div className="mobile-product-info-row">
        <button
          type="button"
          className="mobile-product-info-toggle-btn"
          onClick={sections.toggleMobile}
          aria-expanded={sections.isMobileOpen}
        >
          <div className="mobile-product-info-left">
            <Menu size={18} className="mobile-product-info-menu-icon" />
            <span className="mobile-product-info-title">
              {t('productDetail.productInformation', { defaultValue: 'PRODUCT INFORMATION' }).toUpperCase()}
            </span>
          </div>
          <div className="mobile-product-info-right">
            <span className="mobile-product-info-action-text">
              {sections.isMobileOpen
                ? t('productDetail.hide', { defaultValue: 'HIDE' }).toUpperCase()
                : t('productDetail.view', { defaultValue: 'VIEW' }).toUpperCase()}
            </span>
            <ChevronDown
              size={16}
              className={`mobile-product-info-chevron ${sections.isMobileOpen ? 'is-open' : ''}`}
            />
          </div>
        </button>
      </div>
      {sections.isMobileOpen && (
        <div className="mobile-product-accordions-container">
          <ProductDescription {...props} />
        </div>
      )}
    </div>
  )
}
