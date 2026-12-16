import { useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent, PointerEvent } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useLocale } from '../../../context/LocaleContext'
import { useCollectionsVersion } from '../../../../shared/services/collectionAvailability'
import { useBannersVersion } from '../../../../shared/services/bannerService'
import { NAV_SECTIONS, featuredHero, navCategories, splitColumns, type NavSectionId } from './navCategories'
import './MegaMenu.css'

export interface MegaNavItemProps {
  sectionId: NavSectionId
  /** The section's page is the current page (underline). */
  active: boolean
  isOpen: boolean
  onOpen: (id: NavSectionId, immediate?: boolean) => void
  onScheduleClose: () => void
  onClose: () => void
}

/**
 * A desktop header link (JERSEYS / SHOES / CLOTHES) with its full-width mega
 * menu: two columns of the type's backend categories and the type's featured
 * Home hero banner (Admin › Hero Banners). The panel lives inside the item, so
 * the item and the panel form one hover / focus area.
 */
export function MegaNavItem({ sectionId, active, isOpen, onOpen, onScheduleClose, onClose }: MegaNavItemProps) {
  const { t } = useLocale()
  const section = NAV_SECTIONS[sectionId]
  const triggerRef = useRef<HTMLAnchorElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = `mega-menu-${sectionId}`

  const onPointerEnter = (e: PointerEvent) => {
    // Hover only: touch taps navigate and never open the panel.
    if (e.pointerType === 'touch') return
    onOpen(sectionId)
  }
  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return
    onScheduleClose()
  }

  const onTriggerFocus = (e: FocusEvent<HTMLAnchorElement>) => {
    // Keyboard focus opens the panel (its links follow the trigger in the tab order); a mouse click does not.
    if (e.currentTarget.matches(':focus-visible')) onOpen(sectionId, true)
  }

  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    const next = e.relatedTarget as Node | null
    if (!next || !e.currentTarget.contains(next)) {
      if (isOpen) onClose()
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault()
      e.stopPropagation()
      onClose()
      triggerRef.current?.focus()
    } else if (e.key === 'ArrowDown' && e.target === triggerRef.current) {
      e.preventDefault()
      onOpen(sectionId, true)
      requestAnimationFrame(() => panelRef.current?.querySelector<HTMLAnchorElement>('a')?.focus())
    }
  }

  return (
    <div
      className="mega-nav-item"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    >
      <NavLink
        ref={triggerRef}
        to={section.path}
        className={() => `header-nav-link ${active ? 'active' : ''} ${isOpen ? 'is-mega-open' : ''}`}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onFocus={onTriggerFocus}
        onClick={onClose}
      >
        {t(section.labelKey)}
      </NavLink>
      <MegaMenuPanel id={panelId} ref={panelRef} sectionId={sectionId} isOpen={isOpen} onNavigate={onClose} />
    </div>
  )
}

interface MegaMenuPanelProps {
  id: string
  ref: React.Ref<HTMLDivElement>
  sectionId: NavSectionId
  isOpen: boolean
  onNavigate: () => void
}

function MegaMenuPanel({ id, ref, sectionId, isOpen, onNavigate }: MegaMenuPanelProps) {
  const { t } = useLocale()
  // Re-render when categories or banners are (re)loaded.
  useCollectionsVersion()
  useBannersVersion()

  // The banner image is requested only once the panel has been opened.
  const [hasOpened, setHasOpened] = useState(isOpen)
  if (isOpen && !hasOpened) setHasOpened(true)

  const section = NAV_SECTIONS[sectionId]
  const categories = navCategories(sectionId)
  const [left, right] = splitColumns(categories)
  const hero = featuredHero(sectionId)
  const caption = hero ? t(hero.textKey).trim() : ''

  return (
    <div
      id={id}
      ref={ref}
      className={`mega-menu ${isOpen ? 'is-open' : ''} ${hero ? 'has-feature' : ''}`}
      aria-hidden={!isOpen}
      inert={!isOpen}
    >
      <div className="mega-menu-inner">
        <nav className="mega-menu-categories" aria-label={t('megaMenu.categoriesAria', { name: t(section.labelKey) })}>
          <Link to={section.path} className="mega-menu-all" onClick={onNavigate}>
            {t(section.allKey)}
          </Link>
          {categories.length > 0 && (
            <div className="mega-menu-columns">
              {[left, right].map((column, index) =>
                column.length > 0 ? (
                  <ul key={index} className="mega-menu-col">
                    {column.map((c) => (
                      <li key={c.id}>
                        <Link to={c.link} className="mega-menu-link" onClick={onNavigate}>
                          {t(c.labelKey)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null
              )}
            </div>
          )}
        </nav>

        {hero && (
          <figure className="mega-menu-feature">
            <Link to={section.path} className="mega-menu-feature-media" onClick={onNavigate} tabIndex={-1} aria-hidden="true">
              {hasOpened && (
                <img src={hero.image} alt="" width={560} height={315} decoding="async" draggable={false} />
              )}
            </Link>
            <figcaption className="mega-menu-feature-body">
              {caption && <p className="mega-menu-caption">{caption}</p>}
              <Link to={section.path} className="mega-menu-cta" onClick={onNavigate}>
                {t(section.shopKey)}
              </Link>
            </figcaption>
          </figure>
        )}
      </div>
    </div>
  )
}
