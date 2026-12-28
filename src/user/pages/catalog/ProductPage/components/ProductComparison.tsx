import { X } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { ProductImage } from '../../../../../shared/components/ProductImage/ProductImage'
import type { ProductPageController } from '../useProductPage'
import { useDialogFocus } from '../../../../hooks/useDialogFocus'

type Comparison = ProductPageController['comparison']

interface ColumnProps {
  comparison: Comparison
  src: string
  label: string
  summary: string
  className: string
}

/** One version: its photo (or the neutral placeholder), name and explanation. */
function ComparisonColumn({ comparison, src, label, summary, className }: ColumnProps) {
  return (
    <div className={className}>
      <div
        className="comparison-image-container"
        onClick={() => comparison.zoom(src)}
        role="button"
        tabIndex={0}
        aria-label={`Zoom ${label} image`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            comparison.zoom(src)
          }
        }}
      >
        <ProductImage
          src={src}
          alt={label}
          className="comparison-jersey-img"
          loading="lazy"
          iconSize={40}
        />
      </div>

      <h4 className="comparison-tier-name">{label}</h4>
      <p className="comparison-tier-summary">{summary}</p>
    </div>
  )
}

/** Stadium vs Authentic comparison dialog and its enlarged photo. */
export function ProductComparison({ comparison }: { comparison: Comparison }) {
  const { t } = useLocale()
  // Focus in on open, Tab kept inside, focus back to the opener on close. The
  // comparison's trap pauses while its image zoom (opened on top of it) is shown.
  const comparisonRef = useDialogFocus<HTMLDivElement>(comparison.isOpen, { trap: !comparison.zoomImage })
  const zoomRef = useDialogFocus<HTMLDivElement>(Boolean(comparison.zoomImage))
  return (
    <>
      {/* ================= MODAL: STADIUM VS AUTHENTIC COMPARISON ================= */}
      {comparison.isOpen && (
        <div className="zoom-modal-backdrop" onClick={comparison.close}>
          <div
            ref={comparisonRef}
            className="comparison-modal-content"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="comparison-modal-title"
          >
            <div className="comparison-modal-header">
              <button
                type="button"
                className="comparison-modal-close-btn"
                onClick={comparison.close}
                aria-label={t('productDetail.comparison.close')}
              >
                <X size={18} />
              </button>
              <div className="comparison-header-titles">
                <h3 id="comparison-modal-title">{t('productDetail.comparison.title')}</h3>
                <p className="comparison-modal-subtitle">{t('productDetail.comparison.subtitle')}</p>
              </div>
            </div>

            <div className="comparison-modal-body">
              {/* Two Column Visual Cards */}
              <div className="comparison-columns-grid">
                <ComparisonColumn
                  comparison={comparison}
                  src={comparison.images.stadium}
                  label={t('productDetail.comparison.stadiumLabel')}
                  summary={t('productDetail.comparison.stadiumSummary')}
                  className="comparison-column-card"
                />
                <ComparisonColumn
                  comparison={comparison}
                  src={comparison.images.authentic}
                  label={t('productDetail.comparison.authenticLabel')}
                  summary={t('productDetail.comparison.authenticSummary')}
                  className="comparison-column-card is-authentic-card"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: COMPARISON IMAGE LIGHTBOX ZOOM ================= */}
      {comparison.zoomImage && (
        <div className="zoom-modal-backdrop" onClick={comparison.closeZoom}>
          <div
            ref={zoomRef}
            className="zoom-modal-content"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={t('productDetail.comparison.title')}
          >
            <button
              type="button"
              className="zoom-close-btn"
              onClick={comparison.closeZoom}
              aria-label={t('productDetail.comparison.closeZoom')}
            >
              <X size={24} />
            </button>
            <img src={comparison.zoomImage} alt="Enlarged comparison view" className="zoom-expanded-img" />
          </div>
        </div>
      )}
    </>
  )
}
