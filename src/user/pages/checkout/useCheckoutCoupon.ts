import { useMemo, useState } from 'react'
import { formatPrice } from '../../../shared/utils/formatters'
import { couponName } from '../../../shared/services/couponService'
import type { CouponDefinition } from '../../../shared/services/cartTotals'
import {
  applyCouponCode,
  couponCodeErrorMessage,
  useCheckoutCoupons,
  type CheckoutCouponOption,
  type OrderLineChoice,
} from '../../services/checkoutCouponService'

type Translate = (key: string, options?: Record<string, unknown>) => string

/**
 * Checkout coupon controller: one coupon per order, chosen in the Order
 * Summary dropdown or typed as a code (both checked by the same server rules).
 * Its status and discount come from the server for the current cart
 * (re-checked on every cart change), and the order API calculates the
 * discount again. Nothing here calculates an amount.
 */
export function useCheckoutCoupon(
  orderLines: OrderLineChoice[],
  customerId: string | null,
  locale: { t: Translate; language: string; currency: string }
) {
  const { t, language, currency } = locale
  const [selectedCouponId, setSelectedCouponId] = useState<string | null>(null)
  // The code of a coupon applied by typing it (null when chosen from the dropdown).
  const [appliedCode, setAppliedCode] = useState<string | null>(null)
  // The coupon as the Apply answer returned it, shown until the list includes it.
  const [codeApplied, setCodeApplied] = useState<CheckoutCouponOption | null>(null)
  const coupons = useCheckoutCoupons(orderLines, customerId, appliedCode)
  const [couponNotice, setCouponNotice] = useState<string | null>(null)

  const selectedOption = selectedCouponId
    ? coupons.options.find((o) => o.id === selectedCouponId) ?? (coupons.status !== 'ready' && codeApplied?.id === selectedCouponId ? codeApplied : null)
    : null
  const appliedOption = selectedOption?.status === 'available' ? selectedOption : null

  // The cart changed and no longer qualifies (or the coupon ended): it is removed, with the reason.
  if (selectedCouponId && coupons.status === 'ready' && !appliedOption) {
    setSelectedCouponId(null)
    setAppliedCode(null)
    setCodeApplied(null)
    setCouponNotice(
      selectedOption?.status === 'below_minimum'
        ? t('checkout.coupon.removedBelowMinimum', {
            name: couponName(selectedOption, language),
            amount: formatPrice(selectedOption.shortfall, language, currency),
            defaultValue: `${couponName(selectedOption, language)} was removed: add ${formatPrice(selectedOption.shortfall, language, currency)} more of eligible items to use it.`,
          })
        : t('checkout.coupon.removed', { defaultValue: 'The coupon was removed because it no longer applies to your cart.' })
    )
  }

  // The applied coupon as the Order Summary reads it: the server's discount, no percentage.
  const appliedCoupon: CouponDefinition | null = useMemo(
    () => (appliedOption ? { code: appliedOption.name.en, id: appliedOption.id, name: appliedOption.name, discountPercent: 0, discountAmount: appliedOption.discount } : null),
    [appliedOption]
  )

  const handleCouponChange = (coupon: CouponDefinition | null) => {
    setSelectedCouponId(coupon?.id ?? null)
    setAppliedCode(null)
    setCodeApplied(null)
    setCouponNotice(null)
  }

  // Apply a typed code: checked by the server against this cart; it replaces any coupon already applied.
  const handleApplyCode = async (code: string): Promise<{ ok: true } | { ok: false; message: string }> => {
    try {
      const option = await applyCouponCode(orderLines, code)
      setCodeApplied(option)
      setSelectedCouponId(option.id)
      setAppliedCode(code.trim().toUpperCase())
      setCouponNotice(null)
      return { ok: true }
    } catch (err) {
      return { ok: false, message: couponCodeErrorMessage(err, t) }
    }
  }

  const handleSelectOption = (o: CheckoutCouponOption) => {
    setSelectedCouponId(o.id)
    // A promotion from the list is ordered by its ID; a typed code stays a code.
    if (!o.viaCode) {
      setAppliedCode(null)
      setCodeApplied(null)
    }
    setCouponNotice(null)
  }

  /** The order was refused because of its coupon: remove it, explain why and refresh the list. */
  const dropAfterRefusal = (message: string) => {
    setAppliedCode(null)
    setCodeApplied(null)
    setSelectedCouponId(null)
    setCouponNotice(message)
    coupons.reload()
  }

  /** How the order request names the applied coupon (none when no coupon applies). */
  const orderCoupon: { couponCode: string } | { couponId: string } | null = appliedOption
    ? appliedCode
      ? { couponCode: appliedCode }
      : { couponId: appliedOption.id }
    : null

  return {
    coupons,
    appliedOption,
    appliedCoupon,
    couponNotice,
    orderCoupon,
    handleCouponChange,
    handleApplyCode,
    handleSelectOption,
    dropAfterRefusal,
  }
}

export type CheckoutCouponController = ReturnType<typeof useCheckoutCoupon>
