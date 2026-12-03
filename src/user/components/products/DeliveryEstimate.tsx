import { Truck } from 'lucide-react'
import { deliveryDaysFor, useShippingSettings } from '../../../shared/services/shippingService'
import './DeliveryEstimate.css'

interface DeliveryEstimateProps {
  /** Customer's selected delivery country (ISO code). */
  countryCode: string
  t: (key: string, options?: Record<string, unknown>) => string
}

/**
 * Product page › Estimated Delivery card (below the size selector).
 * The days come from the saved shipping settings (Admin › Settings › Shipping &
 * Delivery, GET /api/settings/shipping) for the customer's selected country and
 * follow it when it changes. Nothing is hard-coded: without saved days for the
 * country a fallback message is shown instead of an estimate.
 */
export function DeliveryEstimate({ countryCode, t }: DeliveryEstimateProps) {
  const settings = useShippingSettings()
  // Settings still loading: show nothing rather than a misleading fallback.
  if (settings.status === 'loading' && !settings.settings) return null
  const days = deliveryDaysFor(settings, countryCode)

  return (
    <section className="delivery-estimate" aria-labelledby="delivery-estimate-title" aria-live="polite">
      <span className="delivery-estimate__icon" aria-hidden="true">
        <Truck size={18} strokeWidth={1.75} />
      </span>
      <div className="delivery-estimate__body">
        <div className="delivery-estimate__row">
          <h3 id="delivery-estimate-title" className="delivery-estimate__title">
            {t('productDetail.deliveryEstimate.title', { defaultValue: 'Estimated Delivery' })}
          </h3>
          {days && (
            <span className="delivery-estimate__days">
              {days.min === days.max
                ? t('productDetail.deliveryEstimate.daysExact', { count: days.min, defaultValue: `${days.min} Business Days` })
                : t('productDetail.deliveryEstimate.daysRange', { min: days.min, max: days.max, defaultValue: `${days.min}–${days.max} Business Days` })}
            </span>
          )}
        </div>
        <p className="delivery-estimate__note">
          {days
            ? t('productDetail.deliveryEstimate.note', { defaultValue: 'Delivery estimate based on your selected country.' })
            : t('productDetail.deliveryEstimate.unavailable', {
                defaultValue: 'A delivery estimate is not available for your selected country yet.',
              })}
        </p>
      </div>
    </section>
  )
}
