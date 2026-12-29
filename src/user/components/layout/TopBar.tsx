import { useState, useRef, useEffect, useCallback, type RefObject } from 'react'
import { ChevronDown, Check, Globe, Mail } from 'lucide-react'
import { useLocale, type Language } from '../../context/LocaleContext'
import { SUPPORT_EMAIL, SUPPORT_EMAIL_URL } from '../../constants/contact'
import { countryDisplayName, refreshStorefrontCountries } from '../../../shared/services/countryService'
import { COUNTRIES, type Country } from '../../../shared/data/countries'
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

/** Closes an open dropdown on a click outside it, or on Escape. */
function useDismiss(open: boolean, ref: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, ref, close])
}

const LANGUAGES: { code: Language; labelKey: string }[] = [
  { code: 'en', labelKey: 'topBar.english' },
  { code: 'ar', labelKey: 'topBar.arabic' },
]

/** A currency's name: the site's translation, else the browser's name for the code. */
function currencyName(code: string, language: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  let fallback = code
  try {
    fallback = new Intl.DisplayNames([language], { type: 'currency' }).of(code) ?? code
  } catch {
    // Older browser: the code alone.
  }
  return t(`topBar.currencies.${code}`, { defaultValue: fallback })
}

export interface TopBarProps {
  dropdownOpen?: boolean
  onDropdownChange?: (open: boolean) => void
}

export const TopBar = ({
  dropdownOpen: controlledOpen,
  onDropdownChange,
}: TopBarProps) => {
  const { language, setLanguage, languageSwitchAllowed, visitorCountry, currency, currencyOptions, setCurrency, countries, t } =
    useLocale()
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const dropdownOpen = isControlled ? controlledOpen : internalOpen
  const dropdownRef = useRef<HTMLDivElement>(null)

  const toggleDropdown = () => {
    const next = !dropdownOpen
    if (next) refreshStorefrontCountries()
    if (!isControlled) {
      setInternalOpen(next)
    }
    onDropdownChange?.(next)
  }

  const closeCurrency = useCallback(() => {
    if (!isControlled) setInternalOpen(false)
    onDropdownChange?.(false)
  }, [isControlled, onDropdownChange])
  useDismiss(dropdownOpen, dropdownRef, closeCurrency)

  const [languageOpen, setLanguageOpen] = useState(false)
  const languageRef = useRef<HTMLDivElement>(null)
  const closeLanguage = useCallback(() => setLanguageOpen(false), [])
  useDismiss(languageOpen, languageRef, closeLanguage)

  const handleSelectLanguage = (code: Language) => {
    setLanguage(code)
    closeLanguage()
  }

  const handleSelectCurrency = (code: string) => {
    setCurrency(code)
    closeCurrency()
  }

  // Visitor country (IP detection, shared with the language selector): shown on
  // its own, separate from the currency and from the checkout delivery country.
  const visitorName = visitorCountry ? visitorCountryName(visitorCountry, countries, language, t) : null
  const currencyLabel = (code: string) => currencyName(code, language, t)
  return (
    <div className="top-bar-block">
      {/* Row 1 (GCC visitors, who can switch language): the language selector alone. */}
      {languageSwitchAllowed && (
        <div className="top-language-bar">
          <div className="top-utility-country top-utility-lang" ref={languageRef}>
            <button
              type="button"
              className="country-trigger-btn lang-trigger-btn"
              onClick={() => setLanguageOpen((open) => !open)}
              aria-haspopup="listbox"
              aria-expanded={languageOpen}
              aria-label={`${t('topBar.languageSelection')}: ${t(language === 'ar' ? 'topBar.arabic' : 'topBar.english')}`}
            >
              <Globe size={13} strokeWidth={1.6} className="top-utility-lang-icon" aria-hidden="true" />
              <span>{t(language === 'ar' ? 'topBar.arabic' : 'topBar.english')}</span>
              <ChevronDown size={12} className={`country-chevron ${languageOpen ? 'open' : ''}`} aria-hidden="true" />
            </button>
            {languageOpen && (
              <ul className="country-dropdown-panel language-dropdown-panel" role="listbox" aria-label={t('topBar.languageSelection')}>
                {LANGUAGES.map(({ code, labelKey }) => (
                  <li
                    key={code}
                    role="option"
                    aria-selected={code === language}
                    lang={code}
                    className={`country-option language-option ${code === language ? 'selected' : ''}`}
                    onClick={() => handleSelectLanguage(code)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleSelectLanguage(code)
                      }
                    }}
                    tabIndex={0}
                  >
                    <span className="country-option-name">{t(labelKey)}</span>
                    {code === language && <Check size={14} className="country-option-check" />}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Information row: detected country and support email, then the currency of every price. */}
      <div className="top-utility-bar">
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
          <a className="top-utility-email" href={SUPPORT_EMAIL_URL}>
            <Mail size={13} strokeWidth={1.6} aria-hidden="true" />
            <bdi dir="ltr">{SUPPORT_EMAIL}</bdi>
          </a>
        </div>

        <div className="top-utility-right">
          <div className="top-utility-country top-utility-currency" ref={dropdownRef}>
            <button
              type="button"
              className="country-trigger-btn currency-trigger-btn"
              onClick={toggleDropdown}
              aria-haspopup="listbox"
              aria-expanded={dropdownOpen}
              aria-label={t('topBar.currencySelectorAria', { currency: `${currency} – ${currencyLabel(currency)}`, defaultValue: `Currency: ${currency}` })}
            >
              <span className="currency-code">{currency}</span>
              <ChevronDown size={12} className={`country-chevron ${dropdownOpen ? 'open' : ''}`} aria-hidden="true" />
            </button>

            {dropdownOpen && (
              <div className="country-dropdown-panel currency-dropdown-panel">
                <ul className="currency-list" role="listbox" aria-label={t('topBar.selectCurrency', { defaultValue: 'Select currency' })}>
                  {currencyOptions.map(({ code, symbol }) => {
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
                        {symbol !== code && <span className="country-option-currency">{symbol}</span>}
                        {isSelected && <Check size={14} className="country-option-check" />}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
