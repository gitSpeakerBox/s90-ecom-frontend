/* oxlint-disable react/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router-dom'
import {
  authService,
  followUpOf,
  toAuthError,
  type AuthUser,
  type FirebaseMethod,
  type OtpRequestResult,
  type SignInFollowUp,
} from '../services/authService'
import { onUnauthorized, setCsrfToken } from '../../shared/api/client'
import { useToast } from './ToastContext'

export interface User {
  id?: string
  name: string
  email?: string
  phone?: string
  dialCode?: string
  firstName?: string
  lastName?: string
  photoURL?: string
}

/**
 * `restoring` while the server is asked whether a session exists (page load / refresh).
 * `blocked` when the server answers ACCOUNT_BLOCKED for this browser's session: the
 * storefront then shows only the account-blocked page (see AppRoutes).
 */
export type AuthStatus = 'restoring' | 'signedIn' | 'signedOut' | 'blocked'

/**
 * A Google / Apple / phone sign-in the server can finish once the customer adds one
 * detail: their name (new phone account) or the password of the existing
 * account with the same email / phone (to connect it).
 */
export interface PendingSignIn {
  step: SignInFollowUp
  method: FirebaseMethod
}

export interface AuthContextType {
  user: User | null
  status: AuthStatus
  /** Ends the session on the server. Never rejects: a failure is reported with a toast and the user stays signed in. */
  logout: () => Promise<void>
  /** Re-reads the signed-in user from the server (GET /api/auth/me), e.g. after the profile was updated. */
  refreshUser: () => Promise<void>
  loginWithEmail: (email: string, password: string) => Promise<User>
  loginWithPhone: (dialCode: string, phone: string, otp: string) => Promise<User>
  sendPhoneOtp: (dialCode: string, phone: string) => Promise<void>
  loginWithGoogle: () => Promise<User>
  /**
   * Apple sign-in. Resolves the user (popup), or null when the page is being sent
   * to Apple (redirect): completeAppleRedirect then finishes it on the way back.
   */
  loginWithApple: (returnTo: string) => Promise<User | null>
  /** Finishes an Apple redirect sign-in; null when this page load is not a return from Apple. */
  completeAppleRedirect: () => Promise<{ user: User; returnTo: string } | null>
  /** Set while a Google / phone sign-in waits for its follow-up step. */
  pendingSignIn: PendingSignIn | null
  completeSignIn: (details: { firstName?: string; lastName?: string; password?: string }) => Promise<User>
  cancelPendingSignIn: () => void
  signup: (data: {
    firstName: string
    lastName: string
    email: string
    dialCode: string
    phone: string
    password: string
  }) => Promise<User>
  sendPasswordResetEmail: (email: string) => Promise<{ success: boolean; message: string }>
  sendPasswordResetPhoneOtp: (dialCode: string, phone: string) => Promise<OtpRequestResult>
  verifyPasswordResetPhoneOtp: (
    dialCode: string,
    phone: string,
    otp: string
  ) => Promise<{ success: boolean; message: string }>
  resetPasswordWithPhoneOtp: (
    dialCode: string,
    phone: string,
    otp: string,
    newPassword: string
  ) => Promise<{ success: boolean; message: string }>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

/** Key used by the removed simulated sign-in; cleared so no stale "session" is kept. */
const LEGACY_SESSION_KEY = 's90_mock_user'
/** Re-check the session when the tab becomes visible again, at most this often. */
const REVALIDATE_MS = 60_000
/**
 * Re-check the session on navigation, at most this often (blocks apply without a
 * reload). A private request from a lost or blocked session is refused at once.
 */
const NAVIGATION_REVALIDATE_MS = 60_000

const mapAuthUser = (authUser: AuthUser): User => ({
  id: authUser.id,
  name: authUser.name,
  firstName: authUser.firstName,
  lastName: authUser.lastName,
  email: authUser.email,
  dialCode: authUser.dialCode,
  phone: authUser.phone,
  photoURL: authUser.photoURL,
})

/**
 * Customer session state. The signed-in user always comes from the server
 * (sign-in, registration or GET /api/auth/me) — never from browser storage.
 */
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const { showToast } = useToast()
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthStatus>('restoring')
  const [pendingSignIn, setPendingSignIn] = useState<PendingSignIn | null>(null)
  const lastCheck = useRef(0)
  const statusRef = useRef<AuthStatus>('restoring')
  statusRef.current = status
  const { pathname } = useLocation()

