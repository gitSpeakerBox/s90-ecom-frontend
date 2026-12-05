import { useCallback, useEffect, useMemo, useState } from 'react'
import { ApiError, apiRequest } from '../../shared/api/client'
import type { StorefrontCoupon } from '../../shared/services/couponService'
import type { CartSelection } from './cartPricingService'

/**
 * Coupons of the checkout Order Summary (POST /api/checkout/coupons).
 *
 * Only the cart's choices are sent (product, size, quantity, options, badges);
 * the server answers every active coupon with its status for this cart and
 * the discount it calculated from the saved coupon and the stored prices.
 * The order API re-checks the coupon and calculates the discount again, so
 * nothing here can change an amount. Coupons the signed-in customer has used
 * are not returned.
 */

export type CheckoutCouponStatus = 'available' | 'below_minimum' | 'no_eligible_items' | 'pending_order' | 'sign_in_required' | 'fully_used'

export interface CheckoutCouponOption extends Omit<StorefrontCoupon, 'image'> {
  /** Promotion image; null for an older code-only coupon. */
  image: StorefrontCoupon['image'] | null
  /** Applied by typing its code (not one of the listed promotions). */
  viaCode?: true
  status: CheckoutCouponStatus
  eligible: boolean
  /** Subtotal of the cart lines the coupon applies to (QAR, before shipping). */
  eligibleSubtotal: number
  /** Discount on this cart (QAR); 0 unless available. */
  discount: number
  /** Eligible amount still needed to reach the minimum (QAR). */
  shortfall: number
}

export interface CheckoutCouponsState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  options: CheckoutCouponOption[]
  /** Fetches the list again (e.g. after an order was refused because of its coupon). */
  reload: () => void
}

/** A cart line as the order and coupon APIs read it: choices only, never a price. */
export interface OrderLineChoice {
  productId: string
  size: string
  quantity: number
  version?: 'stadium' | 'authentic'
  addOn?: 'shorts' | 'track'
  nameNumber?: { name?: string; number?: string }
  badgeIds?: string[]
}

export function orderLineChoices(items: { productId?: string; size?: string | number; quantity?: number; selection?: CartSelection }[]): OrderLineChoice[] {
  return items
    .filter((i): i is typeof i & { productId: string } => Boolean(i.productId))
    .map((i) => {
      const nameNumber = i.selection?.nameNumber
      const name = nameNumber?.name?.trim()
      const number = nameNumber?.number?.trim()
      return {
        productId: i.productId,
        size: String(i.size ?? ''),
        quantity: i.quantity || 1,
        ...(i.selection?.version ? { version: i.selection.version } : {}),
        ...(i.selection?.addOn ? { addOn: i.selection.addOn } : {}),
        ...(name || number ? { nameNumber: { ...(name ? { name } : {}), ...(number ? { number } : {}) } } : {}),
        ...(i.selection?.badgeIds?.length ? { badgeIds: i.selection.badgeIds } : {}),
      }
    })
}

/**
 * The coupon list for these cart lines, fetched again whenever the cart (or
 * the signed-in customer, `customerKey`) changes. `code`: a coupon applied by
 * typing its code, so the list includes it and its discount follows the cart.
 */
export function useCheckoutCoupons(lines: OrderLineChoice[], customerKey: string | null, code: string | null = null): CheckoutCouponsState {
  const key = useMemo(() => JSON.stringify([lines, customerKey, code]), [lines, customerKey, code])
  const [reloads, setReloads] = useState(0)
  const [result, setResult] = useState<{ key: string; status: 'ready' | 'error'; options: CheckoutCouponOption[] } | null>(null)
  const reload = useCallback(() => setReloads((n) => n + 1), [])

  useEffect(() => {
    if (lines.length === 0) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      apiRequest<{ data: CheckoutCouponOption[] }>('/api/checkout/coupons', { method: 'POST', body: { items: lines, ...(code ? { code } : {}) }, signal: controller.signal })
        .then((res) => setResult({ key, status: 'ready', options: res.data }))
        .catch((err: unknown) => {
          if (controller.signal.aborted) return
          void err
          setResult({ key, status: 'error', options: [] })
        })
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // `key` covers the lines, the customer and the typed code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reloads])

  if (lines.length === 0) return { status: 'idle', options: [], reload }
  // While a new cart is being checked the previous list stays visible (statuses refresh on answer).
  if (!result) return { status: 'loading', options: [], reload }
  return { status: result.key === key ? result.status : 'loading', options: result.options, reload }
}

/**
 * Checks a coupon code the customer typed against this cart
 * (POST /api/checkout/coupons/apply). Resolves with the coupon and its
 * discount; rejects with the API error (`code`: COUPON_NOT_FOUND,
 * COUPON_UNAVAILABLE, COUPON_NOT_ELIGIBLE, COUPON_ALREADY_USED,
 * COUPON_PENDING_ORDER or COUPON_SIGN_IN_REQUIRED).
 */
export async function applyCouponCode(lines: OrderLineChoice[], code: string): Promise<CheckoutCouponOption> {
  const res = await apiRequest<{ data: CheckoutCouponOption }>('/api/checkout/coupons/apply', { method: 'POST', body: { items: lines, code } })
  return res.data
}

/** The customer-facing message for a refused coupon code, in the site language. */
export function couponCodeErrorMessage(err: unknown, t: (key: string, options?: Record<string, unknown>) => string): string {
  const code = err instanceof ApiError ? err.code : ''
  switch (code) {
    case 'COUPON_NOT_FOUND':
      return t('checkout.coupon.errors.notFound', { defaultValue: 'Invalid coupon code. Please check and try again.' })
    case 'COUPON_NOT_ELIGIBLE':
      return ((err as ApiError).details as { reason?: string } | null)?.reason === 'no_eligible_items'
        ? t('checkout.coupon.errors.noEligibleItems', { defaultValue: 'This coupon does not apply to the products in your cart.' })
        : t('checkout.coupon.errors.belowMinimum', { defaultValue: 'Your order does not meet the minimum amount required for this coupon.' })
    case 'COUPON_ALREADY_USED':
      return t('checkout.coupon.errors.alreadyUsed', { defaultValue: 'You have already used this coupon.' })
    case 'COUPON_UNAVAILABLE':
      return t('checkout.coupon.errors.unavailable', { defaultValue: 'This coupon is no longer available.' })
    case 'COUPON_PENDING_ORDER':
      return t('checkout.coupon.pendingOrder', { defaultValue: 'Already applied to an order awaiting payment' })
    case 'COUPON_SIGN_IN_REQUIRED':
      return t('checkout.coupon.signInLink', { defaultValue: 'Sign in to apply a coupon' })
    default:
      return t('checkout.coupon.errors.generic', { defaultValue: 'The coupon could not be checked. Please try again.' })
  }
}
