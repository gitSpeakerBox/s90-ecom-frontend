import { lazy, Suspense } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { UserApp } from './user/UserApp'
import { ErrorBoundary, RenderError } from './user/pages/errors/ErrorBoundary'
import './user/components/common/PageLoading.css'

// The admin area is loaded on demand into its own bundle chunk and is mounted
// outside every storefront provider, layout and the storefront's RTL handling.
const AdminApp = lazy(() => import('./admin/AdminApp'))

/**
 * Shown while the Admin bundle downloads (it was a blank page): the storefront's
 * page spinner, in English and left-to-right like the Admin. The Admin then shows
 * its own "Checking admin session…" screen until the session is known, so no
 * Admin content or login form appears before that.
 */
function AdminBundleLoading() {
  return (
    <div className="page-loading" style={{ minHeight: '100vh' }} role="status" aria-live="polite" lang="en" dir="ltr">
      <span className="page-loading__spinner" aria-hidden="true" />
      <span className="page-loading__label">Loading Admin…</span>
    </div>
  )
}

/**
 * Root router: splits the application into two independent trees.
 * - /admin/*  → AdminApp (future Admin Dashboard)
 * - /*        → UserApp  (existing customer storefront, unchanged)
 */
function App() {
  const { pathname } = useLocation()
  const inAdmin = pathname === '/admin' || pathname.startsWith('/admin/')
  return (
    // Last resort: a rendering error anywhere (a provider, a page, the Admin
    // bundle failing to load) shows a fallback instead of a blank screen.
    <ErrorBoundary
      scope="app"
      resetKey={pathname}
      fallback={(retry) => (
        // Full page load for home: the application itself may be what failed.
        <RenderError retry={retry} homeHref={inAdmin ? '/admin' : '/'} {...(inAdmin ? { language: 'en' as const } : {})} />
      )}
    >
      <AppRoutesRoot />
    </ErrorBoundary>
  )
}

function AppRoutesRoot() {
  return (
    <Routes>
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={<AdminBundleLoading />}>
            <AdminApp />
          </Suspense>
        }
      />
      <Route path="/*" element={<UserApp />} />
    </Routes>
  )
}

export default App
