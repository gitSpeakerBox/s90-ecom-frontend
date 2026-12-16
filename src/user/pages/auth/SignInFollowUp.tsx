import React, { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLocale } from '../../context/LocaleContext'
import { authService, toAuthError } from '../../services/authService'

interface SignInFollowUpProps {
  /** The customer is signed in. */
  onSignedIn: () => void
  /** The sign-in cannot continue (e.g. it expired): back to the normal form with this message. */
  onAbort: (message: string | null) => void
}

/**
 * The extra step of a Google / Apple / phone sign-in, shown in place of the sign-in
 * forms (same card and styles):
 * - "profile": the name for a new phone account (or a Google account without a name);
 * - "password": the password of the existing S90 Stores account that already uses
 *   this email / phone number, so the two are connected only by its owner.
 */
export const SignInFollowUp: React.FC<SignInFollowUpProps> = ({ onSignedIn, onAbort }) => {
  const { pendingSignIn, completeSignIn, cancelPendingSignIn } = useAuth()
  const { t } = useLocale()
  const firstNameId = useId()
  const lastNameId = useId()
  const passwordId = useId()

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  if (!pendingSignIn) return null
  const { step, method } = pendingSignIn

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (step === 'profile' && !firstName.trim()) {
      setFieldError(t('auth.followUp.firstNameRequired', { defaultValue: 'First name is required' }))
      return
    }
    if (step === 'password' && !password) {
      setFieldError(t('auth.errors.passwordRequired', { defaultValue: 'Password is required' }))
      return
    }
    setFieldError(null)
    setIsLoading(true)
    try {
      await completeSignIn(
        step === 'profile'
          ? { firstName: firstName.trim(), ...(lastName.trim() ? { lastName: lastName.trim() } : {}) }
          : { password }
      )
      onSignedIn()
    } catch (err) {
      const error = toAuthError(err)
      if (!authService.pendingFirebaseMethod()) {
        onAbort(error.message || null)
        return
      }
      const inline = step === 'profile' ? error.fieldErrors.firstName : error.fieldErrors.password
      if (error.code === 'LINK_PASSWORD_INVALID') setPassword('')
      if (inline || error.code === 'LINK_PASSWORD_INVALID') setFieldError(error.message || inline || null)
      else setFormError(error.message)
    } finally {
      setIsLoading(false)
    }
  }

  const intro =
    step === 'profile'
      ? t('auth.followUp.profileIntro', { defaultValue: 'Enter your name to finish creating your S90 Stores account.' })
      : t(`auth.errors.api.LINK_PASSWORD_REQUIRED_${method}`, {
          defaultValue:
            method === 'google'
              ? "An S90 Stores account already uses this email address. Enter that account's password to connect it to Google."
              : method === 'apple'
                ? "An S90 Stores account already uses this email address. Enter that account's password to connect it to Apple."
                : "An S90 Stores account already uses this phone number. Enter that account's password to connect it.",
        })

  return (
    <form className="auth-form auth-followup" onSubmit={handleSubmit} noValidate data-step={step}>
      <h2 className="auth-followup-title">
        {step === 'profile'
          ? t('auth.followUp.profileTitle', { defaultValue: 'COMPLETE YOUR ACCOUNT' })
          : t('auth.followUp.passwordTitle', { defaultValue: 'CONNECT YOUR ACCOUNT' })}
      </h2>
      <p className="auth-subtitle auth-followup-intro">{intro}</p>

      {formError && (
        <div className="auth-banner auth-banner--error" role="alert">
          <AlertCircle size={16} className="auth-banner-icon" />
          <span>{formError}</span>
        </div>
      )}

      {step === 'profile' ? (
        <>
          <div className="auth-form-group">
            <label htmlFor={firstNameId} className="auth-label">
              {t('auth.firstName', { defaultValue: 'FIRST NAME' })}
              <span className="auth-required-mark">*</span>
            </label>
            <div className="auth-input-wrap">
              <input
                id={firstNameId}
                type="text"
                className={`auth-input ${fieldError ? 'auth-input--error' : ''}`}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                autoComplete="given-name"
                maxLength={80}
                autoFocus
                required
              />
            </div>
            {fieldError && (
              <div className="auth-field-error" role="alert">
                <AlertCircle size={13} />
                <span>{fieldError}</span>
              </div>
            )}
          </div>
          <div className="auth-form-group">
            <label htmlFor={lastNameId} className="auth-label">
              {t('auth.lastName', { defaultValue: 'LAST NAME' })}
            </label>
            <div className="auth-input-wrap">
              <input
                id={lastNameId}
                type="text"
                className="auth-input"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                autoComplete="family-name"
                maxLength={80}
              />
            </div>
          </div>
        </>
      ) : (
        <div className="auth-form-group">
          <label htmlFor={passwordId} className="auth-label">
            {t('auth.password', { defaultValue: 'PASSWORD' })}
            <span className="auth-required-mark">*</span>
          </label>
          <div className="auth-input-wrap">
            <input
              id={passwordId}
              type={showPassword ? 'text' : 'password'}
              className={`auth-input auth-input--password ${fieldError ? 'auth-input--error' : ''}`}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              autoFocus
              required
            />
            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {fieldError && (
            <div className="auth-field-error" role="alert">
              <AlertCircle size={13} />
              <span>{fieldError}</span>
            </div>
          )}
          <div className="auth-options-row">
            <span />
            <Link to="/forgot-password" className="auth-link">
              {t('auth.forgotPasswordLink', { defaultValue: 'Forgot password?' })}
            </Link>
          </div>
        </div>
      )}

      <button type="submit" className="auth-submit-btn" disabled={isLoading}>
        {isLoading ? (
          <>
            <span className="auth-spinner" aria-hidden="true" />
            <span>{t('auth.verifying', { defaultValue: 'Verifying...' })}</span>
          </>
        ) : (
          <span>
            {step === 'profile'
              ? t('auth.followUp.createAccount', { defaultValue: 'CREATE ACCOUNT' })
              : t('auth.followUp.connectAndSignIn', { defaultValue: 'CONNECT & SIGN IN' })}
          </span>
        )}
      </button>

      <button
        type="button"
        className="auth-resend-btn auth-followup-cancel"
        onClick={() => {
          cancelPendingSignIn()
          onAbort(null)
        }}
        disabled={isLoading}
      >
        {t('auth.followUp.useAnotherMethod', { defaultValue: 'Use another sign-in method' })}
      </button>
    </form>
  )
}
