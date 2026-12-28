import { useEffect } from 'react'
import { AppRoutes, prefetchLikelyPages } from './routes/AppRoutes'
import { LocaleProvider } from './context/LocaleContext'
import { ToastProvider } from './context/ToastContext'
import { AuthProvider } from './context/AuthContext'
import { SectionProvider } from './context/SectionContext'
import { CartProvider } from './context/CartContext'
import { CartDrawerProvider } from './context/CartDrawerContext'
import { WishlistProvider } from './context/WishlistContext'
import { CartDrawer } from './components/cart/CartDrawer'
import { QuickAddModal } from './components/common/QuickAddModal'
import { Toast } from './components/common/Toast'
import { ScrollToTop } from './components/common/ScrollToTop'
// No catalogue download at startup: each page asks the server only for the products it shows.
import { StartupData } from './components/common/StartupData'
import './App.css'

/**
 * Customer storefront application.
 * Owns every storefront provider (locale/RTL, auth, cart, wishlist, toast) and
 * the global cart drawer, quick-add modal and toast. Mounted by the root App
 * for every URL outside /admin/*, so none of this is inherited by the admin area.
 */
export function UserApp() {
  useEffect(() => {
    // Once the page has loaded and the browser is idle: download Checkout and Login in the
    // background, so they open without waiting (they are separate chunks, see AppRoutes).
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 2000))
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout
    let handle: number | undefined
    const schedule = () => {
      handle = idle(() => prefetchLikelyPages())
    }
    if (document.readyState === 'complete') schedule()
    else window.addEventListener('load', schedule, { once: true })
    return () => {
      window.removeEventListener('load', schedule)
      if (handle !== undefined) cancelIdle(handle)
    }
  }, [])

  return (
    <LocaleProvider>
      <ToastProvider>
        <StartupData />
        <AuthProvider>
          <SectionProvider>
            <CartProvider>
              <CartDrawerProvider>
                <WishlistProvider>
                  <ScrollToTop />
                  <div className="app-container">
                    <AppRoutes />
                  </div>
                  <CartDrawer />
                  <QuickAddModal />
                  <Toast />
                </WishlistProvider>
              </CartDrawerProvider>
            </CartProvider>
          </SectionProvider>
        </AuthProvider>
      </ToastProvider>
    </LocaleProvider>
  )
}