  const signedOut = useCallback(() => {
    setCsrfToken('customer', null)
    setUser(null)
    setStatus('signedOut')
  }, [])

  /** The server refused this browser's session because the account is blocked. */
  const blocked = useCallback(() => {
    setCsrfToken('customer', null)
    setUser(null)
    setStatus('blocked')
  }, [])

  /** Applies the server's answer to "who is signed in?" (cookie session). */
  const applySession = useCallback(
    (authUser: AuthUser | null) => {
      if (authUser) {
        setUser(mapAuthUser(authUser))
        setStatus('signedIn')
      } else {
        signedOut()
      }
    },
    [signedOut]
  )

  const applySessionError = useCallback(
    (err: unknown) => {
      // Blocked: the dedicated blocked page is shown. Server unreachable: nobody can be confirmed as signed in.
      if (toAuthError(err).code === 'ACCOUNT_BLOCKED') blocked()
      else signedOut()
    },
    [blocked, signedOut]
  )

  /** Asks the server who is signed in. */
  const restore = useCallback(async () => {
    lastCheck.current = Date.now()
    await authService.getSession().then(applySession, applySessionError)
  }, [applySession, applySessionError])

  // Timed re-checks (navigation, tab return) that coincide share one request.
  // refreshUser always asks again, so it never answers with an earlier state.
  const checking = useRef<Promise<void> | null>(null)
  const revalidate = useCallback(() => {
    checking.current ??= restore().finally(() => {
      checking.current = null
    })
  }, [restore])

