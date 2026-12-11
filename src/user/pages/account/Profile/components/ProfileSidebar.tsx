import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { LayoutDashboard, LifeBuoy, LogOut, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { formatPhone, initialsOf, profilePath, type CustomerProfile, type ProfileSectionId } from '../profile.model'
import './ProfileSidebar.css'

interface SidebarItem {
  id: ProfileSectionId
  icon: LucideIcon
  labelKey: string
  label: string
}

const ITEMS: SidebarItem[] = [
  { id: 'overview', icon: LayoutDashboard, labelKey: 'profile.nav.overview', label: 'Account Overview' },
  { id: 'personal', icon: UserRound, labelKey: 'profile.nav.personal', label: 'Personal Information' },
  { id: 'security', icon: ShieldCheck, labelKey: 'profile.nav.security', label: 'Security' },
  { id: 'support', icon: LifeBuoy, labelKey: 'profile.nav.support', label: 'Help & Support' },
]

interface ProfileSidebarProps {
  profile: CustomerProfile | null
  active: ProfileSectionId
  onSignOut: () => void
  signingOut: boolean
}

/**
 * Account navigation: the customer's initials, name and email, the four
 * sections and Sign out. A column beside the content on desktop; on smaller
 * screens a compact header with a horizontally scrolling section bar.
 */
export const ProfileSidebar = ({ profile, active, onSignOut, signingOut }: ProfileSidebarProps) => {
  const { t } = useLocale()
  const navRef = useRef<HTMLElement>(null)

  // Small screens: the section bar scrolls sideways; keep the active section in view.
  useEffect(() => {
    const nav = navRef.current
    const link = nav?.querySelector<HTMLElement>('.profile-sidebar__link.is-active')
    if (!nav || !link || nav.scrollWidth <= nav.clientWidth) return
    const navBox = nav.getBoundingClientRect()
    const linkBox = link.getBoundingClientRect()
    if (linkBox.left < navBox.left || linkBox.right > navBox.right) {
      nav.scrollLeft += linkBox.left + linkBox.width / 2 - (navBox.left + navBox.width / 2)
    }
  }, [active])

  const contact = profile ? (profile.email ?? formatPhone(profile.phone)) : null

  return (
    <aside className="profile-sidebar" aria-label={t('profile.nav.label', { defaultValue: 'Account' })}>
      <div className="profile-sidebar__identity">
        <span className="profile-sidebar__avatar" aria-hidden="true">
          {profile ? initialsOf(profile) : ''}
        </span>
        <div className="profile-sidebar__who">
          {profile ? (
            <>
              <p className="profile-sidebar__name">{profile.fullName}</p>
              {contact && (
                <p className="profile-sidebar__email" dir="ltr">
                  {contact}
                </p>
              )}
            </>
          ) : (
            <>
              <span className="profile-skeleton profile-skeleton--line" />
              <span className="profile-skeleton profile-skeleton--line profile-skeleton--short" />
            </>
          )}
        </div>
      </div>

      <nav className="profile-sidebar__nav" ref={navRef}>
        <ul className="profile-sidebar__list">
          {ITEMS.map(({ id, icon: Icon, labelKey, label }) => (
            <li key={id}>
              <Link
                to={profilePath(id)}
                className={`profile-sidebar__link${active === id ? ' is-active' : ''}`}
                aria-current={active === id ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={1.6} aria-hidden="true" className="profile-sidebar__icon" />
                <span>{t(labelKey, { defaultValue: label })}</span>
              </Link>
            </li>
          ))}
          <li className="profile-sidebar__signout-item">
            <button type="button" className="profile-sidebar__link profile-sidebar__signout" onClick={onSignOut} disabled={signingOut}>
              <LogOut size={18} strokeWidth={1.6} aria-hidden="true" className="profile-sidebar__icon profile-sidebar__icon--flip" />
              <span>{t('header.signOut', { defaultValue: 'Sign out' })}</span>
            </button>
          </li>
        </ul>
      </nav>
    </aside>
  )
}
