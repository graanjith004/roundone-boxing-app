import {
  Firestore,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  BoxingClub,
  ClubCoach,
  ClubScheduleSlot,
  ClubVideoCategory,
  LIMITLESS_BOXING_CLUB,
  LIMITLESS_BOXING_CLUB_ID,
} from '../data/clubs';
import {
  AuthUserSummary,
  getFirestoreDb,
  getLimitlessOwnerEmails,
  isLimitlessOwnerEmail,
} from './firebase';
import { detectCountry, normalizeCountryCode } from '../config/pricing';
import { MS_PER_DAY, MonthlyAiReviewUsage, recordMonthlyAiReview } from './plan';
import {
  INVITE_EXPIRY_DAYS,
  INVALID_INVITE_MESSAGE,
  formatShortUtcDate,
  generateInviteCode,
  getHomeClubSwitchStatus,
  normalizePhoneToE164,
} from './clubInvites';

// Note: Direct video file upload requires Firebase Storage on the Blaze plan, which is not enabled.

export type AccountRole = 'boxer' | 'coach';

export type ClubStatus = 'active' | 'disabled';
export type ClubDisabledBy = 'owner' | 'admin';

export interface FirestoreAdminDoc {
  uid: string;
  active: boolean;
}

export interface PendingClubNotice {
  type: 'removed' | 'disabled';
  clubId: string;
  clubName: string;
  message: string;
}

export const CLUB_SWITCH_COOLDOWN_DAYS = 30;

export interface SessionSkipReasonSummary {
  reason: string;
  segmentId: string;
  timestamp: string;
}

export interface FirestoreUserDoc {
  uid: string;
  name: string;
  email: string;
  role: AccountRole;
  clubIds: string[];
  primaryClubId: string | null;
  coachShareConsent: boolean | null;
  country?: string;
  trialStartIso?: string;
  isSubscribed?: boolean;
  homeClubChangedAt?: string | null;
  homeClubChangedAtMs?: number | null;
  lastClubJoinedAt?: string | null;
  clubSwitchExempt?: boolean;
  joinedInviteCode?: string | null;
  aiReviewUsage?: MonthlyAiReviewUsage | null;
  coachCreditUsedMonth?: string | null;
  pendingClubNotice?: PendingClubNotice | null;
  notifiedDisabledClubIds?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface FirestoreClubDoc {
  id: string;
  name: string;
  area: string;
  city: string;
  address?: string;
  openHours: string;
  monthlyFeeInr: number;
  tagline: string;
  about: string;
  ownerUid: string;
  ownerEmails: string[];
  coaches: ClubCoach[];
  schedule?: ClubScheduleSlot[];
  isPartnerClub?: boolean;
  status?: ClubStatus;
  disabledBy?: ClubDisabledBy | null;
  disabledByUid?: string | null;
  disabledAt?: string | null;
  disabledReason?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface FirestoreClubVideoDoc {
  id: string;
  clubId: string;
  title: string;
  url: string;
  sourceType: 'youtube' | 'drive';
  level: 'Beginner' | 'Intermediate' | 'All Levels';
  category: ClubVideoCategory;
  durationMin: number;
  createdAt: string;
  updatedAt?: string;
}

export type InviteMethod = 'email' | 'phone';
export type InviteStatus = 'pending' | 'accepted' | 'revoked';

export interface FirestoreInviteDoc {
  id: string;
  clubId: string;
  method?: InviteMethod;
  email?: string;
  phone?: string;
  code?: string;
  invitedByUid: string;
  acceptedByUid?: string | null;
  acceptedAt?: string | null;
  status: InviteStatus;
  createdAt: string;
  expiresAt?: string;
  expiresAtMs?: number;
}

export interface FirestoreClubMemberDoc {
  uid: string;
  clubId: string;
  name: string;
  email: string;
  coachShareConsent: boolean;
  sessionsCompleted: number;
  lastSessionDate: string | null;
  programProgressSummary: string;
  latestJabCrossScore: number | null;
  skipReasons: SessionSkipReasonSummary[];
  joinedAt: string;
  inviteCode?: string | null;
  joinedViaInvite?: boolean;
}

export interface FirestoreSessionSummaryDoc {
  id: string;
  uid: string;
  clubId: string | null;
  date: string;
  finishedAt: string;
  programId: string;
  programName: string;
  sessionNumber: number;
  minutes: number;
  cameraScoreSummary: { avgScore: number; punches: number } | null;
  skipReasons: SessionSkipReasonSummary[];
}

export interface CreateCoachClubInput {
  name: string;
  area: string;
  openHours: string;
  monthlyFeeInr: number;
  tagline: string;
}

export interface SaveClubVideoInput {
  title: string;
  url: string;
  level: 'Beginner' | 'Intermediate' | 'All Levels';
  category: ClubVideoCategory;
  durationMin: number;
}

export interface StoreBackend {
  isAdmin(uid: string): Promise<boolean>;

  getUser(uid: string): Promise<FirestoreUserDoc | null>;
  setUser(user: FirestoreUserDoc): Promise<void>;
  deleteUserDoc(uid: string): Promise<void>;

  getClub(clubId: string): Promise<FirestoreClubDoc | null>;
  setClub(club: FirestoreClubDoc): Promise<void>;
  listClubsForUser(user: FirestoreUserDoc): Promise<FirestoreClubDoc[]>;
  listAllClubs(): Promise<FirestoreClubDoc[]>;

  listClubVideos(clubId: string): Promise<FirestoreClubVideoDoc[]>;
  setClubVideo(clubId: string, video: FirestoreClubVideoDoc): Promise<void>;
  deleteClubVideo(clubId: string, videoId: string): Promise<void>;

  listInvites(clubId: string): Promise<FirestoreInviteDoc[]>;
  getInvite(clubId: string, inviteId: string): Promise<FirestoreInviteDoc | null>;
  setInvite(clubId: string, invite: FirestoreInviteDoc): Promise<void>;
  deleteInvite(clubId: string, inviteId: string): Promise<void>;
  findInvitesByEmail(email: string): Promise<FirestoreInviteDoc[]>;

  listClubMembers(clubId: string): Promise<FirestoreClubMemberDoc[]>;
  getClubMember(clubId: string, uid: string): Promise<FirestoreClubMemberDoc | null>;
  setClubMember(clubId: string, member: FirestoreClubMemberDoc): Promise<void>;
  deleteClubMember(clubId: string, uid: string): Promise<void>;

  listUserSessions(uid: string): Promise<FirestoreSessionSummaryDoc[]>;
  setUserSession(uid: string, session: FirestoreSessionSummaryDoc): Promise<void>;
  deleteUserSessions(uid: string): Promise<void>;
}

export class StoreAuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoreAuthorizationError';
  }
}

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      return id && id.length >= 6 ? id : null;
    }
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
      if (u.pathname === '/watch') {
        const v = u.searchParams.get('v');
        return v && v.length >= 6 ? v : null;
      }
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return parts[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getYouTubeEmbedUrl(rawUrl: string): string | null {
  const id = extractYouTubeVideoId(rawUrl);
  return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
}

export function validateCoachVideoUrl(
  rawUrl: string,
): { valid: true; url: string; sourceType: 'youtube' | 'drive' } | { valid: false; reason: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Please enter a YouTube or Google Drive URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Please enter a valid https:// URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Video URL must start with https://.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
    if (!extractYouTubeVideoId(trimmed)) {
      return { valid: false, reason: 'YouTube link must point to a valid video.' };
    }
    return { valid: true, url: trimmed, sourceType: 'youtube' };
  }
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    if (parsed.pathname.length < 2) {
      return { valid: false, reason: 'Google Drive link must point to a file or folder.' };
    }
    return { valid: true, url: trimmed, sourceType: 'drive' };
  }
  return {
    valid: false,
    reason: 'Only YouTube (youtube.com / youtu.be) or Google Drive (drive.google.com) links are allowed.',
  };
}

