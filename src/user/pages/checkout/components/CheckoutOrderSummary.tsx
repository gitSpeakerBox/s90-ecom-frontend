import { CartTotalsBlock } from '../../../components/cart/CartTotalsBlock'
import { CheckoutCouponPicker } from '../../../components/cart/CheckoutCouponPicker'
import type { CheckoutCouponController } from '../useCheckoutCoupon'
import type { CheckoutTotals } from '../checkoutForm'
import { PaymentMethodLogos } from './PaymentMethodLogos'

interface Props {
  coupon: CheckoutCouponController
  deliveryCountryCode: string
  /** Must be stable (a state setter): the summary reports its totals from an effect. */
  onTotalsChange: (totals: CheckoutTotals) => void
  /** Whether online payment is switched on: only then are payment methods shown. */
  online: boolean
}

/**
 * The checkout Order Summary (lines, coupon dropdown, shipping and totals),
 * shown in the mobile accordion and in the desktop column.
 */
export function CheckoutOrderSummary({ coupon, deliveryCountryCode, onTotalsChange, online }: Props) {
  return (
    <CartTotalsBlock
      variant="page"
      showItems={true}
      showActions={false}
      showLogos={false}
      appliedCoupon={coupon.appliedCoupon}
      onCouponChange={coupon.handleCouponChange}
      couponSlot={
        <CheckoutCouponPicker
          coupons={coupon.coupons}
          applied={coupon.appliedOption}
          onSelect={coupon.handleSelectOption}
          onApplyCode={coupon.handleApplyCode}
          onRemove={() => coupon.handleCouponChange(null)}
          notice={coupon.couponNotice}
        />
      }
      onTotalsChange={onTotalsChange}
      deliveryCountryCode={deliveryCountryCode}
      footerSlot={online ? <PaymentMethodLogos /> : null}
    />
  )
}
