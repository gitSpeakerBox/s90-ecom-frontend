import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { CircleAlert, CircleCheck, LogOut, Menu, Store, X } from 'lucide-react'
import { ADMIN_NAV, adminPath } from '../routes/navConfig'
import { useAdminAuth } from '../context/AdminAuthContext'
import { useAdminData } from '../context/AdminDataContext'
import { useNewOrders } from '../hooks/useNewOrders'
import { initials } from '../utils/format'
import { BRAND_LOGO, BRAND_NAME } from '../../shared/constants/brand'
import './AdminLayout.css'

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, logout } = useAdminAuth()
  const { notify } = useAdminData()
  const newOrderCount = useNewOrders().length
  const [signingOut, setSigningOut] = useState(false)

  const displayName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email || 'Admin'
    : 'Admin'
  const roleLabel = user?.roles.includes('admin') ? 'Admin' : 'Staff'
  const metaLabel = user?.email ? `${roleLabel} · ${user.email}` : roleLabel

  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await logout()
    } catch {
      notify('Could not sign out cleanly. Reload and try again.', 'error')
      setSigningOut(false)
    }
  }

  return (
    <aside className={`adm-sidebar ${open ? 'is-open' : ''}`} aria-label="Admin navigation">
      <div className="adm-sidebar__brand">
        <Link to={adminPath('')} className="adm-brand" aria-label={`${BRAND_NAME} Admin — Dashboard`}>
          <span className="adm-brand__bold">{BRAND_LOGO.bold}</span>
          <span className="adm-brand__light">{BRAND_LOGO.light}</span>
        </Link>
        <span className="adm-brand__tag">Admin</span>
        <button type="button" className="adm-icon-btn adm-sidebar__close" onClick={onClose} aria-label="Close menu">
          <X size={18} />
        </button>
      </div>

      <nav className="adm-sidebar__nav">
        <span className="adm-sidebar__heading">Manage</span>
        <ul>
          {ADMIN_NAV.map(({ label, path, icon: Icon }) => (
            <li key={label}>
              <NavLink
                to={adminPath(path)}
                end={path === ''}
                className={({ isActive }) => `adm-nav-link ${isActive ? 'is-active' : ''}`}
              >
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>{label}</span>
                {path === 'orders' && newOrderCount > 0 && (
                  <span className="adm-nav-badge adm-num" aria-label={`${newOrderCount} new orders`}>
                    {newOrderCount > 99 ? '99+' : newOrderCount}
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="adm-sidebar__footer">
        <div className="adm-profile">
          <span className="adm-profile__avatar" aria-hidden="true">
            {initials(displayName)}
          </span>
          <div className="adm-profile__text">
            <span className="adm-profile__name">{displayName}</span>
            <span className="adm-profile__meta" title={metaLabel}>
              {metaLabel}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="adm-sidebar__exit"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
        >
          <LogOut size={16} aria-hidden="true" />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </aside>
  )
}

function Toast() {
  const { notice, dismissNotice } = useAdminData()
  if (!notice) return null
  const isError = notice.tone === 'error'
  return (
    <div
      className={`adm-toast${isError ? ' adm-toast--error' : ''}`}
      role={isError ? 'alert' : 'status'}
      key={notice.id}
    >
      {isError ? <CircleAlert size={16} aria-hidden="true" /> : <CircleCheck size={16} aria-hidden="true" />}
      <span style={{ flex: 1 }}>{notice.message}</span>
      <button type="button" className="adm-icon-btn" onClick={dismissNotice} aria-label="Dismiss">
        <X size={14} />
      </button>
    </div>
  )
}

export function AdminLayout() {
  const location = useLocation()
  // The mobile drawer is open only for the path it was opened on, so any
  // navigation closes it without an effect.
  const [openedOn, setOpenedOn] = useState<string | null>(null)
  const menuOpen = openedOn === location.pathname
  const setMenuOpen = (open: boolean) => setOpenedOn(open ? location.pathname : null)

  // Open drawer: Escape closes it, and the page behind does not scroll.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenedOn(null)
    }
    const html = document.documentElement
    const previous = { body: document.body.style.overflow, html: html.style.overflow }
    document.body.style.overflow = 'hidden'
    html.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous.body
      html.style.overflow = previous.html
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const current =
    ADMIN_NAV.find((n) => n.path && location.pathname.startsWith(adminPath(n.path)))?.label ?? 'Dashboard'

  return (
    <div className={`adm-root ${menuOpen ? 'is-menu-open' : ''}`}>
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      {menuOpen && <div className="adm-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

      <div className="adm-main">
        <header className="adm-topbar">
          <button
            type="button"
            className="adm-icon-btn adm-topbar__menu"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
          >
            <Menu size={20} />
          </button>
          <div className="adm-topbar__crumbs">
            <span className="adm-muted">Admin</span>
            <span className="adm-muted" aria-hidden="true">
              /
            </span>
            <span className="adm-topbar__current">{current}</span>
          </div>
          <div className="adm-topbar__right">
            <Link to="/" className="adm-btn adm-btn--sm adm-topbar__store">
              <Store size={15} aria-hidden="true" />
              <span>HOME</span>
            </Link>
          </div>
        </header>

        <main className="adm-content" id="admin-main">
          <Outlet />
        </main>
      </div>
      <Toast />
    </div>
  )
}