export function isClubOwner(
  club: Pick<FirestoreClubDoc, 'ownerUid' | 'ownerEmails'> | null | undefined,
  actor: Pick<FirestoreUserDoc, 'uid' | 'email'> | null | undefined,
): boolean {
  if (!club || !actor) return false;
  if (club.ownerUid && club.ownerUid === actor.uid) return true;
  const email = normalizeEmail(actor.email);
  return Boolean(email && club.ownerEmails.map(normalizeEmail).includes(email));
}

export function buildLimitlessClubSeedDoc(
  ownerEmailsOverride?: string[],
): FirestoreClubDoc {
  const ownerEmails = ownerEmailsOverride ?? getLimitlessOwnerEmails();
  return {
    id: LIMITLESS_BOXING_CLUB_ID,
    name: LIMITLESS_BOXING_CLUB.name,
    area: LIMITLESS_BOXING_CLUB.area,
    city: LIMITLESS_BOXING_CLUB.city,
    address: LIMITLESS_BOXING_CLUB.address,
    openHours: LIMITLESS_BOXING_CLUB.openHours,
    monthlyFeeInr: LIMITLESS_BOXING_CLUB.monthlyFeeInr,
    tagline: LIMITLESS_BOXING_CLUB.tagline,
    about: LIMITLESS_BOXING_CLUB.about,
    ownerUid: ownerEmails[0] ? `owner:${ownerEmails[0]}` : 'limitless-owner',
    ownerEmails,
    coaches: LIMITLESS_BOXING_CLUB.coaches,
    schedule: LIMITLESS_BOXING_CLUB.schedule,
    isPartnerClub: true,
    status: 'active',
    disabledBy: null,
    disabledByUid: null,
    disabledAt: null,
    disabledReason: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

export function toBoxingClubModel(
  docData: FirestoreClubDoc,
  coachVideos: FirestoreClubVideoDoc[] = [],
): BoxingClub {
  const isLimitless = docData.id === LIMITLESS_BOXING_CLUB_ID;
  const base = isLimitless ? LIMITLESS_BOXING_CLUB : null;

  const extraVideos = coachVideos.map((v) => ({
    id: v.id,
    title: v.title,
    coachName: docData.coaches[0]?.name ?? docData.name,
    durationMin: v.durationMin,
    level: v.level,
    category: v.category,
    summary: v.sourceType === 'youtube' ? 'YouTube coach video' : 'Google Drive coach video',
    cues: [],
    frames: [],
    externalUrl: v.url,
    sourceType: v.sourceType,
  }));

  return {
    id: docData.id,
    name: docData.name,
    area: docData.area,
    city: docData.city || 'Chennai',
    address: docData.address ?? base?.address,
    distanceKm: base?.distanceKm ?? 1.0,
    rating: base?.rating ?? 5.0,
    reviewCount: base?.reviewCount ?? 0,
    memberCount: base?.memberCount ?? 0,
    tagline: docData.tagline,
    about: docData.about,
    monthlyFeeInr: docData.monthlyFeeInr,
    openHours: docData.openHours,
    specialties: base?.specialties ?? ['Beginner-Friendly'],
    accentColor: '#2557ff',
    coaches: docData.coaches.length > 0 ? docData.coaches : [{ name: 'Head Coach', role: 'Coach', experience: '' }],
    parts: base?.parts ?? [],
    schedule: docData.schedule ?? base?.schedule ?? [],
    membershipPlans: base?.membershipPlans ?? [
      {
        id: `${docData.id}-monthly`,
        name: `${docData.name} Monthly`,
        priceInr: docData.monthlyFeeInr,
        cadenceLabel: 'per month',
        recommended: true,
        perks: ['Club video library', 'Coach feedback & progress sharing'],
      },
    ],
    trainingVideos: [...extraVideos, ...(base?.trainingVideos ?? [])],
    isPartnerClub: isLimitless,
    coachAccountHandle: base?.coachAccountHandle,
    moveSet: base?.moveSet,
    ownerUid: docData.ownerUid,
    ownerEmails: docData.ownerEmails,
    status: docData.status ?? 'active',
    disabledBy: docData.disabledBy ?? null,
    disabledByUid: docData.disabledByUid ?? null,
    disabledAt: docData.disabledAt ?? null,
    disabledReason: docData.disabledReason ?? null,
  };
}

// ============================================================================
// IN-MEMORY STORE BACKEND (for tests and unconfigured/offline preview)
// ============================================================================

export function createMemoryStoreBackend(
  seedLimitless = true,
  seedAdmins: readonly FirestoreAdminDoc[] = [],
): StoreBackend {
  const admins = new Map<string, FirestoreAdminDoc>();
  const users = new Map<string, FirestoreUserDoc>();
  const clubs = new Map<string, FirestoreClubDoc>();
  const videos = new Map<string, Map<string, FirestoreClubVideoDoc>>();
  const invites = new Map<string, Map<string, FirestoreInviteDoc>>();
  const members = new Map<string, Map<string, FirestoreClubMemberDoc>>();
  const sessions = new Map<string, Map<string, FirestoreSessionSummaryDoc>>();

  for (const a of seedAdmins) {
    admins.set(a.uid, { ...a });
  }

  if (seedLimitless) {
    clubs.set(LIMITLESS_BOXING_CLUB_ID, buildLimitlessClubSeedDoc());
  }

  return {
    async isAdmin(uid) {
      return admins.get(uid)?.active === true;
    },
    async getUser(uid) {
      return users.get(uid) ?? null;
    },
    async setUser(user) {
      users.set(user.uid, {
        ...user,
        clubIds: [...user.clubIds],
        notifiedDisabledClubIds: user.notifiedDisabledClubIds ? [...user.notifiedDisabledClubIds] : undefined,
      });
    },
    async deleteUserDoc(uid) {
      users.delete(uid);
    },
    async getClub(clubId) {
      return clubs.get(clubId) ?? null;
    },
    async setClub(club) {
      clubs.set(club.id, {
        ...club,
        ownerEmails: [...club.ownerEmails],
        schedule: club.schedule ? [...club.schedule] : undefined,
      });
    },
    async listClubsForUser(user) {
      const result: FirestoreClubDoc[] = [];
      for (const c of clubs.values()) {
        const owner = isClubOwner(c, user);
        const active = c.status !== 'disabled';
        if (owner || (active && (c.id === LIMITLESS_BOXING_CLUB_ID || user.clubIds.includes(c.id)))) {
          result.push(c);
        }
      }
      return result;
    },
    async listAllClubs() {
      return Array.from(clubs.values());
    },
    async listClubVideos(clubId) {
      return Array.from(videos.get(clubId)?.values() ?? []);
    },
    async setClubVideo(clubId, video) {
      if (!videos.has(clubId)) videos.set(clubId, new Map());
      videos.get(clubId)!.set(video.id, { ...video });
    },
    async deleteClubVideo(clubId, videoId) {
      videos.get(clubId)?.delete(videoId);
    },
    async listInvites(clubId) {
      return Array.from(invites.get(clubId)?.values() ?? []);
    },
    async getInvite(clubId, inviteId) {
      return invites.get(clubId)?.get(inviteId) ?? null;
    },
    async setInvite(clubId, invite) {
      if (!invites.has(clubId)) invites.set(clubId, new Map());
      invites.get(clubId)!.set(invite.id, { ...invite });
    },
    async deleteInvite(clubId, inviteId) {
      invites.get(clubId)?.delete(inviteId);
    },
    async findInvitesByEmail(email) {
      const clean = normalizeEmail(email);
      const matches: FirestoreInviteDoc[] = [];
      for (const clubMap of invites.values()) {
        for (const inv of clubMap.values()) {
          if (normalizeEmail(inv.email) === clean || normalizeEmail(inv.id) === clean) {
            matches.push(inv);
          }
        }
      }
      return matches;
    },
    async listClubMembers(clubId) {
      return Array.from(members.get(clubId)?.values() ?? []);
    },
    async getClubMember(clubId, uid) {
      return members.get(clubId)?.get(uid) ?? null;
    },
    async setClubMember(clubId, member) {
      if (!members.has(clubId)) members.set(clubId, new Map());
      members.get(clubId)!.set(member.uid, { ...member, skipReasons: [...member.skipReasons] });
    },
    async deleteClubMember(clubId, uid) {
      members.get(clubId)?.delete(uid);
    },
    async listUserSessions(uid) {
      return Array.from(sessions.get(uid)?.values() ?? []);
    },
    async setUserSession(uid, session) {
      if (!sessions.has(uid)) sessions.set(uid, new Map());
      sessions.get(uid)!.set(session.id, { ...session, skipReasons: [...session.skipReasons] });
    },
    async deleteUserSessions(uid) {
      sessions.delete(uid);
    },
  };
}

// ============================================================================
// REAL FIRESTORE BACKEND
// ============================================================================

export function createFirestoreStoreBackend(db: Firestore): StoreBackend {
  return {
    async isAdmin(uid) {
      try {
        const snap = await getDoc(doc(db, 'admins', uid));
        return snap.exists() && snap.data()?.active === true;
      } catch {
        return false;
      }
    },
    async getUser(uid) {
      const snap = await getDoc(doc(db, 'users', uid));
      return snap.exists() ? (snap.data() as FirestoreUserDoc) : null;
    },
    async setUser(user) {
      await setDoc(doc(db, 'users', user.uid), user, { merge: true });
    },
    async deleteUserDoc(uid) {
      await deleteDoc(doc(db, 'users', uid));
    },
    async getClub(clubId) {
      const snap = await getDoc(doc(db, 'clubs', clubId));
      return snap.exists() ? (snap.data() as FirestoreClubDoc) : null;
    },
    async setClub(club) {
      await setDoc(doc(db, 'clubs', club.id), club, { merge: true });
    },
    async listClubsForUser(user) {
      const ids = Array.from(new Set([LIMITLESS_BOXING_CLUB_ID, ...user.clubIds]));
      const loaded = await Promise.all(
        ids.map(async (id) => {
          try {
            const snap = await getDoc(doc(db, 'clubs', id));
            return snap.exists() ? (snap.data() as FirestoreClubDoc) : null;
          } catch {
            return null;
          }
        }),
      );
      return loaded.filter(
        (c): c is FirestoreClubDoc =>
          c !== null && (isClubOwner(c, user) || c.status !== 'disabled'),
      );
    },
    async listAllClubs() {
      const snap = await getDocs(collection(db, 'clubs'));
      return snap.docs.map((d) => d.data() as FirestoreClubDoc);
    },
    async listClubVideos(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'videos'));
      return snap.docs.map((d) => d.data() as FirestoreClubVideoDoc);
    },
    async setClubVideo(clubId, video) {
      await setDoc(doc(db, 'clubs', clubId, 'videos', video.id), video, { merge: true });
    },
    async deleteClubVideo(clubId, videoId) {
      await deleteDoc(doc(db, 'clubs', clubId, 'videos', videoId));
    },
    async listInvites(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'invites'));
      return snap.docs.map((d) => d.data() as FirestoreInviteDoc);
    },
    async getInvite(clubId, inviteId) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'invites', inviteId));
      return snap.exists() ? (snap.data() as FirestoreInviteDoc) : null;
    },
    async setInvite(clubId, invite) {
      await setDoc(doc(db, 'clubs', clubId, 'invites', invite.id), invite, { merge: true });
    },
    async deleteInvite(clubId, inviteId) {
      await deleteDoc(doc(db, 'clubs', clubId, 'invites', inviteId));
    },
    async findInvitesByEmail(email) {
      const clean = normalizeEmail(email);
      if (!clean) return [];
      // Check Limitless Boxing + query any club invite if indexed/permitted
      const limitlessInvite = await getDoc(
        doc(db, 'clubs', LIMITLESS_BOXING_CLUB_ID, 'invites', clean),
      ).catch(() => null);
      const results: FirestoreInviteDoc[] = [];
      if (limitlessInvite?.exists()) {
        results.push(limitlessInvite.data() as FirestoreInviteDoc);
      }
      try {
        const clubsSnap = await getDocs(
          query(collection(db, 'clubs'), where('ownerEmails', 'array-contains', clean)),
        );
        for (const c of clubsSnap.docs) {
          const inv = await getDoc(doc(db, 'clubs', c.id, 'invites', clean)).catch(() => null);
          if (inv?.exists()) results.push(inv.data() as FirestoreInviteDoc);
        }
      } catch {
        // Collection queries may be restricted by rules; direct club invite lookups still run
      }
      return results;
    },
    async listClubMembers(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'members'));
      return snap.docs.map((d) => d.data() as FirestoreClubMemberDoc);
    },
    async getClubMember(clubId, uid) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'members', uid));
      return snap.exists() ? (snap.data() as FirestoreClubMemberDoc) : null;
    },
    async setClubMember(clubId, member) {
      await setDoc(doc(db, 'clubs', clubId, 'members', member.uid), member, { merge: true });
    },
    async deleteClubMember(clubId, uid) {
      await deleteDoc(doc(db, 'clubs', clubId, 'members', uid));
    },
    async listUserSessions(uid) {
      const snap = await getDocs(collection(db, 'users', uid, 'sessions'));
      return snap.docs.map((d) => d.data() as FirestoreSessionSummaryDoc);
    },
    async setUserSession(uid, session) {
      await setDoc(doc(db, 'users', uid, 'sessions', session.id), session, { merge: true });
    },
    async deleteUserSessions(uid) {
      const snap = await getDocs(collection(db, 'users', uid, 'sessions'));
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    },
  };
}

