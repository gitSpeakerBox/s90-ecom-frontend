import { Link } from 'react-router-dom'
import { useLocale } from '../../context/LocaleContext'
import { Button } from '../../components/common/Button'
import './NotFound.css'

/** Plain outline of a football jersey (decoration only). */
const JerseyOutline = () => (
  <svg className="not-found-jersey" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M42 14 14 27 6 53l20 8 4-10v55h60V51l4 10 20-8-8-26-28-13c-2 9-9 14-18 14s-16-5-18-14Z" />
    <path d="M30 96h60" />
  </svg>
)

interface NotFoundViewProps {
  title: string
  description: string
  /** Show the large "404" (an unknown address); otherwise the jersey alone. */
  code?: boolean
  /** A further way onwards, shown under the Home button. */
  secondary?: { to: string; label: string }
}

/** The "nothing here" screen of unknown addresses and unavailable products. */
export const NotFoundView = ({ title, description, code = false, secondary }: NotFoundViewProps) => {
  const { t } = useLocale()
  return (
    <div className="not-found">
      {code ? (
        <div className="not-found-code" dir="ltr" role="img" aria-label={t('common.error404')}>
          <span aria-hidden="true">4</span>
          <JerseyOutline />
          <span aria-hidden="true">4</span>
        </div>
      ) : (
        <div className="not-found-code">
          <JerseyOutline />
        </div>
      )}
      <h1 className="not-found-title">{title}</h1>
      <p className="not-found-description">{description}</p>
      <Button variant="dark" to="/" className="not-found-home">
        {t('common.backToHome')}
      </Button>
      {secondary && (
        <Link to={secondary.to} className="not-found-secondary">
          {secondary.label}
        </Link>
      )}
    </div>
  )
}
