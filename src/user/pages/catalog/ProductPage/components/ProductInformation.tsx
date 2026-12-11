import { Truck } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import type { ProductPageController } from '../useProductPage'

interface Props {
  info: ProductPageController['info']
  productName: string
}

/** Badge label, title, subtitle and the estimated delivery pill. */
export function ProductInformation({ info, productName }: Props) {
  const { t } = useLocale()
  const { deliveryRange } = info
  return (
    <>
      {/* Badge & Series */}
      <div className="product-meta-header">
        <span className="product-top-badge">{info.topBadge}</span>
      </div>

      {/* Main Title */}
      <h1 className="product-title-heading">{productName}</h1>

      {/* Subtitle / Season */}
      <p className="product-subtitle">{info.subtitle}</p>

      {/* Estimated Delivery pill */}
      {deliveryRange && (
        <div className="estimated-delivery-pill">
          <Truck size={14} className="delivery-icon" />
          <span className="delivery-text">
            {deliveryRange.start === deliveryRange.end
              ? t('productDetail.estimatedDeliveryExact', { date: deliveryRange.start })
              : t('productDetail.estimatedDelivery', {
                  start: deliveryRange.start,
                  end: deliveryRange.end,
                })}
          </span>
        </div>
      )}
    </>
  )
}
