import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  connectAuthEmulator,
  deleteUser,
  getAuth,
  getRedirectResult,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { Firestore, connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import type { Language } from './i18n';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface AuthUserSummary {
  uid: string;
  email: string;
  displayName: string;
}

export interface FormattedAuthError {
  message: string | null;
  canRetry: boolean;
  code?: string | null;
}

export const POPUP_REDIRECT_FALLBACK_CODES: ReadonlySet<string> = new Set([
  'auth/popup-blocked',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/operation-not-supported-in-this-environment',
]);

const IN_APP_BROWSER_TOKENS = ['FBAN', 'FBAV', 'Instagram', 'Line', 'WhatsApp'] as const;

function readEnv(key: string): string {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    return (env?.[key] ?? '').trim();
  } catch {
    return '';
  }
}

export function resolveFirebaseAuthDomain(
  envAuthDomain: string,
  hostname?: string,
): string {
  const cleanEnv = envAuthDomain.trim();
  const host = (
    hostname !== undefined
      ? hostname
      : typeof window !== 'undefined'
        ? window.location?.hostname ?? ''
        : ''
  )
    .trim()
    .toLowerCase();

  // Keep localhost / loopback using the configured Firebase authDomain for local dev & tests.
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
    return cleanEnv;
  }
  // In production on Firebase Hosting (*.web.app), use the hosting domain as authDomain so
  // signInWithRedirect stays same-origin and works on mobile Safari / modern Chrome.
  if (host.endsWith('.web.app')) {
    return host;
  }
  return cleanEnv || host;
}

export function getFirebaseConfig(): FirebaseWebConfig {
  return {
    apiKey: readEnv('VITE_FIREBASE_API_KEY'),
    authDomain: resolveFirebaseAuthDomain(readEnv('VITE_FIREBASE_AUTH_DOMAIN')),
    projectId: readEnv('VITE_FIREBASE_PROJECT_ID') || 'roundone-ai-live',
    appId: readEnv('VITE_FIREBASE_APP_ID'),
  };
}

export function isFirebaseConfigured(config: FirebaseWebConfig = getFirebaseConfig()): boolean {
  return Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
}

export function isInAppBrowser(userAgent?: string): boolean {
  const ua =
    userAgent !== undefined
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent ?? ''
        : '';
  if (!ua) return false;
  return IN_APP_BROWSER_TOKENS.some((token) => ua.includes(token));
}

export function extractFirebaseAuthErrorCode(err: unknown): string | null {
  if (!err) return null;
  if (typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code.trim();
  }
  const msg = typeof err === 'string' ? err : err instanceof Error ? err.message : '';
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i) || msg.match(/\b(auth\/[a-z0-9-]+)\b/i);
  return match ? match[1].toLowerCase() : null;
}

export function formatFirebaseAuthError(
  err: unknown,
  language: Language = 'en',
): FormattedAuthError {
  const code = extractFirebaseAuthErrorCode(err);

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/user-cancelled'
  ) {
    return { message: null, canRetry: false };
  }

  if (code === 'auth/popup-blocked') {
    return {
      message:
        language === 'ta'
          ? 'இந்தப் பக்கத்தை Chrome அல்லது Safari-இல் திறந்து மீண்டும் முயற்சிக்கவும்.'
          : 'Open this page in Chrome or Safari and try again.',
      canRetry: true,
      code,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      message:
        language === 'ta'
          ? 'இணைய இணைப்பு இல்லை. உங்கள் நெட்வொர்க்கைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.'
          : 'Network error. Check your internet connection and try again.',
      canRetry: true,
      code,
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      message:
        language === 'ta'
          ? 'இந்த தளத்தில் உள்நுழைய இன்னும் அனுமதி இல்லை. ஆதரவு குழுவைத் தொடர்பு கொள்ளவும்.'
          : 'This site is not allowed to sign in yet. Contact support.',
      canRetry: false,
      code,
    };
  }

  if (code === 'auth/invalid-email') {
    return {
      message:
        language === 'ta'
          ? 'சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்.'
          : 'Please enter a valid email address.',
      canRetry: true,
      code,
    };
  }

  if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
    return {
      message:
        language === 'ta'
          ? 'இந்த உள்நுழைவு இணைப்பு காலாவதியாகிவிட்டது. புதிய இணைப்பை அனுப்பவும்.'
          : 'This sign-in link has expired or was already used. Request a new link.',
      canRetry: true,
      code,
    };
  }

  return {
    message:
      language === 'ta'
        ? 'உள்நுழைய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        : 'Sign-in did not complete. Please try again.',
    canRetry: true,
    code,
  };
}

