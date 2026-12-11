import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { errorMessage } from '../../../../shared/api/client'
import { ProfileApiUnavailable, profileService, type ApiProfile } from '../../../services/profileService'
import { fromApiProfile, fromSessionUser, type CustomerProfile } from './profile.model'

type LoadResult =
  | { key: number; kind: 'ready'; profile: CustomerProfile }
  /** The profile API is not on the server: the signed-in session user is shown instead. */
  | { key: number; kind: 'session' }
  | { key: number; kind: 'error'; message: string }

export type ProfileStatus = 'loading' | 'ready' | 'error'

/**
 * Profile page controller: loads the signed-in customer's own record from the
 * server (GET /api/account/profile, identified by the session cookie), keeps
 * it current after an update, and signs out.
 *
 * When the profile API is not available yet, the page shows the user the
 * server returned for this session (GET /api/auth/me, already loaded by
 * AuthContext) with editing turned off — never placeholder data.
 */
export function useProfile() {
  const { user, logout, refreshUser } = useAuth()
  const navigate = useNavigate()
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<LoadResult | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    profileService.fetchProfile(controller.signal).then(
      (api) => setResult({ key: reloadKey, kind: 'ready', profile: fromApiProfile(api) }),
      (err: unknown) => {
        if (controller.signal.aborted) return
        if (err instanceof ProfileApiUnavailable) setResult({ key: reloadKey, kind: 'session' })
        else setResult({ key: reloadKey, kind: 'error', message: errorMessage(err) })
      }
    )
    return () => controller.abort()
  }, [reloadKey])

  const current = result && result.key === reloadKey ? result : null

  const profile = useMemo<CustomerProfile | null>(() => {
    if (current?.kind === 'ready') return current.profile
    if (current?.kind === 'session' && user) return fromSessionUser(user)
    return null
  }, [current, user])

  const status: ProfileStatus = !current ? 'loading' : current.kind === 'error' ? 'error' : profile ? 'ready' : 'loading'

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  /** After a successful update: show the server's saved record and refresh the signed-in user (navbar initial). */
  const applyUpdatedProfile = useCallback(
    (api: ApiProfile) => {
      setResult({ key: reloadKey, kind: 'ready', profile: fromApiProfile(api) })
      void refreshUser()
    },
    [reloadKey, refreshUser]
  )

  // Resolved when the page unmounts (used by sign-out, below).
  const unmountedRef = useRef<(() => void) | null>(null)
  useEffect(() => () => unmountedRef.current?.(), [])

  /**
   * Goes to the home page first and ends the session once this protected page has
   * unmounted: signing out while it is still shown would make the route guard send the
   * visitor to the sign-in page. (Router navigations are transitions, so they render
   * after the sign-out state update otherwise.) A failed sign-out is reported by
   * AuthContext with a toast; the customer then stays signed in on the home page.
   */
  const signOut = useCallback(async () => {
    if (signingOut) return
    setSigningOut(true)
    const left = new Promise<void>((resolve) => {
      unmountedRef.current = resolve
      setTimeout(resolve, 2000)
    })
    navigate('/', { replace: true })
    await left
    await logout()
  }, [logout, navigate, signingOut])

  return {
    status,
    profile,
    error: current?.kind === 'error' ? current.message : null,
    retry,
    applyUpdatedProfile,
    signOut,
    signingOut,
  }
}
