import { ShieldOff } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import { Logo } from '../../../shared/components/Logo/Logo'
import './AccountBlocked.css'

/**
 * Shown instead of every storefront page while the server reports this
 * browser's account as blocked (AuthContext status `blocked`). Access returns
 * only when the store administrator unblocks the account.
 */
export const AccountBlocked = () => {
  const { t } = useLocale()

  return (
    <main className="account-blocked">
      <div className="account-blocked__brand">
        <Logo />
      </div>
      <section className="account-blocked__card" role="alert" aria-labelledby="account-blocked-title">
        <span className="account-blocked__icon" aria-hidden="true">
          <ShieldOff size={26} strokeWidth={1.75} />
        </span>
        <h1 id="account-blocked-title" className="account-blocked__title">
          {t('accountBlocked.title', { defaultValue: 'Your Account Has Been Blocked' })}
        </h1>
        <p className="account-blocked__message">
          {t('accountBlocked.message', {
            defaultValue: 'Your account access has been restricted. Please contact the store administrator for assistance.',
          })}
        </p>
      </section>
    </main>
  )
}
