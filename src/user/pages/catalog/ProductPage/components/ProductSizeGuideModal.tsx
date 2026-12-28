import { X } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { SizeGuide } from '../../../../components/products/SizeGuide'
import { hasSizeGuide } from '../../../../components/products/sizeGuideAvailability'
import type { Product } from '../../../../../shared/types/product'
import type { ProductPageController } from '../useProductPage'
import { useDialogFocus } from '../../../../hooks/useDialogFocus'

interface Props {
  sizeGuide: ProductPageController['sizeGuide']
  rawProduct: Product
}

/**
 * "View size guide" dialog (Escape, a click outside and the close button close it;
 * the page behind does not scroll: see useProductViewer).
 * Jerseys / shoes: the measurement tables. Clothes: the size-chart image, scaled to fit the screen.
 */
export function ProductSizeGuideModal({ sizeGuide, rawProduct }: Props) {
  const { t, language } = useLocale()
  const open = sizeGuide.isOpen && hasSizeGuide(rawProduct)
  // Focus moves to the close button, Tab stays inside, focus returns to "View size guide".
  const dialogRef = useDialogFocus<HTMLDivElement>(open)
  if (!open) return null
  const isClothes = rawProduct.productType === 'clothes'
  const variant = rawProduct.productType === 'shoe' ? ' size-guide-modal-content--scroll' : isClothes ? ' size-guide-modal-content--image' : ''
  return (
    <div className="zoom-modal-backdrop" onClick={sizeGuide.close}>
      {/* Shoes: the tall EU 30–60 chart scrolls inside a height-limited modal (header stays visible). */}
      <div
        ref={dialogRef}
        className={`size-guide-modal-content${variant}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="size-guide-modal-title"
      >
        <div className="size-guide-modal-header">
          <h3 id="size-guide-modal-title">{t('productDetail.sizingGuide')}</h3>
          <button
            type="button"
            className="zoom-close-btn"
            onClick={sizeGuide.close}
            aria-label={t('productDetail.closeSizeGuide')}
          >
            <X size={20} />
          </button>
        </div>
        <div className="size-guide-modal-body">
          <p>
            {isClothes
              ? t('productDetail.clothesSizeGuideIntro')
              : t('productDetail.sizeGuideIntro', { defaultValue: 'Find your optimal fit. Measurements refer to body dimensions.' })}
          </p>
          <SizeGuide product={rawProduct} language={language} t={t} tableClassName="modal-table" />
        </div>
      </div>
    </div>
  )
}
