import { ApiError } from '../../../shared/api/client'
import type { Country } from '../../../shared/data/countries'
import type { CheckoutOrderRequest } from '../../services/orderService'
import type { OrderLineChoice } from '../../services/checkoutCouponService'

/**
 * Checkout form model: the shapes of the three steps, their validation rules
 * and the order request built from them. Pure functions (no React state), so
 * the rules can be tested on their own; useCheckout holds the state.
 */

type Translate = (key: string, options?: Record<string, unknown>) => string

export type CheckoutStep = 1 | 2 | 3

export interface ContactValues {
  email: string
  phone: string
  dialCode: string
}

export type ContactErrors = { email?: string; phone?: string }

export interface DeliveryValues {
  firstName: string
  lastName: string
  selectedCountryName: string
  streetAddress: string
  municipality: string
  cityDistrict: string
  postalCode: string
}

export type DeliveryErrors = {
  firstName?: string
  lastName?: string
  country?: string
  streetAddress?: string
  municipality?: string
  cityDistrict?: string
  postalCode?: string
}

/** Every delivery field marked as touched (shown when the step is submitted). */
export const ALL_DELIVERY_FIELDS_TOUCHED: Record<keyof DeliveryErrors, boolean> = {
  firstName: true,
  lastName: true,
  country: true,
  streetAddress: true,
  municipality: true,
  cityDistrict: true,
  postalCode: true,
}

/** Totals reported by the Order Summary (CartTotalsBlock), in QAR plus the display total. */
export interface CheckoutTotals {
  subtotal: number
  discountAmount: number
  shippingCost: number
  finalTotal: number
  isFreeShipping: boolean
  /** Final total in the customer's currency, from the order summary. */
  displayTotal?: string
  shippingAvailable?: boolean
}

export const EMPTY_TOTALS: CheckoutTotals = {
  subtotal: 0,
  discountAmount: 0,
  shippingCost: 0,
  finalTotal: 0,
  isFreeShipping: false,
}

/** What the confirmation screen shows once the server has saved the order. */
export interface SubmittedOrder {
  orderId: string
  date: string
  total: number
  /** Total as the order summary showed it in the customer's currency. */
  displayTotal?: string
  currency: string
  /** Payment status the server saved the order with. */
  paymentStatus: 'pending'
  /** Online payment is available for this order. */
  online: boolean
  /** The browser is leaving for the payment page. */
  redirecting?: boolean
  /** Translation key: why the payment page could not be opened (the order is saved). */
  paymentError?: 'payment.startFailed' | 'payment.couponUnavailable'
  contactEmail: string
  contactPhone: string
  recipientName: string
  deliveryAddress: string
  itemCount: number
  /** Estimated delivery shown on the confirmation (same as the order summary showed). */
  deliveryEstimate: string | null
}

/** The phone number without spaces, dashes or brackets. */
export function cleanPhoneDigits(phone: string): string {
  return phone.replace(/[\s\-()]/g, '')
}

/** Step 1 rules: a valid email, and a phone number with the digit count of its dialling country. */
export function validateContact(
  values: ContactValues,
  dialCountries: Pick<Country, 'name' | 'dialCode' | 'phoneDigits'>[],
  t: Translate,
  language: string
): ContactErrors {
  const errors: ContactErrors = {}
  const trimmedEmail = values.email.trim()
  const cleanDigits = cleanPhoneDigits(values.phone)

  // Email validation
  if (!trimmedEmail) {
    errors.email = t('checkout.emailRequired', {
      defaultValue: 'Email address is required',
    })
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = t('checkout.emailInvalid', {
      defaultValue: 'Please enter a valid email address (e.g. name@example.com)',
    })
  }

  // Phone validation based on selected country dial code
  if (!cleanDigits) {
    errors.phone = t('checkout.phoneRequired', {
      defaultValue: 'Phone number is required',
    })
  } else if (!/^\d+$/.test(cleanDigits)) {
    errors.phone = t('checkout.phoneInvalid', {
      defaultValue: 'Phone number should only contain numbers',
    })
  } else {
    const targetCountry = dialCountries.find((c) => c.dialCode === values.dialCode)
    const expectedDigits = targetCountry?.phoneDigits

    if (typeof expectedDigits === 'number') {
      if (cleanDigits.length !== expectedDigits) {
        errors.phone =
          language === 'ar'
            ? `يرجى إدخال رقم هاتف صالح (${expectedDigits} أرقام)`
            : `Please enter a valid ${expectedDigits}-digit phone number for ${targetCountry?.name || 'selected country'}`
      }
    } else if (Array.isArray(expectedDigits)) {
      const [min, max] = expectedDigits
      if (cleanDigits.length < min || cleanDigits.length > max) {
        errors.phone =
          language === 'ar'
            ? `يرجى إدخال رقم هاتف صالح (${min}-${max} أرقام)`
            : `Please enter a valid phone number (${min}-${max} digits)`
      }
    } else if (cleanDigits.length < 7 || cleanDigits.length > 15) {
      errors.phone = t('checkout.phoneInvalid', {
        defaultValue: 'Please enter a valid phone number (7-15 digits)',
      })
    }
  }

  return errors
}

