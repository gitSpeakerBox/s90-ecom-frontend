import { useState } from 'react'
import { ApiError, errorMessage } from '../../../../shared/api/client'
import { ProfileApiUnavailable, profileService } from '../../../services/profileService'
import {
  EMPTY_PASSWORD_VALUES,
  fieldOfIssuePath,
  validatePasswordChange,
  type PasswordErrors,
  type PasswordField,
  type PasswordValues,
  type Translate,
} from './profile.model'
import type { FormMessage } from './usePersonalInfoForm'

const FIELDS: PasswordField[] = ['currentPassword', 'newPassword', 'confirmPassword']

/**
 * Change-password form (POST /api/account/password). The server checks the
 * current password and applies the password rules again; nothing typed here
 * is stored anywhere (state only, cleared after a successful change).
 */
export function usePasswordForm(t: Translate) {
  const [values, setValues] = useState<PasswordValues>(EMPTY_PASSWORD_VALUES)
  const [errors, setErrors] = useState<PasswordErrors>({})
  const [visible, setVisible] = useState<Record<PasswordField, boolean>>({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<FormMessage | null>(null)

  const setField = (field: PasswordField, value: string) => {
    const next = { ...values, [field]: value }
    setValues(next)
    setMessage(null)
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: validatePasswordChange(next, t)[field] }))
    // Keep the confirmation in step when the new password changes after it was checked.
    if (field === 'newPassword' && errors.confirmPassword && next.confirmPassword) {
      setErrors((prev) => ({ ...prev, confirmPassword: validatePasswordChange(next, t).confirmPassword }))
    }
  }

  const blurField = (field: PasswordField) => {
    if (!values[field]) return
    setErrors((prev) => ({ ...prev, [field]: validatePasswordChange(values, t)[field] }))
  }

  const toggleVisible = (field: PasswordField) => setVisible((prev) => ({ ...prev, [field]: !prev[field] }))

  const submit = async () => {
    if (saving) return
    const found = validatePasswordChange(values, t)
    setErrors(found)
    if (FIELDS.some((f) => found[f])) return

    setSaving(true)
    setMessage(null)
    try {
      await profileService.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword })
      setValues(EMPTY_PASSWORD_VALUES)
      setErrors({})
      setVisible({ currentPassword: false, newPassword: false, confirmPassword: false })
      setMessage({ type: 'success', text: t('profile.security.changed', { defaultValue: 'Your password was changed.' }) })
    } catch (err) {
      if (err instanceof ProfileApiUnavailable) {
        setMessage({
          type: 'error',
          text: t('profile.unavailable.password', { defaultValue: 'Changing your password online is not available yet.' }),
        })
      } else {
        if (err instanceof ApiError) {
          const fieldErrors: PasswordErrors = {}
          if (err.code === 'CURRENT_PASSWORD_INVALID') {
            fieldErrors.currentPassword = t('profile.security.errors.currentInvalid', { defaultValue: 'Your current password is incorrect' })
          }
          for (const issue of err.issues) {
            const field = fieldOfIssuePath(issue.path)
            if (field && (FIELDS as string[]).includes(field) && !fieldErrors[field as PasswordField]) {
              fieldErrors[field as PasswordField] = issue.message
            }
          }
          setErrors((prev) => ({ ...prev, ...fieldErrors }))
        }
        setMessage({ type: 'error', text: errorMessage(err) })
      }
    } finally {
      setSaving(false)
    }
  }

  return { values, errors, visible, saving, message, setField, blurField, toggleVisible, submit }
}
