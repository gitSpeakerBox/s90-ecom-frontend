import i18n from '../../shared/i18n'

/**
 * Read/write access to the storefront's existing translation resources
 * (src/user/locales/*.json, loaded into the storefront i18next instance).
 * Writes use i18next's runtime resource API, so edited copy appears on the
 * storefront for the rest of the browser session. Nothing is written to disk.
 */

export type AdminLocale = 'en' | 'ar'

export function getText(key: string | undefined, lang: AdminLocale): string {
  if (!key) return ''
  const value: unknown = i18n.getResource(lang, 'translation', key)
  return typeof value === 'string' ? value : ''
}
