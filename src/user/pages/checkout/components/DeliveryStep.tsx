import { useId } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import { deliveryDaysFor } from '../../../../shared/services/shippingService'
import { countryDisplayName } from '../../../../shared/services/countryService'
import type { CheckoutController } from '../useCheckout'
import { CheckoutFieldError } from './CheckoutFieldError'

interface Props {
  steps: CheckoutController['steps']
  delivery: CheckoutController['delivery']
}

/** Step 2: recipient name and delivery address (the country decides the shipping charge). */
export function DeliveryStep({ steps, delivery }: Props) {
  const { t, language } = useLocale()
  const firstNameId = useId()
  const lastNameId = useId()
  const countrySelectId = useId()
  const streetAddressId = useId()
  const municipalitySelectId = useId()
  const cityDistrictId = useId()
  const postalCodeId = useId()
  const { values, errors } = delivery
  const isCollapsed = steps.completed[2] && steps.current !== 2
  const headerOpens = steps.completed[1] && steps.current !== 2

  return (
    <section
      className={`checkout-step-card ${
        steps.current === 2
          ? 'checkout-step-card--active'
          : steps.completed[2]
            ? 'checkout-step-card--completed'
            : 'checkout-step-card--pending'
      }`}
      aria-labelledby="step-2-title"
    >
      <div
        className="checkout-step-header"
        onClick={steps.onDeliveryHeaderClick}
        role={headerOpens ? 'button' : undefined}
        tabIndex={headerOpens ? 0 : undefined}
      >
        <div className="checkout-step-header-left">
          <span
            className={`checkout-step-badge ${isCollapsed ? 'checkout-step-badge--completed' : ''}`}
            aria-hidden="true"
          >
            {isCollapsed ? <Check size={16} strokeWidth={2.5} /> : '2'}
          </span>
          <h2 id="step-2-title" className="checkout-step-title">
            {t('checkout.step2Title', { defaultValue: 'Delivery Information' })}
          </h2>
        </div>

        {isCollapsed && (
          <button
            type="button"
            className="checkout-step-edit-btn"
            onClick={(e) => {
              e.stopPropagation()
              steps.goTo(2)
            }}
          >
            {t('checkout.edit', { defaultValue: 'Edit' })}
          </button>
        )}
      </div>

      {/* Completed summary preview when Step 2 is collapsed */}
      {isCollapsed && (
        <div className="checkout-step-summary-view">
          <div className="checkout-summary-line">
            <span className="checkout-summary-line-label">
              {language === 'ar' ? 'المستلم' : 'Recipient'}:
            </span>
            <span className="checkout-summary-line-val">
              {values.firstName} {values.lastName}
            </span>
          </div>
          <div className="checkout-summary-line">
            <span className="checkout-summary-line-label">
              {language === 'ar' ? 'العنوان' : 'Address'}:
            </span>
            <span className="checkout-summary-line-val">
              {values.streetAddress}, {values.cityDistrict}, {values.municipality}, {values.selectedCountryName} ({values.postalCode})
            </span>
          </div>
        </div>
      )}

      {/* Active Form Fields */}
      {steps.current === 2 && (
        <form onSubmit={delivery.onSubmit} className="checkout-step-form" noValidate>
          {/* Row 1: FIRST NAME * and LAST NAME * */}
          <div className="checkout-form-grid-2">
            <div className="checkout-form-group">
              <label htmlFor={firstNameId} className="checkout-label">
                {t('checkout.firstName', { defaultValue: 'FIRST NAME' })}
                <span className="checkout-required-mark">*</span>
              </label>
              <input
                id={firstNameId}
                type="text"
                className={`checkout-input ${errors.firstName ? 'checkout-input--error' : ''}`}
                value={values.firstName}
                onChange={(e) => delivery.onFieldChange('firstName', e.target.value)}
                onBlur={() => delivery.onFieldBlur('firstName')}
                autoComplete="given-name"
                required
              />
              <CheckoutFieldError message={errors.firstName} />
            </div>

            <div className="checkout-form-group">
              <label htmlFor={lastNameId} className="checkout-label">
                {t('checkout.lastName', { defaultValue: 'LAST NAME' })}
                <span className="checkout-required-mark">*</span>
              </label>
              <input
                id={lastNameId}
                type="text"
                className={`checkout-input ${errors.lastName ? 'checkout-input--error' : ''}`}
                value={values.lastName}
                onChange={(e) => delivery.onFieldChange('lastName', e.target.value)}
                onBlur={() => delivery.onFieldBlur('lastName')}
                autoComplete="family-name"
                required
              />
              <CheckoutFieldError message={errors.lastName} />
            </div>
          </div>

          {/* Row 2: COUNTRY * */}
          <div className="checkout-form-group">
            <label htmlFor={countrySelectId} className="checkout-label">
              {t('checkout.countryLabel', { defaultValue: 'COUNTRY' })}
              <span className="checkout-required-mark">*</span>
            </label>
            <div className="checkout-select-wrap">
              <select
                id={countrySelectId}
                className="checkout-select"
                value={values.selectedCountryName}
                onChange={delivery.onCountryChange}
              >
                {delivery.countries.map((c) => {
                  // Saved delivery days of the country (Admin › Settings), when set.
                  const days = deliveryDaysFor(delivery.shippingSettings, c.code)
                  const label = countryDisplayName(c, language, t)
                  return (
                    <option key={c.code} value={c.name}>
                      {days ? `${label} (${days.min === days.max ? days.min : `${days.min}–${days.max}`} ${language === 'ar' ? 'أيام' : 'days'})` : label}
                    </option>
                  )
                })}
              </select>
              <ChevronDown size={16} className="checkout-select-chevron" />
            </div>
          </div>

          {/* Row 3: STREET ADDRESS / NATIONAL SHORT ADDRESS * */}
          <div className="checkout-form-group">
            <label htmlFor={streetAddressId} className="checkout-label">
              {t('checkout.streetAddress', {
                defaultValue: 'STREET ADDRESS / NATIONAL SHORT ADDRESS',
              })}
              <span className="checkout-required-mark">*</span>
            </label>
            <input
              id={streetAddressId}
              type="text"
              className={`checkout-input ${errors.streetAddress ? 'checkout-input--error' : ''}`}
              placeholder={language === 'ar' ? 'مثال: شارع مطلق الزويابي، مبنى 14' : 'e.g. Mutlaq Al Zouyabi'}
              value={values.streetAddress}
              onChange={(e) => delivery.onFieldChange('streetAddress', e.target.value)}
              onBlur={() => delivery.onFieldBlur('streetAddress')}
              autoComplete="street-address"
              required
            />
            <CheckoutFieldError message={errors.streetAddress} />
          </div>

          {/* Row 4: MUNICIPALITY / REGION *, CITY / DISTRICT *, POSTAL CODE * */}
          <div className="checkout-form-grid-3">
            {/* Municipality / Region */}
            <div className="checkout-form-group">
              <label htmlFor={municipalitySelectId} className="checkout-label">
                {t('checkout.municipalityRegion', {
                  defaultValue: 'MUNICIPALITY / REGION',
                })}
                <span className="checkout-required-mark">*</span>
              </label>
              {delivery.regions.length > 0 ? (
                <div className="checkout-select-wrap">
                  <select
                    id={municipalitySelectId}
                    className="checkout-select"
                    value={values.municipality}
                    onChange={(e) => delivery.onFieldChange('municipality', e.target.value)}
                  >
                    {delivery.regions.map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={15} className="checkout-select-chevron" />
                </div>
              ) : (
                <input
                  id={municipalitySelectId}
                  type="text"
                  className={`checkout-input ${errors.municipality ? 'checkout-input--error' : ''}`}
                  value={values.municipality}
                  onChange={(e) => delivery.onMunicipalityInput(e.target.value)}
                  required
                />
              )}
              <CheckoutFieldError message={errors.municipality} />
            </div>

            {/* City / District */}
            <div className="checkout-form-group">
              <label htmlFor={cityDistrictId} className="checkout-label">
                {t('checkout.cityDistrict', {
                  defaultValue: 'CITY / DISTRICT',
                })}
                <span className="checkout-required-mark">*</span>
              </label>
              <input
                id={cityDistrictId}
                type="text"
                className={`checkout-input ${errors.cityDistrict ? 'checkout-input--error' : ''}`}
                placeholder={language === 'ar' ? 'مسيعيد / الدفنة' : 'Mesaieed (Industrial / Coast)'}
                value={values.cityDistrict}
                onChange={(e) => delivery.onFieldChange('cityDistrict', e.target.value)}
                onBlur={() => delivery.onFieldBlur('cityDistrict')}
                autoComplete="address-level2"
                required
              />
              <CheckoutFieldError message={errors.cityDistrict} />
            </div>

            {/* Postal Code */}
            <div className="checkout-form-group">
              <label htmlFor={postalCodeId} className="checkout-label">
                {t('checkout.postalCode', { defaultValue: 'POSTAL CODE' })}
                <span className="checkout-required-mark">*</span>
              </label>
              <input
                id={postalCodeId}
                type="text"
                className={`checkout-input ${errors.postalCode ? 'checkout-input--error' : ''}`}
                placeholder="24311"
                value={values.postalCode}
                onChange={(e) => delivery.onFieldChange('postalCode', e.target.value)}
                onBlur={() => delivery.onFieldBlur('postalCode')}
                autoComplete="postal-code"
                required
              />
              <CheckoutFieldError message={errors.postalCode} />
            </div>
          </div>

          {/* Action Buttons Row */}
          <div className="checkout-step-actions-row checkout-step-actions-row--split">
            <button type="submit" className="checkout-primary-action-btn">
              {t('checkout.continueToPayment', {
                defaultValue:
                  language === 'ar'
                    ? 'المتابعة إلى الدفع ←'
                    : 'CONTINUE TO PAYMENT →',
              })}
            </button>

            <button
              type="button"
              className="checkout-back-link-btn"
              onClick={() => steps.goTo(1)}
            >
              {t('checkout.backToContact', {
                defaultValue:
                  language === 'ar'
                    ? '→ العودة إلى معلومات الاتصال'
                    : '← Back to Contact',
              })}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
