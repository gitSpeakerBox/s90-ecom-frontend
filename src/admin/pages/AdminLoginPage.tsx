import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert, Eye, EyeOff, LoaderCircle, Lock, Store } from 'lucide-react'
import { errorMessage } from '../../shared/api/client'
import { useAdminAuth } from '../context/AdminAuthContext'
import { BRAND_LOGO, BRAND_NAME } from '../../shared/constants/brand'
import './AdminLoginPage.css'

export function AdminSessionLoading() {
  return (
    <div className="adm-root adm-login-page">
      <div className="adm-login-card" role="status" aria-live="polite">
        <div className="adm-login-brand">
          <span className="adm-brand">
            <span className="adm-brand__bold">{BRAND_LOGO.bold}</span>
            <span className="adm-brand__light">{BRAND_LOGO.light}</span>
          </span>
          <span className="adm-brand__tag">Admin</span>
        </div>
        <div className="adm-login-status">
          <LoaderCircle size={18} className="adm-spin" aria-hidden="true" />
          <span>Checking admin session…</span>
        </div>
      </div>
    </div>
  )
}

export function AdminLoginPage() {
  const { login, bootError, retrySession } = useAdminAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    setSubmitError(null)

    const nextErrors: { email?: string; password?: string } = {}
    const trimmedEmail = email.trim()
    if (!trimmedEmail) nextErrors.email = 'Enter your admin email address.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) nextErrors.email = 'Enter a valid email address.'
    if (!password) nextErrors.password = 'Enter your password.'

    setFieldErrors(nextErrors)
    if (nextErrors.email || nextErrors.password) {
      const first = nextErrors.email ? 'email' : 'password'
      e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }

    setSubmitting(true)
    try {
      await login(trimmedEmail, password)
    } catch (err) {
      setSubmitError(errorMessage(err))
      setSubmitting(false)
    }
  }

  const displayedError = submitError || bootError

  return (
    <div className="adm-root adm-login-page">
      <div className="adm-login-card">
        <div>
          <div className="adm-login-brand">
            <span className="adm-brand">
              <span className="adm-brand__bold">{BRAND_LOGO.bold}</span>
              <span className="adm-brand__light">{BRAND_LOGO.light}</span>
            </span>
            <span className="adm-brand__tag">Admin</span>
          </div>
          <h1 className="adm-login-title" style={{ marginTop: 18 }}>
            Sign in to Admin
          </h1>
          <p className="adm-login-subtitle">Use your {BRAND_NAME} staff or admin account to manage the store.</p>
        </div>

        {displayedError && (
          <div className="adm-form-errors" role="alert" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <CircleAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <div>{displayedError}</div>
              {bootError && !submitError && (
                <button
                  type="button"
                  className="adm-btn adm-btn--sm"
                  style={{ marginTop: 8 }}
                  onClick={() => void retrySession()}
                >
                  Retry connection
                </button>
              )}
            </div>
          </div>
        )}

        <form className="adm-login-form" onSubmit={handleSubmit} noValidate>
          <label className="adm-field">
            <span className="adm-label">
              Email <span className="adm-required" aria-hidden="true">*</span>
            </span>
            <input
              className="adm-input"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="admin@s90sport.com"
              value={email}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.email) || undefined}
              onChange={(e) => {
                setEmail(e.target.value)
                setFieldErrors((prev) => ({ ...prev, email: undefined }))
              }}
            />
            {fieldErrors.email && (
              <span className="adm-field-error" role="alert">
                {fieldErrors.email}
              </span>
            )}
          </label>

          <label className="adm-field">
            <span className="adm-label">
              Password <span className="adm-required" aria-hidden="true">*</span>
            </span>
            <div className="adm-login-password">
              <input
                className="adm-input"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                disabled={submitting}
                aria-invalid={Boolean(fieldErrors.password) || undefined}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setFieldErrors((prev) => ({ ...prev, password: undefined }))
                }}
              />
              <button
                type="button"
                className="adm-icon-btn adm-login-eye"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {fieldErrors.password && (
              <span className="adm-field-error" role="alert">
                {fieldErrors.password}
              </span>
            )}
          </label>

          <button type="submit" className="adm-btn adm-btn--primary adm-login-submit" disabled={submitting}>
            {submitting ? (
              <>
                <LoaderCircle size={16} className="adm-spin" aria-hidden="true" /> Signing in…
              </>
            ) : (
              <>
                <Lock size={15} aria-hidden="true" /> Sign in
              </>
            )}
          </button>
        </form>

        <div className="adm-login-footer">
          <span className="adm-hint">Session secured via HttpOnly cookie</span>
          <Link to="/" className="adm-btn adm-btn--sm adm-btn--ghost">
            <Store size={14} aria-hidden="true" /> Storefront
          </Link>
        </div>
      </div>
    </div>
  )
}
