import { Suspense } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBoundary, RenderError } from '../../pages/errors/ErrorBoundary'
import { PageLoading } from '../common/PageLoading'
import { Header } from './Header'
import { Footer } from './Footer'
import { getClothesPageHeroSlides, getCombinedLandingHeroSlides, getJerseysPageHeroSlides, getShoesPageHeroSlides } from '../../services/landingService'
import { useAnnouncementCoupons } from '../../../shared/services/couponService'
import { usePageMeta } from '../../hooks/usePageMeta'
import { useLocale } from '../../context/LocaleContext'
import './Layout.css'

/** Pages that open with a full-width hero slider, and where their slides come from. */
const HERO_ROUTES: Record<string, () => unknown[]> = {
  // Home: the combined Jerseys + Shoes + Clothes slider.
  '/': getCombinedLandingHeroSlides,
  '/jerseys': getJerseysPageHeroSlides,
  '/shoes': getShoesPageHeroSlides,
  '/clothes': getClothesPageHeroSlides,
}
const AUTH_ROUTES = new Set(['/login', '/signup', '/forgot-password', '/register'])

/** Account, sign-in, cart / checkout and payment pages: kept out of search results (robots noindex). */
const PRIVATE_PAGE = /^\/(login|signup|register|forgot-password|wishlist|cart|checkout|pay|track-order|orders|profile)(\/|$)/

export const Layout = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/'
  // The transparent header overlays the hero only when the page actually has
  // hero slides; with none (e.g. no banners yet) it stays solid and readable.
  const hasHero = (HERO_ROUTES[normalizedPath]?.().length ?? 0) > 0
  const isAuthPage = AUTH_ROUTES.has(normalizedPath)
  // Active coupons (Admin › Coupons) for the green announcement bar above the navigation.
  const coupons = useAnnouncementCoupons()
  const hasCouponBar = coupons.length > 0
  const { languageSwitchAllowed } = useLocale()
  // Public pages set their own title / description / canonical (usePageMeta).
  usePageMeta(PRIVATE_PAGE.test(normalizedPath) ? { noindex: true } : null)

  return (
    <div className={`app-layout ${hasHero ? 'has-hero' : 'no-hero'} ${isAuthPage ? 'auth-layout' : ''}${languageSwitchAllowed ? ' has-language-row' : ''}${hasCouponBar ? ' has-coupon-bar' : ''}`}>
      <Header hasHero={hasHero} announcementCoupons={coupons} />
      <main className={`app-content ${hasHero ? 'has-hero' : 'no-hero'} ${isAuthPage ? 'auth-content' : ''}`}>
        {/* A page that fails to render is replaced by a fallback; the header, footer,
            cart and session keep working, and another address clears the error. */}
        <ErrorBoundary
          scope="page"
          resetKey={location.pathname}
          fallback={(retry) => (
            <RenderError retry={retry} onHome={() => (location.pathname === '/' ? retry() : navigate('/'))} />
          )}
        >
          {/* Pages downloaded on first visit (AppRoutes) show the page placeholder meanwhile. */}
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      {!isAuthPage && <Footer />}
    </div>
  )
}
