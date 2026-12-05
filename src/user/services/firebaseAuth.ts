/**
 * Firebase for customer identity only (Google account or phone number).
 *
 * Firebase proves who the customer is and hands back a short-lived ID token;
 * the S90 SPORT server checks that token and starts its own HttpOnly cookie
 * session (POST /api/auth/firebase). Firebase itself keeps nothing:
 * - in-memory persistence (nothing in localStorage / IndexedDB), and
 * - an immediate Firebase sign-out once the token has been read,
 * so the server session stays the only source of truth.
 *
 * The SDK is loaded on demand (Google button / "Send code"), keeping it out of
 * the main bundle. Configuration: VITE_FIREBASE_* (see .env.example).
 */

import type { Auth, ConfirmationResult, RecaptchaVerifier } from 'firebase/auth'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
}

/** Development only: Firebase Auth emulator (e.g. http://127.0.0.1:9099). Ignored in production builds. */
const EMULATOR_URL = import.meta.env.DEV ? (import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL as string | undefined) : undefined

export const isFirebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId)

/** Error with a Firebase-style code (`auth/...`), translated by authService. */
export class FirebaseAuthFailure extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.name = 'FirebaseAuthFailure'
    this.code = code
  }
}

type AuthModule = typeof import('firebase/auth')
let loading: Promise<{ auth: Auth; mod: AuthModule }> | null = null

async function load(language: string): Promise<{ auth: Auth; mod: AuthModule }> {
  if (!isFirebaseConfigured) throw new FirebaseAuthFailure('auth/not-configured')
  loading ??= (async () => {
    const [{ initializeApp }, mod] = await Promise.all([import('firebase/app'), import('firebase/auth')])
    const app = initializeApp(config, 's90-customer-auth')
    const auth = mod.initializeAuth(app, {
      persistence: mod.inMemoryPersistence,
      popupRedirectResolver: mod.browserPopupRedirectResolver,
    })
    if (EMULATOR_URL) mod.connectAuthEmulator(auth, EMULATOR_URL, { disableWarnings: true })
    return { auth, mod }
  })()
  try {
    const loaded = await loading
    // SMS text and Google screens in the site language.
    loaded.auth.languageCode = language
    return loaded
  } catch (err) {
    loading = null
    throw err instanceof FirebaseAuthFailure ? err : new FirebaseAuthFailure('auth/network-request-failed')
  }
}

/** Reads the ID token and ends the Firebase sign-in at once (the server session takes over). */
async function takeIdToken(auth: Auth, mod: AuthModule): Promise<string> {
  const user = auth.currentUser
  if (!user) throw new FirebaseAuthFailure('auth/internal-error')
  try {
    return await user.getIdToken()
  } finally {
    await mod.signOut(auth).catch(() => undefined)
  }
}

/* ───────────── Google ───────────── */

export async function googleIdToken(language: string): Promise<string> {
  const { auth, mod } = await load(language)
  const provider = new mod.GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  await mod.signInWithPopup(auth, provider)
  return takeIdToken(auth, mod)
}

/* ───────────── Phone (SMS code) ───────────── */

let verifier: RecaptchaVerifier | null = null
let verifierHost: HTMLElement | null = null
/**
 * The code request in progress for this page (memory only, never stored).
 * `checking` is the code check under way, so a second submit of the same form
 * waits for it instead of re-using a confirmation Firebase has already spent.
 */
let pendingCode: { phoneNumber: string; confirmation: ConfirmationResult; checking?: Promise<string> } | null = null

function clearVerifier(): void {
  verifier?.clear()
  verifier = null
  verifierHost?.remove()
  verifierHost = null
}

/**
 * Sends a verification code by SMS. An invisible reCAPTCHA (Firebase's abuse
 * protection) runs first; a fresh one is used for every send / resend.
 */
export async function sendPhoneCode(phoneNumber: string, language: string): Promise<void> {
  const { auth, mod } = await load(language)
  clearVerifier()
  pendingCode = null
  verifierHost = document.createElement('div')
  verifierHost.className = 's90-recaptcha'
  document.body.appendChild(verifierHost)
  verifier = new mod.RecaptchaVerifier(auth, verifierHost, { size: 'invisible' })
  try {
    const confirmation = await mod.signInWithPhoneNumber(auth, phoneNumber, verifier)
    pendingCode = { phoneNumber, confirmation }
  } catch (err) {
    clearVerifier()
    throw err
  }
}

/** Whether a code was requested for this number and can still be checked. */
export function hasPendingPhoneCode(phoneNumber: string): boolean {
  return pendingCode?.phoneNumber === phoneNumber
}

/** Checks the SMS code for the number it was sent to and returns the ID token. */
export async function confirmPhoneCode(phoneNumber: string, code: string, language: string): Promise<string> {
  const { auth, mod } = await load(language)
  // No code was sent to this number in this page (reload, or the number was changed).
  if (!pendingCode || pendingCode.phoneNumber !== phoneNumber) throw new FirebaseAuthFailure('auth/missing-verification-id')
  const current = pendingCode
  current.checking ??= (async () => {
    try {
      await current.confirmation.confirm(code)
    } catch (err) {
      // Wrong or expired code: the same confirmation can be tried again.
      current.checking = undefined
      throw err
    }
    // Accepted: Firebase will not accept this confirmation again.
    if (pendingCode === current) {
      pendingCode = null
      clearVerifier()
    }
    return takeIdToken(auth, mod)
  })()
  return current.checking
}
