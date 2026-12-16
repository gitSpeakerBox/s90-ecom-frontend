import { useLocale } from '../../../../context/LocaleContext'
import type { JerseyProduct, ProductType } from '../../../../../shared/types/product'
import type { ProductPageController } from '../useProductPage'

interface SizeSelectorProps {
  size: ProductPageController['size']
  sizes: (string | number)[]
  productType: ProductType | null
  jerseyProduct: JerseyProduct | null
  /** Unset when the product type has no size guide. */
  onOpenSizeGuide?: () => void
}

function sizeGroupLabel(productType: ProductType | null, jerseyProduct: JerseyProduct | null, t: (key: string, options?: Record<string, unknown>) => string): string {
  switch (productType) {
    case 'jersey':
      return t(`productDetail.sizeGuideTabs.${jerseyProduct?.sizeType ?? 'men'}`)
    case 'shoe':
      return t('productDetail.shoeSizes', { defaultValue: 'SHOE SIZES' })
    case 'clothes':
      return t('productDetail.clothesSizes')
    default:
      return ''
  }
}

/** Size chips: unavailable sizes stay visible and explain why they can't be chosen. */
export function ProductSizeSelector({ size, sizes, productType, jerseyProduct, onOpenSizeGuide }: SizeSelectorProps) {
  const { t } = useLocale()
  return (
    <div className="option-section size-selector-section">
      <div className="option-label-row between">
        <span className="option-label">{t('catalog.filterGroup.size', { defaultValue: 'SELECT SIZE' })}</span>
        {onOpenSizeGuide && (
          <button
            type="button"
            className="view-size-guide-btn"
            onClick={onOpenSizeGuide}
          >
            {t('productDetail.viewSizeGuide')}
          </button>
        )}
      </div>
      <div className="size-group-sublabel">
        {sizeGroupLabel(productType, jerseyProduct, t).toUpperCase()}
      </div>
      <div className="size-selector-grid">
        {sizes.map((sz) => {
          const isSelected = String(size.selected) === String(sz)
          const isUnavailable = size.isUnavailable(sz)
          return (
            <button
              key={String(sz)}
              type="button"
              className={`size-chip-box ${isSelected ? 'is-selected' : ''} ${isUnavailable ? 'is-unavailable' : ''}`}
              // Unavailable sizes stay visible and focusable; clicking explains why they can't be chosen.
              aria-disabled={isUnavailable || undefined}
              aria-label={isUnavailable ? `${String(sz)} – ${t('productDetail.sizeUnavailable', { defaultValue: 'unavailable' })}` : undefined}
              title={isUnavailable ? t('productDetail.sizeUnavailable', { defaultValue: 'unavailable' }) : undefined}
              onClick={() => size.select(sz)}
            >
              {String(sz)}
            </button>
          )
        })}
      </div>
      {size.error && (
        <p className="size-error-notice">{t('productDetail.pleaseSelectSize')}</p>
      )}
      {size.unavailableClicked && !size.error && (
        <p className="size-error-notice size-unavailable-notice" role="alert">
          {t('productDetail.sizeCurrentlyUnavailable', { defaultValue: 'This size is currently unavailable.' })}
        </p>
      )}
    </div>
  )
}
