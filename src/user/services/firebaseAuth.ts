/**
 * Firebase for customer identity only (Google account, Apple ID or phone number).
 *
 * Firebase proves who the customer is and hands back a short-lived ID token;
 * the S90 Stores server checks that token and starts its own HttpOnly cookie
 * session (POST /api/auth/firebase). Firebase itself keeps nothing:
 * - in-memory persistence (nothing in localStorage / IndexedDB), and
 * - an immediate Firebase sign-out once the token has been read,
 * so the server session stays the only source of truth.
 *
 * The SDK is loaded on demand (Google / Apple button / "Send code"), keeping it out of
 * the main bundle. Configuration: VITE_FIREBASE_* in the frontend `.env`.
 */

import type { Auth, ConfirmationResult, RecaptchaVerifier, UserCredential } from 'firebase/auth'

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

/* ───────────── Apple ───────────── */

/**
 * Apple sign-in through Firebase (provider `apple.com`, scopes email + name).
 * Apple's private key, Team ID, Key ID and Services ID live in the Firebase
 * console only; nothing secret is in this code or in VITE_* variables.
 *
 * A popup is used where it works; a full-page redirect where popups are
 * unreliable (home-screen web apps, in-app browsers) or unsupported. The
 * redirect marker below holds no secret: only where to go after sign-in.
 */

export interface AppleSignIn {
  idToken: string
  /** Apple sends the name on the first authorization only: a hint for a new account, never required. */
  firstName?: string
  lastName?: string
}

const APPLE_REDIRECT_KEY = 's90_apple_redirect'
/** A redirect older than this is not resumed (the server also refuses sign-ins older than 10 minutes). */
const APPLE_REDIRECT_MAX_AGE_MS = 15 * 60_000

function appleProvider(mod: AuthModule, language: string) {
  const provider = new mod.OAuthProvider('apple.com')
  provider.addScope('email')
  provider.addScope('name')
  provider.setCustomParameters({ locale: language === 'ar' ? 'ar' : 'en' })
  return provider
}

/** Popups are unreliable in home-screen web apps and in-app browsers (Instagram, Facebook, …). */
function prefersRedirect(): boolean {
  if (typeof window === 'undefined') return false
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true
  return standalone || /FBAN|FBAV|Instagram|Line\/|Snapchat|; wv\)/i.test(navigator.userAgent)
}

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : undefined

/** The name Apple shared, if any (first authorization only). Read defensively: it is optional. */
function appleName(credential: UserCredential): Pick<AppleSignIn, 'firstName' | 'lastName'> {
  // Firebase passes Apple's first-authorization name in the sign-in response, not on the user.
  const response = (credential as unknown as { _tokenResponse?: Record<string, unknown> })._tokenResponse
  const first = text(response?.firstName)
  const last = text(response?.lastName)
  if (first) return { firstName: first, ...(last ? { lastName: last } : {}) }
  const full = text(credential.user.displayName) ?? text(response?.displayName) ?? text(response?.fullName)
  if (!full) return {}
  const [firstName, ...rest] = full.split(/\s+/)
  return { firstName, ...(rest.length ? { lastName: rest.join(' ').slice(0, 80) } : {}) }
}

async function appleResult(auth: Auth, mod: AuthModule, credential: UserCredential): Promise<AppleSignIn> {
  const name = appleName(credential)
  return { idToken: await takeIdToken(auth, mod), ...name }
}

/** Only same-site paths are accepted as the destination after a redirect. */
function safeReturnPath(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : '/'
}

/**
 * Signs in with Apple. Resolves the sign-in (popup), or null when the page is
 * being sent to Apple (redirect): the result is then read by
 * `completeAppleRedirect` when the customer comes back.
 */
export async function appleSignIn(language: string, returnTo: string): Promise<AppleSignIn | null> {
  const { auth, mod } = await load(language)
  const provider = appleProvider(mod, language)
  if (!prefersRedirect()) {
    try {
      return await appleResult(auth, mod, await mod.signInWithPopup(auth, provider))
    } catch (err) {
      // This browser cannot open the popup at all: continue with a redirect.
      if ((err as { code?: unknown } | null)?.code !== 'auth/operation-not-supported-in-this-environment') throw err
    }
  }
  try {
    sessionStorage.setItem(APPLE_REDIRECT_KEY, JSON.stringify({ returnTo: safeReturnPath(returnTo), at: Date.now() }))
  } catch {
    throw new FirebaseAuthFailure('auth/web-storage-unsupported')
  }
  await mod.signInWithRedirect(auth, provider)
  return null
}

function readAppleRedirect(): { returnTo: string } | null {
  try {
    const raw = sessionStorage.getItem(APPLE_REDIRECT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { returnTo?: unknown; at?: unknown }
    if (typeof parsed.at !== 'number' || Date.now() - parsed.at > APPLE_REDIRECT_MAX_AGE_MS) {
      sessionStorage.removeItem(APPLE_REDIRECT_KEY)
      return null
    }
    return { returnTo: safeReturnPath(parsed.returnTo) }
  } catch {
    return null
  }
}

/** Whether this page was opened on the way back from Apple's sign-in page. */
export function hasAppleRedirect(): boolean {
  return readAppleRedirect() !== null
}

/**
 * Reads the result of an Apple redirect sign-in. Resolves null when no
 * redirect is waiting; rejects with `auth/user-cancelled` when the customer
 * came back without signing in.
 */
export async function completeAppleRedirect(language: string): Promise<{ signIn: AppleSignIn; returnTo: string } | null> {
  const pending = readAppleRedirect()
  if (!pending) return null
  try {
    sessionStorage.removeItem(APPLE_REDIRECT_KEY)
  } catch {
    // ignore
  }
  const { auth, mod } = await load(language)
  const credential = await mod.getRedirectResult(auth)
  if (!credential) throw new FirebaseAuthFailure('auth/user-cancelled')
  return { signIn: await appleResult(auth, mod, credential), returnTo: pending.returnTo }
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
