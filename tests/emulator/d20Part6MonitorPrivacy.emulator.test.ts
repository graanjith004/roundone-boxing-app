import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  type Firestore,
} from 'firebase/firestore';

const PROJECT_ID = 'demo-roundone';
const FIRESTORE_REST = `http://127.0.0.1:8080/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

async function clearEmulatorData(): Promise<void> {
  await fetch(FIRESTORE_REST, { method: 'DELETE' });
}

async function seedDocAsAdmin(path: string, fields: Record<string, unknown>): Promise<void> {
  const toFsVal = (v: unknown): unknown => {
    if (v === null) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === 'string') return { stringValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsVal) } };
    if (typeof v === 'object') {
      const m: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) m[k] = toFsVal(val);
      return { mapValue: { fields: m } };
    }
    return { stringValue: String(v) };
  };
  const fsFields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) fsFields[k] = toFsVal(v);
  const res = await fetch(
    `http://127.0.0.1:8080/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields: fsFields }),
    },
  );
  if (!res.ok) throw new Error(`Admin seed failed for ${path}: ${res.status} ${await res.text()}`);
}

describe('d20 Part 6: Student Progress Summary & Coach Privacy Rules (Emulator)', () => {
  const apps: FirebaseApp[] = [];

  async function makeClient(tag: string): Promise<{ uid: string; db: Firestore; auth: Auth }> {
    const app = initializeApp(
      { apiKey: 'demo-key', authDomain: `${PROJECT_ID}.firebaseapp.com`, projectId: PROJECT_ID },
      `d20p6-${tag}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    apps.push(app);
    const auth = getAuth(app);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    const cred = await createUserWithEmailAndPassword(
      auth,
      `${tag}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
      'Password123!',
    );
    return { uid: cred.user.uid, db, auth };
  }

  beforeAll(async () => {
    await clearEmulatorData();
  });

  beforeEach(async () => {
    await clearEmulatorData();
  });

  afterAll(async () => {
    for (const app of apps) {
      try {
        await signOut(getAuth(app));
      } catch {
        // ignore
      }
      await deleteApp(app);
    }
  });

  it('enforces consent, under-18 guardian consent, leaving club, Coach A vs B isolation, and no video fields', async () => {
    const coachA = await makeClient('coacha');
    const coachB = await makeClient('coachb');
    const adultStudent = await makeClient('adult');
    const teenStudent = await makeClient('teen');
    const trialNonMember = await makeClient('trial');

    await seedDocAsAdmin(`clubs/club-a`, { ownerUid: coachA.uid, ownerEmails: [], name: 'Club A' });
    await seedDocAsAdmin(`clubs/club-b`, { ownerUid: coachB.uid, ownerEmails: [], name: 'Club B' });
    await seedDocAsAdmin(`clubs/club-a/members/${adultStudent.uid}`, { uid: adultStudent.uid, name: 'Adult' });
    await seedDocAsAdmin(`clubs/club-a/members/${teenStudent.uid}`, { uid: teenStudent.uid, name: 'Teen' });

    await seedDocAsAdmin(`users/${adultStudent.uid}`, {
      uid: adultStudent.uid,
      role: 'user',
      ageGroup: 'adult18Plus',
      coachShareConsent: true,
    });
    await seedDocAsAdmin(`users/${teenStudent.uid}`, {
      uid: teenStudent.uid,
      role: 'user',
      ageGroup: 'under18',
      coachShareConsent: true,
      guardianConsent: false,
    });
    await seedDocAsAdmin(`users/${trialNonMember.uid}`, {
      uid: trialNonMember.uid,
      role: 'user',
      ageGroup: 'adult18Plus',
      coachShareConsent: true,
    });

    // Adult student writes own numbers-only summary -> ALLOWED
    await setDoc(doc(adultStudent.db, `clubs/club-a/studentSummaries/${adultStudent.uid}`), {
      uid: adultStudent.uid,
      clubId: 'club-a',
      name: 'Adult',
      daysDone: 4,
      latestScore: 76,
    });

    // Adult student trying to write a videoUrl field -> DENIED
    await expect(
      setDoc(doc(adultStudent.db, `clubs/club-a/studentSummaries/${adultStudent.uid}`), {
        uid: adultStudent.uid,
        clubId: 'club-a',
        videoUrl: 'https://evil.example/cam.mp4',
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // Coach A reads consenting adult member -> ALLOWED
    const snapA = await getDoc(doc(coachA.db, `clubs/club-a/studentSummaries/${adultStudent.uid}`));
    expect(snapA.exists()).toBe(true);
    expect(snapA.data()?.latestScore).toBe(76);

    // Coach B tries to read Coach A's student -> DENIED
    await expect(
      getDoc(doc(coachB.db, `clubs/club-a/studentSummaries/${adultStudent.uid}`)),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // Under-18 student writes own summary; Coach A DENIED while guardianConsent == false
    await setDoc(doc(teenStudent.db, `clubs/club-a/studentSummaries/${teenStudent.uid}`), {
      uid: teenStudent.uid,
      clubId: 'club-a',
      name: 'Teen',
      daysDone: 2,
      latestScore: 70,
    });
    await expect(
      getDoc(doc(coachA.db, `clubs/club-a/studentSummaries/${teenStudent.uid}`)),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // Once guardianConsent == true -> Coach A ALLOWED
    await seedDocAsAdmin(`users/${teenStudent.uid}`, {
      uid: teenStudent.uid,
      role: 'user',
      ageGroup: 'under18',
      coachShareConsent: true,
      guardianConsent: true,
    });
    const teenSnap = await getDoc(doc(coachA.db, `clubs/club-a/studentSummaries/${teenStudent.uid}`));
    expect(teenSnap.exists()).toBe(true);

    // Revoking coachShareConsent stops Coach A access immediately -> DENIED
    await seedDocAsAdmin(`users/${adultStudent.uid}`, {
      uid: adultStudent.uid,
      role: 'user',
      ageGroup: 'adult18Plus',
      coachShareConsent: false,
    });
    await expect(
      getDoc(doc(coachA.db, `clubs/club-a/studentSummaries/${adultStudent.uid}`)),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // 14-day free non-member cannot write or be read under club-a
    await expect(
      setDoc(doc(trialNonMember.db, `clubs/club-a/studentSummaries/${trialNonMember.uid}`), {
        uid: trialNonMember.uid,
        clubId: 'club-a',
        daysDone: 1,
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // Coach private notes: Coach A can write/read, student & Coach B DENIED
    await setDoc(doc(coachA.db, `clubs/club-a/coachNotes/${adultStudent.uid}`), {
      note: 'Work on back hip turn',
    });
    await expect(
      getDoc(doc(adultStudent.db, `clubs/club-a/coachNotes/${adultStudent.uid}`)),
    ).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(
      getDoc(doc(coachB.db, `clubs/club-a/coachNotes/${adultStudent.uid}`)),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // Leaving club stops access immediately even if consent is true
    await seedDocAsAdmin(`users/${teenStudent.uid}`, {
      uid: teenStudent.uid,
      role: 'user',
      ageGroup: 'under18',
      coachShareConsent: true,
      guardianConsent: true,
    });
    await deleteDoc(doc(coachA.db, `clubs/club-a/members/${teenStudent.uid}`));
    await expect(
      getDoc(doc(coachA.db, `clubs/club-a/studentSummaries/${teenStudent.uid}`)),
    ).rejects.toMatchObject({ code: 'permission-denied' });
  });
});
