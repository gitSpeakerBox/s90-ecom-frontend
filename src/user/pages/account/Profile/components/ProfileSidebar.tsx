import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Gift, LayoutDashboard, LifeBuoy, LogOut, ShieldCheck, UserRound, X, type LucideIcon } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { rewardIndicator, useRewards } from '../../../../services/rewardsService'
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
  { id: 'rewards', icon: Gift, labelKey: 'profile.nav.rewards', label: 'My Rewards' },
  { id: 'security', icon: ShieldCheck, labelKey: 'profile.nav.security', label: 'Security' },
  { id: 'support', icon: LifeBuoy, labelKey: 'profile.nav.support', label: 'Help & Support' },
]

interface ProfileSidebarProps {
  profile: CustomerProfile | null
  active: ProfileSectionId
  onSignOut: () => void
  signingOut: boolean
  /** Small screens: the sidebar is a drawer, open or closed. */
  drawerOpen: boolean
  onCloseDrawer: () => void
  /** A section link was chosen (closes the drawer). */
  onNavigate: () => void
}

/**
 * Account navigation: the customer's initials, name and email, the
 * sections and Sign out. A column beside the content on desktop; at 900px and
 * below a slide-in drawer (from the start side, so the right in Arabic) with a
 * close button.
 */
export const ProfileSidebar = ({ profile, active, onSignOut, signingOut, drawerOpen, onCloseDrawer, onNavigate }: ProfileSidebarProps) => {
  const { t } = useLocale()
  const closeRef = useRef<HTMLButtonElement>(null)

  // Opening the drawer moves focus into it.
  useEffect(() => {
    if (drawerOpen) closeRef.current?.focus()
  }, [drawerOpen])

  const { data: rewardData } = useRewards()
  const reward = rewardData ? rewardIndicator(rewardData) : null

  const contact = profile ? (profile.email ?? formatPhone(profile.phone)) : null

  return (
    <aside
      id="profile-sidebar"
      className={`profile-sidebar${drawerOpen ? ' is-open' : ''}`}
      aria-label={t('profile.nav.label', { defaultValue: 'Account' })}
    >
      {/* Drawer only (hidden on desktop). */}
      <button
        ref={closeRef}
        type="button"
        className="profile-sidebar__close"
        aria-label={t('profile.nav.close', { defaultValue: 'Close account menu' })}
        onClick={onCloseDrawer}
      >
        <X size={20} strokeWidth={1.8} aria-hidden="true" />
      </button>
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

      <nav className="profile-sidebar__nav">
        <ul className="profile-sidebar__list">
          {ITEMS.map(({ id, icon: Icon, labelKey, label }) => (
            <li key={id}>
              <Link
                to={profilePath(id)}
                className={`profile-sidebar__link${active === id ? ' is-active' : ''}`}
                aria-current={active === id ? 'page' : undefined}
                onClick={onNavigate}
              >
                <Icon size={18} strokeWidth={1.6} aria-hidden="true" className="profile-sidebar__icon" />
                <span>{t(labelKey, { defaultValue: label })}</span>
                {id === 'rewards' &&
                  reward &&
                  (reward.available > 0 ? (
                    <span className="profile-sidebar__reward is-available">{t('profile.rewards.badge', { defaultValue: 'Reward Available' })}</span>
                  ) : (
                    <span className="profile-sidebar__reward" dir="ltr">
                      {reward.done}/{reward.total}
                    </span>
                  ))}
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
