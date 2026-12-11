import { useState } from 'react'
import { ApiError, errorMessage } from '../../../../shared/api/client'
import { ProfileApiUnavailable, profileService, type ApiProfile } from '../../../services/profileService'
import {
  fieldOfIssuePath,
  fromApiProfile,
  personalInfoChanges,
  personalInfoFrom,
  validatePersonalInfo,
  type CustomerProfile,
  type PersonalInfoErrors,
  type PersonalInfoField,
  type PersonalInfoValues,
  type Translate,
} from './profile.model'

export interface FormMessage {
  type: 'success' | 'error' | 'info'
  text: string
}

const FIELDS: PersonalInfoField[] = ['firstName', 'lastName', 'dialCode', 'phone']

/**
 * Personal information form: starts from the saved profile, validates on
 * blur and submit, sends only the changed fields (PATCH /api/account/profile)
 * and hands the server's saved record back to the page.
 */
export function usePersonalInfoForm(
  profile: CustomerProfile,
  fallbackDialCode: string,
  t: Translate,
  onSaved: (api: ApiProfile) => void
) {
  const [values, setValues] = useState<PersonalInfoValues>(() => personalInfoFrom(profile, fallbackDialCode))
  const [errors, setErrors] = useState<PersonalInfoErrors>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<FormMessage | null>(null)

  const hadPhone = profile.phone !== null
  const isDirty = personalInfoChanges(values, profile) !== null

  const setField = (field: PersonalInfoField, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }))
    setMessage(null)
    if (errors[field]) {
      const next = { ...values, [field]: value }
      setErrors((prev) => ({ ...prev, [field]: validatePersonalInfo(next, hadPhone, t)[field] }))
    }
  }

  const blurField = (field: PersonalInfoField) => {
    setErrors((prev) => ({ ...prev, [field]: validatePersonalInfo(values, hadPhone, t)[field] }))
  }

  const reset = () => {
    setValues(personalInfoFrom(profile, fallbackDialCode))
    setErrors({})
    setMessage(null)
  }

  const submit = async () => {
    if (!profile.editable || saving) return
    const found = validatePersonalInfo(values, hadPhone, t)
    setErrors(found)
    if (FIELDS.some((f) => found[f])) return

    const changes = personalInfoChanges(values, profile)
    if (!changes) {
      setMessage({ type: 'info', text: t('profile.personal.noChanges', { defaultValue: 'There are no changes to save.' }) })
      return
    }

    setSaving(true)
    setMessage(null)
    try {
      const saved = await profileService.updateProfile(changes)
      // Show what the server saved (the page passes the new profile back in on the next render).
      setValues(personalInfoFrom(fromApiProfile(saved), fallbackDialCode))
      setErrors({})
      onSaved(saved)
      setMessage({ type: 'success', text: t('profile.personal.saved', { defaultValue: 'Your details were saved.' }) })
    } catch (err) {
      if (err instanceof ProfileApiUnavailable) {
        setMessage({ type: 'error', text: t('profile.unavailable.edit', { defaultValue: 'Editing your details online is not available yet.' }) })
      } else {
        if (err instanceof ApiError) {
          const fieldErrors: PersonalInfoErrors = {}
          for (const issue of err.issues) {
            const field = fieldOfIssuePath(issue.path)
            if (field && (FIELDS as string[]).includes(field) && !fieldErrors[field as PersonalInfoField]) {
              fieldErrors[field as PersonalInfoField] = issue.message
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

  return { values, errors, saving, message, isDirty, setField, blurField, reset, submit }
}
