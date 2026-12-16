/* oxlint-disable react/only-export-components */
import React, { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ChevronDown,
  Truck,
  CheckCircle2,
  Tag,
  X,
  AlertCircle,
  Check,
  ShieldCheck,
  Lock,
} from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import { useCart, cartLineKey } from '../../context/CartContext'
import { formatPrice } from '../../../shared/utils/formatters'
import { convertCurrency, currencyDecimals } from '../../../shared/services/currencyService'
import { countryDisplayName } from '../../../shared/services/countryService'
import { feeInBase, feeInCurrency, freeShippingMinQuantity, useDeliveryDays, useShipping, useShippingSettings } from '../../../shared/services/shippingService'
import {
  calculateCartTotals,
  type CouponDefinition,
} from '../../../shared/services/cartTotals'
import { applyCouponCode, couponCodeErrorMessage, orderLineChoices } from '../../services/checkoutCouponService'
import visaLogo from '../../assets/payment/visa.svg'
import mastercardLogo from '../../assets/payment/mastercard.svg'
import applePayLogo from '../../assets/payment/apple-pay.svg'
import tabbyLogo from '../../assets/payment/tabby.svg'
import tamaraLogo from '../../assets/payment/tamara.svg'
import { CartItem } from './CartItem'
import { AcceptedPaymentLogos, DeliveryEstimateCard } from './CheckoutSummaryExtras'
import { findProductBySlug } from '../../services/productService'
import { PRODUCT_TYPE_META } from '../../../shared/data/productTypes'
import './CartTotalsBlock.css'

export { type CouponDefinition } from '../../../shared/services/cartTotals'

export interface CartTotalsBlockProps {
  variant?: 'page' | 'drawer'
  checkoutButtonText?: string
  onCheckoutClick?: () => void
  /** Drawer: called when a link inside it navigates away (e.g. Shop more), to close it. */
  onNavigate?: () => void
  showItems?: boolean
  showActions?: boolean
  showLogos?: boolean
  appliedCoupon?: CouponDefinition | null
  onCouponChange?: (coupon: CouponDefinition | null) => void
  /** Checkout: the coupon dropdown shown in place of the promo-code field. */
  couponSlot?: React.ReactNode
  /** Delivery country (ISO code) whose shipping charge applies; default: the customer's selected country. */
  deliveryCountryCode?: string
  onTotalsChange?: (totals: {
    subtotal: number
    discountAmount: number
    shippingCost: number
    finalTotal: number
    isFreeShipping: boolean
    /** Final total formatted in the customer's currency (shipping included exactly). */
    displayTotal?: string
    /** False when no shipping charge is configured for the delivery country. */
    shippingAvailable?: boolean
  }) => void
}

