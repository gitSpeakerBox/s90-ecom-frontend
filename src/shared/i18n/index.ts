import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { initialLanguage } from '../services/visitorCountry'

/**
 * The application's single i18next instance, used by the storefront and the
 * Admin. It starts with empty English and Arabic bundles: the storefront's
 * copy (src/user/locales/*.json) is added by src/user/i18n, and services add
 * backend-provided names at runtime (category names, banner texts).
 */

const isDev = import.meta.env.DEV

// First language: the saved choice when the last detected visitor country offers the
// English / Arabic selector (GCC), otherwise English (see shared/services/visitorCountry).
const initialLang = typeof window !== 'undefined' ? initialLanguage() : 'en'

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: {} },
      ar: { translation: {} },
    },
    lng: initialLang,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false, // React already escapes values
    },
    saveMissing: isDev,
    missingKeyHandler: (lngs, ns, key) => {
      if (isDev) {
        console.warn(`[i18n] Missing key "${key}" for language(s): ${lngs.join(', ')} in namespace "${ns}"`)
      }
    },
    react: {
      useSuspense: false,
    },
  })

export default i18n
