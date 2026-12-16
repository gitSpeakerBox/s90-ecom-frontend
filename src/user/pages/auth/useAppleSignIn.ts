import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useLocale } from '../../context/LocaleContext'
import { authService, followUpOf, toAuthError } from '../../services/authService'

interface UseAppleSignInOptions {
  /** Where to go after signing in (the page the customer came from). */
  returnTo: string
  /** Signed in: go to this path. */
  onSignedIn: (path: string) => void
  /** A new attempt starts: clear the page's other messages. */
  onStart?: () => void
}

/**
 * Apple sign-in for the Login and Sign-up pages: starts the popup / redirect,
 * finishes a redirect when the customer comes back from Apple, and keeps the
 * loading state and the Apple error message. The session, the signed-in user
 * and any follow-up step (name / password) live in the existing AuthContext.
 */
export function useAppleSignIn({ returnTo, onSignedIn, onStart }: UseAppleSignInOptions) {
  const { loginWithApple, completeAppleRedirect } = useAuth()
  const { t } = useLocale()
  // Returning from Apple's page: busy from the first render until the result is read.
  const [isAppleLoading, setIsAppleLoading] = useState(() => authService.hasAppleRedirect())
  const [appleError, setAppleError] = useState<string | null>(null)
  const busy = useRef(false)
  const onSignedInRef = useRef(onSignedIn)
  onSignedInRef.current = onSignedIn

  const showError = (err: unknown) => {
    // A follow-up step (name / password) is shown instead of an error.
    if (followUpOf(err)) return
    const message = toAuthError(err).message
    setAppleError(message || t('auth.errors.apple.failed', { defaultValue: 'Apple sign-in failed. Please try again.' }))
  }

  // Finish a redirect sign-in once, when the page loads after Apple sends the customer back.
  useEffect(() => {
    if (!authService.hasAppleRedirect()) return
    let active = true
    busy.current = true
    completeAppleRedirect()
      .then((result) => {
        if (active && result) onSignedInRef.current(result.returnTo)
      })
      .catch((err: unknown) => {
        if (active) showError(err)
      })
      .finally(() => {
        busy.current = false
        if (active) setIsAppleLoading(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per page load
  }, [completeAppleRedirect])

  const startAppleSignIn = async () => {
    // One request at a time (double clicks, or a click while a redirect is being read).
    if (busy.current) return
    busy.current = true
    setAppleError(null)
    onStart?.()
    setIsAppleLoading(true)
    try {
      const user = await loginWithApple(returnTo)
      // null: the page is going to Apple; keep the loading state until it leaves.
      if (user) onSignedInRef.current(returnTo)
      else return
    } catch (err) {
      showError(err)
    } finally {
      busy.current = false
    }
    setIsAppleLoading(false)
  }

  return { isAppleLoading, appleError, startAppleSignIn, clearAppleError: () => setAppleError(null) }
}
