/**
 * Detected visitor country and the language-selector rule built on it.
 *
 * Three separate concerns are kept apart on purpose:
 * - the VISITOR country (this module): the ISO code IP detection reported,
 *   used only to decide whether the English / Arabic selector is offered;
 * - the website LANGUAGE (LocaleContext + i18n, saved as `s90_locale_lang`);
 * - the SHOPPING country and its currency (LocaleContext `country`, the
 *   navbar / checkout delivery country, saved as `s90_locale_country`).
 * Choosing a delivery country never changes the visitor country, and the
 * visitor country never changes currency, delivery country or prices.
 *
 * Rule: the selector is offered only to visitors detected in a GCC country.
 * India, every other country, and an unknown country (detection pending or
 * failed) get English with no selector.
 */

/** Countries whose visitors can switch between English and Arabic. */
export const LANGUAGE_SWITCH_COUNTRIES: readonly string[] = ['QA', 'SA', 'AE', 'KW', 'BH', 'OM']

/** Saved website language (existing key, also read by shared/i18n before React starts). */
export const STORAGE_KEY_LANG = 's90_locale_lang'
/** Last detected visitor country: `{ code, at }`. Holds no personal data beyond a country code. */
export const STORAGE_KEY_VISITOR_COUNTRY = 's90_visitor_country'

/** A detection younger than this is reused without asking the providers again. */
export const VISITOR_COUNTRY_FRESH_MS = 24 * 60 * 60_000
/** An older detection is still used while a new one runs, up to this age. */
const VISITOR_COUNTRY_MAX_AGE_MS = 30 * 24 * 60 * 60_000

export type SiteLanguage = 'en' | 'ar'

/** Upper-case ISO 3166-1 alpha-2 code, or null for anything else. */
export function normalizeCountryCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const code = value.trim().toUpperCase()
  return /^[A-Z]{2}$/.test(code) ? code : null
}

/** Whether visitors from this country (null: unknown) may switch to Arabic. */
export function isLanguageSwitchAllowed(visitorCode: string | null): boolean {
  return visitorCode !== null && LANGUAGE_SWITCH_COUNTRIES.includes(visitorCode)
}

export interface CachedVisitorCountry {
  code: string
  /** Detection time (ms). */
  at: number
}

/** The saved detection, if it is recent enough to be trusted. */
export function readVisitorCountryCache(now = Date.now()): CachedVisitorCountry | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VISITOR_COUNTRY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { code?: unknown; at?: unknown }
    const code = normalizeCountryCode(parsed.code)
    const at = typeof parsed.at === 'number' ? parsed.at : NaN
    if (!code || !Number.isFinite(at) || at > now + 60_000 || now - at > VISITOR_COUNTRY_MAX_AGE_MS) return null
    return { code, at }
  } catch {
    return null
  }
}

export function writeVisitorCountryCache(code: string, now = Date.now()): void {
  try {
    localStorage.setItem(STORAGE_KEY_VISITOR_COUNTRY, JSON.stringify({ code, at: now }))
  } catch {
    // localStorage unavailable: detection simply runs again next time.
  }
}

/** The language the visitor saved (only ever saved through the selector). */
export function readSavedLanguage(): SiteLanguage | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_LANG)
    return saved === 'ar' || saved === 'en' ? saved : null
  } catch {
    return null
  }
}

/**
 * The language shown: the saved choice where the selector is offered,
 * otherwise English. A forced English is never saved, so a GCC visitor's
 * Arabic comes back when they are detected in the GCC again.
 */
export function effectiveLanguage(visitorCode: string | null, saved: SiteLanguage | null): SiteLanguage {
  return isLanguageSwitchAllowed(visitorCode) && saved === 'ar' ? 'ar' : 'en'
}

/** Language for the very first render (before React): from the saved detection, else English. */
export function initialLanguage(): SiteLanguage {
  return effectiveLanguage(readVisitorCountryCache()?.code ?? null, readSavedLanguage())
}
