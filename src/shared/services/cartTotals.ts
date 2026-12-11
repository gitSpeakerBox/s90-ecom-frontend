/**
 * Order totals rule and the coupon shape it reads, shared by the storefront
 * (cart, checkout) and Admin › Manual Order. Coupons themselves come from the
 * backend only (checkoutCouponService / the order APIs).
 *
 * Shipping charges are no longer constants here: they are set per delivery
 * country in Admin › Settings › Shipping & Delivery (MongoDB) and read through
 * shared/services/shippingService.
 */

export interface CouponDefinition {
  code: string
  discountPercent: number
  description?: string
  /** Checkout coupon (Admin › Coupons promotion) chosen in the Order Summary. */
  id?: string
  name?: { en: string; ar: string }
  /** Discount calculated by the server for the current cart (QAR); used instead of `discountPercent`. */
  discountAmount?: number
}

export interface CartTotals {
  subtotal: number
  discountAmount: number
  /** Shipping in the catalog base currency (QAR). */
  shippingCost: number
  /** Subtotal − discount + shipping (never negative), in QAR. */
  finalTotal: number
  isFreeShipping: boolean
}

/**
 * Order totals rule shared by the cart / checkout and Admin › Manual Order.
 * `shippingCost` is the delivery country's charge converted to QAR (see
 * shippingService.feeInBase); free shipping is already applied there, and only
 * when a threshold is configured. A checkout coupon carries the discount the
 * server calculated (`discountAmount`); a code coupon takes its percentage off the subtotal.
 */
export function calculateCartTotals(
  lines: { price: number; quantity?: number }[],
  coupon: CouponDefinition | null,
  shipping: { cost: number; free: boolean } = { cost: 0, free: false }
): CartTotals {
  const subtotal = lines.reduce((sum, item) => sum + item.price * (item.quantity || 1), 0)
  const shippingCost = lines.length === 0 ? 0 : shipping.cost
  const discountAmount = !coupon
    ? 0
    : coupon.discountAmount !== undefined
      ? Math.min(subtotal, Math.max(0, coupon.discountAmount))
      : Math.round(((subtotal * coupon.discountPercent) / 100) * 100) / 100
  const finalTotal = Math.max(0, subtotal - discountAmount + shippingCost)
  return { subtotal, discountAmount, shippingCost, finalTotal, isFreeShipping: lines.length > 0 && shipping.free }
}
