import type { User } from '../../../context/AuthContext'
import type { ApiProfile, ProfileUpdateRequest } from '../../../services/profileService'
import type { SignInMethod } from '../../../../shared/types/auth'
import {
  validateConfirmPassword,
  validateName,
  validatePassword,
  validatePhoneNumber,
} from '../../../../shared/utils/authValidation'
import { COUNTRIES } from '../../../../shared/data/countries'

/** The page's translate function (LocaleContext). */
export type Translate = (key: string, options?: Record<string, unknown>) => string

/* ───────────── Sections (/profile/:section) ───────────── */

export type ProfileSectionId = 'overview' | 'personal' | 'rewards' | 'security' | 'support'

/** URL segment of each section; the overview is /profile itself. */
const SECTION_SEGMENTS: Record<ProfileSectionId, string | null> = {
  overview: null,
  personal: 'personal',
  rewards: 'rewards',
  security: 'security',
  support: 'support',
}

export const PROFILE_SECTION_IDS: ProfileSectionId[] = ['overview', 'personal', 'rewards', 'security', 'support']

export function profilePath(section: ProfileSectionId): string {
  const segment = SECTION_SEGMENTS[section]
  return segment ? `/profile/${segment}` : '/profile'
}

/** The section in the URL; null when the segment is unknown (the page redirects to /profile). */
export function sectionFromParam(param: string | undefined): ProfileSectionId | null {
  if (!param) return 'overview'
  const match = PROFILE_SECTION_IDS.find((id) => SECTION_SEGMENTS[id] === param)
  return match ?? null
}

/* ───────────── Profile ───────────── */

/**
 * The customer's account as shown on the page. Every value comes from the
 * server; `null` means the server did not provide it (shown as "Not
 * available", never guessed).
 */
export interface CustomerProfile {
  firstName: string
  lastName: string
  fullName: string
  email: string | null
  phone: { dialCode: string; number: string } | null
  createdAt: string | null
  emailVerified: boolean | null
  phoneVerified: boolean | null
  signInMethods: SignInMethod[] | null
  hasPassword: boolean | null
  /**
   * True when the full profile API answered (editing and password change
   * are available). False when only the signed-in session user is known.
   */
  editable: boolean
}

const joinName = (first: string, last: string) => [first, last].filter(Boolean).join(' ')

export function fromApiProfile(api: ApiProfile): CustomerProfile {
  const firstName = api.firstName ?? ''
  const lastName = api.lastName ?? ''
  return {
    firstName,
    lastName,
    fullName: joinName(firstName, lastName),
    email: api.email ?? null,
    phone: api.phone ? { dialCode: api.phone.dialCode, number: api.phone.number } : null,
    createdAt: api.createdAt ?? null,
    emailVerified: typeof api.emailVerified === 'boolean' ? api.emailVerified : null,
    phoneVerified: typeof api.phoneVerified === 'boolean' ? api.phoneVerified : null,
    signInMethods: Array.isArray(api.signInMethods) ? api.signInMethods : null,
    hasPassword: typeof api.hasPassword === 'boolean' ? api.hasPassword : null,
    editable: true,
  }
}

/** The signed-in user from GET /api/auth/me (AuthContext), when the profile API is not available. */
export function fromSessionUser(user: User): CustomerProfile {
  const firstName = user.firstName ?? ''
  const lastName = user.lastName ?? ''
  return {
    firstName,
    lastName,
    fullName: joinName(firstName, lastName) || user.name,
    email: user.email ?? null,
    phone: user.phone && user.dialCode ? { dialCode: user.dialCode, number: user.phone } : null,
    createdAt: null,
    emailVerified: null,
    phoneVerified: null,
    signInMethods: null,
    hasPassword: null,
    editable: false,
  }
}

/** Up to two initials (whole characters, so Arabic letters stay intact). */
export function initialsOf(profile: Pick<CustomerProfile, 'firstName' | 'lastName' | 'fullName'>): string {
  const first = Array.from(profile.firstName.trim())[0] ?? Array.from(profile.fullName.trim())[0] ?? ''
  const last = Array.from(profile.lastName.trim())[0] ?? ''
  return (first + last).toLocaleUpperCase()
}

export function formatPhone(phone: CustomerProfile['phone']): string | null {
  return phone ? `${phone.dialCode} ${phone.number}` : null
}

/** Account creation date in the page language (Gregorian calendar, Latin digits as used across the store). */
export function formatMemberSince(iso: string | null, language: string): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-u-ca-gregory-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

/* ───────────── Personal information form ───────────── */

export interface PersonalInfoValues {
  firstName: string
  lastName: string
  dialCode: string
  phone: string
}

export type PersonalInfoField = keyof PersonalInfoValues
export type PersonalInfoErrors = Partial<Record<PersonalInfoField, string>>

