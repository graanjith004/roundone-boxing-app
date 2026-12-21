/**
 * Part 13: Pilot club creation gift (default ON via GIFT_ENABLED in src/config/pilot.ts).
 * Recorded as one create-once doc at clubGifts/{clubId}.
 */
import { Firestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { getFirestoreDb } from './firebase';

export interface ClubGiftDoc {
  clubId: string;
  ownerUid: string;
  createdAt: string;
}

export interface GiftBackend {
  getGift(clubId: string): Promise<ClubGiftDoc | null>;
  claimGiftOnce(clubId: string, ownerUid: string, nowIso?: string): Promise<ClubGiftDoc>;
}

export function createMemoryGiftBackend(): GiftBackend {
  const gifts = new Map<string, ClubGiftDoc>();
  return {
    async getGift(clubId) {
      const g = gifts.get(clubId);
      return g ? { ...g } : null;
    },
    async claimGiftOnce(clubId, ownerUid, nowIso = new Date().toISOString()) {
      if (gifts.has(clubId)) {
        throw new Error('Gift has already been claimed for this club.');
      }
      const record: ClubGiftDoc = { clubId, ownerUid, createdAt: nowIso };
      gifts.set(clubId, record);
      return { ...record };
    },
  };
}

export function createFirestoreGiftBackend(db: Firestore): GiftBackend {
  return {
    async getGift(clubId) {
      const snap = await getDoc(doc(db, 'clubGifts', clubId));
      return snap.exists() ? (snap.data() as ClubGiftDoc) : null;
    },
    async claimGiftOnce(clubId, ownerUid, nowIso = new Date().toISOString()) {
      const ref = doc(db, 'clubGifts', clubId);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        throw new Error('Gift has already been claimed for this club.');
      }
      const record: ClubGiftDoc = { clubId, ownerUid, createdAt: nowIso };
      await setDoc(ref, record);
      return record;
    },
  };
}

let sharedMemoryGift: GiftBackend | null = null;
export function getDefaultGiftBackend(): GiftBackend {
  const db = getFirestoreDb();
  if (db) return createFirestoreGiftBackend(db);
  if (!sharedMemoryGift) sharedMemoryGift = createMemoryGiftBackend();
  return sharedMemoryGift;
}
