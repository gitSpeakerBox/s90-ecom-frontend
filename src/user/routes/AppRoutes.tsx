import { Routes, Route, Navigate } from 'react-router-dom'
import { Layout } from '../components/layout/Layout'
import { Landing } from '../pages/home/Landing'
import { JerseysHome } from '../pages/home/JerseysHome'
import { ShoesHome } from '../pages/home/ShoesHome'
import { ClothesHome } from '../pages/home/ClothesHome'
import { CollectionListing } from '../pages/catalog/CollectionListing'
import { ProductPage } from '../pages/catalog/ProductPage/ProductPage'
import { Orders } from '../pages/account/Orders/Orders'
import { Profile } from '../pages/account/Profile/Profile'
import { Login } from '../pages/auth/Login'
import { Signup } from '../pages/auth/Signup'
import { ForgotPassword } from '../pages/auth/ForgotPassword'
import { Wishlist } from '../pages/account/Wishlist'
import { Checkout } from '../pages/checkout/Checkout'
import { NotFound } from '../pages/errors/NotFound'
import { AccountBlocked } from '../pages/errors/AccountBlocked'
import { PaymentLink } from '../pages/payment/PaymentLink'
import { useAuth } from '../context/AuthContext'
import { ProtectedRoute } from './ProtectedRoute'

/** Address of the account-blocked page. */
const BLOCKED_PATH = '/account-blocked'

export const AppRoutes = () => {
  const { status } = useAuth()

  // A blocked account sees only the blocked page, on every route and after a refresh
  // (the server keeps answering ACCOUNT_BLOCKED for this browser's session).
  if (status === 'blocked') {
    return (
      <Routes>
        <Route path={BLOCKED_PATH} element={<AccountBlocked />} />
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
        <Route path="pay/:token" element={<PaymentLink />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