let sharedMemoryBackend: StoreBackend | null = null;

export function getDefaultStoreBackend(): StoreBackend {
  const db = getFirestoreDb();
  if (db) return createFirestoreStoreBackend(db);
  if (!sharedMemoryBackend) {
    sharedMemoryBackend = createMemoryStoreBackend(true);
  }
  return sharedMemoryBackend;
}

export function resetSharedMemoryBackend(): void {
  sharedMemoryBackend = null;
}

// ============================================================================
// DOMAIN OPERATIONS (Auth sync, Limitless owner, Coach Club/Videos/Students/Monitor)
// ============================================================================

export function canJoinAnotherClub(
  user: Pick<
    FirestoreUserDoc,
    'primaryClubId' | 'homeClubChangedAt' | 'lastClubJoinedAt' | 'clubSwitchExempt'
  >,
  targetClubId: string,
  now: Date = new Date(),
):
  | { allowed: true }
  | { allowed: false; daysRemaining: number; nextAllowedAt: string; reason: string } {
  if (user.clubSwitchExempt === true) {
    return { allowed: true };
  }
  const changedAt = user.homeClubChangedAt ?? user.lastClubJoinedAt ?? null;
  if (!user.primaryClubId && !changedAt) {
    return { allowed: true };
  }
  if (user.primaryClubId === targetClubId) {
    return { allowed: true };
  }
  const status = getHomeClubSwitchStatus(changedAt, now.getTime());
  if (!status.allowed && status.nextAllowedAt) {
    const nextDateLabel = formatShortUtcDate(status.nextAllowedAt);
    return {
      allowed: false,
      daysRemaining: status.daysRemaining,
      nextAllowedAt: status.nextAllowedAt,
      reason: `You can switch or leave your home club once every ${CLUB_SWITCH_COOLDOWN_DAYS} days (${status.daysRemaining} days left, next change allowed ${nextDateLabel}).`,
    };
  }
  return { allowed: true };
}