export function getFirebaseApp(): FirebaseApp | null {
  const cfg = getFirebaseConfig();
  if (!isFirebaseConfigured(cfg)) return null;
  if (getApps().length > 0) return getApp();
  return initializeApp(cfg);
}

let authEmulatorConnected = false;
let firestoreEmulatorConnected = false;

function shouldUseLocalEmulators(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location?.hostname ?? '';
  if (host !== 'localhost' && host !== '127.0.0.1') return false;
  try {
    return new URLSearchParams(window.location.search).get('emulators') === '1';
  } catch {
    return false;
  }
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  const auth = getAuth(app);
  if (!authEmulatorConnected && shouldUseLocalEmulators()) {
    try {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      authEmulatorConnected = true;
    } catch {
      // ignore if already connected
    }
  }
  return auth;
}

export function getFirestoreDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  const db = getFirestore(app);
  if (!firestoreEmulatorConnected && shouldUseLocalEmulators()) {
    try {
      connectFirestoreEmulator(db, '127.0.0.1', 8080);
      firestoreEmulatorConnected = true;
    } catch {
      // ignore if already connected
    }
  }
  return db;
}

export function toAuthUserSummary(user: User | null): AuthUserSummary | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: (user.email ?? '').trim().toLowerCase(),
    displayName: (user.displayName ?? '').trim(),
  };
}

export interface GoogleSignInDeps {
  auth?: Auth | null;
  popupFn?: typeof signInWithPopup;
  redirectFn?: typeof signInWithRedirect;
  redirectResultFn?: typeof getRedirectResult;
}

