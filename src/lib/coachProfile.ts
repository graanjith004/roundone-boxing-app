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
import { getStorage, ref, uploadBytes } from 'firebase/storage';
import {
  CERTIFICATE_ALLOWED_MIME_TYPES,
  CERTIFICATE_MAX_BYTES,
  CERTIFICATE_TYPES,
  CertificateTypeId,
  CoachTrustBadgeId,
} from '../config/marketplace';
import type { ClubBatch } from './firestoreStore';
import { getFirebaseApp, getFirestoreDb } from './firebase';

export interface CoachAchievement {
  id: string;
  title: string;
  year: number;
  photoUrl?: string | null;
}

export type CoachCertificateStatus = 'pending' | 'checked' | 'rejected';

export interface CoachCertificateDoc {
  id: string;
  coachUid: string;
  clubId: string;
  type: CertificateTypeId;
  year: number;
  storagePath: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  /** True for police verification or government ID documents — visible to admins only. */
  isIdDocument: boolean;
  status: CoachCertificateStatus;
  adminNote?: string | null;
  reviewedByUid?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface PublicCertificateSummary {
  id: string;
  type: CertificateTypeId;
  year: number;
}

export type CoachFreeOfferType = 'none' | 'videos_free_days' | 'first_video_review_free';

export interface CoachFreeOffer {
  type: CoachFreeOfferType;
  freeDays?: number | null;
}

export interface CoachProfileDoc {
  coachUid: string;
  clubId: string;
  displayName: string;
  photoUrl: string | null;
  bio: string;
  yearsCoaching: number;
  city: string;
  clubAddress: string;
  mapsUrl: string | null;
  batches: ClubBatch[];
  instagramUrl: string | null;
  youtubeUrl: string | null;
  facebookUrl: string | null;
  achievements: CoachAchievement[];
  notableStudents: string[];
  fightRecord: string;
  boxRecUrl: string | null;
  /** Admin-only trust badges (enforced in Firestore rules). */
  badges: CoachTrustBadgeId[];
  /** Checked non-ID certificates mirrored by admin (type + year only, no file links). */
  checkedCertificates: PublicCertificateSummary[];
  averageRating: number;
  ratingCount: number;
  responseTimeLabel: string;
  /** Part 7: Coach offer for free students. */
  freeStudentOffer?: CoachFreeOffer;
  /** Part 9: Gym join discount (10-20%) accepted on club creation. */
  gymJoinDiscountPercent?: number;
  /** Part 10: Founding coach / Club Pro preview metadata. */
  isFoundingCoach?: boolean;
  /** Optional fields brought over from Pro-trial for club search & fast-join welcome. */
  headline?: string;
  yearsBoxing?: number;
  specialities?: string[];
  languages?: string[];
  introVideoUrl?: string | null;
  whatsappNumber?: string | null;
  showWhatsappOnWelcome?: boolean;
  updatedAt: string;
}

export function sanitizeExternalHttpsUrl(url: string | null | undefined): string | null {
  const clean = (url ?? '').trim();
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function validateCertificateFile(file: {
  size: number;
  type: string;
}): { ok: true } | { ok: false; error: string } {
  if (!CERTIFICATE_ALLOWED_MIME_TYPES.includes(file.type)) {
    return { ok: false, error: 'Only JPEG, PNG, or PDF files are allowed.' };
  }
  if (file.size <= 0 || file.size > CERTIFICATE_MAX_BYTES) {
    return { ok: false, error: 'File must be 10 MB or smaller.' };
  }
  return { ok: true };
}

export function isCertificateIdDocument(type: CertificateTypeId): boolean {
  const found = CERTIFICATE_TYPES.find((t) => t.id === type);
  return Boolean(found?.isIdDocument);
}

/**
 * Strips storagePath, fileName, and any ID documents so students ONLY ever see
 * checked non-ID certificates by type and year.
 */
export function toPublicCertificates(
  certs: ReadonlyArray<CoachCertificateDoc>,
): PublicCertificateSummary[] {
  return certs
    .filter((c) => c.status === 'checked' && !c.isIdDocument)
    .map((c) => ({
      id: c.id,
      type: c.type,
      year: c.year,
    }));
}

export function getCertificateLabel(type: CertificateTypeId, language: 'en' | 'ta' = 'en'): string {
  const found = CERTIFICATE_TYPES.find((t) => t.id === type);
  if (!found) return type;
  return language === 'ta' ? found.labelTa : found.labelEn;
}

export function buildCoachWhatsAppShareUrl(
  profile: { displayName: string; city: string; clubId: string },
  origin?: string,
): string {
  const base =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://roundone.app');
  const link = `${base}/?club=${encodeURIComponent(profile.clubId)}`;
  const text = `Check out Coach ${profile.displayName}${profile.city ? ` in ${profile.city}` : ''} on RoundOne Boxing: ${link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function createEmptyCoachProfile(
  coachUid: string,
  clubId: string,
  displayName: string,
): CoachProfileDoc {
  return {
    coachUid,
    clubId,
    displayName,
    photoUrl: null,
    bio: '',
    yearsCoaching: 0,
    city: '',
    clubAddress: '',
    mapsUrl: null,
    batches: [],
    instagramUrl: null,
    youtubeUrl: null,
    facebookUrl: null,
    achievements: [],
    notableStudents: [],
    fightRecord: '',
    boxRecUrl: null,
    badges: [],
    checkedCertificates: [],
    averageRating: 0,
    ratingCount: 0,
    responseTimeLabel: 'Usually replies within a few hours',
    updatedAt: new Date().toISOString(),
  };
}

export interface CoachProfileStore {
  getProfile(coachUid: string): Promise<CoachProfileDoc | null>;
  saveProfile(profile: CoachProfileDoc): Promise<void>;
  listCertificatesForCoach(coachUid: string): Promise<CoachCertificateDoc[]>;
  listAllCertificates(): Promise<CoachCertificateDoc[]>;
  uploadCertificate(params: {
    coachUid: string;
    clubId: string;
    type: CertificateTypeId;
    year: number;
    file: File;
  }): Promise<CoachCertificateDoc>;
  reviewCertificateAsAdmin(params: {
    certId: string;
    status: 'checked' | 'rejected';
    adminNote: string;
    adminUid: string;
  }): Promise<CoachCertificateDoc>;
  setCoachBadgesAsAdmin(params: {
    coachUid: string;
    badges: CoachTrustBadgeId[];
  }): Promise<CoachProfileDoc>;
}

export function createMemoryCoachProfileStore(): CoachProfileStore {
  const profiles = new Map<string, CoachProfileDoc>();
  const certs = new Map<string, CoachCertificateDoc>();

  return {
    async getProfile(coachUid) {
      return profiles.get(coachUid) ?? null;
    },
    async saveProfile(profile) {
      profiles.set(profile.coachUid, { ...profile, updatedAt: new Date().toISOString() });
    },
    async listCertificatesForCoach(coachUid) {
      return Array.from(certs.values()).filter((c) => c.coachUid === coachUid);
    },
    async listAllCertificates() {
      return Array.from(certs.values());
    },
    async uploadCertificate({ coachUid, clubId, type, year, file }) {
      const check = validateCertificateFile(file);
      if (!check.ok) throw new Error(check.error);
      const id = `cert-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const cert: CoachCertificateDoc = {
        id,
        coachUid,
        clubId,
        type,
        year,
        storagePath: `coachCertificates/${coachUid}/${id}/${file.name}`,
        fileName: file.name,
        contentType: file.type,
        sizeBytes: file.size,
        isIdDocument: isCertificateIdDocument(type),
        status: 'pending',
        adminNote: null,
        reviewedByUid: null,
        reviewedAt: null,
        createdAt: new Date().toISOString(),
      };
      certs.set(id, cert);
      return cert;
    },
    async reviewCertificateAsAdmin({ certId, status, adminNote, adminUid }) {
      const existing = certs.get(certId);
      if (!existing) throw new Error('Certificate not found.');
      const updated: CoachCertificateDoc = {
        ...existing,
        status,
        adminNote: adminNote.trim() || null,
        reviewedByUid: adminUid,
        reviewedAt: new Date().toISOString(),
      };
      certs.set(certId, updated);
      const prof = profiles.get(existing.coachUid);
      if (prof) {
        const coachCerts = Array.from(certs.values()).filter((c) => c.coachUid === existing.coachUid);
        profiles.set(existing.coachUid, {
          ...prof,
          checkedCertificates: toPublicCertificates(coachCerts),
          updatedAt: new Date().toISOString(),
        });
      }
      return updated;
    },
    async setCoachBadgesAsAdmin({ coachUid, badges }) {
      const existing = profiles.get(coachUid) ?? createEmptyCoachProfile(coachUid, '', 'Coach');
      const updated: CoachProfileDoc = {
        ...existing,
        badges: Array.from(new Set(badges)),
        updatedAt: new Date().toISOString(),
      };
      profiles.set(coachUid, updated);
      return updated;
    },
  };
}

