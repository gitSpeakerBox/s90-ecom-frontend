import { useMemo, useRef, useState } from 'react'
import type React from 'react'
import { ApiError } from '../../../shared/api/client'
import { useLocale } from '../../context/LocaleContext'
import { useCart } from '../../context/CartContext'
import { useAuth } from '../../context/AuthContext'
import { formatDeliveryEstimate, useDeliveryDays, useShippingSettings } from '../../../shared/services/shippingService'
import { formatPrice } from '../../../shared/utils/formatters'
import { usePhoneDialCountries } from '../../hooks/usePhoneDialCountries'
import { orderLineChoices } from '../../services/checkoutCouponService'
import { placeOrder } from '../../services/orderService'
import { goToPayment, rememberOrderAccess, startOrderPayment, useOnlinePayment } from '../../services/paymentService'
import { useCheckoutCoupon } from './useCheckoutCoupon'
import {
  ALL_DELIVERY_FIELDS_TOUCHED,
  EMPTY_TOTALS,
  buildOrderRequest,
  hasErrors,
  isCouponRefusal,
  orderFailureMessage,
  validateContact,
  validateDelivery,
  type CheckoutStep,
  type CheckoutTotals,
  type ContactErrors,
  type ContactValues,
  type DeliveryErrors,
  type DeliveryValues,
  type SubmittedOrder,
} from './checkoutForm'

/** Delivery text fields edited through `delivery.onFieldChange` / `onFieldBlur`. */
export type DeliveryTextField = 'firstName' | 'lastName' | 'streetAddress' | 'municipality' | 'cityDistrict' | 'postalCode'

/**
 * Checkout page controller: the three steps (contact, delivery, payment), their
 * validation, the delivery country, the coupon and placing the order. The view
 * (Checkout.tsx and its components) only renders what this returns.
 *
 * The order is priced, saved and numbered by the backend (placeOrder); the cart
 * is emptied and the confirmation shown only after the server confirms it.
 */
