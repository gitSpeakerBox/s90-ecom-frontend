import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { ProductImage } from '../../../../../shared/components/ProductImage/ProductImage'
import type { ProductPageController } from '../useProductPage'
import { useLocale } from '../../../../context/LocaleContext'
import { useDialogFocus } from '../../../../hooks/useDialogFocus'

interface Props {
  gallery: ProductPageController['gallery']
  productName: string
}

/** Main image (opens the full-screen viewer) and the thumbnails strip. */
export function ProductGallery({ gallery, productName }: Props) {
  const { t } = useLocale()
  return (
    <>
      {/* Main Product Image Container */}
      <div
        className="product-main-image-wrap"
        onClick={gallery.openZoom}
        role="button"
        tabIndex={0}
        aria-label={t('productDetail.viewer.zoom')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            gallery.openZoom()
          }
        }}
      >
        <div className="product-main-image-inner">
          <ProductImage
            src={gallery.activeImage}
            alt={productName}
            className="product-main-image"
            placeholderClassName=""
            iconSize={64}
            requestWidths={[600, 900, 1200]}
            sizes="(max-width: 900px) 100vw, 50vw"
            fetchPriority="high"
            loading="eager"
          />
        </div>
      </div>

      {/* Horizontal Thumbnails Row */}
      <div className="product-thumbnails-strip" role="tablist" aria-label={t('productDetail.viewer.thumbnails')}>
        {gallery.images.map((imgSrc, idx) => {
          const isSelected = idx === gallery.selectedIndex
          return (
            <button
              key={`${imgSrc}-${idx}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`product-thumbnail-btn ${isSelected ? 'is-active' : ''}`}
              onClick={() => gallery.select(idx)}
            >
              {/* Fixed 68 × 68 / 58 × 58 buttons: thumbnails scrolled out of the strip load when needed. */}
              <ProductImage src={imgSrc} alt={`${productName} thumbnail ${idx + 1}`} iconSize={20} requestWidth={160} loading="lazy" decoding="async" />
            </button>
          )
        })}
      </div>
    </>
  )
}

/** Full-screen image viewer (arrows when there is more than one image). */
export function ProductImageViewer({ gallery, productName }: Props) {
  const { t } = useLocale()
  // Focus moves to the close button, Tab stays in the viewer, focus returns to the main image.
  const viewerRef = useDialogFocus<HTMLDivElement>(gallery.isZoomOpen)
  if (!gallery.isZoomOpen) return null
  return (
    <div
      ref={viewerRef}
      className="product-fullscreen-viewer"
      onClick={gallery.closeZoom}
      role="dialog"
      aria-modal="true"
      aria-label={t('productDetail.viewer.dialog')}
    >
      <button
        type="button"
        className="fullscreen-viewer-close-btn"
        onClick={gallery.closeZoom}
        aria-label={t('productDetail.viewer.close')}
      >
        <X size={26} />
      </button>

      {gallery.images.length > 1 && (
        <button
          type="button"
          className="fullscreen-viewer-nav-btn fullscreen-viewer-nav-prev"
          onClick={(e) => {
            e.stopPropagation()
            gallery.prev()
          }}
          aria-label={t('productDetail.viewer.previous')}
        >
          <ChevronLeft size={30} />
        </button>
      )}

      <div
        className="fullscreen-viewer-image-wrap"
        onClick={(e) => e.stopPropagation()}
      >
        <ProductImage
          src={gallery.activeImage}
          alt={productName}
          className="fullscreen-viewer-img"
          iconSize={96}
        />
      </div>

      {gallery.images.length > 1 && (
        <button
          type="button"
          className="fullscreen-viewer-nav-btn fullscreen-viewer-nav-next"
          onClick={(e) => {
            e.stopPropagation()
            gallery.next()
          }}
          aria-label={t('productDetail.viewer.next')}
        >
          <ChevronRight size={30} />
        </button>
      )}
    </div>
  )
}
