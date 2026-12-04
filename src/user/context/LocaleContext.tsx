/* oxlint-disable react/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from 'react'
import {
  type Country,
  COUNTRIES,
  DEFAULT_COUNTRY,
  findCountryByCodeOrName,
} from '../../shared/data/countries'
import { BASE_CURRENCY, CHECKOUT_PAYMENT_CURRENCY } from '../../shared/constants/currency'
import { loadStorefrontCountries, useStorefrontCountries } from '../../shared/services/countryService'
import { detectUserCountry } from '../services/geoService'
import i18n from '../i18n'

export type Language = 'en' | 'ar'

export interface LocaleContextType {
  language: Language
  setLanguage: (lang: Language) => void
  country: Country
  setCountry: (country: Country) => void
  /** Active display currency mapped to user's country or selection */
  currency: string
  /** Symbol of the display currency (as configured in Admin › Settings) */
  currencySymbol: string
  /** Canonical base currency of product data in catalog (QAR) */
  baseCurrency: string
  /** Settlement/checkout payment currency (USD per requirement) */
  paymentCurrency: string
  /** Countries the admin added and enabled (Admin › Settings › Shipping & Delivery). */
  countries: Country[]
  /** True once the country list has been loaded from the server. */
  countriesLoaded: boolean
  isDetectingCountry?: boolean
  t: (key: string, options?: Record<string, unknown>) => string
}

const LocaleContext = createContext<LocaleContextType | undefined>(undefined)

export const STORAGE_KEY_LANG = 's90_locale_lang'
export const STORAGE_KEY_COUNTRY = 's90_locale_country'
export const STORAGE_KEY_MANUAL_COUNTRY = 's90_country_manual'

export const LocaleProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LANG)
      if (saved === 'ar' || saved === 'en') {
        // Sync document attributes immediately on load
        if (typeof document !== 'undefined') {
          document.documentElement.lang = saved
          document.documentElement.dir = saved === 'ar' ? 'rtl' : 'ltr'
        }
        if (i18n.language !== saved) {
          i18n.changeLanguage(saved)
        }
        return saved
      }
    } catch {
      // localStorage unavailable (e.g. incognito)
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = 'en'
      document.documentElement.dir = 'ltr'
    }
    return 'en'
  })

  // The chosen country is kept as its ISO code (older visits saved the name).
  const [selectedCode, setSelectedCode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_COUNTRY)?.trim()
      if (saved) {
        if (/^[A-Za-z]{2}$/.test(saved)) return saved.toUpperCase()
        const found = findCountryByCodeOrName(saved)
        if (found) return found.code
      }
    } catch {
      // localStorage unavailable
    }
    return DEFAULT_COUNTRY.code
  })

  // Countries and currencies configured by the admin (source of truth: MongoDB).
  const storefront = useStorefrontCountries()
  const countriesLoaded = storefront.status === 'loaded'
  useEffect(() => {
    void loadStorefrontCountries().catch(() => {
      // Keeps the current country until the list can be loaded.
    })
  }, [])

  // The selected country when it is offered; otherwise the store default
  // (Qatar, or the first active country). Until the list has loaded, the
  // built-in entry stands in so the page renders immediately.
  const country: Country = (() => {
    const list = storefront.countries
    if (list.length > 0) {
      return (
        list.find((c) => c.code === selectedCode) ??
        list.find((c) => c.code === DEFAULT_COUNTRY.code) ??
        list[0]
      )
    }
    return COUNTRIES.find((c) => c.code === selectedCode) ?? DEFAULT_COUNTRY
  })()

  const [isDetectingCountry, setIsDetectingCountry] = useState(false)

  // Track whether the country was manually chosen by the user
  const isManualRef = useRef<boolean>(false)
  useEffect(() => {
    try {
      isManualRef.current = localStorage.getItem(STORAGE_KEY_MANUAL_COUNTRY) === 'true'
    } catch {
      isManualRef.current = false
    }
  }, [])

  // Automatic IP-based country detection on website load
  useEffect(() => {
    let isCancelled = false

    // If user has already made a manual selection, do not overwrite it
    try {
      if (localStorage.getItem(STORAGE_KEY_MANUAL_COUNTRY) === 'true') {
        isManualRef.current = true
        return
      }
    } catch {
      // ignore
    }

    const runDetection = async () => {
      setIsDetectingCountry(true)
      try {
        const result = await detectUserCountry()
        if (isCancelled || isManualRef.current) return

        // Applied only when the admin offers that country (checked against the loaded list).
        const detected = result.countryCode ?? result.country?.code
        if (detected) setSelectedCode(detected.toUpperCase())
      } catch {
        // Fail gracefully to default country without disrupting UI
      } finally {
        if (!isCancelled) {
          setIsDetectingCountry(false)
        }
      }
    }

    runDetection()

    return () => {
      isCancelled = true
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
    if (i18n.language !== language) {
      i18n.changeLanguage(language)
    }
    try {
      localStorage.setItem(STORAGE_KEY_LANG, language)
    } catch {
      // ignore
    }
  }, [language])

  // Remember the country in effect once the list is known (a deleted or hidden
  // country falls back to the default, which is then remembered instead).
  useEffect(() => {
    if (!countriesLoaded) return
    try {
      localStorage.setItem(STORAGE_KEY_COUNTRY, country.code)
    } catch {
      // ignore
    }
  }, [countriesLoaded, country.code])

  // Explicit handlers ensuring country changes NEVER mutate language
  const setLanguage = (lang: Language) => {
    setLanguageState(lang)
  }

  const setCountry = (newCountry: Country) => {
    // Explicit user action: flag as manual selection so IP detection won't override it
    isManualRef.current = true
    try {
      localStorage.setItem(STORAGE_KEY_MANUAL_COUNTRY, 'true')
      localStorage.setItem(STORAGE_KEY_COUNTRY, newCountry.code)
    } catch {
      // ignore
    }
    setSelectedCode(newCountry.code)
  }

  // The country's own currency, as configured (QAR for Qatar).
  const currency = country.currency || BASE_CURRENCY
  const currencySymbol = country.currencySymbol || currency
  const baseCurrency = BASE_CURRENCY
  const paymentCurrency = CHECKOUT_PAYMENT_CURRENCY

  const t = (key: string, options?: Record<string, unknown>): string => {
    return i18n.t(key, { lng: language, ...options })
  }

  return (
    <LocaleContext.Provider
      value={{
        language,
        setLanguage,
        country,
        setCountry,
        currency,
        currencySymbol,
        baseCurrency,
        paymentCurrency,
        // Until the list loads (or if it cannot), only the current country is offered.
        countries: storefront.countries.length > 0 ? storefront.countries : [country],
        countriesLoaded,
        isDetectingCountry,
        t,
      }}
    >
      {children}
    </LocaleContext.Provider>
  )
}

export const useLocale = (): LocaleContextType => {
  const context = useContext(LocaleContext)
  if (!context) {
    throw new Error('useLocale must be used within a LocaleProvider')
  }
  return context
}
