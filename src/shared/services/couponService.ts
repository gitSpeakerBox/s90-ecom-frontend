import { useEffect, useState } from 'react'
import { apiRequest } from '../api/client'
import { formatPrice } from '../utils/formatters'

/**
 * Coupon promotions from MongoDB (`GET /api/coupons/active`, managed in
 * Admin › Coupons). Only active promotions are returned by the backend, with
 * their name (English / Arabic), category, value, minimum and checkout code.
 */

export type CouponProductType = 'jersey' | 'shoe'

export interface StorefrontCoupon {
  id: string
  name: { en: string; ar: string }
  /** Jerseys, shoes or both. */
  productTypes: CouponProductType[]
  /** null = the coupon applies to the whole product type(s). */
  category: { id: string; slug: string; name: { en: string; ar: string } } | null
  discountType: 'percentage' | 'fixed'
  /** Percentage, or a fixed amount in QAR (the catalogue's base currency). */
  value: number
  /** Minimum eligible order amount in QAR; null = any order. */
  minSubtotal: number | null
  /** Code customers can type at checkout; null = chosen from the checkout list. */
  code: string | null
  /** Image saved with an older promotion (no longer shown); null when none. */
  image: { url: string; width?: number; height?: number } | null
}

/** Active promotions: all of them, or those of a product type (and category). */
export function fetchActiveCoupons(productType?: CouponProductType, categoryId?: string, signal?: AbortSignal): Promise<StorefrontCoupon[]> {
  return apiRequest<{ data: StorefrontCoupon[] }>('/api/coupons/active', { query: { productType, categoryId }, signal }).then((r) => r.data)
}

/** How often the announcement bar checks for coupon changes made in the Admin. */
const ANNOUNCEMENT_REFRESH_MS = 60_000

/**
 * Every active promotion, for the coupon announcement bar. Loaded when the
 * site opens and refreshed every minute and whenever the tab is shown again,
 * so coupons added, edited, deactivated or deleted in the Admin appear or
 * disappear without a reload. A failed refresh keeps the coupons already
 * shown; a failed first load shows none.
 */
export function useAnnouncementCoupons(): StorefrontCoupon[] {
  const [coupons, setCoupons] = useState<StorefrontCoupon[]>([])
  useEffect(() => {
    let controller: AbortController | null = null
    const load = () => {
      controller?.abort()
      const current = new AbortController()
      controller = current
      fetchActiveCoupons(undefined, undefined, current.signal)
        .then((list) => {
          // Keeps the same array when nothing changed, so the scrolling bar does not restart.
          setCoupons((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list))
        })
        .catch(() => {
          /* keep what is shown */
        })
    }
    load()
    const timer = window.setInterval(load, ANNOUNCEMENT_REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      controller?.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [])
  return coupons
}

/** Coupon name in the site language. */
export const couponName = (coupon: Pick<StorefrontCoupon, 'name'>, language: string) => (language === 'ar' ? coupon.name.ar : coupon.name.en) || coupon.name.en

/**
 * The discount as shown to customers: "20%" for a percentage, or the fixed
 * amount converted to the customer's currency ("QAR 50.00", "KWD 4.220").
 */
export function couponValueText(coupon: Pick<StorefrontCoupon, 'discountType' | 'value'>, language: string, currency: string): string {
  if (coupon.discountType === 'percentage') {
    const n = new Intl.NumberFormat(language === 'ar' ? 'ar-QA-u-nu-latn' : 'en-QA', { maximumFractionDigits: 2 }).format(coupon.value)
    return `${n}%`
  }
  return formatPrice(coupon.value, language, currency)
}

/** "Min. order QAR 200.00" in the customer's currency, or null when the coupon has no minimum. */
export function couponMinimumAmount(coupon: Pick<StorefrontCoupon, 'minSubtotal'>, language: string, currency: string): string | null {
  return coupon.minSubtotal ? formatPrice(coupon.minSubtotal, language, currency) : null
}
