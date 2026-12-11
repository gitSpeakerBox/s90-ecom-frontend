import { Link } from 'react-router-dom'
import { ChevronRight, LifeBuoy, PencilLine, ShieldCheck } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import {
  formatMemberSince,
  formatPhone,
  initialsOf,
  profilePath,
  type CustomerProfile,
} from '../profile.model'
import { ProfileNotice, ProfileSection } from './ProfileSection'

/** Verified / Not verified; nothing when the server did not say. */
const VerificationBadge = ({ verified }: { verified: boolean | null }) => {
  const { t } = useLocale()
  if (verified === null) return null
  return (
    <span className={`profile-badge ${verified ? 'profile-badge--ok' : 'profile-badge--muted'}`}>
      {verified
        ? t('profile.overview.verified', { defaultValue: 'Verified' })
        : t('profile.overview.notVerified', { defaultValue: 'Not verified' })}
    </span>
  )
}

/** Account Overview: the customer's saved details, with links to edit them and to the other sections. */
export const AccountOverview = ({ profile }: { profile: CustomerProfile }) => {
  const { t, language } = useLocale()
  const notAvailable = t('profile.notAvailable', { defaultValue: 'Not available' })
  const notAdded = t('profile.notAdded', { defaultValue: 'Not added' })
  const memberSince = formatMemberSince(profile.createdAt, language)
  const phone = formatPhone(profile.phone)

  return (
    <ProfileSection
      title={t('profile.nav.overview', { defaultValue: 'Account Overview' })}
      description={t('profile.overview.description', { defaultValue: 'Your account details at a glance.' })}
    >
      <div className="profile-card profile-overview-hero">
        <span className="profile-overview-hero__avatar" aria-hidden="true">
          {initialsOf(profile)}
        </span>
        <div className="profile-overview-hero__text">
          <p className="profile-overview-hero__name">{profile.fullName}</p>
          <p className="profile-overview-hero__meta">
            {memberSince
              ? t('profile.overview.memberSince', { date: memberSince, defaultValue: `Member since ${memberSince}` })
              : t('profile.overview.memberSinceUnknown', { defaultValue: 'Member since: not available' })}
          </p>
        </div>
        <Link to={profilePath('personal')} className="profile-button profile-button--secondary profile-overview-hero__edit">
          <PencilLine size={15} strokeWidth={1.8} aria-hidden="true" />
          {t('profile.overview.editProfile', { defaultValue: 'Edit profile' })}
        </Link>
      </div>

      <div className="profile-card">
        <h3 className="profile-card__title">{t('profile.overview.detailsTitle', { defaultValue: 'Account details' })}</h3>
        <dl className="profile-details">
          <div className="profile-details__row">
            <dt>{t('profile.fields.fullName', { defaultValue: 'Full name' })}</dt>
            <dd>{profile.fullName || <span className="profile-empty">{notAdded}</span>}</dd>
          </div>
          <div className="profile-details__row">
            <dt>{t('profile.fields.email', { defaultValue: 'Email address' })}</dt>
            <dd>
              {profile.email ? (
                <>
                  <span dir="ltr" className="profile-ltr">{profile.email}</span>
                  <VerificationBadge verified={profile.emailVerified} />
                </>
              ) : (
                <span className="profile-empty">{notAdded}</span>
              )}
            </dd>
          </div>
          <div className="profile-details__row">
            <dt>{t('profile.fields.phone', { defaultValue: 'Phone number' })}</dt>
            <dd>
              {phone ? (
                <>
                  <span dir="ltr" className="profile-ltr">{phone}</span>
                  <VerificationBadge verified={profile.phoneVerified} />
                </>
              ) : (
                <span className="profile-empty">{notAdded}</span>
              )}
            </dd>
          </div>
          <div className="profile-details__row">
            <dt>{t('profile.fields.memberSince', { defaultValue: 'Account created' })}</dt>
            <dd>{memberSince ?? <span className="profile-empty">{notAvailable}</span>}</dd>
          </div>
        </dl>
        {!profile.editable && (
          <ProfileNotice
            message={{
              type: 'info',
              text: t('profile.unavailable.details', {
                defaultValue: 'Some account details (creation date and verification status) are not available yet.',
              }),
            }}
          />
        )}
      </div>

      <div className="profile-shortcuts">
        <Link to={profilePath('security')} className="profile-card profile-shortcut">
          <ShieldCheck size={20} strokeWidth={1.6} aria-hidden="true" className="profile-shortcut__icon" />
          <span className="profile-shortcut__text">
            <span className="profile-shortcut__title">{t('profile.nav.security', { defaultValue: 'Security' })}</span>
            <span className="profile-shortcut__hint">{t('profile.overview.securityHint', { defaultValue: 'Password and sign-in' })}</span>
          </span>
          <ChevronRight size={18} strokeWidth={1.6} aria-hidden="true" className="profile-shortcut__chevron" />
        </Link>
        <Link to={profilePath('support')} className="profile-card profile-shortcut">
          <LifeBuoy size={20} strokeWidth={1.6} aria-hidden="true" className="profile-shortcut__icon" />
          <span className="profile-shortcut__text">
            <span className="profile-shortcut__title">{t('profile.nav.support', { defaultValue: 'Help & Support' })}</span>
            <span className="profile-shortcut__hint">{t('profile.overview.supportHint', { defaultValue: 'WhatsApp and email' })}</span>
          </span>
          <ChevronRight size={18} strokeWidth={1.6} aria-hidden="true" className="profile-shortcut__chevron" />
        </Link>
      </div>
    </ProfileSection>
  )
}
