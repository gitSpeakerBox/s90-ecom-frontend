import { X } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { SizeGuide } from '../../../../components/products/SizeGuide'
import type { Product } from '../../../../../shared/types/product'
import type { ProductPageController } from '../useProductPage'

interface Props {
  sizeGuide: ProductPageController['sizeGuide']
  rawProduct: Product
  isJersey: boolean
}

/** "View size guide" dialog. */
export function ProductSizeGuideModal({ sizeGuide, rawProduct, isJersey }: Props) {
  const { t, language } = useLocale()
  if (!sizeGuide.isOpen) return null
  return (
    <div className="zoom-modal-backdrop" onClick={sizeGuide.close}>
      {/* Shoes: the tall EU 30–60 chart scrolls inside a height-limited modal (header stays visible). */}
      <div
        className={`size-guide-modal-content${isJersey ? '' : ' size-guide-modal-content--scroll'}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="size-guide-modal-header">
          <h3>{t('productDetail.sizingGuide')}</h3>
          <button
            type="button"
            className="zoom-close-btn"
            onClick={sizeGuide.close}
            aria-label="Close size guide"
          >
            <X size={20} />
          </button>
        </div>
        <div className="size-guide-modal-body">
          <p>{t('productDetail.sizeGuideIntro', { defaultValue: 'Find your optimal fit. Measurements refer to body dimensions.' })}</p>
          <SizeGuide product={rawProduct} language={language} t={t} tableClassName="modal-table" />
        </div>
      </div>
    </div>
  )
}
