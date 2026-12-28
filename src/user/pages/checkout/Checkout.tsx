import React from 'react'
import { ShoppingBag, ChevronDown } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import { CartEmptyState } from '../../components/cart/CartDrawer'
import { useCheckout } from './useCheckout'
import { CheckoutHeader } from './components/CheckoutHeader'
import { CheckoutSuccess } from './components/CheckoutSuccess'
import { CheckoutOrderSummary } from './components/CheckoutOrderSummary'
import { ContactStep } from './components/ContactStep'
import { DeliveryStep } from './components/DeliveryStep'
import { PaymentStep } from './components/PaymentStep'
import './Checkout.css'

/**
 * Checkout page (view). The state, validation and order placement live in
 * useCheckout (controller); checkoutForm holds the form rules and the order
 * request (model); the step sections are in ./components.
 */
export const Checkout: React.FC = () => {
  const { t } = useLocale()
  const checkout = useCheckout()
  const { items, cartCount, steps, summary, coupon } = checkout

  // ── Order placed: confirmation ────────────────────────────────────────────
  if (checkout.submittedOrder) {
    return <CheckoutSuccess order={checkout.submittedOrder} />
  }

  return (
    <div className="checkout-page">
      <CheckoutHeader cartCount={cartCount} />

      {items.length === 0 ? (
        <div className="checkout-page-empty-wrap">
          <CartEmptyState />
        </div>
      ) : (
        <>
          {/* Mobile Collapsible Order Summary Accordion Bar */}
          <div className="checkout-mobile-summary-toggle-bar">
            <button
              type="button"
              className="checkout-mobile-summary-toggle-btn"
              onClick={summary.toggleMobile}
              aria-expanded={summary.isMobileOpen}
              aria-controls="checkout-mobile-summary-panel"
            >
              <div className="checkout-mobile-summary-left">
                <ShoppingBag size={18} />
                <span>
                  {summary.isMobileOpen
                    ? t('checkout.hideOrderSummary', { defaultValue: 'Hide order summary' })
                    : t('checkout.showOrderSummary', { defaultValue: 'Show order summary' })}
                </span>
                <ChevronDown
                  size={15}
                  className={`checkout-mobile-chevron ${
                    summary.isMobileOpen ? 'checkout-mobile-chevron--open' : ''
                  }`}
                />
              </div>
              <span className="checkout-mobile-summary-total">{summary.totalDisplay}</span>
            </button>

            {summary.isMobileOpen && (
              <div
                id="checkout-mobile-summary-panel"
                className="checkout-mobile-summary-content"
              >
                <CheckoutOrderSummary
                  coupon={coupon}
                  deliveryCountryCode={summary.deliveryCountryCode}
                  onTotalsChange={summary.onTotalsChange}
                  online={checkout.payment.online === true}
                />
              </div>
            )}
          </div>

          <div className="checkout-page-layout">
            {/* LEFT COLUMN: THREE SEQUENTIAL CHECKOUT SECTIONS */}
            <main className="checkout-steps-column" aria-label="Checkout Progression Steps">
              <ContactStep steps={steps} contact={checkout.contact} />
              <DeliveryStep steps={steps} delivery={checkout.delivery} />
              <PaymentStep steps={steps} payment={checkout.payment} itemCount={items.length} />
            </main>

            {/* RIGHT COLUMN: COMPLETE ORDER SUMMARY */}
            <aside
              className="checkout-page-summary-aside"
              aria-label={t('checkout.orderSummaryHeading', {
                defaultValue: 'Order Summary',
              })}
            >
              <div className="checkout-desktop-summary-container">
                <CheckoutOrderSummary
                  coupon={coupon}
                  deliveryCountryCode={summary.deliveryCountryCode}
                  onTotalsChange={summary.onTotalsChange}
                  online={checkout.payment.online === true}
                />
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
