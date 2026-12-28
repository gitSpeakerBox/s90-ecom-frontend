import { useLocale } from '../../context/LocaleContext'
import { Button } from '../../components/common/Button'
import { usePageMeta, pageTitle } from '../../hooks/usePageMeta'
import './NotFound.css'

export const NotFound = () => {
  const { t } = useLocale()
  // An unknown address is not a page: never indexed.
  usePageMeta({ title: pageTitle(t('common.pageNotFound')), noindex: true })

  return (
    <div className="not-found">
      <span className="not-found-eyebrow">{t('common.error404')}</span>
      <h1 className="not-found-title">{t('common.pageNotFound')}</h1>
      <p className="not-found-description">
        {t('common.pageNotFoundDesc')}
      </p>
      <Button variant="dark" to="/">
        {t('common.returnToHome')}
      </Button>
    </div>
  )
}

