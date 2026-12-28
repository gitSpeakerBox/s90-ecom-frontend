import { useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Minus, Plus } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import { useCollectionsVersion } from '../../../../shared/services/collectionAvailability'
import { useBannersVersion } from '../../../../shared/services/bannerService'
import { NAV_SECTIONS, NAV_SECTION_ORDER, categoryThumbnail, navCategoryTree, type NavSectionId } from './navCategories'
import './MobileCategoryNav.css'

export interface MobileCategoryNavProps {
  /** Called after any link is followed (closes the drawer). */
  onNavigate: () => void
}

/**
 * Mobile drawer navigation: SHOES | CLOTHES | JERSEYS tabs, and under the
 * selected tab a link to its main collection page followed by that type's
 * backend categories (name, image, and a plus button when it has
 * sub-categories). Data is what the storefront already loaded (no requests).
 */
export function MobileCategoryNav({ onNavigate }: MobileCategoryNavProps) {
  const { t, language } = useLocale()
  useCollectionsVersion()
  useBannersVersion()
  const [tab, setTab] = useState<NavSectionId>(NAV_SECTION_ORDER[0]!)
  const [expanded, setExpanded] = useState<string | null>(null)
  const tabRefs = useRef<Partial<Record<NavSectionId, HTMLButtonElement | null>>>({})

  const section = NAV_SECTIONS[tab]
  const tree = navCategoryTree(tab)

  const selectTab = (id: NavSectionId) => {
    setTab(id)
    // Expanded categories belong to the previous product type.
    setExpanded(null)
  }

  /** Arrow keys move between tabs (reversed in RTL), Home / End jump to the ends. */
  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const index = NAV_SECTION_ORDER.indexOf(tab)
    const step = language === 'ar' ? -1 : 1
    let next: number | null = null
    if (e.key === 'ArrowRight') next = index + step
    else if (e.key === 'ArrowLeft') next = index - step
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = NAV_SECTION_ORDER.length - 1
    if (next === null) return
    e.preventDefault()
    const id = NAV_SECTION_ORDER[(next + NAV_SECTION_ORDER.length) % NAV_SECTION_ORDER.length]
    selectTab(id)
    tabRefs.current[id]?.focus()
  }

  return (
    <div className="mobile-cat-nav">
      <div className="mobile-cat-tabs" role="tablist" aria-label={t('header.mobileNavAria')}>
        {NAV_SECTION_ORDER.map((id) => {
          const selected = id === tab
          return (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[id] = el
              }}
              type="button"
              role="tab"
              id={`mobile-cat-tab-${id}`}
              className={`mobile-cat-tab ${selected ? 'is-active' : ''}`}
              aria-selected={selected}
              aria-controls="mobile-cat-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => selectTab(id)}
              onKeyDown={onTabKeyDown}
            >
              {t(NAV_SECTIONS[id].labelKey)}
            </button>
          )
        })}
      </div>

      <div id="mobile-cat-panel" className="mobile-cat-panel" role="tabpanel" aria-labelledby={`mobile-cat-tab-${tab}`}>
        <Link to={section.path} className="mobile-cat-all" onClick={onNavigate}>
          <span>{t(section.allKey)}</span>
          <ChevronRight size={16} strokeWidth={1.5} className="mobile-cat-all-icon" aria-hidden="true" />
        </Link>

        {tree.length > 0 && (
          <ul className="mobile-cat-list">
            {tree.map(({ item, children }) => {
              const isOpen = expanded === item.id
              const name = t(item.labelKey)
              const thumb = categoryThumbnail(item)
              const subId = `mobile-cat-sub-${item.id}`
              return (
                <li key={item.id} className={`mobile-cat-item ${isOpen ? 'is-open' : ''}`}>
                  <div className="mobile-cat-row">
                    <Link to={item.link} className="mobile-cat-name" onClick={onNavigate}>
                      {name}
                    </Link>
                    {children.length > 0 && (
                      <button
                        type="button"
                        className="mobile-cat-toggle"
                        aria-expanded={isOpen}
                        aria-controls={subId}
                        aria-label={t(isOpen ? 'megaMenu.collapse' : 'megaMenu.expand', { name })}
                        onClick={() => setExpanded(isOpen ? null : item.id)}
                      >
                        {isOpen ? (
                          <Minus size={16} strokeWidth={1.5} aria-hidden="true" />
                        ) : (
                          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
                        )}
                      </button>
                    )}
                    <Link to={item.link} className="mobile-cat-thumb" onClick={onNavigate} tabIndex={-1} aria-hidden="true">
                      {thumb ? (
                        <img src={thumb} alt="" width={64} height={64} loading="lazy" decoding="async" draggable={false} />
                      ) : (
                        <span className="mobile-cat-thumb-placeholder" />
                      )}
                    </Link>
                  </div>
                  {isOpen && children.length > 0 && (
                    <ul id={subId} className="mobile-cat-sublist" aria-label={t('megaMenu.categoriesAria', { name })}>
                      {children.map((child) => (
                        <li key={child.id}>
                          <Link to={child.link} className="mobile-cat-sublink" onClick={onNavigate}>
                            {t(child.labelKey)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