/** Step 2 rules: every address field is required; the postal code has 3–10 characters. */
export function validateDelivery(values: DeliveryValues, t: Translate): DeliveryErrors {
  const errors: DeliveryErrors = {}

  if (!values.firstName.trim()) {
    errors.firstName = t('checkout.firstNameRequired', {
      defaultValue: 'First name is required',
    })
  }

  if (!values.lastName.trim()) {
    errors.lastName = t('checkout.lastNameRequired', {
      defaultValue: 'Last name is required',
    })
  }

  if (!values.selectedCountryName.trim()) {
    errors.country = t('checkout.countryRequired', {
      defaultValue: 'Country is required',
    })
  }

  if (!values.streetAddress.trim()) {
    errors.streetAddress = t('checkout.addressRequired', {
      defaultValue: 'Street address / national short address is required',
    })
  }

  if (!values.municipality.trim()) {
    errors.municipality = t('checkout.municipalityRequired', {
      defaultValue: 'Municipality / region is required',
    })
  }

  if (!values.cityDistrict.trim()) {
    errors.cityDistrict = t('checkout.cityRequired', {
      defaultValue: 'City / district is required',
    })
  }

  const trimmedPostal = values.postalCode.trim()
  if (!trimmedPostal) {
    errors.postalCode = t('checkout.postalCodeRequired', {
      defaultValue: 'Postal code is required',
    })
  } else if (trimmedPostal.length < 3 || trimmedPostal.length > 10) {
    errors.postalCode = t('checkout.postalCodeInvalid', {
      defaultValue: 'Please enter a valid postal code (3-10 characters)',
    })
  }

  return errors
}

export const hasErrors = (errors: object): boolean => Object.keys(errors).length > 0

/**
 * The order request (POST /api/checkout/orders): the customer's details and
 * the cart's choices only. The server prices every line, the shipping and the
 * coupon. A typed coupon is sent as `couponCode`, one from the list as `couponId`.
 */
export function buildOrderRequest(input: {
  contact: ContactValues
  delivery: DeliveryValues
  countryCode: string
  items: OrderLineChoice[]
  coupon: { couponCode: string } | { couponId: string } | null
  currency: string
}): CheckoutOrderRequest {
  const { contact, delivery } = input
  const phoneNumber = { dialCode: contact.dialCode, number: cleanPhoneDigits(contact.phone) }
  return {
    contact: { email: contact.email.trim(), phone: phoneNumber },
    shippingAddress: {
      fullName: `${delivery.firstName.trim()} ${delivery.lastName.trim()}`.trim(),
      phone: phoneNumber,
      countryCode: input.countryCode,
      ...(delivery.municipality.trim() ? { region: delivery.municipality.trim() } : {}),
      city: delivery.cityDistrict.trim(),
      street: delivery.streetAddress.trim(),
      ...(delivery.postalCode.trim() ? { postalCode: delivery.postalCode.trim() } : {}),
    },
    // Choices only (version, Shorts/Track, name & number, badges) — the server prices every line.
    items: input.items,
    ...(input.coupon ?? {}),
    paymentMethod: 'card',
    displayCurrency: input.currency,
  }
}

/** The order was refused because of its coupon (e.g. already used, or the cart changed). */
export function isCouponRefusal(err: unknown): err is ApiError {
  return err instanceof ApiError && (err.details as { field?: string } | null)?.field === 'couponId'
}

/**
 * Message for any other refused order: the server's own message for a request
 * problem (4xx, not a session problem), otherwise a general retry message.
 */
export function orderFailureMessage(err: unknown, t: Translate): string {
  return err instanceof ApiError && err.status < 500 && err.status !== 401 && err.status !== 403
    ? err.message
    : t('checkout.orderFailed', { defaultValue: 'Your order could not be placed. Your cart has been kept — please try again.' })
}
