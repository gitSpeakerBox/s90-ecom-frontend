import { useState, useEffect, useRef, useMemo } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Heart,
  ShoppingBag,
  Menu,
  X,
  Search,
  Gift, User,
  ChevronDown,
} from 'lucide-react'
import { Logo } from '../../../shared/components/Logo/Logo'
import { TopBar } from './TopBar'
import { ProductCard } from '../products/ProductCard'
import { rewardIndicator, useRewards } from '../../services/rewardsService'
import { useAuth } from '../../context/AuthContext'
import { useLocale } from '../../context/LocaleContext'
import { useSection } from '../../context/SectionContext'
import { useCart } from '../../context/CartContext'
import { useCartDrawer } from '../../context/CartDrawerContext'
import { useWishlist } from '../../context/WishlistContext'
import { errorMessage } from '../../../shared/api/client'
import type { JerseySizeType, Product, ProductType } from '../../../shared/types/product'
import { searchStorefrontProducts } from '../../services/productService'
import { COLLECTIONS_DATA, isCollectionPathActive } from '../../../shared/data/collections'
import { useCollectionsVersion } from '../../../shared/services/collectionAvailability'
import { getNavLinks } from './navConfig'
import type { NavItem } from './navConfig'
import { CouponAnnouncementBar } from './CouponAnnouncementBar'
import { MegaNavItem } from './header/MegaMenu'
import { useMegaMenu } from './header/useMegaMenu'
import { MobileCategoryNav } from './header/MobileCategoryNav'
import { SearchCategoryTabs } from './header/SearchCategoryTabs'
import { typeHasGender } from './header/searchCategories'
import { isNavSectionId, type NavSectionId } from './header/navCategories'
import type { StorefrontCoupon } from '../../../shared/services/couponService'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import './Header.css'

export interface HeaderProps {
  hasHero?: boolean
  /** Active coupons shown in the green bar between the top bar and the navigation. */
  announcementCoupons?: StorefrontCoupon[]
}

const HERO_ROUTES = new Set(['/', '/jerseys', '/shoes', '/clothes'])

