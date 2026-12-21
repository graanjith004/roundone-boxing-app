import { FirebaseApp, deleteApp, initializeApp } from 'firebase/app';
import {
  Auth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import {
  Firestore,
  connectFirestoreEmulator,
  getFirestore,
  terminate,
} from 'firebase/firestore';
import type { AuthUserSummary } from '../../src/lib/firebase';
import { StoreBackend, createFirestoreStoreBackend } from '../../src/lib/firestoreStore';

export const EMULATOR_PROJECT_ID = 'demo-roundone';
export const AUTH_EMULATOR_URL = 'http://127.0.0.1:9099';
export const FIRESTORE_EMULATOR_HOST = '127.0.0.1';
export const FIRESTORE_EMULATOR_PORT = 8080;

export interface PersonaClient {
  name: string;
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  uid: string;
  email: string;
  displayName: string;
  authSummary: AuthUserSummary;
  backend: StoreBackend;
}

const activeClients: PersonaClient[] = [];
let appCounter = 0;

export async function clearEmulatorData(): Promise<void> {
  const fsRes = await fetch(
    `http://${FIRESTORE_EMULATOR_HOST}:${FIRESTORE_EMULATOR_PORT}/emulator/v1/projects/${EMULATOR_PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
  if (!fsRes.ok) {
    throw new Error(`Failed to clear Firestore emulator: ${fsRes.status} ${await fsRes.text()}`);
  }
  const authRes = await fetch(
    `${AUTH_EMULATOR_URL}/emulator/v1/projects/${EMULATOR_PROJECT_ID}/accounts`,
    { method: 'DELETE' },
  );
  if (!authRes.ok) {
    throw new Error(`Failed to clear Auth emulator: ${authRes.status} ${await authRes.text()}`);
  }
}

export async function cleanupPersonaClients(): Promise<void> {
  const list = activeClients.splice(0, activeClients.length);
  for (const client of list) {
    await terminate(client.db).catch(() => undefined);
    await deleteApp(client.app).catch(() => undefined);
  }
}

export async function createPersonaClient(
  name: string,
  email: string,
  displayName: string,
  password = 'Password123!',
): Promise<PersonaClient> {
  appCounter += 1;
  const appName = `persona-${name}-${appCounter}`;
  const app = initializeApp(
    {
      apiKey: 'demo-api-key',
      authDomain: `${EMULATOR_PROJECT_ID}.firebaseapp.com`,
      projectId: EMULATOR_PROJECT_ID,
      appId: '1:123456:web:demo',
    },
    appName,
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, AUTH_EMULATOR_URL, { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, FIRESTORE_EMULATOR_HOST, FIRESTORE_EMULATOR_PORT);

  let cred;
  try {
    cred = await createUserWithEmailAndPassword(auth, email, password);
  } catch {
    cred = await signInWithEmailAndPassword(auth, email, password);
  }
  if (displayName && cred.user.displayName !== displayName) {
    await updateProfile(cred.user, { displayName });
  }
  const cleanEmail = (cred.user.email ?? email).trim().toLowerCase();
  const client: PersonaClient = {
    name,
    app,
    auth,
    db,
    uid: cred.user.uid,
    email: cleanEmail,
    displayName,
    authSummary: {
      uid: cred.user.uid,
      email: cleanEmail,
      displayName,
    },
    backend: createFirestoreStoreBackend(db),
  };
  activeClients.push(client);
  return client;
}

type FirestoreRestValue =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields: Record<string, FirestoreRestValue> } };

function toFirestoreValue(val: unknown): FirestoreRestValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export async function writeDocAsOwner(
  docPath: string,
  data: Record<string, unknown>,
): Promise<void> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  const url = `http://${FIRESTORE_EMULATOR_HOST}:${FIRESTORE_EMULATOR_PORT}/v1/projects/${EMULATOR_PROJECT_ID}/databases/(default)/documents/${docPath}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner',
    },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) {
    throw new Error(`Owner write failed for ${docPath}: ${res.status} ${await res.text()}`);
  }
}

export async function seedAdminDocAsOwner(uid: string): Promise<void> {
  await writeDocAsOwner(`admins/${uid}`, { uid, active: true });
}

export async function approveClubAsOwner(club: Record<string, unknown> & { id: string }): Promise<void> {
  await writeDocAsOwner(`clubs/${club.id}`, { ...club, status: 'active', pilotApproved: true });
}
