/**
 * Authentication Service for S90 SPORT.
 *
 * Integration point for the backend authentication API (email + password,
 * phone OTP, Google sign-in, sign-up and password recovery). No backend is
 * connected yet, so there are no accounts and every call rejects with an
 * `auth/backend-unavailable` error instead of simulating a response. The
 * method signatures are kept so the pages and AuthContext work unchanged once
 * these functions call the real API.
 */

export interface AuthUser {
  id: string
  name: string
  firstName?: string
  lastName?: string
  email?: string
  dialCode?: string
  phone?: string
  photoURL?: string
}

/** Ways an account can sign in. */
export type SignInMethod = 'email' | 'phone' | 'google'

export class AuthError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'AuthError'
    this.code = code
  }
}

const UNAVAILABLE_MESSAGE =
  'Customer accounts are not available yet. Sign-in will be enabled once the S90 SPORT server is connected.'

/** Rejects every authentication request until the backend API is connected. */
function backendUnavailable(): never {
  throw new AuthError('auth/backend-unavailable', UNAVAILABLE_MESSAGE)
}

export interface OtpRequestResult {
  success: boolean
  message: string
}

export const authService = {
  /** Email and password sign-in. */
  async loginWithEmail(email: string, password: string): Promise<AuthUser> {
    void email
    void password
    return backendUnavailable()
  },

  /** Request a phone verification code (sent by the backend's SMS provider). */
  async sendPhoneOtp(dialCode: string, phone: string): Promise<OtpRequestResult> {
    void dialCode
    void phone
    return backendUnavailable()
  },

  /** Verify a phone code and sign in. */
  async verifyPhoneOtp(dialCode: string, phone: string, code: string): Promise<AuthUser> {
    void dialCode
    void phone
    void code
    return backendUnavailable()
  },

  /** Google sign-in (Google OAuth, verified by the backend). */
  async loginWithGoogle(): Promise<AuthUser> {
    return backendUnavailable()
  },

  /** Register a new account. */
  async signup(data: {
    firstName: string
    lastName: string
    email: string
    dialCode: string
    phone: string
    password: string
  }): Promise<AuthUser> {
    void data
    return backendUnavailable()
  },

  /** Request password reset instructions by email. */
  async sendPasswordResetEmail(email: string): Promise<{ success: boolean; message: string }> {
    void email
    return backendUnavailable()
  },

  /** Request a password reset code by phone. */
  async sendPasswordResetPhoneOtp(dialCode: string, phone: string): Promise<OtpRequestResult> {
    void dialCode
    void phone
    return backendUnavailable()
  },

  /** Verify a password reset code (step 2). */
  async verifyPasswordResetPhoneOtp(dialCode: string, phone: string, otp: string): Promise<{ success: boolean; message: string }> {
    void dialCode
    void phone
    void otp
    return backendUnavailable()
  },

  /** Set a new password with a verified phone code (step 3). */
  async resetPasswordWithPhoneOtp(
    dialCode: string,
    phone: string,
    otp: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    void dialCode
    void phone
    void otp
    void newPassword
    return backendUnavailable()
  },
}

/** Account as listed in Admin › Users: public fields plus its linked sign-in methods. */
export interface AdminAccountRecord extends AuthUser {
  signInMethods: SignInMethod[]
}

/** Registered customer accounts for Admin › Users. Empty until the backend is connected. */
export function listAccountsWithSignIn(): AdminAccountRecord[] {
  return []
}
