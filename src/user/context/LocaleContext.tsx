/* oxlint-disable react/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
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
import { currencyInfo } from '../../shared/services/currencyService'
import {
  STORAGE_KEY_CURRENCY,
  defaultCurrencyFor,
  isQatarCustomer,
  readSavedCurrency,
  saveCurrency,
  type SelectableCurrency,
} from '../../shared/services/currencySelection'
import { detectVisitorCountryCode, devCountryOverride } from '../services/geoService'
import {
  STORAGE_KEY_LANG,
  VISITOR_COUNTRY_FRESH_MS,
  effectiveLanguage,
  isLanguageSwitchAllowed,
  readSavedLanguage,
  readVisitorCountryCache,
} from '../../shared/services/visitorCountry'
import i18n from '../i18n'

export type Language = 'en' | 'ar'

export interface LocaleContextType {
  /** The language shown: English unless the visitor's country offers the selector and Arabic was chosen. */
  language: Language
  /** Saves the visitor's choice. Ignored where the selector is not offered. */
  setLanguage: (lang: Language) => void
  /**
   * Detected VISITOR country (upper-case ISO-2; null while unknown): shown in the
   * top bar and used for the language selector and the default currency — never
   * as the delivery country.
   */
  visitorCountry: string | null
  /** The English / Arabic selector is offered (visitor detected in a GCC country). */
  languageSwitchAllowed: boolean
  country: Country
  setCountry: (country: Country) => void
  /**
   * Display currency of every price (top bar dropdown): the visitor's choice,
   * else the default for the visitor's country (India → USD, Qatar → QAR, others
   * their own currency). Always QAR for Qatar customers.
   */
  currency: string
  /** Saves the visitor's currency choice. Ignored while the currency is locked. */
  setCurrency: (code: SelectableCurrency) => void
  /** Qatar customers: prices are always in QAR and the dropdown cannot change it. */
  currencyLocked: boolean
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

export { STORAGE_KEY_LANG, STORAGE_KEY_CURRENCY }
export const STORAGE_KEY_COUNTRY = 's90_locale_country'
export const STORAGE_KEY_MANUAL_COUNTRY = 's90_country_manual'

/** Whether the shopping country was chosen by the customer (top bar / checkout). */
const isManualCountry = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY_MANUAL_COUNTRY) === 'true'
  } catch {
    return false
  }
}

/** A saved detection young enough to skip asking the providers again on this load. */
const freshCachedVisitor = (): string | null => {
  const cached = readVisitorCountryCache()
  return cached && Date.now() - cached.at < VISITOR_COUNTRY_FRESH_MS ? cached.code : null
}

export const LocaleProvider = ({ children }: { children: ReactNode }) => {
  // ── Visitor country (language selector only) ──
  // Known from the first render when a previous detection was saved, so the
  // selector neither flickers in nor out; null (selector hidden) until detected.
  const [visitorCountry, setVisitorCountry] = useState<string | null>(
    () => devCountryOverride() ?? readVisitorCountryCache()?.code ?? null
  )
  const languageSwitchAllowed = isLanguageSwitchAllowed(visitorCountry)

  // ── Language ──
  // The visitor's saved choice (only ever saved through the selector); what is
  // shown is English unless the selector is offered for the visitor's country.
  const [savedLanguage, setSavedLanguage] = useState<Language | null>(readSavedLanguage)
  const language: Language = effectiveLanguage(visitorCountry, savedLanguage)

  // The chosen country is kept as its ISO code (older visits saved the name).
  const [selectedCode, setSelectedCode] = useState<string>(() => {
    // Not chosen by the customer: follows the saved detection, as a fresh detection would.
    const detected = isManualCountry() ? null : freshCachedVisitor()
    if (detected) return detected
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
  const isManualRef = useRef<boolean>(isManualCountry())
  // The same, for rendering (a chosen Qatar delivery locks prices to QAR).
  const [countryChosen, setCountryChosen] = useState<boolean>(isManualCountry)

  // ── Display currency (top bar dropdown) ──
  const [savedCurrency, setSavedCurrency] = useState<SelectableCurrency | null>(readSavedCurrency)

  // Automatic IP-based country detection on website load. It always runs (unless a
  // recent detection was saved), because the visitor country decides the language
  // selector; the result changes the SHOPPING country only when the customer has
  // not chosen one (top bar / checkout), exactly as before.
  useEffect(() => {
    let isCancelled = false
    if (!devCountryOverride() && freshCachedVisitor()) return

    const runDetection = async () => {
      setIsDetectingCountry(true)
      try {
        // Shared by every caller and saved for the next visits (see geoService).
        const detected = await detectVisitorCountryCode()
        if (isCancelled || !detected) return
        setVisitorCountry(detected)
        // Applied only when the admin offers that country (checked against the loaded list).
        if (!isManualRef.current) setSelectedCode(detected)
      } catch {
        // Fail gracefully: the visitor country stays as it was (unknown → no selector).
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

  // Before paint, so a returning Arabic visitor never sees a left-to-right flash.
  useLayoutEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
    if (i18n.language !== language) {
      i18n.changeLanguage(language)
    }
    // Not saved here: a forced English must not replace the visitor's saved choice.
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
    // Only where the selector is offered (GCC visitors); elsewhere the site stays in English.
    if (!languageSwitchAllowed) return
    setSavedLanguage(lang)
    try {
      localStorage.setItem(STORAGE_KEY_LANG, lang)
    } catch {
      // ignore
    }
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
    setCountryChosen(true)
  }

  // Independent of the delivery country; Qatar customers always see QAR.
  const currencyLocked = isQatarCustomer(visitorCountry, country.code, countryChosen)
  const currency: string = currencyLocked
    ? BASE_CURRENCY
    : (savedCurrency ?? defaultCurrencyFor(visitorCountry, storefront.countries))
  const currencySymbol = currencyInfo(currency)?.symbol || currency

  const setCurrency = (code: SelectableCurrency) => {
    if (currencyLocked) return
    setSavedCurrency(code)
    saveCurrency(code)
  }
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
        visitorCountry,
        languageSwitchAllowed,
        country,
        setCountry,
        currency,
        setCurrency,
        currencyLocked,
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
