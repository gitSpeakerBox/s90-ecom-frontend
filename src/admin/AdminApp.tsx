import { useLayoutEffect } from 'react'
// Base admin styles first, so component/page stylesheets (imported below via
// the routes) come later in the cascade and can refine them.
import './styles/admin.css'
import { ADMIN_TITLE } from '../shared/constants/brand'
import { applyPageMeta, resetPageMeta } from '../shared/utils/pageMeta'
import { AdminAuthProvider, useAdminAuth } from './context/AdminAuthContext'
import { AdminDataProvider } from './context/AdminDataContext'
import { AdminLoginPage, AdminSessionLoading } from './pages/AdminLoginPage'
import { AdminRoutes } from './routes/AdminRoutes'

function AdminGate() {
  const { status } = useAdminAuth()
  if (status === 'checking') return <AdminSessionLoading />
  if (status === 'unauthenticated') return <AdminLoginPage />
  return (
    <AdminDataProvider>
      <AdminRoutes />
    </AdminDataProvider>
  )
}

/**
 * Admin application boundary (mounted by the root App for /admin/*).
 *
 * Isolation guarantees provided here:
 * - None of the storefront providers (locale, auth, cart, wishlist, toast) wrap
 *   this tree, so no IP country detection, cart or customer session runs here.
 * - The storefront's LocaleProvider may have left <html lang="ar" dir="rtl">
 *   from a previous page; the admin forces LTR English while mounted and
 *   restores the previous values when the visitor returns to the storefront.
 * - All admin CSS is scoped to .adm-* classes and lives in this lazily loaded
 *   chunk, so it cannot restyle storefront markup.
 */
export default function AdminApp() {
  useLayoutEffect(() => {
    const html = document.documentElement
    const previous = { lang: html.lang, dir: html.dir, title: document.title }
    html.lang = 'en'
    html.dir = 'ltr'
    // Never indexed: robots noindex, no canonical / link-preview tags.
    applyPageMeta({ title: ADMIN_TITLE, noindex: true })
    return () => {
      html.lang = previous.lang
      html.dir = previous.dir
      resetPageMeta()
      document.title = previous.title
    }
  }, [])

  return (
    <AdminAuthProvider>
      <AdminGate />
    </AdminAuthProvider>
  )
}
