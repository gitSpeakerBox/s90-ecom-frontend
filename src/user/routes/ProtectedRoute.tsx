import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { PageLoading } from '../components/common/PageLoading'

export interface ProtectedRouteProps {
  children: ReactNode
}

/**
 * Route wrapper that ensures only authenticated users can access the route.
 * Redirects unauthenticated users to /login, preserving the requested destination
 * in location state so they are automatically returned upon successful login.
 * While the session is being restored from the server (page load / refresh)
 * the page placeholder is shown (no page content, no redirect yet), so a
 * signed-in customer is not bounced to /login.
 * The server still checks the session on every customer API call.
 */
export const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { user, status } = useAuth()
  const location = useLocation()

  if (status === 'restoring') return <PageLoading />

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname + location.search }}
        replace
      />
    )
  }

  return <>{children}</>
}
