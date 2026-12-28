import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'

export interface AuthCrumb {
  /** Already translated label. */
  label: string
  /** Link of an earlier step; leave out for the current page (always the last crumb). */
  to?: string
}

/**
 * Breadcrumb of the sign-in, sign-up and password-recovery pages:
 * Home › …crumbs, the last crumb being the current page. Styles: AuthCommon.css.
 */
export function AuthBreadcrumb({ crumbs }: { crumbs: AuthCrumb[] }) {
  const { t } = useLocale()
  const last = crumbs.length - 1
  return (
    <nav
      className="auth-breadcrumb"
      aria-label={t('common.breadcrumb', { defaultValue: 'Breadcrumb' })}
    >
      <ol className="auth-breadcrumb-list">
        <li className="auth-breadcrumb-item">
          <Link to="/">{t('common.home', { defaultValue: 'Home' })}</Link>
        </li>
        {crumbs.map((crumb, i) => (
          <Fragment key={i}>
            <li className="auth-breadcrumb-sep" aria-hidden="true">
              <ChevronRight size={12} />
            </li>
            {i === last ? (
              <li className="auth-breadcrumb-item auth-breadcrumb-current" aria-current="page">
                {crumb.label}
              </li>
            ) : (
              <li className="auth-breadcrumb-item">
                <Link to={crumb.to ?? '/'}>{crumb.label}</Link>
              </li>
            )}
          </Fragment>
        ))}
      </ol>
    </nav>
  )
}