export const CartTotalsBlock: React.FC<CartTotalsBlockProps> = ({
  variant = 'page',
  checkoutButtonText,
  onCheckoutClick,
  onNavigate,
  showItems = false,
  showActions = true,
  showLogos = true,
  appliedCoupon: controlledCoupon,
  onCouponChange,
  onTotalsChange,
  deliveryCountryCode,
  couponSlot,
}) => {
  const { t, language, currency, country, countries } = useLocale()
  const { items } = useCart()
  const deliveryCode = deliveryCountryCode ?? country.code
  // Delivery country shown next to the shipping charge (localized name).
  const deliveryCountry = countries.find((c) => c.code === deliveryCode)
  const deliveryName = deliveryCountry ? countryDisplayName(deliveryCountry, language, t) : deliveryCode
  const shippingLabel = (fallback: string) => `${t('cart.shipping', { defaultValue: fallback })} (${deliveryName})`

  // Drawer breakdown collapsed state
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false)

  // Coupon state for page variant
  const [couponInput, setCouponInput] = useState('')
  const [internalAppliedCoupon, setInternalAppliedCoupon] = useState<CouponDefinition | null>(null)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null)
  const [couponChecking, setCouponChecking] = useState(false)

  const appliedCoupon = controlledCoupon !== undefined ? controlledCoupon : internalAppliedCoupon

  // Shipping charge of the delivery country (Admin › Settings › Shipping & Delivery),
  // calculated by the server for these lines; in that country's own currency.
  // Quantity rule: 1–2 units in the whole cart pay the charge, 3 or more ship free.
  const totalQuantity = items.reduce((sum, item) => sum + (item.quantity || 1), 0)
  const quoteLines = useMemo(
    () =>
      items
        .filter((i) => i.productId)
        .map((i) => ({
          productId: i.productId as string,
          size: String(i.size ?? ''),
          quantity: i.quantity || 1,
          ...(i.selection?.version ? { version: i.selection.version } : {}),
          ...(i.selection?.addOn ? { addOn: i.selection.addOn } : {}),
          ...(i.selection?.nameNumber ? { nameNumber: i.selection.nameNumber } : {}),
        })),
    [items]
  )
  const shipping = useShipping(deliveryCode, quoteLines, totalQuantity)
  const freeFromQuantity = freeShippingMinQuantity(useShippingSettings())
  // Saved delivery days of the delivery country (Admin › Settings); null when none are saved.
  const deliveryDays = useDeliveryDays(deliveryCode)
  // The free-shipping status is shown when the delivery country has a shipping charge.
  const showFreeShippingStatus = shipping.status === 'ok'

  // Totals rule shared with Admin › Manual Order (constants/cart.ts); amounts in QAR.
  const totals = calculateCartTotals(items, appliedCoupon, {
    cost: feeInBase(shipping),
    free: shipping.status === 'ok' && shipping.freeShipping,
  })
  const { subtotal, isFreeShipping, shippingCost, discountAmount } = totals
  // Units still needed for free shipping, and the progress towards it.
  const remainingForFree = Math.max(0, freeFromQuantity - totalQuantity)
  const shippingProgressPct = Math.min(100, Math.max(0, (totalQuantity / freeFromQuantity) * 100))

  const finalTotalWithDiscount = totals.finalTotal

  // Drawer free-shipping progress: the same quantity rule (free from
  // `freeShippingMinQuantity` units in the whole cart); the server's answer wins
  // once it has priced the cart for the delivery country.
  const drawerQualifies = shipping.status === 'ok' ? shipping.freeShipping : totalQuantity >= freeFromQuantity
  const drawerRemaining = drawerQualifies ? 0 : remainingForFree
  const drawerProgressPct = drawerQualifies ? 100 : shippingProgressPct
  const showDrawerProgress = items.length > 0 && shipping.status !== 'loading'
  // "Shop more" opens the shop of the item added last (jerseys, shoes or clothes).
  const lastItem = items[items.length - 1]
  const lastType = lastItem ? findProductBySlug(lastItem.productSlug)?.productType : undefined
  const shopMorePath = lastType ? PRODUCT_TYPE_META[lastType].path : '/jerseys'

  // Amounts in the customer's currency. The shipping charge is added exactly as
  // saved when it is set in that currency, so no currencies are mixed.
  const decimals = currencyDecimals(currency)
  const inDisplay = (qar: number) => {
    const f = 10 ** decimals
    return Math.round(convertCurrency(qar, currency, 'QAR') * f) / f
  }
  const money = (amount: number) => formatPrice(amount, language, currency, { alreadyConverted: true })
  const shippingDisplay = feeInCurrency(shipping, currency)
  const finalTotalDisplay = Math.max(0, inDisplay(subtotal) + shippingDisplay)
  const finalTotalWithDiscountDisplay = Math.max(0, inDisplay(subtotal - discountAmount) + shippingDisplay)
  const shippingText =
    shipping.status === 'unavailable'
      ? t('cart.shippingUnavailable', { defaultValue: 'Not available for this country' })
      : shipping.status === 'loading'
        ? '—'
        : isFreeShipping
          ? t('cart.free', { defaultValue: 'Free' })
          : money(shippingDisplay)

  const isCartEmpty = items.length === 0
  // Name of a checkout coupon in the site language; the code of a promo-code coupon.
  const couponLabel = appliedCoupon?.name ? (language === 'ar' ? appliedCoupon.name.ar || appliedCoupon.name.en : appliedCoupon.name.en) : appliedCoupon?.code ?? ''

  // Notify parent of total changes
  const displayTotal = money(finalTotalWithDiscountDisplay)
  const shippingAvailable = shipping.status !== 'unavailable'
  useEffect(() => {
    onTotalsChange?.({
      subtotal,
      discountAmount,
      shippingCost,
      finalTotal: finalTotalWithDiscount,
      isFreeShipping,
      displayTotal,
      shippingAvailable,
    })
  }, [subtotal, discountAmount, shippingCost, finalTotalWithDiscount, isFreeShipping, displayTotal, shippingAvailable, onTotalsChange])

  // Coupon submission handler: the code is checked by the server against this
  // cart (POST /api/checkout/coupons/apply), which also calculates the discount.
  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault()
    if (couponChecking) return
    const trimmed = couponInput.trim()

    if (!trimmed) {
      setCouponError(
        t('checkout.couponEmpty', {
          defaultValue: 'Please enter a coupon code',
        })
      )
      setCouponSuccess(null)
      return
    }

    setCouponChecking(true)
    try {
      const option = await applyCouponCode(orderLineChoices(items), trimmed)
      const matched: CouponDefinition = {
        code: option.code ?? trimmed.toUpperCase(),
        id: option.id,
        name: option.name,
        discountPercent: 0,
        // The server's discount for this cart; never calculated here.
        discountAmount: option.discount,
      }
      if (onCouponChange) {
        onCouponChange(matched)
      } else {
        setInternalAppliedCoupon(matched)
      }
      setCouponError(null)
      setCouponSuccess(
        t('checkout.couponApplied', {
          code: matched.code,
          defaultValue: `Coupon "${matched.code}" applied!`,
        })
      )
      setCouponInput('')
    } catch (err) {
      // Unknown, expired, not eligible, already used, or the request failed.
      setCouponError(couponCodeErrorMessage(err, t))
      setCouponSuccess(null)
    } finally {
      setCouponChecking(false)
    }
  }

  // Coupon removal handler
  const handleRemoveCoupon = () => {
    if (onCouponChange) {
      onCouponChange(null)
    } else {
      setInternalAppliedCoupon(null)
    }
    setCouponError(null)
    setCouponSuccess(null)
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DRAWER VARIANT (slide-out cart sheet)
  // ─────────────────────────────────────────────────────────────────────────────
  if (variant === 'drawer') {
    return (
      <div className="cart-totals-block cart-totals-block--drawer">
        {/* Free Shipping Progress (quantity rule: free from 3 items) */}
        {showDrawerProgress && (
        <div className={`cart-shipping-bar-container${drawerQualifies ? ' is-qualified' : ''}`}>
          <div className="cart-shipping-bar-text">
            <span aria-live="polite">
              {drawerQualifies
                ? t('cart.freeShippingQualified', { defaultValue: 'You qualify for free shipping!' })
                : t('cart.addMoreForFreeShipping', { n: drawerRemaining, defaultValue: `Add ${drawerRemaining} more for free shipping!` })}
            </span>
            <Link to={shopMorePath} className="cart-shipping-shop-more" onClick={onNavigate}>
              {t('cart.shopMore', { defaultValue: 'Shop more' })}
            </Link>
          </div>
          <div
            className="cart-shipping-progress-track"
            role="progressbar"
            aria-valuenow={Math.round(drawerProgressPct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('checkout.freeShippingBadge', { defaultValue: 'Free shipping progress' })}
          >
            <div
              className="cart-shipping-progress-fill"
              style={{ width: `${drawerProgressPct}%` }}
            />
          </div>
        </div>
        )}

        {/* Expandable Breakdown */}
        <div
          id="cart-breakdown-details"
          className={`cart-breakdown-panel ${
            isBreakdownOpen ? 'cart-breakdown-panel--open' : ''
          }`}
          aria-hidden={!isBreakdownOpen}
        >
          <div className="cart-breakdown-content">
            <div className="cart-breakdown-row">
              <span>{t('cart.subtotal', { defaultValue: 'Subtotal' })}</span>
              <span>{formatPrice(subtotal, language, currency)}</span>
            </div>
            <div className="cart-breakdown-row">
              <span>{shippingLabel('Shipping')}</span>
              <span
                className={
                  isFreeShipping ? 'cart-breakdown-free' : undefined
                }
              >
                {shippingText}
              </span>
            </div>
            <div className="cart-breakdown-row cart-breakdown-row--bold">
              <span>{t('cart.total', { defaultValue: 'Total' })}</span>
              <span>{money(finalTotalDisplay)}</span>
            </div>
          </div>
        </div>

        {/* Drawer Action Row */}
        <div className="cart-drawer-action-row">
          <div className="cart-total-price-col">
            <div className="cart-total-price-wrap">
              <span className="cart-total-amount">
                {money(finalTotalDisplay)}
              </span>
              <button
                type="button"
                className={`cart-breakdown-toggle-btn ${
                  isBreakdownOpen ? 'cart-breakdown-toggle-btn--rotated' : ''
                }`}
                onClick={() => setIsBreakdownOpen((prev) => !prev)}
                aria-expanded={isBreakdownOpen}
                aria-controls="cart-breakdown-details"
                aria-label={t('cart.toggleBreakdown', {
                  defaultValue: 'Toggle price breakdown',
                })}
              >
                <ChevronDown size={18} strokeWidth={2} />
              </button>
            </div>
            <span className="cart-taxes-note">
              {t('cart.inclusiveOfTaxes', {
                defaultValue: 'Inclusive of all taxes',
              })}
            </span>
          </div>

          <button
            type="button"
            disabled={isCartEmpty}
            className={`cart-checkout-btn cart-drawer-checkout-btn ${
              isCartEmpty ? 'cart-checkout-btn--disabled' : ''
            }`}
            onClick={onCheckoutClick}
            aria-disabled={isCartEmpty}
          >
            {checkoutButtonText ||
              t('cart.checkout', { defaultValue: 'CHECKOUT' })}
          </button>
        </div>
      </div>
    )
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PAGE VARIANT (Full 2026 Redesigned Checkout Order Summary)
  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="cart-totals-block cart-totals-block--page checkout-summary-card">
      <h2 className="checkout-summary-title">
        {t('checkout.orderSummaryHeading', { defaultValue: 'Order Summary' })}
      </h2>

      {/* ── Area A: Product List (scrolls on its own from 3 products) ──── */}
      {showItems && items.length > 0 && (
        <div
          className={`checkout-summary-items-list${items.length >= 3 ? ' checkout-summary-items-list--scroll' : ''}`}
          role="list"
          aria-label={t('checkout.orderSummaryHeading', { defaultValue: 'Order Summary' })}
          // Focusable when it scrolls, so keyboard users can scroll it too.
          tabIndex={items.length >= 3 ? 0 : undefined}
        >
          {items.map((item) => (
            <CartItem
              key={cartLineKey(item)}
              item={item}
              variant="summary"
            />
          ))}
        </div>
      )}

      {/* ── Area B: Fixed Summary Section ──────────────────────────────── */}
      <div className="checkout-summary-fixed-section">
        {/* Shipping Progress (quantity rule: free from 3 items) */}
        {showFreeShippingStatus && (
        <div className="checkout-shipping-progress-card">
          <div className="checkout-shipping-progress-header">
            <div className="checkout-shipping-progress-icon-wrap">
              {isFreeShipping ? (
                <CheckCircle2
                  size={16}
                  className="checkout-shipping-icon checkout-shipping-icon--success"
                />
              ) : (
                <Truck size={16} className="checkout-shipping-icon" />
              )}
              <span className="checkout-shipping-title">
                {t('checkout.freeShippingBadge', {
                  defaultValue: 'Complimentary Express Shipping',
                })}
              </span>
            </div>
            {isFreeShipping && (
              <span className="checkout-shipping-pill-unlocked">
                {t('cart.free', { defaultValue: 'FREE' })}
              </span>
            )}
          </div>

          <p className="checkout-shipping-text">
            {isFreeShipping
              ? t('cart.freeShippingUnlocked', {
                  defaultValue: "You've unlocked complimentary shipping",
                })
              : t('cart.freeShippingItemsProgress', { count: remainingForFree, defaultValue: `Add ${remainingForFree} more item(s) for free shipping` })}
          </p>

          <div
            className="checkout-shipping-track"
            role="progressbar"
            aria-valuenow={shippingProgressPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`checkout-shipping-fill ${
                isFreeShipping ? 'checkout-shipping-fill--unlocked' : ''
              }`}
              style={{ width: `${shippingProgressPct}%` }}
            />
          </div>
        </div>
        )}

        {/* Coupon: the checkout's coupon dropdown, or the promo code input and Apply button */}
        {couponSlot ?? (
        <div className="checkout-coupon-section">
          <label htmlFor="checkout-coupon-input" className="checkout-coupon-label">
            <Tag size={13} className="checkout-coupon-label-icon" />
            <span>{t('checkout.promoCode', { defaultValue: 'Promo Code' })}</span>
          </label>

          {appliedCoupon ? (
            <div className="checkout-coupon-applied-card">
              <div className="checkout-coupon-applied-info">
                <span className="checkout-coupon-badge">{appliedCoupon.code}</span>
                <span className="checkout-coupon-discount-text">
                  {`-${formatPrice(discountAmount, language, currency)}`}
                </span>
              </div>
              <button
                type="button"
                className="checkout-coupon-remove-btn"
                onClick={handleRemoveCoupon}
                aria-label={t('checkout.remove', { defaultValue: 'Remove coupon' })}
              >
                <X size={14} />
                <span>{t('checkout.remove', { defaultValue: 'Remove' })}</span>
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleApplyCoupon}
              className="checkout-coupon-form"
              noValidate
            >
              <div className="checkout-coupon-input-group">
                <input
                  id="checkout-coupon-input"
                  type="text"
                  className={`checkout-coupon-input ${
                    couponError ? 'checkout-coupon-input--error' : ''
                  }`}
                  placeholder={t('checkout.couponPlaceholder', {
                    defaultValue: 'Enter promo code',
                  })}
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value)
                    if (couponError) setCouponError(null)
                  }}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="submit"
                  className="checkout-coupon-apply-btn"
                  disabled={!couponInput.trim() || couponChecking}
                  aria-busy={couponChecking || undefined}
                >
                  {t('checkout.apply', { defaultValue: 'APPLY' })}
                </button>
              </div>
            </form>
          )}

          {couponError && (
            <div
              className="checkout-coupon-message checkout-coupon-message--error"
              role="alert"
            >
              <AlertCircle size={13} />
              <span>{couponError}</span>
            </div>
          )}

          {couponSuccess && !appliedCoupon && (
            <div className="checkout-coupon-message checkout-coupon-message--success">
              <Check size={13} />
              <span>{couponSuccess}</span>
            </div>
          )}
        </div>
        )}

        {/* Estimated delivery to the delivery country (saved delivery days, Admin › Settings) */}
        {deliveryDays && shipping.status === 'ok' && <DeliveryEstimateCard days={deliveryDays} />}

        {/* Amount Details: Subtotal, Shipping, Discount, Final total */}
        <div className="checkout-summary-breakdown">
          {/* Subtotal */}
          <div className="checkout-breakdown-row">
            <span className="checkout-breakdown-label">
              {t('cart.subtotal', { defaultValue: 'Subtotal' })}
            </span>
            <span className="checkout-breakdown-value">
              {formatPrice(subtotal, language, currency)}
            </span>
          </div>

          {/* Discount (if applicable) */}
          {appliedCoupon && discountAmount > 0 && (
            <div className="checkout-breakdown-row checkout-breakdown-row--discount">
              <span className="checkout-breakdown-label">
                {t('checkout.couponDiscount', {
                  code: couponLabel,
                  defaultValue: `Discount (${couponLabel})`,
                })}
              </span>
              <span className="checkout-breakdown-value checkout-breakdown-value--discount">
                -{formatPrice(discountAmount, language, currency)}
              </span>
            </div>
          )}

          {/* Shipping */}
          <div className="checkout-breakdown-row">
            <span className="checkout-breakdown-label">
              {shippingLabel('Shipping charges')}
            </span>
            <span
              className={`checkout-breakdown-value ${
                isFreeShipping ? 'checkout-breakdown-value--free' : ''
              }`}
            >
              {shippingText}
            </span>
          </div>

          {/* Prominent Final Total */}
          <div className="checkout-breakdown-divider" />

          <div className="checkout-breakdown-row checkout-breakdown-row--total">
            <span className="checkout-total-label">
              {t('cart.total', { defaultValue: 'Final total' })}
            </span>
            <span className="checkout-total-amount">
              {displayTotal}
            </span>
          </div>
        </div>

        {/* Accepted payment methods (card and Apple Pay at checkout); information only, not selectable */}
        {!showLogos && <AcceptedPaymentLogos />}

        {/* ── Place Order Action ────────────────────────────────────────── */}
        {showActions && (
          <div className="checkout-actions-wrap">
            <Link
              to="/"
              className={`checkout-place-order-btn ${
                isCartEmpty ? 'checkout-place-order-btn--disabled' : ''
              }`}
              onClick={(e) => {
                if (isCartEmpty) {
                  e.preventDefault()
                  return
                }
                onCheckoutClick?.()
              }}
              aria-disabled={isCartEmpty}
              tabIndex={isCartEmpty ? -1 : undefined}
            >
              {checkoutButtonText ||
                t('checkout.placeOrder', { defaultValue: 'PLACE ORDER' })}
            </Link>
          </div>
        )}

        {/* ── Security Information & Accepted Payment Methods ───────────── */}
        {showLogos && (
          <div className="checkout-trust-badges">
            <div className="checkout-security-row">
              <div className="checkout-trust-badge-item">
                <ShieldCheck size={14} className="checkout-trust-icon" />
                <span>
                  {t('checkout.secureCheckout', {
                    defaultValue: '100% Secure Checkout',
                  })}
                </span>
              </div>
              <div className="checkout-trust-badge-item">
                <Lock size={13} className="checkout-trust-icon" />
                <span>
                  {t('checkout.sslEncrypted', {
                    defaultValue: 'SSL 256-Bit Encrypted',
                  })}
                </span>
              </div>
            </div>

            <div
              className="checkout-payment-methods-strip"
              aria-label={t('checkout.acceptedPaymentMethods', {
                defaultValue: 'Accepted Payment Methods',
              })}
            >
              <span
                className="checkout-payment-badge checkout-payment-badge--visa"
                title="Visa"
              >
                <img
                  src={visaLogo}
                  alt="Visa"
                  className="checkout-payment-logo"
                  width="50"
                  height="30"
                  loading="lazy"
                />
              </span>
              <span
                className="checkout-payment-badge checkout-payment-badge--mastercard"
                title="Mastercard"
              >
                <img
                  src={mastercardLogo}
                  alt="Mastercard"
                  className="checkout-payment-logo"
                  width="44"
                  height="30"
                  loading="lazy"
                />
              </span>
              <span
                className="checkout-payment-badge checkout-payment-badge--applepay"
                title="Apple Pay"
              >
                <img
                  src={applePayLogo}
                  alt="Apple Pay"
                  className="checkout-payment-logo"
                  width="52"
                  height="30"
                  loading="lazy"
                />
              </span>
              <span
                className="checkout-payment-badge checkout-payment-badge--tabby"
                title="Tabby"
              >
                <img
                  src={tabbyLogo}
                  alt="Tabby"
                  className="checkout-payment-logo"
                  width="54"
                  height="30"
                  loading="lazy"
                />
              </span>
              <span
                className="checkout-payment-badge checkout-payment-badge--tamara"
                title="Tamara"
              >
                <img
                  src={tamaraLogo}
                  alt="Tamara"
                  className="checkout-payment-logo"
                  width="58"
                  height="30"
                  loading="lazy"
                />
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