export async function syncUserOnSignIn(
  authUser: AuthUserSummary,
  backend: StoreBackend = getDefaultStoreBackend(),
  ownerEmailsOverride?: string[],
): Promise<FirestoreUserDoc> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanEmail = normalizeEmail(authUser.email);
  const existing = await backend.getUser(authUser.uid);

  const isLimitlessOwner = isLimitlessOwnerEmail(
    cleanEmail,
    ownerEmailsOverride ? ownerEmailsOverride.join(',') : undefined,
  );

  const clubIds = new Set<string>(existing?.clubIds ?? []);
  let role: AccountRole = existing?.role ?? 'boxer';
  let primaryClubId = existing?.primaryClubId ?? null;
  let homeClubChangedAt = existing?.homeClubChangedAt ?? existing?.lastClubJoinedAt ?? null;
  let homeClubChangedAtMs =
    existing?.homeClubChangedAtMs ??
    (homeClubChangedAt && !Number.isNaN(Date.parse(homeClubChangedAt))
      ? Date.parse(homeClubChangedAt)
      : null);
  let lastClubJoinedAt = existing?.lastClubJoinedAt ?? homeClubChangedAt;
  let clubSwitchExempt = existing?.clubSwitchExempt ?? false;
  let joinedInviteCode = existing?.joinedInviteCode ?? null;
  let pendingNotice: PendingClubNotice | null = existing?.pendingClubNotice ?? null;
  const notifiedDisabledClubIds = new Set<string>(existing?.notifiedDisabledClubIds ?? []);

  // Preserve country and trialStartIso once set at first sign-in
  const country = existing?.country ? normalizeCountryCode(existing.country) : detectCountry();
  const trialStartIso =
    existing?.trialStartIso && !Number.isNaN(Date.parse(existing.trialStartIso))
      ? existing.trialStartIso
      : nowIso;
  const isSubscribed = existing?.isSubscribed === true;

  if (isLimitlessOwner) {
    role = 'coach';
    clubIds.add(LIMITLESS_BOXING_CLUB_ID);
    primaryClubId = primaryClubId ?? LIMITLESS_BOXING_CLUB_ID;

    // Ensure Limitless Boxing doc exists and includes this owner
    const existingLimitless = await backend.getClub(LIMITLESS_BOXING_CLUB_ID);
    if (!existingLimitless) {
      const seed = buildLimitlessClubSeedDoc(ownerEmailsOverride);
      if (!seed.ownerEmails.includes(cleanEmail) && cleanEmail) {
        seed.ownerEmails.push(cleanEmail);
      }
      seed.ownerUid = authUser.uid;
      await backend.setClub(seed);
    } else if (cleanEmail && !existingLimitless.ownerEmails.includes(cleanEmail)) {
      await backend.setClub({
        ...existingLimitless,
        ownerEmails: [...existingLimitless.ownerEmails, cleanEmail],
      });
    }
  }

  // Detect clubs where the user was removed or the club was disabled
  const membershipCheckIds = new Set<string>(clubIds);
  if (primaryClubId) membershipCheckIds.add(primaryClubId);
  for (const cId of membershipCheckIds) {
    const club = await backend.getClub(cId).catch(() => null);
    if (!club) continue;
    const actorIsOwner = isClubOwner(club, { uid: authUser.uid, email: cleanEmail });
    if (actorIsOwner) continue;

    if (club.status === 'disabled') {
      if (primaryClubId === cId) primaryClubId = null;
      clubIds.delete(cId);
      clubSwitchExempt = true;
      if (!notifiedDisabledClubIds.has(cId)) {
        notifiedDisabledClubIds.add(cId);
        if (!pendingNotice) {
          pendingNotice = {
            type: 'disabled',
            clubId: cId,
            clubName: club.name,
            message: 'This club is no longer active',
          };
        }
      }
      continue;
    }

    const member = await backend.getClubMember(cId, authUser.uid).catch(() => null);
    if (!member) {
      if (primaryClubId === cId) primaryClubId = null;
      clubIds.delete(cId);
      clubSwitchExempt = true;
      if (!pendingNotice) {
        pendingNotice = {
          type: 'removed',
          clubId: cId,
          clubName: club.name,
          message: `You are no longer a member of ${club.name}.`,
        };
      }
    }
  }

  // Check pending email invites so invited students auto-join active clubs on sign-in.
  // Free join without a subscription applies to Limitless Boxing ONLY; other clubs require active subscription.
  // Used ('accepted'), 'revoked', or expired invites never auto-rejoin.
  if (cleanEmail) {
    const matchingInvites = await backend.findInvitesByEmail(cleanEmail);
    for (const inv of matchingInvites) {
      if (inv.status !== 'pending') continue;
      if (inv.expiresAt && !Number.isNaN(Date.parse(inv.expiresAt)) && nowMs >= Date.parse(inv.expiresAt)) {
        continue;
      }
      const isLimitlessFreeJoin = inv.clubId === LIMITLESS_BOXING_CLUB_ID;
      if (!isLimitlessFreeJoin && !isSubscribed) {
        continue;
      }
      const invClub = await backend.getClub(inv.clubId).catch(() => null);
      if (!invClub || invClub.status === 'disabled') continue;

      const switchCheck = canJoinAnotherClub(
        { primaryClubId, homeClubChangedAt, lastClubJoinedAt, clubSwitchExempt },
        inv.clubId,
        new Date(nowMs),
      );
      if (!switchCheck.allowed) continue;

      if (role !== 'coach') {
        clubIds.clear();
      }
      clubIds.add(inv.clubId);
      primaryClubId = inv.clubId;
      homeClubChangedAt = nowIso;
      homeClubChangedAtMs = nowMs;
      lastClubJoinedAt = nowIso;
      clubSwitchExempt = false;
      joinedInviteCode = inv.code ?? inv.id;
      await backend.setInvite(inv.clubId, {
        ...inv,
        status: 'accepted',
        acceptedByUid: authUser.uid,
        acceptedAt: nowIso,
      });

      const existingMember = await backend.getClubMember(inv.clubId, authUser.uid);
      if (!existingMember) {
        await backend.setClubMember(inv.clubId, {
          uid: authUser.uid,
          clubId: inv.clubId,
          name: existing?.name || authUser.displayName || cleanEmail.split('@')[0] || 'Boxer',
          email: cleanEmail,
          coachShareConsent: existing?.coachShareConsent === true,
          sessionsCompleted: 0,
          lastSessionDate: null,
          programProgressSummary: '0/6 sessions',
          latestJabCrossScore: null,
          skipReasons: [],
          joinedAt: nowIso,
          inviteCode: inv.code ?? inv.id,
          joinedViaInvite: true,
        });
      }
      // One home club at a time for boxers
      if (role !== 'coach') break;
    }
  }

  const normalizedClubIds =
    role === 'coach'
      ? Array.from(clubIds)
      : primaryClubId
        ? [primaryClubId]
        : [];

  const savedUser: FirestoreUserDoc = {
    uid: authUser.uid,
    name: existing?.name || authUser.displayName || '',
    email: cleanEmail,
    role,
    clubIds: normalizedClubIds,
    primaryClubId,
    coachShareConsent: existing?.coachShareConsent ?? null,
    country,
    trialStartIso,
    isSubscribed,
    homeClubChangedAt,
    homeClubChangedAtMs,
    lastClubJoinedAt,
    clubSwitchExempt,
    joinedInviteCode,
    aiReviewUsage: existing?.aiReviewUsage ?? null,
    coachCreditUsedMonth: existing?.coachCreditUsedMonth ?? null,
    pendingClubNotice: null,
    notifiedDisabledClubIds: Array.from(notifiedDisabledClubIds),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  await backend.setUser(savedUser);
  return {
    ...savedUser,
    pendingClubNotice: pendingNotice,
  };
}