  // Restore the session on page load / refresh.
  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_SESSION_KEY)
    } catch {
      // ignore
    }
    let active = true
    lastCheck.current = Date.now()
    authService.getSession().then(
      (authUser) => {
        if (active) applySession(authUser)
      },
      (err: unknown) => {
        if (active) applySessionError(err)
      }
    )
    return () => {
      active = false
    }
  }, [applySession, applySessionError])

  // Any customer API call that finds the session gone (expired, signed out
  // elsewhere) signs the user out here too; a signed-in account that was blocked
  // gets the blocked page. (A signed-out visitor whose sign-in is refused because
  // the account is blocked stays on the Login page, which shows the message.)
  useEffect(() => {
    onUnauthorized('customer', (error) => {
      if (error.code === 'ACCOUNT_BLOCKED' && statusRef.current !== 'signedOut') blocked()
      else signedOut()
    })
    return () => onUnauthorized('customer', null)
  }, [blocked, signedOut])

  // Moving to another page: re-check a signed-in (or blocked) session, so a block
  // or unblock made by the store takes effect without a reload.
  useEffect(() => {
    if (status !== 'signedIn' && status !== 'blocked') return
    if (Date.now() - lastCheck.current > NAVIGATION_REVALIDATE_MS) revalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on navigation only
  }, [pathname])

  // Returning to the tab: confirm the session is still valid (blocked, expired, signed out in another tab).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck.current > REVALIDATE_MS) revalidate()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [revalidate])

  const signedIn = useCallback((authUser: AuthUser): User => {
    const mapped = mapAuthUser(authUser)
    lastCheck.current = Date.now()
    setUser(mapped)
    setStatus('signedIn')
    return mapped
  }, [])

  const logout = useCallback(async () => {
    try {
      await authService.logout()
      signedOut()
    } catch (err) {
      const error = toAuthError(err)
      if (error.code === 'CSRF_TOKEN_INVALID') {
        // The page lost its CSRF token: re-read the session (recovers the token) and retry once.
        await restore()
        try {
          await authService.logout()
          signedOut()
          return
        } catch (retryErr) {
          showToast(toAuthError(retryErr).message, { type: 'error' })
          return
        }
      }
      showToast(error.message, { type: 'error' })
    }
  }, [restore, showToast, signedOut])

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<User> => signedIn(await authService.loginWithEmail(email, password)),
    [signedIn]
  )

  /** After a failed Google / Apple / phone step: remembers a follow-up request from the server for the page. */
  const notePending = useCallback((err: unknown) => {
    const step = followUpOf(err)
    const method = authService.pendingFirebaseMethod()
    // Still pending after a validation or network error: the same step stays on screen.
    setPendingSignIn((prev) => (step && method ? { step, method } : method ? prev : null))
  }, [])

  /** Runs a Google / Apple / phone sign-in step. */
  const firebaseStep = useCallback(
    async (run: () => Promise<AuthUser>): Promise<User> => {
      try {
        const authUser = await run()
        setPendingSignIn(null)
        return signedIn(authUser)
      } catch (err) {
        notePending(err)
        throw err
      }
    },
    [notePending, signedIn]
  )

  const loginWithPhone = useCallback(
    async (dialCode: string, phone: string, otp: string): Promise<User> =>
      firebaseStep(() => authService.verifyPhoneOtp(dialCode, phone, otp)),
    [firebaseStep]
  )

  const sendPhoneOtp = useCallback(async (dialCode: string, phone: string): Promise<void> => {
    await authService.sendPhoneOtp(dialCode, phone)
  }, [])

  const loginWithGoogle = useCallback(async (): Promise<User> => firebaseStep(() => authService.loginWithGoogle()), [firebaseStep])

  const loginWithApple = useCallback(
    async (returnTo: string): Promise<User | null> => {
      try {
        const authUser = await authService.loginWithApple(returnTo)
        if (!authUser) return null
        setPendingSignIn(null)
        return signedIn(authUser)
      } catch (err) {
        notePending(err)
        throw err
      }
    },
    [notePending, signedIn]
  )

  const completeAppleRedirect = useCallback(async (): Promise<{ user: User; returnTo: string } | null> => {
    try {
      const result = await authService.completeAppleRedirect()
      if (!result) return null
      setPendingSignIn(null)
      return { user: signedIn(result.user), returnTo: result.returnTo }
    } catch (err) {
      notePending(err)
      throw err
    }
  }, [notePending, signedIn])

  const completeSignIn = useCallback(
    async (details: { firstName?: string; lastName?: string; password?: string }): Promise<User> =>
      firebaseStep(() => authService.completeFirebaseSignIn(details)),
    [firebaseStep]
  )

  const cancelPendingSignIn = useCallback(() => {
    authService.cancelFirebaseSignIn()
    setPendingSignIn(null)
  }, [])

  const signup = useCallback(
    async (data: {
      firstName: string
      lastName: string
      email: string
      dialCode: string
      phone: string
      password: string
    }): Promise<User> => signedIn(await authService.signup(data)),
    [signedIn]
  )

  const sendPasswordResetEmail = useCallback(async (email: string) => {
    return authService.sendPasswordResetEmail(email)
  }, [])

  const sendPasswordResetPhoneOtp = useCallback(async (dialCode: string, phone: string) => {
    return authService.sendPasswordResetPhoneOtp(dialCode, phone)
  }, [])

  const verifyPasswordResetPhoneOtp = useCallback(
    async (dialCode: string, phone: string, otp: string) => {
      return authService.verifyPasswordResetPhoneOtp(dialCode, phone, otp)
    },
    []
  )

  const resetPasswordWithPhoneOtp = useCallback(
    async (dialCode: string, phone: string, otp: string, newPassword: string) => {
      return authService.resetPasswordWithPhoneOtp(dialCode, phone, otp, newPassword)
    },
    []
  )

  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        logout,
        refreshUser: restore,
        loginWithEmail,
        loginWithPhone,
        sendPhoneOtp,
        loginWithGoogle,
        loginWithApple,
        completeAppleRedirect,
        pendingSignIn,
        completeSignIn,
        cancelPendingSignIn,
        signup,
        sendPasswordResetEmail,
        sendPasswordResetPhoneOtp,
        verifyPasswordResetPhoneOtp,
        resetPasswordWithPhoneOtp,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
