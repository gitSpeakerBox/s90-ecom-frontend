import { RefreshCw, ShieldCheck, Truck } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import type { ProductPageController } from '../useProductPage'

/** Total, Add to Bag and the service perks. */
export function ProductActions({ actions }: { actions: ProductPageController['actions'] }) {
  const { t } = useLocale()
  return (
    <>
      {/* Total Row */}
      <div className="total-calculation-row">
        <span className="total-label">{t('productDetail.total')}</span>
        <span className="total-amount-display">{actions.formattedTotalPrice}</span>
      </div>

      {/* Add to Bag Button */}
      <div className="action-button-block">
        <button
          type="button"
          className={`add-to-bag-cta-btn ${actions.isAdded ? 'is-added' : ''}`}
          onClick={actions.addToBag}
        >
          {actions.isAdded ? t('productDetail.addedToBag') : t('common.addToBag')}
        </button>
      </div>

      {/* Value Perks Strip */}
      <div className="product-perks-strip">
        <div className="perk-row">
          <Truck size={16} className="perk-icon" />
          <span>{t('common.freeShippingPerk')}</span>
        </div>
        <div className="perk-row">
          <ShieldCheck size={16} className="perk-icon" />
          <span>{t('common.authenticGuaranteed')}</span>
        </div>
        <div className="perk-row">
          <RefreshCw size={16} className="perk-icon" />
          <span>{t('common.exchangePerk')}</span>
        </div>
      </div>
    </>
  )
}