export function useCheckout() {
  const { t, language, country, setCountry, currency, countries } = useLocale()
  const { items, cartCount, clearCart } = useCart()
  const { user } = useAuth()
  const online = useOnlinePayment()

  // ── Step navigation (1: Contact, 2: Delivery, 3: Payment) ─────────────────
  const [currentStep, setCurrentStep] = useState<CheckoutStep>(1)
  const [completedSteps, setCompletedSteps] = useState<{ 1: boolean; 2: boolean }>({ 1: false, 2: false })

  // Mobile order summary accordion toggle
  const [isMobileSummaryOpen, setIsMobileSummaryOpen] = useState(false)

  // ── Step 1: contact ───────────────────────────────────────────────────────
  const [email, setEmail] = useState(() => user?.email || '')
  const [dialCode, setDialCode] = useState(() => country.dialCode || '+974')
  // Phone dial codes: only the countries the admin added (Settings › Shipping & Delivery).
  const dialCountries = usePhoneDialCountries(dialCode, setDialCode)
  const [phone, setPhone] = useState('')
  const [step1Errors, setStep1Errors] = useState<ContactErrors>({})
  const [step1Touched, setStep1Touched] = useState<{ email?: boolean; phone?: boolean }>({})

  // ── Step 2: delivery ──────────────────────────────────────────────────────
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  // Delivery country: follows the shopping country (header / phone country) until the
  // customer picks one in the delivery address; it is what shipping is calculated for.
  const [deliveryChoice, setDeliveryChoice] = useState<string | null>(null)
  const selectedCountryName = deliveryChoice ?? country.name
  const [streetAddress, setStreetAddress] = useState('')
  const [municipality, setMunicipality] = useState(() => {
    return country.regions?.[0] || ''
  })
  // The shopping country can change after mount (the admin-configured country list
  // loads, or the header selector is used): the dial code follows it while no phone
  // number was typed, and the region follows it unless it belongs to the country.
  const [syncedCountryCode, setSyncedCountryCode] = useState(country.code)
  if (syncedCountryCode !== country.code) {
    setSyncedCountryCode(country.code)
    if (country.dialCode && !phone.trim()) setDialCode(country.dialCode)
    if (!country.regions?.includes(municipality)) setMunicipality(country.regions?.[0] ?? '')
  }
  const [cityDistrict, setCityDistrict] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [step2Errors, setStep2Errors] = useState<DeliveryErrors>({})
  const [step2Touched, setStep2Touched] = useState<Record<string, boolean>>({})

  // Delivery countries are the ones the admin offers (Admin › Settings › Shipping & Delivery).
  const currentCountryObj = countries.find((c) => c.name === selectedCountryName) || country
  // Saved delivery days of the delivery country (Admin › Settings › Shipping & Delivery).
  const deliveryDays = useDeliveryDays(currentCountryObj.code)
  const shippingSettings = useShippingSettings()

  // ── Coupon and totals ─────────────────────────────────────────────────────
  const orderLines = useMemo(() => orderLineChoices(items), [items])
  const coupon = useCheckoutCoupon(orderLines, user?.id ?? null, { t, language, currency })
  const [calculatedTotals, setCalculatedTotals] = useState<CheckoutTotals>(EMPTY_TOTALS)

  // ── Order submission ──────────────────────────────────────────────────────
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)
  // Synchronous guard: a second click before re-render never sends a second order.
  const orderInFlight = useRef(false)
  // Idempotency key of the last order request: a retry of the same request reuses it,
  // so the server answers the order already placed instead of placing a second one.
  const orderAttempt = useRef<{ request: string; key: string } | null>(null)
  const [submittedOrder, setSubmittedOrder] = useState<SubmittedOrder | null>(null)

  // ── Validation ────────────────────────────────────────────────────────────
  const deliveryValues = (): DeliveryValues => ({
    firstName,
    lastName,
    selectedCountryName,
    streetAddress,
    municipality,
    cityDistrict,
    postalCode,
  })

  const validateStep1 = (values: ContactValues = { email, phone, dialCode }): boolean => {
    const errors = validateContact(values, dialCountries, t, language)
    setStep1Errors(errors)
    return !hasErrors(errors)
  }

  const validateStep2 = (values: DeliveryValues = deliveryValues()): boolean => {
    const errors = validateDelivery(values, t)
    setStep2Errors(errors)
    return !hasErrors(errors)
  }

  // ── Step navigation handlers ──────────────────────────────────────────────
  const handleContinueToDelivery = (e: React.FormEvent) => {
    e.preventDefault()
    setStep1Touched({ email: true, phone: true })
    const isValid = validateStep1()
    if (isValid) {
      setCompletedSteps((prev) => ({ ...prev, 1: true }))
      setCurrentStep(2)
      window.scrollTo({ top: 120, behavior: 'smooth' })
    }
  }

  const handleContinueToPayment = (e: React.FormEvent) => {
    e.preventDefault()
    // Re-verify Step 1 first in case user edited it and made it invalid
    const isStep1Valid = validateStep1()
    if (!isStep1Valid) {
      setCurrentStep(1)
      return
    }

    setStep2Touched({ ...ALL_DELIVERY_FIELDS_TOUCHED })

    const isStep2Valid = validateStep2()
    if (isStep2Valid) {
      setCompletedSteps({ 1: true, 2: true })
      setCurrentStep(3)
      window.scrollTo({ top: 220, behavior: 'smooth' })
    }
  }

  /** Step 1 header (completed step): reopens it. */
  const handleContactHeaderClick = () => {
    if (completedSteps[1] && currentStep !== 1) {
      setCurrentStep(1)
    }
  }

  /** Step 2 header: reopens it only while Step 1 is still valid (otherwise Step 1). */
  const handleDeliveryHeaderClick = () => {
    if (completedSteps[1] && currentStep !== 2) {
      // Only allow entering Step 2 if Step 1 is valid
      const isStep1Valid = validateStep1()
      if (isStep1Valid) {
        setCurrentStep(2)
      } else {
        setCurrentStep(1)
      }
    }
  }

  // ── Step 1 field handlers ─────────────────────────────────────────────────
  const handleEmailChange = (value: string) => {
    setEmail(value)
    if (step1Touched.email) {
      validateStep1({ email: value, phone, dialCode })
    }
  }

  const handleEmailBlur = () => {
    setStep1Touched((prev) => ({ ...prev, email: true }))
    validateStep1({ email, phone, dialCode })
  }

  const handleDialCodeChange = (newDial: string) => {
    setDialCode(newDial)
    // The phone country becomes the shopping country: header, currency and
    // the shipping estimate follow it. A delivery country the customer chose
    // explicitly stays the one shipping is calculated for. The number is kept.
    const phoneCountry = countries.find((c) => c.dialCode === newDial)
    if (phoneCountry && phoneCountry.name !== country.name) setCountry(phoneCountry)
    if (step1Touched.phone) {
      validateStep1({ email, phone, dialCode: newDial })
    }
  }

  const handlePhoneChange = (value: string) => {
    setPhone(value)
    if (step1Touched.phone) {
      validateStep1({ email, phone: value, dialCode })
    }
  }

  const handlePhoneBlur = () => {
    setStep1Touched((prev) => ({ ...prev, phone: true }))
    validateStep1({ email, phone, dialCode })
  }

  // ── Step 2 field handlers ─────────────────────────────────────────────────
  const deliverySetters: Record<DeliveryTextField, (value: string) => void> = {
    firstName: setFirstName,
    lastName: setLastName,
    streetAddress: setStreetAddress,
    municipality: setMunicipality,
    cityDistrict: setCityDistrict,
    postalCode: setPostalCode,
  }

  /** A delivery field changed: re-checked straight away once the field was touched. */
  const handleDeliveryFieldChange = (field: DeliveryTextField, value: string) => {
    deliverySetters[field](value)
    if (step2Touched[field]) {
      validateStep2({ ...deliveryValues(), [field]: value })
    }
  }

  /** A delivery field lost focus: it counts as touched and the step is checked. */
  const handleDeliveryFieldBlur = (field: DeliveryTextField) => {
    setStep2Touched((prev) => ({ ...prev, [field]: true }))
    validateStep2()
  }

  /** Free-text region (countries without a region list): stored only, checked on submit. */
  const handleMunicipalityInput = (value: string) => setMunicipality(value)

  const handleCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newName = e.target.value
    setDeliveryChoice(newName)

    const matched = countries.find((c) => c.name === newName)
    if (matched) {
      // The shopping country (header, currency) follows the delivery country.
      setCountry(matched)
      // Keep the phone as entered: the dial code follows only while no number was typed.
      if (matched.dialCode && !phone.trim()) {
        setDialCode(matched.dialCode)
      }
      setMunicipality(matched.regions?.[0] ?? '')
    }

    if (step2Touched.country) {
      validateStep2({ ...deliveryValues(), selectedCountryName: newName })
    }
  }

  // ── Payment: place the order ──────────────────────────────────────────────
  const handleCompleteOrder = async (e: React.FormEvent) => {
    e.preventDefault()

    // Enforce full sequential validation before allowing payment
    const isStep1Ok = validateStep1()
    if (!isStep1Ok) {
      setStep1Touched({ email: true, phone: true })
      setCurrentStep(1)
      return
    }

    const isStep2Ok = validateStep2()
    if (!isStep2Ok) {
      setStep2Touched({ ...ALL_DELIVERY_FIELDS_TOUCHED })
      setCurrentStep(2)
      return
    }

    if (items.length === 0 || orderInFlight.current) return

    // One order per click: ignore repeat clicks while a request is running.
    orderInFlight.current = true
    setIsSubmitting(true)
    setOrderError(null)

    try {
      // The backend prices, saves and numbers the order; the cart is only
      // emptied and the success screen only shown once it confirms.
      const request = buildOrderRequest({
        contact: { email, phone, dialCode },
        delivery: deliveryValues(),
        countryCode: currentCountryObj.code,
        items: orderLines,
        coupon: coupon.orderCoupon,
        currency,
      })
      const serialized = JSON.stringify(request)
      if (orderAttempt.current?.request !== serialized) orderAttempt.current = { request: serialized, key: newIdempotencyKey() }
      const placed = await placeOrder(request, orderAttempt.current.key)
      orderAttempt.current = null
      if (placed.accessToken) rememberOrderAccess(placed.id, placed.accessToken)
      // What the server will charge; otherwise the summary's total when the server's total confirms it.
      const confirmedDisplayTotal =
        placed.displayTotal !== undefined && placed.displayCurrency
          ? formatPrice(placed.displayTotal, language, placed.displayCurrency, { alreadyConverted: true })
          : Math.abs(placed.total - calculatedTotals.finalTotal) < 0.01
            ? calculatedTotals.displayTotal
            : undefined
      setSubmittedOrder({
        orderId: placed.id,
        date: new Date().toLocaleDateString(language === 'ar' ? 'ar-QA' : 'en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }),
        total: placed.total,
        ...(confirmedDisplayTotal ? { displayTotal: confirmedDisplayTotal } : {}),
        currency,
        paymentStatus: placed.paymentStatus,
        online: online === true,
        redirecting: online === true,
        contactEmail: email.trim(),
        contactPhone: `${dialCode} ${phone.trim()}`,
        recipientName: `${firstName.trim()} ${lastName.trim()}`,
        deliveryAddress: `${streetAddress.trim()}, ${cityDistrict.trim()}, ${municipality.trim()}, ${selectedCountryName} (${postalCode.trim()})`,
        itemCount: cartCount,
        deliveryEstimate: deliveryDays ? formatDeliveryEstimate(t, deliveryDays, language) : null,
      })
      clearCart()
      window.scrollTo({ top: 60, behavior: 'smooth' })
      if (online) {
        // The order is saved whatever happens here; the confirmation offers to pay it.
        const stay = (paymentError?: SubmittedOrder['paymentError']) =>
          setSubmittedOrder((current) => current && { ...current, redirecting: false, paymentError })
        try {
          const { redirectUrl } = await startOrderPayment(placed.id)
          // Coming back with the browser's Back button restores this screen: offer "Pay now" again.
          if (redirectUrl && goToPayment(redirectUrl)) window.addEventListener('pageshow', () => stay(), { once: true })
          else stay('payment.startFailed')
        } catch (err) {
          stay(err instanceof ApiError && err.code === 'PAYMENT_COUPON_UNAVAILABLE' ? 'payment.couponUnavailable' : 'payment.startFailed')
        }
      }
    } catch (err) {
      if (isCouponRefusal(err)) {
        // The coupon can no longer be used (e.g. already used, or the cart changed): remove it and refresh the list.
        coupon.dropAfterRefusal(err.message)
        setOrderError(t('checkout.coupon.orderRefused', { defaultValue: 'Your coupon could not be applied. Review your order summary and try again.' }))
      } else {
        setOrderError(orderFailureMessage(err, t))
      }
    } finally {
      orderInFlight.current = false
      setIsSubmitting(false)
    }
  }

  // Button total, e.g. "AED 496.00": the order summary's total in the customer's currency
  // (product prices converted, the delivery country's shipping charge added as saved).
  const buttonTotalDisplay = calculatedTotals.displayTotal ?? formatPrice(calculatedTotals.finalTotal, language, currency)

  return {
    items,
    cartCount,
    submittedOrder,
    steps: {
      current: currentStep,
      completed: completedSteps,
      goTo: setCurrentStep,
      onContactHeaderClick: handleContactHeaderClick,
      onDeliveryHeaderClick: handleDeliveryHeaderClick,
    },
    contact: {
      email,
      dialCode,
      phone,
      errors: step1Errors,
      dialCountries,
      phonePlaceholder: currentCountryObj.phoneDigits === 8 ? '5512 3456' : '50 123 4567',
      onEmailChange: handleEmailChange,
      onEmailBlur: handleEmailBlur,
      onDialCodeChange: handleDialCodeChange,
      onPhoneChange: handlePhoneChange,
      onPhoneBlur: handlePhoneBlur,
      onSubmit: handleContinueToDelivery,
    },
    delivery: {
      values: deliveryValues(),
      errors: step2Errors,
      countries,
      regions: currentCountryObj.regions ?? [],
      shippingSettings,
      onFieldChange: handleDeliveryFieldChange,
      onFieldBlur: handleDeliveryFieldBlur,
      onMunicipalityInput: handleMunicipalityInput,
      onCountryChange: handleCountryChange,
      onSubmit: handleContinueToPayment,
    },
    summary: {
      isMobileOpen: isMobileSummaryOpen,
      toggleMobile: () => setIsMobileSummaryOpen((prev) => !prev),
      totalDisplay: buttonTotalDisplay,
      deliveryCountryCode: currentCountryObj.code,
      onTotalsChange: setCalculatedTotals,
    },
    coupon,
    payment: {
      online,
      isSubmitting,
      orderError,
      buttonTotalDisplay,
      onCompleteOrder: handleCompleteOrder,
    },
  }
}

export type CheckoutController = ReturnType<typeof useCheckout>

/** A random key identifying one order attempt (Idempotency-Key header). */
function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
