import { getFirestore } from 'firebase-admin/firestore';

/** Returns true and counts the use if the user is still under today's limit. */
export type Limiter = (uid: string) => Promise<boolean>;

const today = () => new Date().toISOString().slice(0, 10);

/** Daily counter kept in Firestore at usage/{uid}_{YYYY-MM-DD}. */
export function firestoreLimiter(dailyLimit: number): Limiter {
  return async (uid) => {
    const db = getFirestore();
    const ref = db.collection('usage').doc(`${uid}_${today()}`);
    return db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      const count = (snapshot.data()?.reviews as number | undefined) ?? 0;
      if (count >= dailyLimit) return false;
      tx.set(ref, { uid, day: today(), reviews: count + 1 }, { merge: true });
      return true;
    });
  };
}

/** In-memory counter for local testing without a Firebase project. Resets when the server restarts. */
export function memoryLimiter(dailyLimit: number): Limiter {
  const counts = new Map<string, number>();
  return async (uid) => {
    const key = `${uid}_${today()}`;
    const count = counts.get(key) ?? 0;
    if (count >= dailyLimit) return false;
    counts.set(key, count + 1);
    return true;
  };
}
