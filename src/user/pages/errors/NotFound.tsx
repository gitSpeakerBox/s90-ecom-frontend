import { useLocale } from '../../context/LocaleContext'
import { usePageMeta, pageTitle } from '../../hooks/usePageMeta'
import { NotFoundView } from './NotFoundView'

export const NotFound = () => {
  const { t } = useLocale()
  // An unknown address is not a page: never indexed.
  usePageMeta({ title: pageTitle(t('common.pageNotFound')), noindex: true })

  return <NotFoundView code title={t('common.pageNotFound')} description={t('common.pageNotFoundDesc')} />
}
