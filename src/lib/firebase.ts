import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';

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

function readEnv(key: string): string {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    return (env?.[key] ?? '').trim();
  } catch {
    return '';
  }
}

export function getFirebaseConfig(): FirebaseWebConfig {
  return {
    apiKey: readEnv('VITE_FIREBASE_API_KEY'),
    authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: readEnv('VITE_FIREBASE_PROJECT_ID') || 'roundone-ai-live',
    appId: readEnv('VITE_FIREBASE_APP_ID'),
  };
}

export function isFirebaseConfigured(config: FirebaseWebConfig = getFirebaseConfig()): boolean {
  return Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
}

export function getLimitlessOwnerEmails(rawOverride?: string): string[] {
  const raw = rawOverride ?? readEnv('VITE_LIMITLESS_OWNER_EMAILS');
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@')),
    ),
  );
}

export function isLimitlessOwnerEmail(
  email: string | null | undefined,
  rawOverride?: string,
): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return getLimitlessOwnerEmails(rawOverride).includes(normalized);
}

export function getFirebaseApp(): FirebaseApp | null {
  const cfg = getFirebaseConfig();
  if (!isFirebaseConfigured(cfg)) return null;
  if (getApps().length > 0) return getApp();
  return initializeApp(cfg);
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  return app ? getAuth(app) : null;
}

export function getFirestoreDb(): Firestore | null {
  const app = getFirebaseApp();
  return app ? getFirestore(app) : null;
}

export function toAuthUserSummary(user: User | null): AuthUserSummary | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: (user.email ?? '').trim().toLowerCase(),
    displayName: (user.displayName ?? '').trim(),
  };
}

export async function signInWithGoogle(): Promise<AuthUserSummary> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error(
      'Firebase Auth is not configured. Copy .env.example to .env and fill in VITE_FIREBASE_* values.',
    );
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const summary = toAuthUserSummary(cred.user);
  if (!summary) {
    throw new Error('Google sign-in did not return a user.');
  }
  return summary;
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
