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
  updateDoc,
  type Firestore,
} from 'firebase/firestore';

const PROJECT_ID = 'demo-roundone';
const FIRESTORE_REST = `http://127.0.0.1:8080/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

async function clearEmulatorData(): Promise<void> {
  await fetch(FIRESTORE_REST, { method: 'DELETE' });
}

describe('d20 Part 7: Coach My page, Price/Offer Limits, & Immutable Booking Prices (Emulator)', () => {
  const apps: FirebaseApp[] = [];

  async function makeClient(tag: string): Promise<{ uid: string; db: Firestore; auth: Auth }> {
    const app = initializeApp(
      { apiKey: 'demo-key', authDomain: `${PROJECT_ID}.firebaseapp.com`, projectId: PROJECT_ID },
      `d20p7-${tag}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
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

  it('enforces coach-only self edit, admin-only trust/rating fields, price/offer bounds, and immutable booking prices', async () => {
    const coachA = await makeClient('coacha');
    const coachB = await makeClient('coachb');
    const student = await makeClient('student');

    // Coach A creates own valid page -> ALLOWED
    await setDoc(doc(coachA.db, `coachProfiles/${coachA.uid}`), {
      coachUid: coachA.uid,
      displayName: 'Coach Alpha',
      servicePriceInr: 800,
      offerDiscountPct: 15,
    });

    // Coach B tries to edit Coach A's page -> DENIED
    await expect(
      updateDoc(doc(coachB.db, `coachProfiles/${coachA.uid}`), { displayName: 'Hijacked' }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // Coach A tries to set verified, badges, or ratingAverage -> DENIED
    await expect(
      updateDoc(doc(coachA.db, `coachProfiles/${coachA.uid}`), { verified: true }),
    ).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(
      updateDoc(doc(coachA.db, `coachProfiles/${coachA.uid}`), { ratingAverage: 5.0 }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // Coach A tries out-of-range price (50 or 99999) or discount (3% or 75%) -> DENIED
    await expect(
      updateDoc(doc(coachA.db, `coachProfiles/${coachA.uid}`), { servicePriceInr: 50 }),
    ).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(
      updateDoc(doc(coachA.db, `coachProfiles/${coachA.uid}`), { offerDiscountPct: 75 }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // Student creates a booking at ₹800 coach price
    await setDoc(doc(student.db, 'bookings/booking-1'), {
      studentUid: student.uid,
      coachUid: coachA.uid,
      status: 'requested',
      coachPrice: 800,
      studentPrice: 1000,
      platformShare: 200,
    });

    // Coach A raises own profile price to ₹1200 -> ALLOWED on profile
    await updateDoc(doc(coachA.db, `coachProfiles/${coachA.uid}`), { servicePriceInr: 1200 });

    // Existing booking keeps ₹800 and Coach A trying to mutate booking price -> DENIED
    await expect(
      updateDoc(doc(coachA.db, 'bookings/booking-1'), { coachPrice: 1200, studentPrice: 1500 }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    const bookingSnap = await getDoc(doc(student.db, 'bookings/booking-1'));
    expect(bookingSnap.data()?.coachPrice).toBe(800);
    expect(bookingSnap.data()?.studentPrice).toBe(1000);
  });
});
