import { useId, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { COUNTRIES } from '../../../../../shared/data/countries'
import type { ApiProfile } from '../../../../services/profileService'
import { profilePath, type CustomerProfile, type PersonalInfoField } from '../profile.model'
import { usePersonalInfoForm } from '../usePersonalInfoForm'
import { ProfileNotice, ProfileSection } from './ProfileSection'

/** One dial code per option (several countries can share one). */
const DIAL_CODES = COUNTRIES.filter((c, i, all) => all.findIndex((o) => o.dialCode === c.dialCode) === i)

interface PersonalInformationProps {
  profile: CustomerProfile
  onSaved: (api: ApiProfile) => void
}

/**
 * Personal Information: first and last name and phone number can be edited;
 * the email address is shown read-only (changing it needs a verification
 * flow the store does not offer online). A changed phone number is saved as
 * unverified by the server.
 */
export const PersonalInformation = ({ profile, onSaved }: PersonalInformationProps) => {
  const { t, language, country } = useLocale()
  const form = usePersonalInfoForm(profile, country.dialCode || '+974', t, onSaved)
  const ids = {
    firstName: useId(),
    lastName: useId(),
    email: useId(),
    dialCode: useId(),
    phone: useId(),
  }
  const disabled = !profile.editable || form.saving

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void form.submit()
  }

  const errorId = (field: PersonalInfoField) => `${ids[field]}-error`
  const fieldProps = (field: PersonalInfoField) => ({
    id: ids[field],
    value: form.values[field],
    disabled,
    'aria-invalid': form.errors[field] ? true : undefined,
    'aria-describedby': form.errors[field] ? errorId(field) : undefined,
    onBlur: () => form.blurField(field),
  })
  const fieldError = (field: PersonalInfoField) =>
    form.errors[field] ? (
      <p id={errorId(field)} className="profile-field__error">
        {form.errors[field]}
      </p>
    ) : null

  return (
    <ProfileSection
      title={t('profile.nav.personal', { defaultValue: 'Personal Information' })}
      description={t('profile.personal.description', { defaultValue: 'Keep your name and contact details up to date.' })}
    >
      <form className="profile-card profile-form" onSubmit={onSubmit} noValidate>
        {!profile.editable && (
          <ProfileNotice
            message={{
              type: 'info',
              text: t('profile.unavailable.edit', { defaultValue: 'Editing your details online is not available yet.' }),
            }}
          />
        )}

        <div className="profile-form__grid">
          <div className="profile-field">
            <label htmlFor={ids.firstName} className="profile-field__label">
              {t('profile.fields.firstName', { defaultValue: 'First name' })}
            </label>
            <input
              {...fieldProps('firstName')}
              type="text"
              className="profile-input"
              autoComplete="given-name"
              maxLength={80}
              onChange={(e) => form.setField('firstName', e.target.value)}
            />
            {fieldError('firstName')}
          </div>

          <div className="profile-field">
            <label htmlFor={ids.lastName} className="profile-field__label">
              {t('profile.fields.lastName', { defaultValue: 'Last name' })}
            </label>
            <input
              {...fieldProps('lastName')}
              type="text"
              className="profile-input"
              autoComplete="family-name"
              maxLength={80}
              onChange={(e) => form.setField('lastName', e.target.value)}
            />
            {fieldError('lastName')}
          </div>

          <div className="profile-field profile-field--wide">
            <label htmlFor={ids.email} className="profile-field__label">
              {t('profile.fields.email', { defaultValue: 'Email address' })}
            </label>
            <input
              id={ids.email}
              type="email"
              className="profile-input profile-input--readonly"
              value={profile.email ?? ''}
              placeholder={profile.email ? undefined : t('profile.notAdded', { defaultValue: 'Not added' })}
              readOnly
              dir="ltr"
              aria-describedby={`${ids.email}-hint`}
            />
            <p id={`${ids.email}-hint`} className="profile-field__hint">
              {t('profile.personal.emailHint', { defaultValue: 'To change your email address, contact customer support.' })}{' '}
              <Link to={profilePath('support')} className="profile-inline-link">
                {t('profile.nav.support', { defaultValue: 'Help & Support' })}
              </Link>
            </p>
          </div>

          <div className="profile-field profile-field--wide">
            <label htmlFor={ids.phone} className="profile-field__label">
              {t('profile.fields.phone', { defaultValue: 'Phone number' })}
            </label>
            <div className="profile-phone" dir="ltr">
              <label htmlFor={ids.dialCode} className="profile-sr-only">
                {t('profile.fields.dialCode', { defaultValue: 'Country code' })}
              </label>
              <select
                id={ids.dialCode}
                className="profile-input profile-phone__code"
                value={form.values.dialCode}
                disabled={disabled}
                onChange={(e) => form.setField('dialCode', e.target.value)}
              >
                {DIAL_CODES.map((c) => (
                  <option key={c.code} value={c.dialCode}>
                    {`${c.dialCode} ${language === 'ar' && c.nameAr ? c.nameAr : c.name}`}
                  </option>
                ))}
              </select>
              <input
                {...fieldProps('phone')}
                type="tel"
                inputMode="tel"
                className="profile-input profile-phone__number"
                autoComplete="tel-national"
                maxLength={20}
                onChange={(e) => form.setField('phone', e.target.value)}
              />
            </div>
            {fieldError('phone')}
            {profile.phone && (
              <p className="profile-field__hint">
                {t('profile.personal.phoneHint', { defaultValue: 'A new phone number needs to be verified again.' })}
              </p>
            )}
          </div>
        </div>

        {form.message && <ProfileNotice message={form.message} />}

        <div className="profile-form__actions">
          <button type="submit" className="profile-button profile-button--primary" disabled={disabled || !form.isDirty}>
            {form.saving && <Loader2 size={15} className="profile-spin" aria-hidden="true" />}
            {form.saving
              ? t('profile.saving', { defaultValue: 'Saving…' })
              : t('profile.personal.save', { defaultValue: 'Save changes' })}
          </button>
          <button type="button" className="profile-button profile-button--ghost" onClick={form.reset} disabled={disabled || !form.isDirty}>
            {t('profile.cancel', { defaultValue: 'Cancel' })}
          </button>
        </div>
      </form>
    </ProfileSection>
  )
}
