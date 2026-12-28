import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { Layout } from '../components/layout/Layout'
import { Landing } from '../pages/home/Landing'
import { JerseysHome } from '../pages/home/JerseysHome'
import { ShoesHome } from '../pages/home/ShoesHome'
import { ClothesHome } from '../pages/home/ClothesHome'
import { CollectionListing } from '../pages/catalog/CollectionListing'
import { ProductPage } from '../pages/catalog/ProductPage/ProductPage'
import { NotFound } from '../pages/errors/NotFound'
import { useAuth } from '../context/AuthContext'
import { ProtectedRoute } from './ProtectedRoute'
import { PageLoading } from '../components/common/PageLoading'

/*
 * Code splitting: the browsing pages (home, shop pages, collections, product
 * page, 404) stay in the main bundle, so most visits need no extra download.
 * Account, sign-in, wishlist, checkout and payment pages are downloaded when
 * first opened (PageLoading meanwhile); Checkout and Login are also fetched in
 * the background once the store has loaded (UserApp), so they open without a wait.
 * A page that cannot be downloaded is caught by the page error boundary.
 */
const Orders = lazy(() => import('../pages/account/Orders/Orders').then((m) => ({ default: m.Orders })))
const Profile = lazy(() => import('../pages/account/Profile/Profile').then((m) => ({ default: m.Profile })))
const Login = lazy(() => import('../pages/auth/Login').then((m) => ({ default: m.Login })))
const Signup = lazy(() => import('../pages/auth/Signup').then((m) => ({ default: m.Signup })))
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword').then((m) => ({ default: m.ForgotPassword })))
const Wishlist = lazy(() => import('../pages/account/Wishlist').then((m) => ({ default: m.Wishlist })))
const Checkout = lazy(() => import('../pages/checkout/Checkout').then((m) => ({ default: m.Checkout })))
const AccountBlocked = lazy(() => import('../pages/errors/AccountBlocked').then((m) => ({ default: m.AccountBlocked })))
const PaymentLink = lazy(() => import('../pages/payment/PaymentLink').then((m) => ({ default: m.PaymentLink })))
const PaymentReturn = lazy(() => import('../pages/payment/PaymentReturn').then((m) => ({ default: m.PaymentReturn })))

/** Background download of the pages most likely to be opened next (see UserApp). */
// oxlint-disable-next-line react/only-export-components
export function prefetchLikelyPages(): void {
  void import('../pages/checkout/Checkout').catch(() => {})
  void import('../pages/auth/Login').catch(() => {})
}

/** Address of the account-blocked page. */
const BLOCKED_PATH = '/account-blocked'

export const AppRoutes = () => {
  const { status } = useAuth()

  // A blocked account sees only the blocked page, on every route and after a refresh
  // (the server keeps answering ACCOUNT_BLOCKED for this browser's session).
  if (status === 'blocked') {
    return (
      <Routes>
        <Route
          path={BLOCKED_PATH}
          element={
            <Suspense fallback={<PageLoading />}>
              <AccountBlocked />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to={BLOCKED_PATH} replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path={BLOCKED_PATH} element={status === 'restoring' ? null : <Navigate to="/" replace />} />
      <Route path="/" element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="jerseys" element={<JerseysHome />} />
        <Route path="shoes" element={<ShoesHome />} />
        <Route path="clothes" element={<ClothesHome />} />
        <Route path="collection/:slug" element={<CollectionListing />} />
        <Route path="collections/:slug" element={<CollectionListing />} />
        <Route path="product/:slug" element={<ProductPage />} />
        {/* Protected Track Order & Orders Routes */}
        <Route
          path="track-order"
          element={
            <ProtectedRoute>
              <Orders />
            </ProtectedRoute>
          }
        />
        <Route
          path="track-order/:orderId"
          element={
            <ProtectedRoute>
              <Orders />
            </ProtectedRoute>
          }
        />
        <Route
          path="orders"
          element={
            <ProtectedRoute>
              <Orders />
            </ProtectedRoute>
          }
        />
        <Route
          path="orders/:orderId"
          element={
            <ProtectedRoute>
              <Orders />
            </ProtectedRoute>
          }
        />
        <Route
          path="profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="profile/:section"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />
        {/* Authentication Routes */}
        <Route path="login" element={<Login />} />
        <Route path="signup" element={<Signup />} />
        <Route path="register" element={<Navigate to="/signup" replace />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="wishlist" element={<Wishlist />} />
        <Route path="cart" element={<Navigate to="/checkout" replace />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="checkout/return" element={<PaymentReturn />} />
        <Route path="pay" element={<PaymentLink />} />
        <Route path="pay/:token" element={<PaymentLink />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