export async function signInWithGoogle(
  deps: GoogleSignInDeps = {},
): Promise<AuthUserSummary | null> {
  const auth = deps.auth !== undefined ? deps.auth : getFirebaseAuth();
  if (!auth) {
    throw new Error('Sign-in is not configured yet.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const popup = deps.popupFn ?? signInWithPopup;
  const redirect = deps.redirectFn ?? signInWithRedirect;

  try {
    const cred = await popup(auth, provider);
    const summary = toAuthUserSummary(cred.user);
    if (!summary) {
      throw new Error('Google sign-in did not return a user.');
    }
    return summary;
  } catch (err) {
    const code = extractFirebaseAuthErrorCode(err);
    if (code && POPUP_REDIRECT_FALLBACK_CODES.has(code)) {
      await redirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signInWithGoogleRedirect(
  deps: Pick<GoogleSignInDeps, 'auth' | 'redirectFn'> = {},
): Promise<void> {
  const auth = deps.auth !== undefined ? deps.auth : getFirebaseAuth();
  if (!auth) {
    throw new Error('Sign-in is not configured yet.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const redirect = deps.redirectFn ?? signInWithRedirect;
  await redirect(auth, provider);
}

let redirectResultPromise: Promise<AuthUserSummary | null> | null = null;

export function resetRedirectResultCacheForTests(): void {
  redirectResultPromise = null;
}

export async function completeGoogleRedirectSignIn(
  deps: Pick<GoogleSignInDeps, 'auth' | 'redirectResultFn'> = {},
): Promise<AuthUserSummary | null> {
  const useCustomDeps = deps.auth !== undefined || deps.redirectResultFn !== undefined;
  if (!useCustomDeps && redirectResultPromise) {
    return redirectResultPromise;
  }

  const run = async (): Promise<AuthUserSummary | null> => {
    const auth = deps.auth !== undefined ? deps.auth : getFirebaseAuth();
    if (!auth) return null;
    const getResult = deps.redirectResultFn ?? getRedirectResult;
    const cred = await getResult(auth);
    return toAuthUserSummary(cred?.user ?? null);
  };

  if (useCustomDeps) {
    return run();
  }

  redirectResultPromise = run();
  return redirectResultPromise;
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (auth) {
    await signOut(auth);
  }
}

export async function deleteCurrentAuthUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) return;
  await deleteUser(auth.currentUser);
}

export function subscribeToAuthState(
  callback: (user: AuthUserSummary | null) => void,
): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    callback(null);
    return () => undefined;
  }
  return onAuthStateChanged(auth, (user) => {
    callback(toAuthUserSummary(user));
  });
}

// ---------------------------------------------------------------------------
// Passwordless Email Link Sign-In & Pre-Sign-In Role Choice (Marketplace v3 Part 1)
// ---------------------------------------------------------------------------
export const EMAIL_LINK_STORAGE_KEY = 'roundone_email_link_signin_v1';
export const PENDING_AUTH_ROLE_STORAGE_KEY = 'roundone_pending_auth_role_v1';

export type PendingAuthRole = 'boxer' | 'coach';

export function savePendingAuthRole(role: PendingAuthRole): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PENDING_AUTH_ROLE_STORAGE_KEY, role);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadPendingAuthRole(): PendingAuthRole | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const val = window.localStorage.getItem(PENDING_AUTH_ROLE_STORAGE_KEY);
      if (val === 'boxer' || val === 'coach') return val;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function clearPendingAuthRole(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(PENDING_AUTH_ROLE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface EmailLinkDeps {
  auth?: Auth | null;
  sendFn?: typeof sendSignInLinkToEmail;
  isLinkFn?: typeof isSignInWithEmailLink;
  signInFn?: typeof signInWithEmailLink;
  continueUrl?: string;
}

export async function sendEmailSignInLink(
  email: string,
  deps: Pick<EmailLinkDeps, 'auth' | 'sendFn' | 'continueUrl'> = {},
): Promise<string> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw Object.assign(new Error('Invalid email address.'), { code: 'auth/invalid-email' });
  }
  const auth = deps.auth !== undefined ? deps.auth : getFirebaseAuth();
  if (!auth) {
    throw new Error('Sign-in is not configured yet.');
  }
  const continueUrl =
    deps.continueUrl ??
    (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : 'https://roundone.app');
  const send = deps.sendFn ?? sendSignInLinkToEmail;
  await send(auth, cleanEmail, {
    url: continueUrl,
    handleCodeInApp: true,
  });
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
    }
  } catch {
    // ignore storage errors
  }
  return cleanEmail;
}

export type CompleteEmailLinkResult =
  | { status: 'not_a_link' }
  | { status: 'needs_email' }
  | { status: 'signed_in'; user: AuthUserSummary };

export async function completeEmailLinkSignIn(
  emailOverride?: string,
  href?: string,
  deps: Pick<EmailLinkDeps, 'auth' | 'isLinkFn' | 'signInFn'> = {},
): Promise<CompleteEmailLinkResult> {
  const auth = deps.auth !== undefined ? deps.auth : getFirebaseAuth();
  if (!auth) return { status: 'not_a_link' };
  const linkUrl = href ?? (typeof window !== 'undefined' ? window.location.href : '');
  if (!linkUrl) return { status: 'not_a_link' };
  const isLink = deps.isLinkFn ?? isSignInWithEmailLink;
  if (!isLink(auth, linkUrl)) {
    return { status: 'not_a_link' };
  }

  let storedEmail: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      storedEmail = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY);
    }
  } catch {
    storedEmail = null;
  }

  const cleanEmail = (emailOverride ?? storedEmail ?? '').trim().toLowerCase();
  if (!cleanEmail) {
    return { status: 'needs_email' };
  }

  const signIn = deps.signInFn ?? signInWithEmailLink;
  const cred = await signIn(auth, cleanEmail, linkUrl);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  const summary = toAuthUserSummary(cred.user);
  if (!summary) {
    throw new Error('Email link sign-in did not return a user.');
  }
  return { status: 'signed_in', user: summary };
}