export function personalInfoFrom(profile: CustomerProfile, fallbackDialCode: string): PersonalInfoValues {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    dialCode: profile.phone?.dialCode ?? fallbackDialCode,
    phone: profile.phone?.number ?? '',
  }
}

const NAME_MAX = 80

export function validatePersonalInfo(values: PersonalInfoValues, hadPhone: boolean, t: Translate): PersonalInfoErrors {
  const errors: PersonalInfoErrors = {}

  const firstRequired = t('auth.errors.firstNameRequired', { defaultValue: 'First name is required (min 2 characters)' })
  const first = validateName(values.firstName, 'First name', { required: firstRequired, minLength: firstRequired })
  if (!first.isValid) errors.firstName = first.error
  else if (values.firstName.trim().length > NAME_MAX) errors.firstName = t('profile.errors.nameTooLong', { defaultValue: 'Must be at most 80 characters' })

  // Last name is optional on the account, but when given it follows the same rules.
  if (values.lastName.trim()) {
    const lastRequired = t('auth.errors.lastNameRequired', { defaultValue: 'Last name is required (min 2 characters)' })
    const last = validateName(values.lastName, 'Last name', { required: lastRequired, minLength: lastRequired })
    if (!last.isValid) errors.lastName = last.error
    else if (values.lastName.trim().length > NAME_MAX) errors.lastName = t('profile.errors.nameTooLong', { defaultValue: 'Must be at most 80 characters' })
  }

  // A saved phone number can be changed but not removed; an account without one may leave it empty.
  if (values.phone.trim() || hadPhone) {
    const country = COUNTRIES.find((c) => c.dialCode === values.dialCode)
    const phone = validatePhoneNumber(values.phone, country?.phoneDigits, {
      required: t('auth.errors.phoneRequired', { defaultValue: 'Phone number is required' }),
      invalid: t('auth.errors.phoneInvalid', { defaultValue: 'Please enter a valid phone number' }),
    })
    if (!phone.isValid) errors.phone = phone.error
  }

  return errors
}

/** Only the fields that changed; null when nothing changed. */
export function personalInfoChanges(values: PersonalInfoValues, profile: CustomerProfile): ProfileUpdateRequest | null {
  const changes: ProfileUpdateRequest = {}
  const firstName = values.firstName.trim()
  const lastName = values.lastName.trim()
  const number = values.phone.replace(/\D/g, '')
  if (firstName !== profile.firstName) changes.firstName = firstName
  if (lastName !== profile.lastName) changes.lastName = lastName
  if (number && (number !== profile.phone?.number || values.dialCode !== profile.phone?.dialCode)) {
    changes.phone = { dialCode: values.dialCode, number }
  }
  return Object.keys(changes).length > 0 ? changes : null
}

/* ───────────── Password form ───────────── */

export interface PasswordValues {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export type PasswordField = keyof PasswordValues
export type PasswordErrors = Partial<Record<PasswordField, string>>

export const EMPTY_PASSWORD_VALUES: PasswordValues = { currentPassword: '', newPassword: '', confirmPassword: '' }

const PASSWORD_MAX = 128

export function validatePasswordChange(values: PasswordValues, t: Translate): PasswordErrors {
  const errors: PasswordErrors = {}
  if (!values.currentPassword) {
    errors.currentPassword = t('profile.security.errors.currentRequired', { defaultValue: 'Enter your current password' })
  }

  const next = validatePassword(values.newPassword, {
    required: t('auth.errors.passwordRequired', { defaultValue: 'Password is required' }),
    minLength: t('auth.errors.passwordMinLength', { defaultValue: 'Password must be at least 8 characters long' }),
    complexity: t('auth.errors.passwordComplexity', { defaultValue: 'Password must include at least one letter and one number' }),
  })
  if (!next.isValid) errors.newPassword = next.error
  else if (values.newPassword.length > PASSWORD_MAX) {
    errors.newPassword = t('profile.security.errors.tooLong', { defaultValue: 'Password must be at most 128 characters' })
  } else if (values.currentPassword && values.newPassword === values.currentPassword) {
    errors.newPassword = t('profile.security.errors.sameAsCurrent', { defaultValue: 'Choose a password different from your current one' })
  }

  const confirm = validateConfirmPassword(values.newPassword, values.confirmPassword, {
    required: t('auth.errors.confirmPasswordRequired', { defaultValue: 'Please confirm your password' }),
    mismatch: t('auth.errors.passwordMismatch', { defaultValue: 'Passwords do not match' }),
  })
  if (!confirm.isValid) errors.confirmPassword = confirm.error

  return errors
}

/* ───────────── Server field errors ───────────── */

/** Maps the server's validation issue paths to form fields. */
export function fieldOfIssuePath(path: string | undefined): string | null {
  if (!path) return null
  if (path === 'phone' || path.startsWith('phone.')) return 'phone'
  if (path === 'password') return 'newPassword'
  return path
}
