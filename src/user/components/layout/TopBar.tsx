import { useState, useRef, useEffect } from 'react'
import { ChevronDown, Check, Globe } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import { countryDisplayName } from '../../../shared/services/countryService'
import { COUNTRIES, type Country } from '../../../shared/data/countries'
import { SELECTABLE_CURRENCIES, type SelectableCurrency } from '../../../shared/services/currencySelection'
import { flagStyle } from '../../../shared/utils/flags'
import './TopBar.css'

/**
 * Name of the visitor's country in the shopper's language: the admin's or the
 * built-in name when the country is one of those, otherwise the browser's
 * name for the ISO code (any country can be detected).
 */
function visitorCountryName(
  code: string,
  countries: Country[],
  language: string,
  t: (key: string, options?: Record<string, unknown>) => string
): string {
  const known = countries.find((c) => c.code === code) ?? COUNTRIES.find((c) => c.code === code)
  if (known) return countryDisplayName(known, language, t)
  try {
    return new Intl.DisplayNames([language], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

export interface TopBarProps {
  dropdownOpen?: boolean
  onDropdownChange?: (open: boolean) => void
}

export const TopBar = ({
  dropdownOpen: controlledOpen,
  onDropdownChange,
}: TopBarProps) => {
  const { language, setLanguage, languageSwitchAllowed, visitorCountry, currency, setCurrency, currencyLocked, countries, t } =
    useLocale()
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const dropdownOpen = isControlled ? controlledOpen : internalOpen
  const dropdownRef = useRef<HTMLDivElement>(null)

  const toggleDropdown = () => {
    const next = !dropdownOpen
    if (!isControlled) {
      setInternalOpen(next)
    }
    onDropdownChange?.(next)
  }

  // Close dropdown on outside click
  useEffect(() => {
    if (!dropdownOpen) return

    const closeDropdown = () => {
      if (!isControlled) {
        setInternalOpen(false)
      }
      onDropdownChange?.(false)
    }

    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        closeDropdown()
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeDropdown()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [dropdownOpen, isControlled, onDropdownChange])

  const handleSelectCurrency = (code: SelectableCurrency) => {
    setCurrency(code)
    if (!isControlled) {
      setInternalOpen(false)
    }
    onDropdownChange?.(false)
  }

  // Visitor country (IP detection, shared with the language selector): shown on
  // its own, separate from the currency and from the checkout delivery country.
  const visitorName = visitorCountry ? visitorCountryName(visitorCountry, countries, language, t) : null
  const currencyLabel = (code: string) => t(`topBar.currencies.${code}`, { defaultValue: code })

  return (
    <div className="top-bar-block">
      {/* Utility Bar */}
      <div className="top-utility-bar">
        {/* Top-Left: detected country (flag + name), then the language switch for GCC visitors. */}
        <div className="top-utility-left">
          {visitorName && visitorCountry && (
            <span
              className="top-utility-visitor"
              aria-label={t('topBar.visitorCountryAria', { country: visitorName, defaultValue: `Your location: ${visitorName}` })}
              role="img"
            >
              <span className={`fi fi-${visitorCountry.toLowerCase()}`} style={flagStyle(visitorCountry)} aria-hidden="true" />
              <span className="top-utility-visitor-name" aria-hidden="true">
                {visitorName}
              </span>
            </span>
          )}
          {languageSwitchAllowed && (
            <div
              className="top-utility-lang"
              role="group"
              aria-label={t('topBar.languageSelection')}
            >
              {/* Marks the language switch (decorative; the group is labelled). */}
              <Globe size={13} strokeWidth={1.6} className="top-utility-lang-icon" aria-hidden="true" />
              <button
                type="button"
                className={`lang-btn ${language === 'en' ? 'active' : ''}`}
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
              >
                {t('topBar.english')}
              </button>
              <span className="lang-divider" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                className={`lang-btn ${language === 'ar' ? 'active' : ''}`}
                onClick={() => setLanguage('ar')}
                aria-pressed={language === 'ar'}
              >
                {t('topBar.arabic')}
              </button>
            </div>
          )}
        </div>

        {/* Top-Right: currency of every price on the site */}
        <div className="top-utility-right">
          <div className="top-utility-country top-utility-currency" ref={dropdownRef}>
            <button
              type="button"
              className="country-trigger-btn currency-trigger-btn"
              onClick={currencyLocked ? undefined : toggleDropdown}
              aria-haspopup="listbox"
              aria-expanded={currencyLocked ? undefined : dropdownOpen}
              aria-disabled={currencyLocked || undefined}
              aria-label={t('topBar.currencySelectorAria', { currency: `${currency} – ${currencyLabel(currency)}`, defaultValue: `Currency: ${currency}` })}
              title={currencyLocked ? (currency === 'USD' ? t('topBar.currencyLockedIndia') : t('topBar.currencyLockedQatar', { defaultValue: 'Prices in Qatar are shown in QAR' })) : undefined}
            >
              <span className="currency-code">{currency}</span>
              {!currencyLocked && (
                <ChevronDown
                  size={12}
                  className={`country-chevron ${dropdownOpen ? 'open' : ''}`}
                  aria-hidden="true"
                />
              )}
            </button>

            {dropdownOpen && !currencyLocked && (
              <ul
                className="country-dropdown-panel currency-dropdown-panel"
                role="listbox"
                aria-label={t('topBar.selectCurrency', { defaultValue: 'Select currency' })}
              >
                {SELECTABLE_CURRENCIES.map((code) => {
                  const isSelected = code === currency
                  return (
                    <li
                      key={code}
                      role="option"
                      aria-selected={isSelected}
                      className={`country-option currency-option ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectCurrency(code)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          handleSelectCurrency(code)
                        }
                      }}
                      tabIndex={0}
                    >
                      <span className="currency-option-code">{code}</span>
                      <span className="currency-option-sep" aria-hidden="true">–</span>
                      <span className="country-option-name">{currencyLabel(code)}</span>
                      {isSelected && (
                        <Check size={14} className="country-option-check" />
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
