import { useLocale } from '../../../../context/LocaleContext'
import type { JerseyProduct } from '../../../../../shared/types/product'
import type { ProductPageController } from '../useProductPage'

interface SizeSelectorProps {
  size: ProductPageController['size']
  sizes: (string | number)[]
  isJersey: boolean
  jerseyProduct: JerseyProduct | null
  onOpenSizeGuide: () => void
}

/** Size chips: unavailable sizes stay visible and explain why they can't be chosen. */
export function ProductSizeSelector({ size, sizes, isJersey, jerseyProduct, onOpenSizeGuide }: SizeSelectorProps) {
  const { t } = useLocale()
  return (
    <div className="option-section size-selector-section">
      <div className="option-label-row between">
        <span className="option-label">{t('catalog.filterGroup.size', { defaultValue: 'SELECT SIZE' })}</span>
        <button
          type="button"
          className="view-size-guide-btn"
          onClick={onOpenSizeGuide}
        >
          {t('productDetail.viewSizeGuide')}
        </button>
      </div>
      <div className="size-group-sublabel">
        {isJersey
          ? t(`productDetail.sizeGuideTabs.${jerseyProduct?.sizeType ?? 'men'}`).toUpperCase()
          : t('productDetail.shoeSizes', { defaultValue: 'SHOE SIZES' }).toUpperCase()}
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
