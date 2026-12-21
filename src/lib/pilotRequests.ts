/**
 * Part 9 & Part 10: Sparring & video review requests, cancellation rule & late-cancel window,
 * sparring waiver text & version, and under-18 sparring guardian gate.
 */
import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { getFirestoreDb } from './firebase';

export const DEFAULT_CANCELLATION_RULE =
  'Cancel at least 12 hours before. Late cancellations or no-shows count as a used session.';
export const DEFAULT_CANCEL_WINDOW_HOURS = 12;

export const SPARRING_WAIVER_VERSION = '2026-12-v1';
export const SPARRING_WAIVER_TEXT =
  'Boxing is a contact sport and carries a risk of injury. Follow your coach at all times, stop immediately if you feel hurt or dizzy, and wear properly fitted boxing gloves and a mouthguard for every sparring round. RoundOne provides training tools only and is not medical advice.';

export interface ClubRequestSettingsDoc {
  sparringEnabled: boolean;
  reviewEnabled: boolean;
  cancellationRule: string;
  cancelWindowHours: number;
  updatedAt?: string;
}

export type ClubRequestType = 'sparring' | 'review';
export type ClubRequestStatus =
  | 'requested'
  | 'confirmed'
  | 'declined'
  | 'done'
  | 'no_show'
  | 'cancelled'
  | 'late_cancel';

export interface ClubRequestDoc {
  id: string;
  clubId: string;
  type: ClubRequestType;
  studentUid: string;
  studentName: string;
  date?: string | null; // YYYY-MM-DD
  batch?: string | null;
  videoUrl?: string | null;
  note: string;
  status: ClubRequestStatus;
  declineReason?: string | null;
  waiverVersion?: string | null;
  waiverAcceptedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  cancelledAt?: string | null;
}

export interface RequestBackend {
  getSettings(clubId: string): Promise<ClubRequestSettingsDoc>;
  saveSettings(clubId: string, settings: ClubRequestSettingsDoc): Promise<void>;
  createRequest(req: ClubRequestDoc): Promise<ClubRequestDoc>;
  updateRequest(clubId: string, req: ClubRequestDoc): Promise<ClubRequestDoc>;
  listClubRequests(clubId: string): Promise<ClubRequestDoc[]>;
  listStudentRequests(clubId: string, studentUid: string): Promise<ClubRequestDoc[]>;
}

export function defaultRequestSettings(): ClubRequestSettingsDoc {
  return {
    sparringEnabled: true,
    reviewEnabled: true,
    cancellationRule: DEFAULT_CANCELLATION_RULE,
    cancelWindowHours: DEFAULT_CANCEL_WINDOW_HOURS,
  };
}

/**
 * Determines whether cancelling a request right now counts as a late cancel
 * (inside the club's cancellation window before the scheduled date/time).
 */
export function isLateCancellation(
  scheduledDateIso: string | null | undefined,
  cancelWindowHours: number = DEFAULT_CANCEL_WINDOW_HOURS,
  nowMs: number = Date.now(),
): boolean {
  if (!scheduledDateIso) return false;
  const targetMs = scheduledDateIso.includes('T')
    ? Date.parse(scheduledDateIso)
    : Date.parse(`${scheduledDateIso}T09:00:00.000Z`);
  if (!Number.isFinite(targetMs)) return false;
  const diffHours = (targetMs - nowMs) / (60 * 60 * 1000);
  return diffHours <= cancelWindowHours;
}

export function canStudentRequestSparring(params: {
  ageGroup?: 'adult' | 'under18';
  guardianSparringConsent?: boolean;
}): { allowed: true } | { allowed: false; reason: string } {
  if (params.ageGroup === 'under18' && !params.guardianSparringConsent) {
    return {
      allowed: false,
      reason: 'Under-18 students need guardian consent specifically for sparring before requesting.',
    };
  }
  return { allowed: true };
}

export function needsSparringWaiver(acceptedVersion: string | null | undefined): boolean {
  return acceptedVersion !== SPARRING_WAIVER_VERSION;
}

export function createMemoryRequestBackend(): RequestBackend {
  const settingsMap = new Map<string, ClubRequestSettingsDoc>();
  const requestsMap = new Map<string, Map<string, ClubRequestDoc>>();

  return {
    async getSettings(clubId) {
      return { ...(settingsMap.get(clubId) ?? defaultRequestSettings()) };
    },
    async saveSettings(clubId, s) {
      settingsMap.set(clubId, {
        sparringEnabled: Boolean(s.sparringEnabled),
        reviewEnabled: Boolean(s.reviewEnabled),
        cancellationRule: s.cancellationRule.trim() || DEFAULT_CANCELLATION_RULE,
        cancelWindowHours: Math.max(1, Math.min(72, Math.round(s.cancelWindowHours || DEFAULT_CANCEL_WINDOW_HOURS))),
        updatedAt: new Date().toISOString(),
      });
    },
    async createRequest(req) {
      if (!requestsMap.has(req.clubId)) requestsMap.set(req.clubId, new Map());
      requestsMap.get(req.clubId)!.set(req.id, { ...req });
      return { ...req };
    },
    async updateRequest(clubId, req) {
      if (!requestsMap.has(clubId)) requestsMap.set(clubId, new Map());
      requestsMap.get(clubId)!.set(req.id, { ...req });
      return { ...req };
    },
    async listClubRequests(clubId) {
      return Array.from(requestsMap.get(clubId)?.values() ?? []).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );
    },
    async listStudentRequests(clubId, studentUid) {
      return Array.from(requestsMap.get(clubId)?.values() ?? [])
        .filter((r) => r.studentUid === studentUid)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  };
}

export function createFirestoreRequestBackend(db: Firestore): RequestBackend {
  return {
    async getSettings(clubId) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'settings', 'requests'));
      return snap.exists() ? (snap.data() as ClubRequestSettingsDoc) : defaultRequestSettings();
    },
    async saveSettings(clubId, s) {
      await setDoc(doc(db, 'clubs', clubId, 'settings', 'requests'), {
        sparringEnabled: Boolean(s.sparringEnabled),
        reviewEnabled: Boolean(s.reviewEnabled),
        cancellationRule: s.cancellationRule.trim() || DEFAULT_CANCELLATION_RULE,
        cancelWindowHours: Math.max(1, Math.min(72, Math.round(s.cancelWindowHours || DEFAULT_CANCEL_WINDOW_HOURS))),
        updatedAt: new Date().toISOString(),
      });
    },
    async createRequest(req) {
      await setDoc(doc(db, 'clubs', req.clubId, 'requests', req.id), req);
      return req;
    },
    async updateRequest(clubId, req) {
      await setDoc(doc(db, 'clubs', clubId, 'requests', req.id), req, { merge: true });
      return req;
    },
    async listClubRequests(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'requests'));
      return snap.docs.map((d) => d.data() as ClubRequestDoc).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async listStudentRequests(clubId, studentUid) {
      const snap = await getDocs(
        query(collection(db, 'clubs', clubId, 'requests'), where('studentUid', '==', studentUid)),
      );
      return snap.docs.map((d) => d.data() as ClubRequestDoc).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  };
}

let sharedMemoryRequests: RequestBackend | null = null;
export function getDefaultRequestBackend(): RequestBackend {
  const db = getFirestoreDb();
  if (db) return createFirestoreRequestBackend(db);
  if (!sharedMemoryRequests) sharedMemoryRequests = createMemoryRequestBackend();
  return sharedMemoryRequests;
}
