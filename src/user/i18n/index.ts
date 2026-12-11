import i18n from '../../shared/i18n'
import en from '../locales/en.json'
import ar from '../locales/ar.json'

/**
 * The storefront's copy (src/user/locales/*.json), loaded into the shared
 * i18next instance (src/shared/i18n) when this module is first imported.
 * The app root imports the storefront eagerly, so the copy is loaded before
 * anything renders (the Admin's text editor reads and edits the same copy).
 */
i18n.addResourceBundle('en', 'translation', en, true, true)
i18n.addResourceBundle('ar', 'translation', ar, true, true)

export default i18n
