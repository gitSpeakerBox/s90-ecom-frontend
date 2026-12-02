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
import { authService, toAuthError, type AuthUser, type OtpRequestResult } from '../services/authService'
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

/** `restoring` while the server is asked whether a session exists (page load / refresh). */
export type AuthStatus = 'restoring' | 'signedIn' | 'signedOut'

export interface AuthContextType {
  user: User | null
  status: AuthStatus
  /** Ends the session on the server. Never rejects: a failure is reported with a toast and the user stays signed in. */
  logout: () => Promise<void>
  loginWithEmail: (email: string, password: string) => Promise<User>
  loginWithPhone: (dialCode: string, phone: string, otp: string) => Promise<User>
  sendPhoneOtp: (dialCode: string, phone: string) => Promise<void>
  loginWithGoogle: () => Promise<User>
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
  const lastCheck = useRef(0)

  const signedOut = useCallback(() => {
    setCsrfToken('customer', null)
    setUser(null)
    setStatus('signedOut')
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
      const error = toAuthError(err)
      // Blocked (server ended the session) or server unreachable: nobody can be confirmed as signed in.
      signedOut()
      if (error.code === 'ACCOUNT_BLOCKED') showToast(error.message, { type: 'error' })
    },
    [showToast, signedOut]
  )

  /** Asks the server who is signed in. */
  const restore = useCallback(async () => {
    lastCheck.current = Date.now()
    await authService.getSession().then(applySession, applySessionError)
  }, [applySession, applySessionError])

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
  // elsewhere, account blocked) signs the user out here too.
  useEffect(() => {
    onUnauthorized('customer', (error) => {
      signedOut()
      if (error.code === 'ACCOUNT_BLOCKED') showToast(toAuthError(error).message, { type: 'error' })
    })
    return () => onUnauthorized('customer', null)
  }, [showToast, signedOut])

  // Returning to the tab: confirm the session is still valid (blocked, expired, signed out in another tab).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck.current > REVALIDATE_MS) void restore()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [restore])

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

  const loginWithPhone = useCallback(
    async (dialCode: string, phone: string, otp: string): Promise<User> =>
      signedIn(await authService.verifyPhoneOtp(dialCode, phone, otp)),
    [signedIn]
  )

  const sendPhoneOtp = useCallback(async (dialCode: string, phone: string): Promise<void> => {
    await authService.sendPhoneOtp(dialCode, phone)
  }, [])

  const loginWithGoogle = useCallback(async (): Promise<User> => signedIn(await authService.loginWithGoogle()), [signedIn])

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
        loginWithEmail,
        loginWithPhone,
        sendPhoneOtp,
        loginWithGoogle,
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
