import { useEffect } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { RotateCw } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import { sectionFromParam, type CustomerProfile, type ProfileSectionId } from './profile.model'
import { useProfile } from './useProfile'
import { ProfileSidebar } from './components/ProfileSidebar'
import { AccountOverview } from './components/AccountOverview'
import { PersonalInformation } from './components/PersonalInformation'
import { SecuritySettings } from './components/SecuritySettings'
import { HelpSupport } from './components/HelpSupport'
import type { ApiProfile } from '../../../services/profileService'
import './Profile.css'

const SectionContent = ({
  section,
  profile,
  onSaved,
}: {
  section: ProfileSectionId
  profile: CustomerProfile
  onSaved: (api: ApiProfile) => void
}) => {
  switch (section) {
    case 'personal':
      return <PersonalInformation key={profile.editable ? 'editable' : 'read-only'} profile={profile} onSaved={onSaved} />
    case 'security':
      return <SecuritySettings profile={profile} />
    case 'support':
      return <HelpSupport />
    default:
      return <AccountOverview profile={profile} />
  }
}

/**
 * /profile and /profile/:section — the signed-in customer's account
 * (protected route). Sidebar navigation on the start side, the selected
 * section beside it.
 */
export const Profile = () => {
  const { section: param } = useParams<{ section?: string }>()
  const section = sectionFromParam(param)
  const { t } = useLocale()
  const { status, profile, error, retry, applyUpdatedProfile, signOut, signingOut } = useProfile()

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [section])

  if (!section) return <Navigate to="/profile" replace />

  return (
    <div className="profile-page">
      <h1 className="profile-page__title">{t('profile.title', { defaultValue: 'My Account' })}</h1>

      <div className="profile-layout">
        <ProfileSidebar profile={profile} active={section} onSignOut={() => void signOut()} signingOut={signingOut} />

        <div className="profile-content">
          {status === 'loading' && (
            <div className="profile-card profile-loading" aria-busy="true">
              <span className="profile-sr-only">{t('profile.loading', { defaultValue: 'Loading your account…' })}</span>
              <span className="profile-skeleton profile-skeleton--title" />
              <span className="profile-skeleton profile-skeleton--line" />
              <span className="profile-skeleton profile-skeleton--line" />
              <span className="profile-skeleton profile-skeleton--line profile-skeleton--short" />
            </div>
          )}

          {status === 'error' && (
            <div className="profile-card profile-error" role="alert">
              <p className="profile-error__title">{t('profile.loadError', { defaultValue: 'We could not load your account.' })}</p>
              {error && <p className="profile-error__detail">{error}</p>}
              <button type="button" className="profile-button profile-button--secondary" onClick={retry}>
                <RotateCw size={15} strokeWidth={1.8} aria-hidden="true" />
                {t('profile.retry', { defaultValue: 'Try again' })}
              </button>
            </div>
          )}

          {status === 'ready' && profile && <SectionContent section={section} profile={profile} onSaved={applyUpdatedProfile} />}
        </div>
      </div>
    </div>
  )
}

