import { useId } from 'react'
import { Check } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import type { CheckoutController } from '../useCheckout'
import { CheckoutFieldError } from './CheckoutFieldError'

interface Props {
  steps: CheckoutController['steps']
  contact: CheckoutController['contact']
}

/** Step 1: email and phone (with dialling code). */
export function ContactStep({ steps, contact }: Props) {
  const { t, language } = useLocale()
  const emailInputId = useId()
  const dialCodeId = useId()
  const phoneInputId = useId()
  const isCollapsed = steps.completed[1] && steps.current !== 1

  return (
    <section
      className={`checkout-step-card ${
        steps.current === 1
          ? 'checkout-step-card--active'
          : steps.completed[1]
            ? 'checkout-step-card--completed'
            : 'checkout-step-card--pending'
      }`}
      aria-labelledby="step-1-title"
    >
      <div
        className="checkout-step-header"
        onClick={steps.onContactHeaderClick}
        role={isCollapsed ? 'button' : undefined}
        tabIndex={isCollapsed ? 0 : undefined}
      >
        <div className="checkout-step-header-left">
          <span
            className={`checkout-step-badge ${isCollapsed ? 'checkout-step-badge--completed' : ''}`}
            aria-hidden="true"
          >
            {isCollapsed ? <Check size={16} strokeWidth={2.5} /> : '1'}
          </span>
          <h2 id="step-1-title" className="checkout-step-title">
            {t('checkout.step1Title', { defaultValue: 'Contact Information' })}
          </h2>
        </div>

        {isCollapsed && (
          <button
            type="button"
            className="checkout-step-edit-btn"
            onClick={(e) => {
              e.stopPropagation()
              steps.goTo(1)
            }}
          >
            {t('checkout.edit', { defaultValue: 'Edit' })}
          </button>
        )}
      </div>

      {/* Completed summary preview when Step 1 is collapsed */}
      {isCollapsed && (
        <div className="checkout-step-summary-view">
          <div className="checkout-summary-line">
            <span className="checkout-summary-line-label">
              {t('checkout.emailAddress', { defaultValue: 'Email' })}:
            </span>
            <span className="checkout-summary-line-val">{contact.email}</span>
          </div>
          <div className="checkout-summary-line">
            <span className="checkout-summary-line-label">
              {t('checkout.phoneNumber', { defaultValue: 'Phone' })}:
            </span>
            <span className="checkout-summary-line-val">
              {contact.dialCode} {contact.phone}
            </span>
          </div>
        </div>
      )}

      {/* Active Form Fields */}
      {steps.current === 1 && (
        <form onSubmit={contact.onSubmit} className="checkout-step-form" noValidate>
          {/* Email Field */}
          <div className="checkout-form-group">
            <label htmlFor={emailInputId} className="checkout-label">
              {t('checkout.emailAddress', { defaultValue: 'EMAIL ADDRESS' })}
              <span className="checkout-required-mark">*</span>
            </label>
            <input
              id={emailInputId}
              type="email"
              className={`checkout-input ${contact.errors.email ? 'checkout-input--error' : ''}`}
              placeholder="customer@example.com"
              value={contact.email}
              onChange={(e) => contact.onEmailChange(e.target.value)}
              onBlur={contact.onEmailBlur}
              autoComplete="email"
              required
            />
            <CheckoutFieldError message={contact.errors.email} />
          </div>

          {/* Phone Number Field with Dialing Code Selector */}
          <div className="checkout-form-group">
            <label htmlFor={phoneInputId} className="checkout-label">
              {t('checkout.phoneNumber', { defaultValue: 'PHONE NUMBER' })}
              <span className="checkout-required-mark">*</span>
            </label>

            <div
              className={`checkout-phone-input-group ${
                contact.errors.phone ? 'checkout-phone-input-group--error' : ''
              }`}
            >
              <label htmlFor={dialCodeId} className="visually-hidden">
                Country Dialing Code
              </label>
              <select
                id={dialCodeId}
                className="checkout-dial-code-select"
                value={contact.dialCode}
                onChange={(e) => contact.onDialCodeChange(e.target.value)}
                aria-label="Country Dialing Code"
              >
                {contact.dialCountries.map((c) => (
                  <option key={c.code} value={c.dialCode || '+974'}>
                    {c.code} ({c.dialCode || '+974'})
                  </option>
                ))}
              </select>

              <input
                id={phoneInputId}
                type="tel"
                className="checkout-phone-number-input"
                placeholder={contact.phonePlaceholder}
                value={contact.phone}
                onChange={(e) => contact.onPhoneChange(e.target.value)}
                onBlur={contact.onPhoneBlur}
                autoComplete="tel"
                required
              />
            </div>

            <CheckoutFieldError message={contact.errors.phone} />
          </div>

          {/* Continue Button */}
          <div className="checkout-step-actions-row">
            <button type="submit" className="checkout-primary-action-btn">
              {t('checkout.continueToDelivery', {
                defaultValue:
                  language === 'ar'
                    ? 'المتابعة إلى التوصيل ←'
                    : 'CONTINUE TO DELIVERY →',
              })}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
