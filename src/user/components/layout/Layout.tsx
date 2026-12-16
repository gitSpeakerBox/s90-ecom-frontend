import { Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Footer } from './Footer'
import { getClothesPageHeroSlides, getCombinedLandingHeroSlides, getJerseysPageHeroSlides, getShoesPageHeroSlides } from '../../services/landingService'
import { useAnnouncementCoupons } from '../../../shared/services/couponService'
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

export const Layout = () => {
  const location = useLocation()
  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/'
  // The transparent header overlays the hero only when the page actually has
  // hero slides; with none (e.g. no banners yet) it stays solid and readable.
  const hasHero = (HERO_ROUTES[normalizedPath]?.().length ?? 0) > 0
  const isAuthPage = AUTH_ROUTES.has(normalizedPath)
  // Active coupons (Admin › Coupons) for the green announcement bar above the navigation.
  const coupons = useAnnouncementCoupons()
  const hasCouponBar = coupons.length > 0

  return (
    <div className={`app-layout ${hasHero ? 'has-hero' : 'no-hero'} ${isAuthPage ? 'auth-layout' : ''}${hasCouponBar ? ' has-coupon-bar' : ''}`}>
      <Header hasHero={hasHero} announcementCoupons={coupons} />
      <main className={`app-content ${hasHero ? 'has-hero' : 'no-hero'} ${isAuthPage ? 'auth-content' : ''}`}>
        <Outlet />
      </main>
      {!isAuthPage && <Footer />}
    </div>
  )
}
