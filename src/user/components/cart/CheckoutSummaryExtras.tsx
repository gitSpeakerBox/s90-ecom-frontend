import React, { useState } from 'react'
import { Truck } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import type { DeliveryDays } from '../../../shared/services/shippingService'
import './CheckoutSummaryExtras.css'

/**
 * Estimated delivery for the delivery country: the dates from today plus the
 * delivery days saved in Admin › Settings › Shipping & Delivery, e.g.
 * "December 12 – December 15, 2026", with the duration ("Delivery in 7–10 days").
 */
export const DeliveryEstimateCard: React.FC<{ days: DeliveryDays }> = ({ days }) => {
  const { t, language } = useLocale()
  // Today, read once when the card appears (dates count from the day of the visit).
  const [today] = useState(() => new Date())
  const at = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n)
  const start = at(days.min)
  const end = at(days.max)
  const locale = language === 'ar' ? 'ar' : 'en-US'
  const withYear = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', year: 'numeric' })
  const sameYear = start.getFullYear() === end.getFullYear()
  const startText = (sameYear ? new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric' }) : withYear).format(start)
  const range = days.min === days.max ? withYear.format(end) : `${startText} – ${withYear.format(end)}`
  const duration =
    days.min === days.max
      ? t('checkout.deliveryCard.durationExact', { count: days.min, defaultValue: `Delivery in ${days.min} days` })
      : t('checkout.deliveryCard.durationRange', { min: days.min, max: days.max, defaultValue: `Delivery in ${days.min}–${days.max} days` })

  return (
    <div className="checkout-delivery-card" data-testid="delivery-estimate">
      <span className="checkout-delivery-card__icon" aria-hidden="true">
        <Truck size={16} strokeWidth={1.8} />
      </span>
      <div className="checkout-delivery-card__text">
        <span className="checkout-delivery-card__title">{t('checkout.deliveryCard.title', { defaultValue: 'Estimated Delivery' })}</span>
        <span className="checkout-delivery-card__dates">{range}</span>
        <span className="checkout-delivery-card__duration">{duration}</span>
      </div>
    </div>
  )
}