export const Header = ({ hasHero: propHasHero, announcementCoupons = [] }: HeaderProps = {}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  // Search tabs: kept while the overlay is closed and reopened, until changed.
  const [searchType, setSearchType] = useState<ProductType | null>(null)
  const [searchGender, setSearchGender] = useState<JerseySizeType | null>(null)
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false)
  const [collectionsOpen, setCollectionsOpen] = useState(false)
  const [mobileCollectionsOpen, setMobileCollectionsOpen] = useState(false)
  // Desktop mega menu of JERSEYS / SHOES / CLOTHES (hover, focus, Escape).
  const { openId: megaOpenId, open: openMegaMenu, scheduleClose: scheduleMegaClose, close: closeMegaMenu } = useMegaMenu()
  const [isScrolled, setIsScrolled] = useState(
    () => typeof window !== 'undefined' && window.scrollY > 60
  )

  const { user, logout } = useAuth()
  const { data: rewardData } = useRewards()
  // Collections menu: re-render when categories arrive from the backend.
  useCollectionsVersion()
  // Language and currency are changed only in the top bar (TopBar), not in the mobile drawer.
  const { language, t } = useLocale()
  const { activeSection } = useSection()
  const { cartCount, isCartBumped } = useCart()
  const { openCartDrawer } = useCartDrawer()
  const { wishlistCount } = useWishlist()
  const location = useLocation()
  const navigate = useNavigate()
  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/'

  // Initial of the signed-in customer's saved name for the circular profile indicator
  // (no name → the default account icon). Array.from keeps a whole character (e.g. Arabic, emoji).
  const userInitial = useMemo(() => {
    const name = (user?.firstName || user?.name || '').trim()
    const first = Array.from(name)[0]
    return first ? first.toLocaleUpperCase() : null
  }, [user])
  // Loyalty indicator of a signed-in customer: a voucher to use, else progress towards one (none at 0).
  const reward = rewardData ? rewardIndicator(rewardData) : null
  const rewardState = !reward ? null : reward.available > 0 ? 'available' : reward.done > 0 ? 'progress' : null
  const accountLabel =
    rewardState === 'available'
      ? `${t('header.customerAccountMenu')} — ${t('profile.rewards.badge', { defaultValue: 'Reward Available' })}`
      : rewardState === 'progress'
        ? `${t('header.customerAccountMenu')} — ${t('profile.rewards.completed', { defaultValue: '{{done}} of {{total}} orders completed', done: reward!.done, total: reward!.total })}`
        : t('header.customerAccountMenu')
  const hasHero = propHasHero ?? HERO_ROUTES.has(normalizedPath)

  const trimmedSearch = searchQuery.trim()
  // Gender applies to jerseys and shoes only (explicit per type in typeHasGender).
  const searchGenderFilter = typeHasGender(searchType) ? searchGender : null
  const searchFilters = useMemo(
    () => ({ ...(searchType ? { type: searchType } : {}), ...(searchGenderFilter ? { gender: searchGenderFilter } : {}) }),
    [searchType, searchGenderFilter]
  )
  // Words, a chosen category, or both: what the results below the tabs show.
  const hasSearchInput = trimmedSearch.length > 0 || searchType !== null
  const searchKey = `${trimmedSearch}|${searchType ?? ''}|${searchGenderFilter ?? ''}`
  const [searchNonce, setSearchNonce] = useState(0)
  const [searchState, setSearchState] = useState<{
    key: string
    nonce: number
    status: 'loaded' | 'error'
    items: Product[]
    errorText: string | null
  } | null>(null)

  useEffect(() => {
    if (!searchOpen || !hasSearchInput) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      searchStorefrontProducts(trimmedSearch, controller.signal, 24, searchFilters)
        .then((items) => {
          if (controller.signal.aborted) return
          setSearchState({
            key: searchKey,
            nonce: searchNonce,
            status: 'loaded',
            items,
            errorText: null,
          })
        })
        .catch((err) => {
          if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
            return
          }
          setSearchState({
            key: searchKey,
            nonce: searchNonce,
            status: 'error',
            items: [],
            errorText: errorMessage(err),
          })
        })
    }, 250)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [searchOpen, hasSearchInput, trimmedSearch, searchFilters, searchKey, searchNonce])

  const activeSearchState =
    hasSearchInput &&
    searchState?.key === searchKey &&
    searchState?.nonce === searchNonce
      ? searchState
      : null

  const isSearching = Boolean(searchOpen && hasSearchInput && !activeSearchState)
  const searchError = activeSearchState?.status === 'error' ? activeSearchState.errorText : null
  const matchingProducts = useMemo(
    () => (activeSearchState?.status === 'loaded' ? activeSearchState.items : []),
    [activeSearchState]
  )

  const userMenuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const collectionsRef = useRef<HTMLDivElement>(null)
  const collectionsTriggerRef = useRef<HTMLButtonElement>(null)
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Track scroll position for header solid transition
  useEffect(() => {
    if (!hasHero) return

    const handleScroll = () => {
      setIsScrolled(window.scrollY > 60)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
    }
  }, [hasHero])

  // Only transparent if no hero dropdown / modal is open, and collections dropdown is closed
  const isTransparent =
    hasHero &&
    !isScrolled &&
    !mobileMenuOpen &&
    !userMenuOpen &&
    !searchOpen &&
    !collectionsOpen &&
    megaOpenId === null

  // Close menus on route change
  const [prevPath, setPrevPath] = useState(location.pathname)
  if (prevPath !== location.pathname) {
    setPrevPath(location.pathname)
    setMobileMenuOpen(false)
    setUserMenuOpen(false)
    setSearchOpen(false)
    setSearchQuery('')
    setCollectionsOpen(false)
    setCountryDropdownOpen(false)
    setIsScrolled(typeof window !== 'undefined' && window.scrollY > 60)
  }

  // Search panel (not modal: the page stays usable): its input is focused below;
  // on close, focus returns to the search button. Mobile menu drawer (modal):
  // focus moves to its close button, Tab stays inside, focus returns to the menu button.
  const searchPanelRef = useDialogFocus<HTMLDivElement>(searchOpen, { initialFocus: false, trap: false })
  const mobileDrawerRef = useDialogFocus<HTMLElement>(mobileMenuOpen)

  // Focus search input when search is opened
  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus()
    }
  }, [searchOpen])

  // Handle outside click and Escape for dropdowns
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false)
        setSearchOpen(false)
        setSearchQuery('')
        setMobileMenuOpen(false)
        setCollectionsOpen(false)
        closeMegaMenu()
      }
    }

    const handleClickOutside = (e: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(e.target as Node)
      ) {
        setUserMenuOpen(false)
      }
      if (
        searchRef.current &&
        !searchRef.current.contains(e.target as Node)
      ) {
        const target = e.target as HTMLElement
        if (
          !target.closest?.('.quick-add-portal') &&
          !target.closest?.('.quick-add-toast-portal')
        ) {
          setSearchOpen(false)
          setSearchQuery('')
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [closeMegaMenu])

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [mobileMenuOpen])

  const closeMenu = () => setMobileMenuOpen(false)

  const handleMegaOpen = (id: NavSectionId, immediate?: boolean) => {
    setCollectionsOpen(false)
    setUserMenuOpen(false)
    openMegaMenu(id, immediate)
  }

  // Collections hover handlers (150ms delay)
  const handleCollectionsMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    openTimerRef.current = setTimeout(() => {
      setUserMenuOpen(false)
      setSearchOpen(false)
      closeMegaMenu()
      setCollectionsOpen(true)
    }, 150)
  }

  const handleCollectionsMouseLeave = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    closeTimerRef.current = setTimeout(() => {
      setCollectionsOpen(false)
    }, 200)
  }

  const handleCollectionsToggle = () => {
    if (openTimerRef.current) clearTimeout(openTimerRef.current)
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    setCollectionsOpen((prev) => {
      const next = !prev
      if (next) {
        setUserMenuOpen(false)
        setSearchOpen(false)
      }
      return next
    })
  }

  const handleCollectionsTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setUserMenuOpen(false)
      setSearchOpen(false)
      setCollectionsOpen(true)
      setTimeout(() => {
        const firstLink = collectionsRef.current?.querySelector<HTMLAnchorElement>('.collections-link')
        firstLink?.focus()
      }, 50)
    }
  }

  const handleCollectionsPanelKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setCollectionsOpen(false)
      collectionsTriggerRef.current?.focus()
    } else if (
      e.key === 'ArrowRight' || e.key === 'ArrowLeft' ||
      e.key === 'ArrowDown' || e.key === 'ArrowUp'
    ) {
      e.preventDefault()
      const links = Array.from(
        collectionsRef.current?.querySelectorAll<HTMLAnchorElement>('.collections-link') || []
      )
      if (links.length === 0) return
      const activeEl = document.activeElement as HTMLAnchorElement
      const currentIndex = links.indexOf(activeEl)
      const isForward = e.key === 'ArrowRight' || e.key === 'ArrowDown'
      if (isForward) {
        const nextIndex = (currentIndex + 1) % links.length
        links[nextIndex]?.focus()
      } else {
        const prevIndex = (currentIndex - 1 + links.length) % links.length
        links[prevIndex]?.focus()
      }
    }
  }

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    // Enter opens the best match for typed words (browsing a category alone does nothing).
    if (!trimmedSearch) return
    if (matchingProducts.length > 0) {
      const topMatch = matchingProducts[0]
      setSearchOpen(false)
      setSearchQuery('')
      navigate(`/product/${topMatch.slug}`)
      return
    }
    try {
      const items = await searchStorefrontProducts(trimmedSearch, undefined, 24, searchFilters)
      setSearchState({
        key: searchKey,
        nonce: searchNonce,
        status: 'loaded',
        items,
        errorText: null,
      })
      if (items.length > 0) {
        setSearchOpen(false)
        setSearchQuery('')
        navigate(`/product/${items[0].slug}`)
      }
    } catch (err) {
      setSearchState({
        key: searchKey,
        nonce: searchNonce,
        status: 'error',
        items: [],
        errorText: errorMessage(err),
      })
    }
  }

  const handleClearSearch = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setSearchQuery('')
    searchInputRef.current?.focus()
  }

  const handleResultClick = () => {
    setSearchOpen(false)
    setSearchQuery('')
  }

  const handleCardClick = (slug: string, e: React.MouseEvent) => {
    const target = e.target as HTMLElement
    // If the click was on an action button (wishlist or quick add), let the button handle it
    if (target.closest('button')) return
    setSearchOpen(false)
    setSearchQuery('')
    navigate(`/product/${slug}`)
  }

  const handleToggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev
      if (next) {
        setUserMenuOpen(false)
        setCollectionsOpen(false)
        setMobileMenuOpen(false)
      } else {
        setSearchQuery('')
      }
      return next
    })
  }

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const firstResult = searchRef.current?.querySelector<HTMLAnchorElement>('.product-card-link-hitbox')
      firstResult?.focus()
    }
  }

  const handleResultsKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setSearchOpen(false)
      setSearchQuery('')
      searchInputRef.current?.focus()
    }
  }

  const isItemActive = (item: NavItem) => {
    if (item.id === 'jerseys') {
      return (
        location.pathname === '/jerseys' &&
        !location.search.includes('sort=new') &&
        !location.search.includes('category=Track Order') &&
        !location.search.includes('Track Order=true')
      )
    }
    if (item.id === 'shoes') {
      return (
        location.pathname === '/shoes' &&
        !location.search.includes('collection=all')
      )
    }
    if (item.id === 'clothes') {
      return location.pathname === '/clothes' && !location.search.includes('collection=all')
    }
    if (item.id === 'collections') {
      return collectionsOpen
    }
    if (item.id === 'myOrders') {
      return (
        location.pathname === '/track-order' ||
        location.pathname === '/orders' ||
        location.pathname.startsWith('/track-order/') ||
        location.pathname.startsWith('/orders/')
      )
    }
    return false
  }

  // Derive nav links based on route and active section
  const navLinks = getNavLinks(location.pathname, activeSection)

  return (
    <div
      className={`site-header-wrapper ${hasHero ? 'has-hero' : 'no-hero'} ${
        isScrolled ? 'is-scrolled' : ''
      } ${isTransparent ? 'is-transparent' : 'is-solid'}`}
    >
      <TopBar
        dropdownOpen={countryDropdownOpen}
        onDropdownChange={setCountryDropdownOpen}
      />
      <CouponAnnouncementBar coupons={announcementCoupons} />
      <header className={`site-header ${isTransparent ? 'is-transparent' : 'is-solid'}`}>
        <div className="header-left">
          {/* Mobile hamburger toggle (far-left on mobile, before S90 Stores logo) */}
          <button
            type="button"
            className="header-icon-btn header-mobile-toggle"
            aria-label={mobileMenuOpen ? t('header.closeNavigation') : t('header.openNavigation')}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            {mobileMenuOpen ? (
              <X size={21} strokeWidth={1.5} />
            ) : (
              <Menu size={21} strokeWidth={1.5} />
            )}
          </button>
          <Logo />
        </div>

        {/* Center Links */}
        <nav className="header-nav" aria-label={t('header.mainNavAria')}>
          {navLinks.map((item) => {
            if (item.id === 'collections') {
              return (
                <div
                  key="collections"
                  className="collections-nav-item"
                  ref={collectionsRef}
                  onMouseEnter={handleCollectionsMouseEnter}
                  onMouseLeave={handleCollectionsMouseLeave}
                >
                  <button
                    ref={collectionsTriggerRef}
                    type="button"
                    className={`header-nav-link collections-nav-btn ${collectionsOpen ? 'active' : ''}`}
                    aria-expanded={collectionsOpen}
                    aria-haspopup="true"
                    aria-label={t('nav.collections')}
                    onClick={handleCollectionsToggle}
                    onKeyDown={handleCollectionsTriggerKeyDown}
                  >
                    <span>{t('nav.collections')}</span>
                    <ChevronDown
                      size={13}
                      className={`collections-chevron ${collectionsOpen ? 'open' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {collectionsOpen && (
                    <div
                      className="collections-megabar"
                      role="menu"
                      aria-label={t('nav.collections')}
                      onKeyDown={handleCollectionsPanelKeyDown}
                      onMouseEnter={handleCollectionsMouseEnter}
                      onMouseLeave={handleCollectionsMouseLeave}
                    >
                      <div className="collections-megabar-inner">
                        {/* Jerseys horizontal row */}
                        {activeSection === 'jerseys' && (
                          <ul className="collections-megabar-list" role="none">
                            {COLLECTIONS_DATA.jerseys.items.filter((c) => isCollectionPathActive(c.link)).map((cItem) => (
                              <li key={cItem.id} className="collections-megabar-item" role="none">
                                <Link
                                  to={cItem.link}
                                  className="collections-megabar-link collections-link"
                                  role="menuitem"
                                  onClick={() => setCollectionsOpen(false)}
                                >
                                  {t(cItem.labelKey)}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}

                        {/* Shoes horizontal row */}
                        {activeSection === 'shoes' && (
                          <ul className="collections-megabar-list" role="none">
                            {COLLECTIONS_DATA.shoes.items.filter((c) => isCollectionPathActive(c.link)).map((cItem) => (
                              <li key={cItem.id} className="collections-megabar-item" role="none">
                                <Link
                                  to={cItem.link}
                                  className="collections-megabar-link collections-link"
                                  role="menuitem"
                                  onClick={() => setCollectionsOpen(false)}
                                >
                                  {t(cItem.labelKey)}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}

                        {/* Clothes horizontal row */}
                        {activeSection === 'clothes' && (
                          <ul className="collections-megabar-list" role="none">
                            {COLLECTIONS_DATA.clothes.items.filter((c) => isCollectionPathActive(c.link)).map((cItem) => (
                              <li key={cItem.id} className="collections-megabar-item" role="none">
                                <Link
                                  to={cItem.link}
                                  className="collections-megabar-link collections-link"
                                  role="menuitem"
                                  onClick={() => setCollectionsOpen(false)}
                                >
                                  {t(cItem.labelKey)}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            }

            const active = isItemActive(item)
            if (isNavSectionId(item.id)) {
              return (
                <MegaNavItem
                  key={item.id}
                  sectionId={item.id}
                  active={active}
                  isOpen={megaOpenId === item.id}
                  onOpen={handleMegaOpen}
                  onScheduleClose={scheduleMegaClose}
                  onClose={closeMegaMenu}
                />
              )
            }
            return (
              <NavLink
                key={item.id}
                to={item.path}
                className={() => `header-nav-link ${active ? 'active' : ''}`}
              >
                {t(`nav.${item.id}`)}
              </NavLink>
            )
          })}
        </nav>

        {/* Right Action Icons in Order: search, wishlist, cart, user */}
        <div className="header-actions">
          {/* 1. Search */}
          <div className="header-search-container" ref={searchRef}>
            <button
              type="button"
              className={`header-icon-btn ${searchOpen ? 'active' : ''}`}
              aria-label={searchOpen ? t('header.closeSearch') : t('header.openSearch')}
              aria-expanded={searchOpen}
              onClick={handleToggleSearch}
            >
              {searchOpen ? (
                <X size={19} strokeWidth={1.5} />
              ) : (
                <Search size={19} strokeWidth={1.5} />
              )}
            </button>

            {searchOpen && (
              <>
                <div
                  className="header-search-backdrop"
                  onClick={handleToggleSearch}
                  aria-hidden="true"
                />
                <div
                  ref={searchPanelRef}
                  className="header-search-overlay"
                  role="dialog"
                  aria-label={t('header.searchItems')}
                >
                  <form
                    className="search-form"
                    onSubmit={handleSearchSubmit}
                    role="search"
                  >
                    <div className="search-input-wrapper">
                      <Search size={16} strokeWidth={1.5} className="search-input-icon" aria-hidden="true" />
                      <input
                        ref={searchInputRef}
                        type="search"
                        className="search-input"
                        placeholder={t('header.searchPlaceholder')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleInputKeyDown}
                        aria-label={t('header.searchItems')}
                        autoComplete="off"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          className="search-clear-btn"
                          onClick={handleClearSearch}
                          aria-label={t('header.clearSearch')}
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </form>

                  <SearchCategoryTabs
                    type={searchType}
                    gender={searchGenderFilter}
                    onTypeChange={(next) => {
                      setSearchType(next)
                      // Men / Women / Kids carries over between jerseys and shoes; clothes have none.
                      if (!typeHasGender(next)) setSearchGender(null)
                    }}
                    onGenderChange={setSearchGender}
                  />

                  {/* Dynamic search results grid */}
                  {hasSearchInput && (
                    <div
                      className="search-results-container"
                      role="region"
                      aria-live="polite"
                      onKeyDown={handleResultsKeyDown}
                    >
                      {isSearching ? (
                        <div className="search-no-results" role="status">
                          <Search
                            size={32}
                            strokeWidth={1.2}
                            className="search-no-results-icon"
                            aria-hidden="true"
                          />
                          <p className="search-no-results-title">
                            {language === 'ar'
                              ? t('common.searching', { defaultValue: 'جاري البحث...' })
                              : t('common.searching', { defaultValue: 'Searching products...' })}
                          </p>
                        </div>
                      ) : searchError ? (
                        <div className="search-no-results" role="alert">
                          <p className="search-no-results-title">
                            {language === 'ar'
                              ? t('common.searchError', { defaultValue: 'تعذر البحث في المنتجات' })
                              : t('common.searchError', { defaultValue: 'Unable to search products' })}
                          </p>
                          <p className="search-no-results-hint">{searchError}</p>
                          <button
                            type="button"
                            className="search-retry-btn"
                            onClick={() => setSearchNonce((n) => n + 1)}
                          >
                            {language === 'ar'
                              ? t('common.retry', { defaultValue: 'إعادة المحاولة' })
                              : t('common.retry', { defaultValue: 'Try again' })}
                          </button>
                        </div>
                      ) : matchingProducts.length > 0 ? (
                        <>
                          <div className="search-results-header">
                            <span className="search-results-count">
                              {t('filters.productCount', {
                                count: matchingProducts.length,
                                defaultValue: `${matchingProducts.length} ${
                                  matchingProducts.length === 1 ? 'product' : 'products'
                                }`,
                              })}
                            </span>
                          </div>
                          <div className="search-results-grid" role="list">
                            {matchingProducts.map((product) => (
                              <div
                                key={product.id || product._id || product.slug}
                                className="search-results-grid-item"
                                role="listitem"
                                onClick={(e) => handleCardClick(product.slug, e)}
                              >
                                <ProductCard
                                  product={product}
                                  onNavigate={handleResultClick}
                                />
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <div className="search-no-results">
                          <Search
                            size={32}
                            strokeWidth={1.2}
                            className="search-no-results-icon"
                            aria-hidden="true"
                          />
                          <p className="search-no-results-title">
                            {trimmedSearch
                              ? t('header.noProductsFound', {
                                  query: searchQuery,
                                  defaultValue: `No products found for "${searchQuery}"`,
                                })
                              : t('header.noProductsInCategory', { defaultValue: 'No products in this category yet.' })}
                          </p>
                          <p className="search-no-results-hint">
                            {trimmedSearch
                              ? language === 'ar'
                                ? 'جرّب البحث بكلمات أخرى أو تحقق من كتابة الكلمة'
                                : 'Try searching with different keywords or check your spelling'
                              : t('header.tryAnotherCategory', { defaultValue: 'Try another category or gender.' })}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* 2. Wishlist (Heart) with count badge */}
          <Link
            to="/wishlist"
            className="header-icon-btn header-badge-btn"
            aria-label={t(wishlistCount === 1 ? 'header.wishlistAria_one' : 'header.wishlistAria_other', {
              count: wishlistCount,
            })}
          >
            <Heart size={19} strokeWidth={1.5} />
            <span className="header-badge">{wishlistCount}</span>
          </Link>

          {/* 3. Add to Cart (Bag) with count badge */}
          <button
            type="button"
            id="nav-cart-btn"
            className="header-icon-btn header-badge-btn"
            onClick={() => openCartDrawer()}
            aria-label={t(cartCount === 1 ? 'header.cartAria_one' : 'header.cartAria_other', {
              count: cartCount,
              defaultValue: `Shopping bag (${cartCount} items)`,
            })}
          >
            <ShoppingBag size={19} strokeWidth={1.5} />
            <span
              className={`header-badge ${isCartBumped ? 'header-badge-bump' : ''}`}
            >
              {cartCount}
            </span>
          </button>

          {/* 4. User / Account Icon + Dropdown */}
          <div className="header-user-container" ref={userMenuRef}>
            <button
              type="button"
              className={`header-icon-btn ${userInitial ? 'header-icon-btn--has-initial' : ''} ${userMenuOpen ? 'active' : ''}`}
              aria-label={accountLabel}
              title={rewardState ? accountLabel : undefined}
              aria-haspopup="true"
              aria-expanded={userMenuOpen}
              onClick={() => setUserMenuOpen((prev) => !prev)}
            >
              {userInitial ? (
                <span className="header-user-initial" aria-hidden="true">
                  {userInitial}
                </span>
              ) : (
                <User size={19} strokeWidth={1.5} />
              )}
              {rewardState === 'progress' && (
                <svg className="header-reward-ring" viewBox="0 0 36 36" aria-hidden="true">
                  <circle className="header-reward-ring__track" cx="18" cy="18" r="16.5" />
                  <circle className="header-reward-ring__value" cx="18" cy="18" r="16.5" pathLength={reward!.total} strokeDasharray={`${reward!.done} ${reward!.total}`} />
                </svg>
              )}
              {rewardState === 'available' && (
                <span className="header-reward-badge" aria-hidden="true">
                  <Gift size={9} strokeWidth={2.4} />
                </span>
              )}
            </button>

            {userMenuOpen && (
              <div
                className="user-dropdown-panel"
                role="menu"
                aria-label={t('header.accountOptions')}
              >
                {user ? (
                  <div className="user-dropdown-content">
                    <Link
                      to="/profile"
                      className="user-dropdown-item user-dropdown-profile"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      {t('header.profile', { defaultValue: 'Profile' })}
                    </Link>
                    <button
                      type="button"
                      className="user-dropdown-item user-dropdown-signout"
                      role="menuitem"
                      onClick={() => {
                        logout()
                        setUserMenuOpen(false)
                      }}
                    >
                      {t('header.signOut')}
                    </button>
                  </div>
                ) : (
                  <div className="user-dropdown-content">
                    <span className="user-dropdown-greeting">{t('header.helloGuest')}</span>
                    <Link
                      to="/login"
                      className="user-dropdown-login-btn"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      {t('header.login')}
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Menu Panel */}
      {mobileMenuOpen && (
        <div className="mobile-nav-container">
          <div
            className="mobile-nav-backdrop"
            onClick={closeMenu}
            aria-hidden="true"
          />
          <aside
            ref={mobileDrawerRef}
            className="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t('header.mobileNavAria')}
          >
            <div className="mobile-nav-header">
              <Logo />
              <button
                type="button"
                className="header-icon-btn"
                onClick={closeMenu}
                aria-label={t('header.closeMenu')}
                data-autofocus
              >
                <X size={20} strokeWidth={1.5} />
              </button>
            </div>

            <ul className="mobile-nav-links">
              {/* SHOES | CLOTHES | JERSEYS tabs with the selected type's backend categories. */}
              <li className="mobile-cat-nav-item">
                <MobileCategoryNav onNavigate={closeMenu} />
              </li>
              {navLinks.map((item) => {
                if (isNavSectionId(item.id)) return null
                if (item.id === 'collections') {
                  return (
                    <li key="collections" className="mobile-nav-item mobile-accordion-item">
                      <button
                        type="button"
                        className="mobile-nav-link mobile-accordion-trigger"
                        onClick={() => setMobileCollectionsOpen((prev) => !prev)}
                        aria-expanded={mobileCollectionsOpen}
                      >
                        <span>{t('nav.collections')}</span>
                        <ChevronDown
                          size={16}
                          className={`mobile-accordion-chevron ${mobileCollectionsOpen ? 'open' : ''}`}
                          aria-hidden="true"
                        />
                      </button>

                      {mobileCollectionsOpen && (
                        <div className="mobile-accordion-panel">
                          {/* Jerseys group */}
                          {activeSection === 'jerseys' && (
                            <div className="mobile-accordion-group">
                              <ul className="mobile-accordion-list">
                                {COLLECTIONS_DATA.jerseys.items.filter((c) => isCollectionPathActive(c.link)).map((cItem) => (
                                  <li key={cItem.id}>
                                    <Link
                                      to={cItem.link}
                                      className="mobile-accordion-link"
                                      onClick={closeMenu}
                                    >
                                      {t(cItem.labelKey)}
                                    </Link>
                                  </li>
                                ))}
                                <li>
                                  <Link
                                    to={COLLECTIONS_DATA.jerseys.viewAllLink}
                                    className="mobile-accordion-link mobile-accordion-view-all"
                                    onClick={closeMenu}
                                  >
                                    {t(COLLECTIONS_DATA.jerseys.viewAllKey)} →
                                  </Link>
                                </li>
                              </ul>
                            </div>
                          )}

                          {/* Shoes group */}
                          {activeSection === 'shoes' && (
                            <div className="mobile-accordion-group">
                              <ul className="mobile-accordion-list">
                                {COLLECTIONS_DATA.shoes.items.filter((c) => isCollectionPathActive(c.link)).map((cItem) => (
                                  <li key={cItem.id}>
                                    <Link
                                      to={cItem.link}
                                      className="mobile-accordion-link"
                                      onClick={closeMenu}
                                    >
                                      {t(cItem.labelKey)}
                                    </Link>
                                  </li>
                                ))}
                                <li>
                                  <Link
                                    to={COLLECTIONS_DATA.shoes.viewAllLink}
                                    className="mobile-accordion-link mobile-accordion-view-all"
                                    onClick={closeMenu}
                                  >
                                    {t(COLLECTIONS_DATA.shoes.viewAllKey)} →
                                  </Link>
                                </li>
                              </ul>
                            </div>
                          )}

                          {/* Clothes group */}
                          {activeSection === 'clothes' && (
                            <div className="mobile-accordion-group">
                              <ul className="mobile-accordion-list">
                                {COLLECTIONS_DATA.clothes.items.filter((c) => isCollectionPathActive(c.link)).map((cItem) => (
                                  <li key={cItem.id}>
                                    <Link
                                      to={cItem.link}
                                      className="mobile-accordion-link"
                                      onClick={closeMenu}
                                    >
                                      {t(cItem.labelKey)}
                                    </Link>
                                  </li>
                                ))}
                                <li>
                                  <Link
                                    to={COLLECTIONS_DATA.clothes.viewAllLink}
                                    className="mobile-accordion-link mobile-accordion-view-all"
                                    onClick={closeMenu}
                                  >
                                    {t(COLLECTIONS_DATA.clothes.viewAllKey)} →
                                  </Link>
                                </li>
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  )
                }

                const active = isItemActive(item)
                return (
                  <li key={item.id}>
                    <NavLink
                      to={item.path}
                      className={() => `mobile-nav-link ${active ? 'active' : ''}`}
                      onClick={closeMenu}
                    >
                      {t(`nav.${item.id}`)}
                    </NavLink>
                  </li>
                )
              })}
            </ul>

          </aside>
        </div>
      )}
    </div>
  )
}