export function createFirestoreCoachProfileStore(dbArg?: Firestore | null): CoachProfileStore {
  const getDb = () => {
    const db = dbArg ?? getFirestoreDb();
    if (!db) throw new Error('Firestore is not configured.');
    return db;
  };

  return {
    async getProfile(coachUid) {
      const snap = await getDoc(doc(getDb(), 'coachProfiles', coachUid));
      return snap.exists() ? (snap.data() as CoachProfileDoc) : null;
    },
    async saveProfile(profile) {
      await setDoc(
        doc(getDb(), 'coachProfiles', profile.coachUid),
        { ...profile, updatedAt: new Date().toISOString() },
        { merge: true },
      );
    },
    async listCertificatesForCoach(coachUid) {
      const q = query(collection(getDb(), 'coachCertificates'), where('coachUid', '==', coachUid));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as CoachCertificateDoc);
    },
    async listAllCertificates() {
      const snap = await getDocs(collection(getDb(), 'coachCertificates'));
      return snap.docs.map((d) => d.data() as CoachCertificateDoc);
    },
    async uploadCertificate({ coachUid, clubId, type, year, file }) {
      const check = validateCertificateFile(file);
      if (!check.ok) throw new Error(check.error);
      const id = `cert-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storagePath = `coachCertificates/${coachUid}/${id}/${safeName}`;
      const app = getFirebaseApp();
      if (app) {
        const storage = getStorage(app);
        await uploadBytes(ref(storage, storagePath), file, { contentType: file.type });
      }
      const cert: CoachCertificateDoc = {
        id,
        coachUid,
        clubId,
        type,
        year,
        storagePath,
        fileName: safeName,
        contentType: file.type,
        sizeBytes: file.size,
        isIdDocument: isCertificateIdDocument(type),
        status: 'pending',
        adminNote: null,
        reviewedByUid: null,
        reviewedAt: null,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(getDb(), 'coachCertificates', id), cert);
      return cert;
    },
    async reviewCertificateAsAdmin({ certId, status, adminNote, adminUid }) {
      const db = getDb();
      const certRef = doc(db, 'coachCertificates', certId);
      const snap = await getDoc(certRef);
      if (!snap.exists()) throw new Error('Certificate not found.');
      const existing = snap.data() as CoachCertificateDoc;
      const updated: CoachCertificateDoc = {
        ...existing,
        status,
        adminNote: adminNote.trim() || null,
        reviewedByUid: adminUid,
        reviewedAt: new Date().toISOString(),
      };
      await setDoc(certRef, updated, { merge: true });
      const coachCertsSnap = await getDocs(
        query(collection(db, 'coachCertificates'), where('coachUid', '==', existing.coachUid)),
      );
      const allCoachCerts = coachCertsSnap.docs.map((d) => d.data() as CoachCertificateDoc);
      await setDoc(
        doc(db, 'coachProfiles', existing.coachUid),
        {
          checkedCertificates: toPublicCertificates(allCoachCerts),
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );
      return updated;
    },
    async setCoachBadgesAsAdmin({ coachUid, badges }) {
      const db = getDb();
      const profRef = doc(db, 'coachProfiles', coachUid);
      const snap = await getDoc(profRef);
      const existing = snap.exists()
        ? (snap.data() as CoachProfileDoc)
        : createEmptyCoachProfile(coachUid, '', 'Coach');
      const updated: CoachProfileDoc = {
        ...existing,
        badges: Array.from(new Set(badges)),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(profRef, { badges: updated.badges, updatedAt: updated.updatedAt }, { merge: true });
      return updated;
    },
  };
}
