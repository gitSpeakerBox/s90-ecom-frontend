import { useId, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, Loader2, Mail, Smartphone } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { GoogleIcon } from '../../../auth/Login'
import { AppleIcon } from '../../../auth/AppleSignIn'
import type { SignInMethod } from '../../../../../shared/types/auth'
import type { CustomerProfile, PasswordField } from '../profile.model'
import { usePasswordForm } from '../usePasswordForm'
import { ProfileNotice, ProfileSection } from './ProfileSection'

const METHOD_LABELS: Record<SignInMethod, { key: string; label: string }> = {
  email: { key: 'profile.security.methods.email', label: 'Email and password' },
  google: { key: 'profile.security.methods.google', label: 'Google' },
  apple: { key: 'profile.security.methods.apple', label: 'Apple' },
  phone: { key: 'profile.security.methods.phone', label: 'Phone verification code' },
}


/** Change-password form (current, new, confirm), each with a show/hide toggle. */
const ChangePasswordForm = ({ enabled }: { enabled: boolean }) => {
  const { t } = useLocale()
  const form = usePasswordForm(t)
  const baseId = useId()
  const disabled = !enabled || form.saving

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (enabled) void form.submit()
  }

  const field = (name: PasswordField, label: string, autoComplete: string) => {
    const id = `${baseId}-${name}`
    const errorId = `${id}-error`
    const shown = form.visible[name]
    return (
      <div className="profile-field profile-field--wide">
        <label htmlFor={id} className="profile-field__label">
          {label}
        </label>
        <div className="profile-password">
          <input
            id={id}
            type={shown ? 'text' : 'password'}
            className="profile-input profile-password__input"
            value={form.values[name]}
            autoComplete={autoComplete}
            maxLength={128}
            disabled={disabled}
            dir="ltr"
            aria-invalid={form.errors[name] ? true : undefined}
            aria-describedby={form.errors[name] ? errorId : undefined}
            onChange={(e) => form.setField(name, e.target.value)}
            onBlur={() => form.blurField(name)}
          />
          <button
            type="button"
            className="profile-password__toggle"
            onClick={() => form.toggleVisible(name)}
            disabled={disabled}
            aria-label={
              shown
                ? t('profile.security.hidePassword', { defaultValue: 'Hide password' })
                : t('profile.security.showPassword', { defaultValue: 'Show password' })
            }
            aria-pressed={shown}
          >
            {shown ? <EyeOff size={17} strokeWidth={1.6} aria-hidden="true" /> : <Eye size={17} strokeWidth={1.6} aria-hidden="true" />}
          </button>
        </div>
        {form.errors[name] && (
          <p id={errorId} className="profile-field__error">
            {form.errors[name]}
          </p>
        )}
      </div>
    )
  }

  return (
    <form className="profile-form" onSubmit={onSubmit} noValidate>
      <div className="profile-form__grid profile-form__grid--single">
        {field('currentPassword', t('profile.security.current', { defaultValue: 'Current password' }), 'current-password')}
        {field('newPassword', t('profile.security.new', { defaultValue: 'New password' }), 'new-password')}
        <p className="profile-field__hint profile-form__rules">
          {t('profile.security.rules', { defaultValue: 'At least 8 characters, including a letter and a number.' })}
        </p>
        {field('confirmPassword', t('profile.security.confirm', { defaultValue: 'Confirm new password' }), 'new-password')}
      </div>

      {form.message && <ProfileNotice message={form.message} />}

      <div className="profile-form__actions">
        <button type="submit" className="profile-button profile-button--primary" disabled={disabled}>
          {form.saving && <Loader2 size={15} className="profile-spin" aria-hidden="true" />}
          {form.saving
            ? t('profile.saving', { defaultValue: 'Saving…' })
            : t('profile.security.submit', { defaultValue: 'Update password' })}
        </button>
        <Link to="/forgot-password" className="profile-inline-link">
          {t('profile.security.forgot', { defaultValue: 'Forgot your current password?' })}
        </Link>
      </div>
    </form>
  )
}

/**
 * Security: sign-in methods (when the server reports them) and password
 * change. Accounts without a password (Google or phone-code sign-in only)
 * get no password form: their sign-in is verified by Google / Firebase.
 */
export const SecuritySettings = ({ profile }: { profile: CustomerProfile }) => {
  const { t } = useLocale()
  const methods = profile.signInMethods
  const noPassword = profile.hasPassword === false

  return (
    <ProfileSection
      title={t('profile.nav.security', { defaultValue: 'Security' })}
      description={t('profile.security.description', { defaultValue: 'Manage how you sign in to your account.' })}
    >
      {methods && methods.length > 0 && (
        <div className="profile-card">
          <h3 className="profile-card__title">{t('profile.security.methodsTitle', { defaultValue: 'Sign-in methods' })}</h3>
          <ul className="profile-methods">
            {methods.map((m) => {
              return (
                <li key={m} className="profile-methods__item">
                  {m === 'google' ? (
                    <span className="profile-methods__google" aria-hidden="true">
                      <GoogleIcon className="profile-methods__google-svg" />
                    </span>
                  ) : m === 'apple' ? (
                    <AppleIcon className="profile-methods__apple-svg" />
                  ) : m === 'phone' ? (
                    <Smartphone size={17} strokeWidth={1.6} aria-hidden="true" />
                  ) : (
                    <Mail size={17} strokeWidth={1.6} aria-hidden="true" />
                  )}
                  <span>{t(METHOD_LABELS[m].key, { defaultValue: METHOD_LABELS[m].label })}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="profile-card">
        <h3 className="profile-card__title">{t('profile.security.passwordTitle', { defaultValue: 'Change password' })}</h3>
        {noPassword ? (
          <ProfileNotice
            message={{
              type: 'info',
              text: methods?.includes('google')
                ? t('profile.security.googleOnly', {
                    defaultValue: 'You sign in with Google, so there is no S90 Stores password to change. Manage your password in your Google account.',
                  })
                : methods?.includes('apple')
                  ? t('profile.security.appleOnly', {
                      defaultValue: 'You sign in with Apple, so there is no S90 Stores password to change. Manage your password in your Apple ID settings.',
                    })
                  : t('profile.security.phoneOnly', {
                    defaultValue: 'You sign in with a verification code sent to your phone, so there is no password to change.',
                  }),
            }}
          />
        ) : (
          <>
            {!profile.editable && (
              <ProfileNotice
                message={{
                  type: 'info',
                  text: t('profile.unavailable.password', { defaultValue: 'Changing your password online is not available yet.' }),
                }}
              />
            )}
            <ChangePasswordForm enabled={profile.editable} />
          </>
        )}
      </div>
    </ProfileSection>
  )
}
