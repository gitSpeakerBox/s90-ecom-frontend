import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Menu, RotateCw } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import { sectionFromParam, type CustomerProfile, type ProfileSectionId } from './profile.model'
import { useProfile } from './useProfile'
import { ProfileSidebar } from './components/ProfileSidebar'
import { AccountOverview } from './components/AccountOverview'
import { PersonalInformation } from './components/PersonalInformation'
import { SecuritySettings } from './components/SecuritySettings'
import { HelpSupport } from './components/HelpSupport'
import { MyRewards } from './components/MyRewards'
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
    case 'rewards':
      return <MyRewards />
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
 * section beside it. At 900px and below the sidebar is a slide-in drawer,
 * opened by the menu button next to the title.
 */

/** Same breakpoint as the drawer styles (ProfileSidebar.css). */
const DRAWER_QUERY = '(max-width: 900px)'
export const Profile = () => {
  const { section: param } = useParams<{ section?: string }>()
  const section = sectionFromParam(param)
  const { t } = useLocale()
  const { status, profile, error, retry, applyUpdatedProfile, signOut, signingOut } = useProfile()
  // The section the drawer was opened on: a new section (a link in the drawer,
  // or browser back/forward) closes it without extra state updates.
  const [drawerSection, setDrawerSection] = useState<ProfileSectionId | null>(null)
  const drawerOpen = section !== null && drawerSection === section
  const toggleRef = useRef<HTMLButtonElement>(null)

  /** Closes the drawer; focus goes back to the menu button when it was a user action. */
  const closeDrawer = useCallback((restoreFocus = true) => {
    setDrawerSection(null)
    if (restoreFocus) toggleRef.current?.focus()
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [section])

  // Open drawer: Escape closes it, the page behind does not scroll, and it closes if the screen becomes wide.
  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer()
    }
    const media = window.matchMedia(DRAWER_QUERY)
    const onMedia = () => {
      if (!media.matches) closeDrawer(false)
    }
    const html = document.documentElement
    const previous = { body: document.body.style.overflow, html: html.style.overflow }
    document.body.style.overflow = 'hidden'
    html.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    media.addEventListener('change', onMedia)
    return () => {
      document.body.style.overflow = previous.body
      html.style.overflow = previous.html
      window.removeEventListener('keydown', onKey)
      media.removeEventListener('change', onMedia)
    }
  }, [drawerOpen, closeDrawer])

  if (!section) return <Navigate to="/profile" replace />

  return (
    <div className="profile-page">
      <div className="profile-page__header">
        {/* Shown at 900px and below: opens the account navigation drawer. */}
        <button
          ref={toggleRef}
          type="button"
          className="profile-menu-toggle"
          aria-label={t('profile.nav.open', { defaultValue: 'Open account menu' })}
          aria-expanded={drawerOpen}
          aria-controls="profile-sidebar"
          onClick={() => setDrawerSection(section)}
        >
          <Menu size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <h1 className="profile-page__title">{t('profile.title', { defaultValue: 'My Account' })}</h1>
      </div>

      <div className="profile-layout">
        {drawerOpen && <div className="profile-drawer-backdrop" aria-hidden="true" onClick={() => closeDrawer()} />}
        <ProfileSidebar
          profile={profile}
          active={section}
          onSignOut={() => {
            closeDrawer(false)
            void signOut()
          }}
          signingOut={signingOut}
          drawerOpen={drawerOpen}
          onCloseDrawer={() => closeDrawer()}
          onNavigate={() => closeDrawer(false)}
        />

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