export async function seedLimitlessBoxingClub(
  actor: FirestoreUserDoc,
  backend: StoreBackend = getDefaultStoreBackend(),
  ownerEmailsOverride?: string[],
): Promise<FirestoreClubDoc> {
  const isOwner = isLimitlessOwnerEmail(
    actor.email,
    ownerEmailsOverride ? ownerEmailsOverride.join(',') : undefined,
  );
  if (!isOwner && actor.role !== 'coach') {
    throw new StoreAuthorizationError('Only a Limitless Boxing owner can seed Limitless Boxing.');
  }
  const seed = buildLimitlessClubSeedDoc(ownerEmailsOverride);
  const email = normalizeEmail(actor.email);
  if (email && !seed.ownerEmails.includes(email)) {
    seed.ownerEmails.push(email);
  }
  seed.ownerUid = actor.uid;
  await backend.setClub(seed);
  return seed;
}

export async function createCoachClubForUser(
  user: FirestoreUserDoc,
  input: CreateCoachClubInput,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<{ user: FirestoreUserDoc; club: FirestoreClubDoc }> {
  const name = input.name.trim().slice(0, 60);
  const area = input.area.trim().slice(0, 40);
  const openHours = input.openHours.trim().slice(0, 40) || '6:00 AM – 9:00 PM';
  const tagline = input.tagline.trim().slice(0, 120) || 'Coach-led boxing training';
  const fee = Math.max(0, Math.round(Number.isFinite(input.monthlyFeeInr) ? input.monthlyFeeInr : 0));

  if (!name || !area) {
    throw new Error('Club name and area are required.');
  }

  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || 'club';
  const clubId = `club-${slug}-${Date.now().toString(36).slice(-4)}`;
  const nowIso = new Date().toISOString();
  const email = normalizeEmail(user.email);

  const club: FirestoreClubDoc = {
    id: clubId,
    name,
    area,
    city: 'Chennai',
    openHours,
    monthlyFeeInr: fee,
    tagline,
    about: `${name} in ${area} — coached by ${user.name || 'Head Coach'}.`,
    ownerUid: user.uid,
    ownerEmails: email ? [email] : [],
    coaches: [
      {
        name: user.name || 'Head Coach',
        role: 'Head Coach & Owner',
        experience: 'Club Owner',
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await backend.setClub(club);

  const nextClubIds = Array.from(new Set([...user.clubIds, clubId]));
  const nextUser: FirestoreUserDoc = {
    ...user,
    role: 'coach',
    clubIds: nextClubIds,
    primaryClubId: clubId,
    updatedAt: nowIso,
  };
  await backend.setUser(nextUser);

  return { user: nextUser, club };
}

export async function updateOwnedClub(
  actor: FirestoreUserDoc,
  clubId: string,
  updates: Partial<CreateCoachClubInput> & { schedule?: ClubScheduleSlot[] },
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubDoc> {
  if (actor.role !== 'coach') {
    throw new StoreAuthorizationError('Only coaches can edit clubs.');
  }
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  if (!isClubOwner(club, actor)) {
    throw new StoreAuthorizationError('You can only edit clubs you own.');
  }
  if (club.status === 'disabled') {
    throw new StoreAuthorizationError('This club is disabled and cannot be edited.');
  }

  const next: FirestoreClubDoc = {
    ...club,
    name: updates.name !== undefined ? updates.name.trim().slice(0, 60) || club.name : club.name,
    area: updates.area !== undefined ? updates.area.trim().slice(0, 40) || club.area : club.area,
    openHours:
      updates.openHours !== undefined
        ? updates.openHours.trim().slice(0, 40) || club.openHours
        : club.openHours,
    monthlyFeeInr:
      updates.monthlyFeeInr !== undefined && Number.isFinite(updates.monthlyFeeInr)
        ? Math.max(0, Math.round(updates.monthlyFeeInr))
        : club.monthlyFeeInr,
    tagline:
      updates.tagline !== undefined
        ? updates.tagline.trim().slice(0, 120) || club.tagline
        : club.tagline,
    schedule: updates.schedule !== undefined ? updates.schedule : club.schedule,
    updatedAt: new Date().toISOString(),
  };

  await backend.setClub(next);
  return next;
}

export async function addClubVideoAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  input: SaveClubVideoInput,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubVideoDoc> {
  if (actor.role !== 'coach') {
    throw new StoreAuthorizationError('Only coaches can manage club videos.');
  }
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  if (!isClubOwner(club, actor)) {
    throw new StoreAuthorizationError('You can only add videos to clubs you own.');
  }
  if (club.status === 'disabled') {
    throw new StoreAuthorizationError('Cannot edit videos while club is disabled.');
  }

  const title = input.title.trim().slice(0, 80);
  if (!title) throw new Error('Video title is required.');

  const urlCheck = validateCoachVideoUrl(input.url);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.reason);
  }

  const nowIso = new Date().toISOString();
  const video: FirestoreClubVideoDoc = {
    id: `vid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    clubId,
    title,
    url: urlCheck.url,
    sourceType: urlCheck.sourceType,
    level: input.level,
    category: input.category,
    durationMin: Math.max(1, Math.min(180, Math.round(input.durationMin || 5))),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await backend.setClubVideo(clubId, video);
  return video;
}

export async function updateClubVideoAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  videoId: string,
  input: SaveClubVideoInput,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubVideoDoc> {
  if (actor.role !== 'coach') {
    throw new StoreAuthorizationError('Only coaches can manage club videos.');
  }
  const club = await backend.getClub(clubId);
  if (!club || !isClubOwner(club, actor)) {
    throw new StoreAuthorizationError('You can only edit videos in clubs you own.');
  }
  if (club.status === 'disabled') {
    throw new StoreAuthorizationError('Cannot edit videos while club is disabled.');
  }

  const existing = (await backend.listClubVideos(clubId)).find((v) => v.id === videoId);
  if (!existing) throw new Error('Video not found.');

  const title = input.title.trim().slice(0, 80);
  if (!title) throw new Error('Video title is required.');

  const urlCheck = validateCoachVideoUrl(input.url);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.reason);
  }

  const updated: FirestoreClubVideoDoc = {
    ...existing,
    title,
    url: urlCheck.url,
    sourceType: urlCheck.sourceType,
    level: input.level,
    category: input.category,
    durationMin: Math.max(1, Math.min(180, Math.round(input.durationMin || existing.durationMin))),
    updatedAt: new Date().toISOString(),
  };

  await backend.setClubVideo(clubId, updated);
  return updated;
}

export async function deleteClubVideoAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  videoId: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<void> {
  if (actor.role !== 'coach') {
    throw new StoreAuthorizationError('Only coaches can delete club videos.');
  }
  const club = await backend.getClub(clubId);
  if (!club || !isClubOwner(club, actor)) {
    throw new StoreAuthorizationError('You can only delete videos in clubs you own.');
  }
  if (club.status === 'disabled') {
    throw new StoreAuthorizationError('Cannot delete videos while club is disabled.');
  }
  await backend.deleteClubVideo(clubId, videoId);
}

export async function inviteStudentByEmailAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  rawEmail: string,
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<FirestoreInviteDoc> {
  if (actor.role !== 'coach') {
    throw new StoreAuthorizationError('Only coaches can invite students.');
  }
  const club = await backend.getClub(clubId);
  if (!club || !isClubOwner(club, actor)) {
    throw new StoreAuthorizationError('You can only invite students to clubs you own.');
  }
  if (club.status === 'disabled') {
    throw new StoreAuthorizationError('Cannot invite students while club is disabled.');
  }

  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    throw new Error('Please enter a valid student email address.');
  }

  const createdAt = new Date(nowMs).toISOString();
  const expiresAtMs = nowMs + INVITE_EXPIRY_DAYS * MS_PER_DAY;
  const expiresAt = new Date(expiresAtMs).toISOString();
  const code = generateInviteCode(24);
  const inviteId = clubId === LIMITLESS_BOXING_CLUB_ID ? code : email;

  const invite: FirestoreInviteDoc = {
    id: inviteId,
    clubId,
    method: 'email',
    email,
    code,
    invitedByUid: actor.uid,
    status: 'pending',
    createdAt,
    expiresAt,
    expiresAtMs,
  };

  await backend.setInvite(clubId, invite);
  return invite;
}

export async function createLimitlessInviteAsCoach(
  actor: FirestoreUserDoc,
  input: { method: InviteMethod; email?: string; phone?: string; defaultCountryCode?: string },
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<FirestoreInviteDoc> {
  if (actor.role !== 'coach') {
    throw new StoreAuthorizationError('Only coaches can invite students.');
  }
  const club = await backend.getClub(LIMITLESS_BOXING_CLUB_ID);
  if (!club || !isClubOwner(club, actor)) {
    throw new StoreAuthorizationError('Only a Limitless Boxing coach can create Limitless invites.');
  }
  if (club.status === 'disabled') {
    throw new StoreAuthorizationError('Cannot invite students while club is disabled.');
  }

  const createdAt = new Date(nowMs).toISOString();
  const expiresAtMs = nowMs + INVITE_EXPIRY_DAYS * MS_PER_DAY;
  const expiresAt = new Date(expiresAtMs).toISOString();
  const code = generateInviteCode(24);

  if (input.method === 'phone') {
    const phone = normalizePhoneToE164(input.phone, input.defaultCountryCode ?? '+91');
    if (!phone) {
      throw new Error('Please enter a valid mobile number (e.g. +919876543210 or 9876543210).');
    }
    const invite: FirestoreInviteDoc = {
      id: code,
      clubId: LIMITLESS_BOXING_CLUB_ID,
      method: 'phone',
      phone,
      code,
      invitedByUid: actor.uid,
      status: 'pending',
      createdAt,
      expiresAt,
      expiresAtMs,
    };
    await backend.setInvite(LIMITLESS_BOXING_CLUB_ID, invite);
    return invite;
  }

  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    throw new Error('Please enter a valid student email address.');
  }
  const invite: FirestoreInviteDoc = {
    id: code,
    clubId: LIMITLESS_BOXING_CLUB_ID,
    method: 'email',
    email,
    code,
    invitedByUid: actor.uid,
    status: 'pending',
    createdAt,
    expiresAt,
    expiresAtMs,
  };
  await backend.setInvite(LIMITLESS_BOXING_CLUB_ID, invite);
  return invite;
}

export async function revokeClubInviteAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  inviteId: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreInviteDoc> {
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  const admin = await backend.isAdmin(actor.uid);
  if (!isClubOwner(club, actor) && !admin) {
    throw new StoreAuthorizationError('Only the club owner can revoke invites.');
  }
  const existing = await backend.getInvite(clubId, inviteId);
  if (!existing) {
    throw new Error('Invite not found.');
  }
  const revoked: FirestoreInviteDoc = {
    ...existing,
    status: 'revoked',
  };
  await backend.setInvite(clubId, revoked);
  return revoked;
}

export async function redeemClubInviteByCode(
  user: FirestoreUserDoc,
  clubId: string,
  code: string,
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<{ user: FirestoreUserDoc; invite: FirestoreInviteDoc }> {
  const cleanCode = code.trim();
  if (!cleanCode) {
    throw new StoreAuthorizationError(INVALID_INVITE_MESSAGE);
  }

  const club = await backend.getClub(clubId);
  if (!club || club.status === 'disabled') {
    throw new StoreAuthorizationError('This club is no longer active.');
  }

  let invite = await backend.getInvite(clubId, cleanCode);
  if (!invite) {
    // Also support lookup when an email-keyed invite has a matching code field
    const allInvites = await backend.listInvites(clubId).catch(() => []);
    invite = allInvites.find((i) => i.code === cleanCode) ?? null;
  }

  if (!invite || invite.clubId !== clubId) {
    throw new StoreAuthorizationError(INVALID_INVITE_MESSAGE);
  }
  if (invite.status !== 'pending') {
    throw new StoreAuthorizationError(INVALID_INVITE_MESSAGE);
  }
  const expiresMs =
    typeof invite.expiresAtMs === 'number'
      ? invite.expiresAtMs
      : invite.expiresAt
        ? Date.parse(invite.expiresAt)
        : NaN;
  if (Number.isFinite(expiresMs) && nowMs >= expiresMs) {
    throw new StoreAuthorizationError(INVALID_INVITE_MESSAGE);
  }

  // Free join applies to Limitless Boxing ONLY. Every other club needs an active subscription.
  const isLimitlessFreeJoin = clubId === LIMITLESS_BOXING_CLUB_ID;
  if (!isLimitlessFreeJoin && user.isSubscribed !== true) {
    throw new StoreAuthorizationError('Subscribe to join this club');
  }

  const now = new Date(nowMs);
  const switchCheck = canJoinAnotherClub(user, clubId, now);
  if (!switchCheck.allowed) {
    throw new StoreAuthorizationError(switchCheck.reason);
  }

  const nowIso = now.toISOString();
  const prevClubId = user.primaryClubId;
  if (prevClubId && prevClubId !== clubId && user.role !== 'coach') {
    await backend.deleteClubMember(prevClubId, user.uid).catch(() => undefined);
  }

  const acceptedInvite: FirestoreInviteDoc = {
    ...invite,
    status: 'accepted',
    acceptedByUid: user.uid,
    acceptedAt: nowIso,
  };
  await backend.setInvite(clubId, acceptedInvite);

  const nextClubIds =
    user.role === 'coach'
      ? Array.from(new Set([...user.clubIds, clubId]))
      : [clubId];

  // Free join gives club access ONLY: never modifies isSubscribed, coachCreditUsedMonth, or trialStartIso.
  const nextUser: FirestoreUserDoc = {
    ...user,
    clubIds: nextClubIds,
    primaryClubId: clubId,
    homeClubChangedAt: nowIso,
    homeClubChangedAtMs: nowMs,
    lastClubJoinedAt: nowIso,
    clubSwitchExempt: false,
    joinedInviteCode: cleanCode,
    updatedAt: nowIso,
  };
  await backend.setUser(nextUser);

  await backend.setClubMember(clubId, {
    uid: user.uid,
    clubId,
    name: user.name || user.email.split('@')[0] || 'Boxer',
    email: user.email,
    coachShareConsent: user.coachShareConsent === true,
    sessionsCompleted: 0,
    lastSessionDate: null,
    programProgressSummary: '0/6 sessions',
    latestJabCrossScore: null,
    skipReasons: [],
    joinedAt: nowIso,
    inviteCode: cleanCode,
    joinedViaInvite: true,
  });

  return { user: nextUser, invite: acceptedInvite };
}

export async function removeStudentFromClubAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  target: { uid?: string; email?: string; inviteId?: string },
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<void> {
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  const admin = await backend.isAdmin(actor.uid);
  const owner = isClubOwner(club, actor);
  if (!owner && !admin) {
    throw new StoreAuthorizationError('Only the club owner or a RoundOne admin can remove members.');
  }

  if (target.uid) {
    await backend.deleteClubMember(clubId, target.uid);
    try {
      const targetUser = await backend.getUser(target.uid);
      if (targetUser) {
        const nextClubIds = targetUser.clubIds.filter((id) => id !== clubId);
        await backend.setUser({
          ...targetUser,
          clubIds: nextClubIds,
          primaryClubId: targetUser.primaryClubId === clubId ? null : targetUser.primaryClubId,
          clubSwitchExempt: true,
          pendingClubNotice: {
            type: 'removed',
            clubId,
            clubName: club.name,
            message: `You are no longer a member of ${club.name}.`,
          },
          updatedAt: new Date().toISOString(),
        });
      }
    } catch {
      // In Firestore rules where cross-user reads are restricted, syncUserOnSignIn clears primaryClubId on next open.
    }
  }

  if (target.inviteId && !target.uid) {
    const existing = await backend.getInvite(clubId, target.inviteId);
    if (existing) {
      await backend.setInvite(clubId, { ...existing, status: 'revoked' });
    }
    return;
  }

  const cleanEmail = normalizeEmail(target.email);
  if (cleanEmail) {
    const existingInvites = await backend.listInvites(clubId);
    const matching = existingInvites.filter(
      (i) => normalizeEmail(i.id) === cleanEmail || normalizeEmail(i.email) === cleanEmail,
    );
    if (!target.uid) {
      for (const inv of matching) {
        await backend.setInvite(clubId, { ...inv, status: 'revoked' });
      }
      if (matching.length === 0) {
        await backend.deleteInvite(clubId, cleanEmail);
      }
    } else {
      // Keep the member's old invite as 'accepted' (used) so they cannot rejoin without a new invite
      for (const oldInvite of matching) {
        if (oldInvite.status === 'pending') {
          await backend.setInvite(clubId, { ...oldInvite, status: 'accepted' });
        }
      }
    }
  }
}

export async function disableClub(
  actor: FirestoreUserDoc,
  clubId: string,
  options: { reason?: string; asRole?: ClubDisabledBy } = {},
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubDoc> {
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  const admin = await backend.isAdmin(actor.uid);
  const owner = isClubOwner(club, actor);
  if (!owner && !admin) {
    throw new StoreAuthorizationError('Only the club owner or a RoundOne admin can disable this club.');
  }

  const disabledBy: ClubDisabledBy =
    options.asRole === 'admin' && admin
      ? 'admin'
      : options.asRole === 'owner' && owner
        ? 'owner'
        : admin && !owner
          ? 'admin'
          : admin
            ? 'admin'
            : 'owner';

  const nowIso = new Date().toISOString();
  const nextClub: FirestoreClubDoc = {
    ...club,
    status: 'disabled',
    disabledBy,
    disabledByUid: actor.uid,
    disabledAt: nowIso,
    disabledReason: options.reason?.trim() ? options.reason.trim().slice(0, 200) : null,
    updatedAt: nowIso,
  };
  await backend.setClub(nextClub);

  // Revoke all pending invites (keep accepted invites as used)
  const clubInvites = await backend.listInvites(clubId);
  await Promise.all(
    clubInvites
      .filter((inv) => inv.status === 'pending')
      .map((inv) => backend.setInvite(clubId, { ...inv, status: 'revoked' })),
  );

  // Clear primaryClubId, exempt from 30-day switch cooldown, and queue one-time notice without deleting members or history
  const clubMembers = await backend.listClubMembers(clubId);
  for (const m of clubMembers) {
    try {
      const u = await backend.getUser(m.uid);
      if (u) {
        const alreadyNotified = u.notifiedDisabledClubIds?.includes(clubId) ?? false;
        await backend.setUser({
          ...u,
          clubIds: u.clubIds.filter((id) => id !== clubId),
          primaryClubId: u.primaryClubId === clubId ? null : u.primaryClubId,
          clubSwitchExempt: true,
          notifiedDisabledClubIds: alreadyNotified
            ? u.notifiedDisabledClubIds
            : [...(u.notifiedDisabledClubIds ?? []), clubId],
          pendingClubNotice: alreadyNotified
            ? u.pendingClubNotice
            : {
                type: 'disabled',
                clubId,
                clubName: club.name,
                message: 'This club is no longer active',
              },
          updatedAt: nowIso,
        });
      }
    } catch {
      // Member's own syncUserOnSignIn clears primaryClubId and displays the notice on next open
    }
  }

  return nextClub;
}

export async function enableClub(
  actor: FirestoreUserDoc,
  clubId: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubDoc> {
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  const admin = await backend.isAdmin(actor.uid);
  const owner = isClubOwner(club, actor);

  if (club.status !== 'disabled') {
    return club;
  }

  if (club.disabledBy === 'admin') {
    if (!admin) {
      throw new StoreAuthorizationError('Disabled by RoundOne. Contact support.');
    }
  } else if (!owner && !admin) {
    throw new StoreAuthorizationError('Only the club owner or a RoundOne admin can enable this club.');
  }

  const nextClub: FirestoreClubDoc = {
    ...club,
    status: 'active',
    disabledBy: null,
    disabledByUid: null,
    disabledAt: null,
    disabledReason: null,
    updatedAt: new Date().toISOString(),
  };
  await backend.setClub(nextClub);
  return nextClub;
}

export async function joinClubAsUser(
  user: FirestoreUserDoc,
  clubId: string,
  backend: StoreBackend = getDefaultStoreBackend(),
  now: Date = new Date(),
  options: { requireSubscription?: boolean; inviteCode?: string | null } = {},
): Promise<FirestoreUserDoc> {
  if (options.inviteCode) {
    const redeemed = await redeemClubInviteByCode(
      user,
      clubId,
      options.inviteCode,
      backend,
      now.getTime(),
    );
    return redeemed.user;
  }

  const club = await backend.getClub(clubId);
  if (!club || club.status === 'disabled') {
    throw new StoreAuthorizationError('This club is no longer active.');
  }

  const enforceSub = options.requireSubscription !== false;
  if (enforceSub && user.isSubscribed !== true && !isClubOwner(club, user)) {
    throw new StoreAuthorizationError('Subscribe to join this club');
  }

  const switchCheck = canJoinAnotherClub(user, clubId, now);
  if (!switchCheck.allowed) {
    throw new StoreAuthorizationError(switchCheck.reason);
  }

  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const prevClubId = user.primaryClubId;
  if (prevClubId && prevClubId !== clubId && user.role !== 'coach') {
    await backend.deleteClubMember(prevClubId, user.uid).catch(() => undefined);
  }

  // One home club at a time for boxers
  const nextClubIds =
    user.role === 'coach'
      ? Array.from(new Set([...user.clubIds, clubId]))
      : [clubId];

  const nextUser: FirestoreUserDoc = {
    ...user,
    clubIds: nextClubIds,
    primaryClubId: clubId,
    homeClubChangedAt: nowIso,
    homeClubChangedAtMs: nowMs,
    lastClubJoinedAt: nowIso,
    clubSwitchExempt: false,
    joinedInviteCode: null,
    updatedAt: nowIso,
  };
  await backend.setUser(nextUser);

  const existingMember = await backend.getClubMember(clubId, user.uid);
  if (!existingMember) {
    await backend.setClubMember(clubId, {
      uid: user.uid,
      clubId,
      name: user.name || user.email.split('@')[0] || 'Boxer',
      email: user.email,
      coachShareConsent: user.coachShareConsent === true,
      sessionsCompleted: 0,
      lastSessionDate: null,
      programProgressSummary: '0/6 sessions',
      latestJabCrossScore: null,
      skipReasons: [],
      joinedAt: nowIso,
    });
  }
  return nextUser;
}

export async function leaveHomeClubAsUser(
  user: FirestoreUserDoc,
  clubId: string,
  backend: StoreBackend = getDefaultStoreBackend(),
  now: Date = new Date(),
): Promise<FirestoreUserDoc> {
  if (user.clubSwitchExempt !== true) {
    const changedAt = user.homeClubChangedAt ?? user.lastClubJoinedAt ?? null;
    const status = getHomeClubSwitchStatus(changedAt, now.getTime());
    if (!status.allowed && status.nextAllowedAt) {
      throw new StoreAuthorizationError(
        `You can leave or switch your home club after ${formatShortUtcDate(status.nextAllowedAt)} (${status.daysRemaining} days left).`,
      );
    }
  }

  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  await backend.deleteClubMember(clubId, user.uid).catch(() => undefined);

  const nextUser: FirestoreUserDoc = {
    ...user,
    clubIds: user.clubIds.filter((id) => id !== clubId),
    primaryClubId: user.primaryClubId === clubId ? null : user.primaryClubId,
    homeClubChangedAt: nowIso,
    homeClubChangedAtMs: nowMs,
    lastClubJoinedAt: nowIso,
    clubSwitchExempt: false,
    joinedInviteCode: null,
    updatedAt: nowIso,
  };
  await backend.setUser(nextUser);
  return nextUser;
}

export async function updateUserCountry(
  user: FirestoreUserDoc,
  countryCode: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreUserDoc> {
  const cleanCountry = normalizeCountryCode(countryCode);
  const nextUser: FirestoreUserDoc = {
    ...user,
    country: cleanCountry,
    // Never reset or extend trialStartIso when changing country
    trialStartIso: user.trialStartIso,
    updatedAt: new Date().toISOString(),
  };
  await backend.setUser(nextUser);
  return nextUser;
}

export async function updateUserSubscriptionPreview(
  user: FirestoreUserDoc,
  isSubscribed: boolean,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreUserDoc> {
  const nextUser: FirestoreUserDoc = {
    ...user,
    isSubscribed,
    updatedAt: new Date().toISOString(),
  };
  await backend.setUser(nextUser);
  return nextUser;
}

export async function recordUserAiReview(
  user: FirestoreUserDoc,
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<{ user: FirestoreUserDoc; remaining: number; recorded: boolean }> {
  const result = recordMonthlyAiReview(user.aiReviewUsage, null, nowMs);
  if (!result.recorded) {
    return { user, remaining: result.status.remaining, recorded: false };
  }
  const nextUser: FirestoreUserDoc = {
    ...user,
    aiReviewUsage: result.usage,
    updatedAt: new Date(nowMs).toISOString(),
  };
  await backend.setUser(nextUser);
  return { user: nextUser, remaining: result.status.remaining, recorded: true };
}

export async function setCoachShareConsent(
  user: FirestoreUserDoc,
  consent: boolean,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreUserDoc> {
  const nowIso = new Date().toISOString();
  const nextUser: FirestoreUserDoc = {
    ...user,
    coachShareConsent: consent,
    updatedAt: nowIso,
  };
  await backend.setUser(nextUser);

  for (const clubId of user.clubIds) {
    const existing = await backend.getClubMember(clubId, user.uid);
    if (existing) {
      await backend.setClubMember(clubId, {
        ...existing,
        coachShareConsent: consent,
      });
    } else {
      await backend.setClubMember(clubId, {
        uid: user.uid,
        clubId,
        name: user.name || user.email.split('@')[0] || 'Boxer',
        email: user.email,
        coachShareConsent: consent,
        sessionsCompleted: 0,
        lastSessionDate: null,
        programProgressSummary: '0/6 sessions',
        latestJabCrossScore: null,
        skipReasons: [],
        joinedAt: nowIso,
      });
    }
  }

  return nextUser;
}

export async function recordConsentedSessionSummary(
  user: FirestoreUserDoc,
  input: Omit<FirestoreSessionSummaryDoc, 'id' | 'uid' | 'clubId'>,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreSessionSummaryDoc | null> {
  if (user.coachShareConsent !== true) {
    return null;
  }

  const clubId = user.primaryClubId ?? user.clubIds[0] ?? null;
  const sessionDoc: FirestoreSessionSummaryDoc = {
    id: `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    uid: user.uid,
    clubId,
    date: input.date,
    finishedAt: input.finishedAt,
    programId: input.programId,
    programName: input.programName,
    sessionNumber: input.sessionNumber,
    minutes: input.minutes,
    cameraScoreSummary: input.cameraScoreSummary,
    skipReasons: input.skipReasons,
  };

  await backend.setUserSession(user.uid, sessionDoc);

  for (const cId of user.clubIds) {
    const existingMember = await backend.getClubMember(cId, user.uid);
    const prevCount = existingMember?.sessionsCompleted ?? 0;
    const prevSkips = existingMember?.skipReasons ?? [];
    await backend.setClubMember(cId, {
      uid: user.uid,
      clubId: cId,
      name: user.name || user.email.split('@')[0] || 'Boxer',
      email: user.email,
      coachShareConsent: true,
      sessionsCompleted: prevCount + 1,
      lastSessionDate: input.date,
      programProgressSummary: `${input.programName}: Session ${input.sessionNumber}`,
      latestJabCrossScore:
        input.cameraScoreSummary?.avgScore ?? existingMember?.latestJabCrossScore ?? null,
      skipReasons: [...prevSkips, ...input.skipReasons].slice(-20),
      joinedAt: existingMember?.joinedAt ?? new Date().toISOString(),
    });
  }

  return sessionDoc;
}

export async function getConsentedStudentMonitorRows(
  actor: FirestoreUserDoc,
  clubId: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubMemberDoc[]> {
  if (actor.role !== 'coach') {
    throw new StoreAuthorizationError('Only coaches can monitor students.');
  }
  const club = await backend.getClub(clubId);
  if (!club || !isClubOwner(club, actor)) {
    throw new StoreAuthorizationError('You can only monitor students in clubs you own.');
  }

  const members = await backend.listClubMembers(clubId);
  return members.filter((m) => m.coachShareConsent === true);
}

export async function deleteUserAccountData(
  user: FirestoreUserDoc,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<void> {
  await backend.deleteUserSessions(user.uid);
  for (const clubId of user.clubIds) {
    await backend.deleteClubMember(clubId, user.uid);
  }
  await backend.deleteUserDoc(user.uid);
}
