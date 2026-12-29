import { useEffect, useState } from 'react'
import { apiRequest } from '../api/client'
import { formatPrice } from '../utils/formatters'

/**
 * Coupon promotions from MongoDB (`GET /api/coupons/active`, managed in
 * Admin › Coupons). Only active promotions are returned by the backend, with
 * their name (English / Arabic), category, value, minimum and checkout code.
 */

export type CouponProductType = 'jersey' | 'shoe' | 'clothes'

const COUPON_TYPE_ORDER: CouponProductType[] = ['jersey', 'shoe', 'clothes']

/**
 * "On all jerseys" / "On all shoes & clothes" / "On all products": the product
 * types a coupon covers, each type checked explicitly (no jersey / shoe fallback).
 */
export function couponScopeText(
  productTypes: readonly CouponProductType[],
  t: (key: string, options?: Record<string, unknown>) => string
): string {
  const types = COUPON_TYPE_ORDER.filter((type) => productTypes.includes(type))
  if (types.length === COUPON_TYPE_ORDER.length) return t('coupons.onAllProducts')
  if (types.length === 2 && types.includes('jersey') && types.includes('shoe')) return t('coupons.onAllJerseysAndShoes')
  if (types.length === 1) {
    switch (types[0]) {
      case 'jersey':
        return t('coupons.onAllJerseys')
      case 'shoe':
        return t('coupons.onAllShoes')
      case 'clothes':
        return t('coupons.onAllClothes')
    }
  }
  return t('coupons.onAllTypes', { types: types.map((type) => t(`productTypes.${type}`)).join(t('coupons.typeJoiner')) })
}

export interface StorefrontCoupon {
  id: string
  name: { en: string; ar: string }
  /** Jerseys, shoes, clothes, or any combination. */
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

/** How old the announcement bar's coupons may be before they are asked for again. */
const ANNOUNCEMENT_REFRESH_MS = 5 * 60_000
/** After a failed request, the next one comes sooner. */
const ANNOUNCEMENT_RETRY_MS = 60_000

/** The bar's last answer and when it was asked for, kept while the site is open. */
let announcement: { at: number; list: StorefrontCoupon[] } | null = null

/**
 * Every active promotion, for the coupon announcement bar. Loaded when the
 * site opens and refreshed every five minutes while the tab is visible (a
 * hidden tab asks nothing; on return it refreshes only if five minutes have
 * passed), so coupons added, edited, deactivated or deleted in the Admin appear
 * or disappear without a reload. Checkout checks coupons on the server itself.
 * A failed refresh keeps the coupons already shown; a failed first load shows none.
 */
export function useAnnouncementCoupons(): StorefrontCoupon[] {
  const [coupons, setCoupons] = useState<StorefrontCoupon[]>(() => announcement?.list ?? [])
  useEffect(() => {
    let controller: AbortController | null = null
    let timer: number | undefined
    const schedule = () => {
      window.clearTimeout(timer)
      if (document.visibilityState !== 'visible' || controller) return
      const age = announcement ? Date.now() - announcement.at : Infinity
      if (age >= ANNOUNCEMENT_REFRESH_MS) load()
      else timer = window.setTimeout(schedule, ANNOUNCEMENT_REFRESH_MS - age)
    }
    const load = () => {
      controller?.abort()
      const current = new AbortController()
      controller = current
      const at = Date.now()
      fetchActiveCoupons(undefined, undefined, current.signal)
        .then((list) => {
          announcement = { at, list }
          // Keeps the same array when nothing changed, so the scrolling bar does not restart.
          setCoupons((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list))
        })
        .catch(() => {
          // Keep what is shown; counted as almost due, so it is tried again in a minute.
          if (!current.signal.aborted) announcement = { at: at - ANNOUNCEMENT_REFRESH_MS + ANNOUNCEMENT_RETRY_MS, list: announcement?.list ?? [] }
        })
        .finally(() => {
          if (controller === current) controller = null
          if (!current.signal.aborted) schedule()
        })
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      controller?.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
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
