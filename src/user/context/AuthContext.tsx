/* oxlint-disable react/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react'
import { authService, type AuthUser, type OtpRequestResult } from '../services/authService'
import { isAccountBlocked, subscribeAccountAccess } from '../../shared/services/accountAccess'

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

export interface AuthContextType {
  user: User | null
  logout: () => void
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

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  // No session is restored from browser storage: a signed-in user only comes
  // from a successful authService call (the backend, once connected).
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_SESSION_KEY)
    } catch {
      // ignore
    }
  }, [])

  // End the session immediately if the signed-in account gets blocked.
  useEffect(
    () =>
      subscribeAccountAccess(() => {
        setUser((current) => (current && isAccountBlocked(current.id) ? null : current))
      }),
    []
  )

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

  const logout = useCallback(() => {
    setUser(null)
  }, [])

  const loginWithEmail = useCallback(async (email: string, password: string): Promise<User> => {
    const authUser = await authService.loginWithEmail(email, password)
    const mapped = mapAuthUser(authUser)
    setUser(mapped)
    return mapped
  }, [])

  const loginWithPhone = useCallback(
    async (dialCode: string, phone: string, otp: string): Promise<User> => {
      const authUser = await authService.verifyPhoneOtp(dialCode, phone, otp)
      const mapped = mapAuthUser(authUser)
      setUser(mapped)
      return mapped
    },
    []
  )

  const sendPhoneOtp = useCallback(async (dialCode: string, phone: string): Promise<void> => {
    await authService.sendPhoneOtp(dialCode, phone)
  }, [])

  const loginWithGoogle = useCallback(async (): Promise<User> => {
    const authUser = await authService.loginWithGoogle()
    const mapped = mapAuthUser(authUser)
    setUser(mapped)
    return mapped
  }, [])

  const signup = useCallback(
    async (data: {
      firstName: string
      lastName: string
      email: string
      dialCode: string
      phone: string
      password: string
    }): Promise<User> => {
      const authUser = await authService.signup(data)
      const mapped = mapAuthUser(authUser)
      setUser(mapped)
      return mapped
    },
    []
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
