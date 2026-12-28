import { useLocale } from '../../context/LocaleContext'
import './PageLoading.css'

/**
 * Placeholder while a page's code is downloaded (lazily loaded routes) or the
 * customer session is being restored (protected pages). Same spinner as the
 * Orders page; it appears only after a short delay, so a fast load does not flash.
 */
export function PageLoading() {
  const { t } = useLocale()
  return (
    <div className="page-loading" role="status" aria-live="polite">
      <span className="page-loading__spinner" aria-hidden="true" />
      <span className="page-loading__label">{t('common.loadingPage', { defaultValue: 'Loading…' })}</span>
    </div>
  )
}
