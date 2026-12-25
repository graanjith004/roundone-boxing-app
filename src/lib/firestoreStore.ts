import {
  Firestore,
  arrayUnion,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BoxingClub,
  ClubCoach,
  ClubScheduleSlot,
  ClubVideoCategory,
  LIMITLESS_BOXING_CLUB,
  LIMITLESS_BOXING_CLUB_ID,
} from '../data/clubs';
import { AuthUserSummary, getFirestoreDb } from './firebase';
import type { ClubPlanMediaDoc } from './planMedia';
import {
  CLUB_PLAN_MAX_STUDENTS,
  CLUB_PLAN_PRICE_MONTHLY_INR,
  CLUB_PLAN_TRIAL_DAYS,
  ClubPlanStatus,
  detectCountry,
  normalizeCountryCode,
} from '../config/pricing';
import {
  ClubBillingDoc,
  ProBillingDoc,
  createBillingAdapter,
} from './billing';
import {
  ClubWaitlistDoc,
  CoachProfileDoc,
  FastJoinAnswers,
  LIMITLESS_DEFAULT_COACH_PROFILE,
  PublicClubDoc,
  buildPublicClubProjection,
  mapJoinAgeGroupToUsageAgeGroup,
} from './coachProfiles';
import { MS_PER_DAY, MonthlyAiReviewUsage, recordMonthlyAiReview } from './plan';
import {
  INVITE_EXPIRY_DAYS,
  INVALID_INVITE_MESSAGE,
  formatShortUtcDate,
  generateInviteCode,
  getHomeClubSwitchStatus,
  normalizePhoneToE164,
} from './clubInvites';
import {
  StorageLike,
  WorkoutRecord,
  loadWorkouts,
  mergeWorkoutsById,
  saveWorkoutsList,
} from './activity';
import {
  UsageDayDoc,
  UsageVisitPayload,
  clearUsageCheckpoint,
  mergeVisitIntoUsageDay,
} from './usageTimer';
import { PILOT_MAX_CLUBS, PILOT_MODE } from '../config/pilot';
import {
  CLUB_NOT_OPEN_MESSAGE,
  CLUB_PENDING_JOIN_MESSAGE,
  PILOT_CLUB_CAP_MESSAGE,
  PILOT_CLUB_FULL_MESSAGE,
  countApprovedPilotClubs,
  getJoinBlockReason,
} from './pilotClubs';
import {
  normalizeClubBatches,
  normalizeImageLink,
  sanitizeClubBio,
} from './clubPage';
import { resolveVideoTrim } from './videoTrim';

// Note: Direct video file upload requires Firebase Storage on the Blaze plan, which is not enabled.

export type AccountRole = 'boxer' | 'coach';

export type ClubStatus = 'pending' | 'active' | 'rejected' | 'disabled';
export type ClubDisabledBy = 'owner' | 'admin';

export const CLUB_SWITCH_COOLDOWN_DAYS = 30;
export const MAX_OWNED_CLUBS_PER_USER = 3;
export const CLUB_CREATION_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour
export const CLAIM_CODE_EXPIRY_DAYS = 14;
export const CLUB_FULL_MESSAGE = 'This club is full. Ask your coach.';
export const INVALID_CLAIM_CODE_MESSAGE =
  'This claim code is invalid or has expired. Ask a RoundOne admin for a new one.';

export interface FirestoreAdminDoc {
  uid: string;
  active: boolean;
}

export interface FirestoreTrialDoc {
  uid: string;
  trialStartIso: string;
  createdAt: string;
}

export interface PendingClubNotice {
  type: 'removed' | 'disabled';
  clubId: string;
  clubName: string;
  message: string;
}

export interface SessionSkipReasonSummary {
  reason: string;
  segmentId: string;
  timestamp: string;
}

export type UserAgeGroup = 'adult' | 'under18';

export interface FirestoreWorkoutDoc extends WorkoutRecord {
  uid: string;
}

export interface FirestoreUserDoc {
  uid: string;
  name: string;
  email: string;
  role: AccountRole;
  clubIds: string[];
  ownedClubIds?: string[];
  primaryClubId: string | null;
  coachShareConsent: boolean | null;
  ageGroup?: UserAgeGroup | null;
  guardianConsent?: boolean | null;
  usageTrackingEnabled?: boolean;
  country?: string;
  trialStartIso?: string;
  isSubscribed?: boolean;
  homeClubChangedAt?: string | null;
  homeClubChangedAtMs?: number | null;
  lastClubJoinedAt?: string | null;
  lastClubCreatedAtMs?: number | null;
  clubSwitchExempt?: boolean;
  joinedInviteCode?: string | null;
  aiReviewUsage?: MonthlyAiReviewUsage | null;
  coachCreditUsedMonth?: string | null;
  pendingClubNotice?: PendingClubNotice | null;
  notifiedDisabledClubIds?: string[];
  /** Part 12: ISO timestamp when user chose student/coach role after sign-in (null = not chosen yet). */
  roleChosenAt?: string | null;
  /** Part 12: Coach who also trains sees Train and Progress tabs. */
  coachAlsoTrains?: boolean;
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
  planStatus?: ClubPlanStatus;
  trialEndsAt?: string | null;
  trialEndsAtMs?: number | null;
  pricePerMonthInr?: number;
  billingPreview?: boolean;
  studentCount?: number;
  lastRemovedMemberUid?: string | null;
  claimedWithCode?: string | null;
  /** Pilot (Part 3): set only by an admin. */
  pilotApproved?: boolean;
  approvedAt?: string | null;
  approvedByUid?: string | null;
  rejectedReason?: string | null;
  verified?: boolean;
  /** Club page (Part 4). Empty fields are hidden on the page. */
  coverUrl?: string | null;
  coachPhotoUrl?: string | null;
  bio?: string | null;
  batches?: ClubBatch[];
  mapsUrl?: string | null;
  whatsappEnabled?: boolean;
  whatsappNumber?: string | null;
  /** Short letters code used in receipt serials (Part 8). */
  clubCode?: string | null;
  createdAt: string;
  createdAtMs?: number;
  updatedAt?: string;
}

export interface ClubBatch {
  days: string;
  from: string;
  to: string;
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
  /** Soft-trim window in seconds (Part 5). */
  startSec?: number | null;
  endSec?: number | null;
  createdAt: string;
  updatedAt?: string;
}

export type InviteMethod = 'email' | 'phone';
export type InviteStatus = 'pending' | 'accepted' | 'revoked';

export interface FirestoreInviteDoc {
  id: string;
  clubId: string;
  clubName?: string;
  method?: InviteMethod;
  email?: string;
  phone?: string;
  code?: string;
  invitedByUid: string;
  acceptedByUid?: string | null;
  acceptedAt?: string | null;
  memberRemoved?: boolean;
  status: InviteStatus;
  createdAt: string;
  expiresAt?: string;
  expiresAtMs?: number;
}

export type ClaimCodeStatus = 'pending' | 'used' | 'revoked';

export interface FirestoreClaimCodeDoc {
  code: string;
  clubId: string;
  clubName: string;
  createdByUid: string;
  status: ClaimCodeStatus;
  usedByUid?: string | null;
  usedByEmail?: string | null;
  usedAt?: string | null;
  createdAt: string;
  expiresAt: string;
  expiresAtMs: number;
}

export interface GuardianConsentRecord {
  agreed: boolean;
  name: string;
  phone: string;
  sparring: boolean;
  agreedAt: string;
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
  ageGroup?: UserAgeGroup | string | null;
  guardianConsent?: GuardianConsentRecord | boolean | null;
  joinedVia?: 'invite' | 'qr' | 'link' | 'directory';
  // Fast-join student answers (stored per-club only, never on public user doc)
  phone?: string | null;
  experienceLevel?: string | null;
  mainGoal?: string | null;
  hasMedicalCondition?: boolean;
  medicalNote?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  preferredBatchTime?: string | null;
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
  startSec?: number | null;
  endSec?: number | null;
}

export interface AtomicJoinClubParams {
  clubId: string;
  nextUser: FirestoreUserDoc;
  memberDoc: FirestoreClubMemberDoc | null;
  incrementStudentCount: boolean;
  acceptedInvite?: {
    inviteId: string;
    acceptedByUid: string;
    acceptedAt: string;
  } | null;
  previousClub?: {
    clubId: string;
    deleteMember: boolean;
    decrementStudentCount: boolean;
  } | null;
  nowIso: string;
}

export interface AtomicLeaveClubParams {
  clubId: string;
  uid: string;
  nextUser: FirestoreUserDoc;
  deleteMember: boolean;
  decrementStudentCount: boolean;
  nowIso: string;
}

export interface AtomicRemoveMemberParams {
  clubId: string;
  memberUid: string;
  decrementStudentCount: boolean;
  nowIso: string;
}

export interface AtomicRedeemClaimParams {
  claim: FirestoreClaimCodeDoc;
  clubId: string;
  claimerEmail: string;
  updatedUser: FirestoreUserDoc;
  nowIso: string;
}

export interface StoreBackend {
  isAdmin(uid: string): Promise<boolean>;

  getTrial(uid: string): Promise<FirestoreTrialDoc | null>;
  createTrial(trial: FirestoreTrialDoc): Promise<void>;

  getUser(uid: string): Promise<FirestoreUserDoc | null>;
  setUser(user: FirestoreUserDoc): Promise<void>;
  deleteUserDoc(uid: string): Promise<void>;

  getClub(clubId: string): Promise<FirestoreClubDoc | null>;
  setClub(club: FirestoreClubDoc): Promise<void>;
  createClubAtomic(
    club: FirestoreClubDoc,
    ownerMember: FirestoreClubMemberDoc,
    updatedUser: FirestoreUserDoc,
  ): Promise<void>;
  listClubsForUser(user: FirestoreUserDoc): Promise<FirestoreClubDoc[]>;
  listAllClubs(): Promise<FirestoreClubDoc[]>;
  getPilotApprovedCount(): Promise<number>;
  approvePilotClubAtomic(
    club: FirestoreClubDoc,
    nextApprovedCount: number,
    nowIso: string,
  ): Promise<void>;

  getClaimCode(code: string): Promise<FirestoreClaimCodeDoc | null>;
  setClaimCode(claim: FirestoreClaimCodeDoc): Promise<void>;
  listClaimCodes(clubId?: string): Promise<FirestoreClaimCodeDoc[]>;
  redeemClaimCodeAtomic(params: AtomicRedeemClaimParams): Promise<void>;

  joinClubAtomic(params: AtomicJoinClubParams): Promise<void>;
  leaveClubAtomic(params: AtomicLeaveClubParams): Promise<void>;
  removeMemberAtomic(params: AtomicRemoveMemberParams): Promise<void>;
  healBrokenMembershipAtomic(
    clubId: string,
    member: FirestoreClubMemberDoc,
    incrementStudentCount: boolean,
    nowIso: string,
  ): Promise<void>;

  listClubVideos(clubId: string): Promise<FirestoreClubVideoDoc[]>;
  setClubVideo(clubId: string, video: FirestoreClubVideoDoc): Promise<void>;
  deleteClubVideo(clubId: string, videoId: string): Promise<void>;

  listClubPlanMedia?(clubId: string): Promise<ClubPlanMediaDoc[]>;
  setClubPlanMediaDay?(clubId: string, media: ClubPlanMediaDoc): Promise<void>;
  deleteClubPlanMediaDay?(clubId: string, day: number): Promise<void>;

  listInvites(clubId: string): Promise<FirestoreInviteDoc[]>;
  getInvite(clubId: string, inviteId: string): Promise<FirestoreInviteDoc | null>;
  setInvite(clubId: string, invite: FirestoreInviteDoc): Promise<void>;
  deleteInvite(clubId: string, inviteId: string): Promise<void>;
  findInvitesByEmail(email: string): Promise<FirestoreInviteDoc[]>;
  findAcceptedInvitesByUid(uid: string): Promise<FirestoreInviteDoc[]>;

  listClubMembers(clubId: string): Promise<FirestoreClubMemberDoc[]>;
  getClubMember(clubId: string, uid: string): Promise<FirestoreClubMemberDoc | null>;
  setClubMember(clubId: string, member: FirestoreClubMemberDoc): Promise<void>;
  deleteClubMember(clubId: string, uid: string): Promise<void>;

  listUserSessions(uid: string): Promise<FirestoreSessionSummaryDoc[]>;
  setUserSession(uid: string, session: FirestoreSessionSummaryDoc): Promise<void>;
  deleteUserSessions(uid: string): Promise<void>;

  listAllUsers(): Promise<FirestoreUserDoc[]>;

  getUsageDay(uid: string, date: string): Promise<UsageDayDoc | null>;
  setUsageDay(uid: string, usageDay: UsageDayDoc): Promise<void>;
  recordUsageVisit(payload: UsageVisitPayload): Promise<UsageDayDoc | null>;
  listUserUsageDays(uid: string): Promise<UsageDayDoc[]>;
  deleteUserUsageDays(uid: string): Promise<void>;
  listAllUsageDays(): Promise<UsageDayDoc[]>;

  listUserWorkouts(uid: string): Promise<FirestoreWorkoutDoc[]>;
  setUserWorkout(uid: string, workout: FirestoreWorkoutDoc): Promise<void>;
  deleteUserWorkouts(uid: string): Promise<void>;
  /** Saved AI reviews are written by the server only; the client clears them on account deletion. */
  deleteUserAiReviews(uid: string): Promise<void>;
  listAllWorkouts(): Promise<FirestoreWorkoutDoc[]>;

  // Pro billing, club billing, coach profiles, public clubs, waitlist, payouts & student payments
  getProBilling?(uid: string): Promise<ProBillingDoc | null>;
  setProBilling?(doc: ProBillingDoc): Promise<void>;
  listAllProBilling?(): Promise<ProBillingDoc[]>;

  getClubBilling?(clubId: string): Promise<ClubBillingDoc | null>;
  setClubBilling?(doc: ClubBillingDoc): Promise<void>;

  getCoachProfile?(uid: string): Promise<CoachProfileDoc | null>;
  setCoachProfile?(profile: CoachProfileDoc): Promise<void>;
  listCoachProfiles?(): Promise<CoachProfileDoc[]>;

  getPublicClub?(clubId: string): Promise<PublicClubDoc | null>;
  setPublicClub?(club: PublicClubDoc): Promise<void>;
  listPublicClubs?(): Promise<PublicClubDoc[]>;

  joinClubWaitlist?(clubId: string, entry: ClubWaitlistDoc): Promise<void>;
  listClubWaitlist?(clubId: string): Promise<ClubWaitlistDoc[]>;
}

export class StoreAuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoreAuthorizationError';
  }
}

export type FirestoreActionContext =
  | 'join'
  | 'invite'
  | 'claim'
  | 'leave'
  | 'club_edit'
  | 'club_plan'
  | 'generic';

const RAW_FIREBASE_ERROR_RE =
  /firebaseerror|firebase:\s*error|permission[-_ ]denied|missing or insufficient permissions|evaluation error|grpc|unsupported field value/i;

export function formatFirestoreActionError(
  err: unknown,
  context: FirestoreActionContext = 'generic',
): string {
  if (err instanceof StoreAuthorizationError && err.message && !RAW_FIREBASE_ERROR_RE.test(err.message)) {
    return err.message;
  }
  if (
    err instanceof Error &&
    err.message &&
    !RAW_FIREBASE_ERROR_RE.test(err.message) &&
    err.name !== 'FirebaseError'
  ) {
    return err.message;
  }
  switch (context) {
    case 'invite':
      return 'Could not join with this invite link. It may be invalid, expired, or the club may be full — ask your coach for a new invite.';
    case 'join':
      return 'Could not join this club right now. Check your subscription or club availability and try again.';
    case 'claim':
      return 'Could not claim this club board. Check your claim code or ask a RoundOne admin for a new one.';
    case 'leave':
      return 'Could not leave this club right now. Please try again in a moment.';
    case 'club_edit':
      return 'Could not save your club details. Please check your connection and try again.';
    case 'club_plan':
      return 'Only a RoundOne admin can change a club plan while billing is in preview.';
    default:
      return 'Something went wrong while saving your changes. Please try again.';
  }
}

export function assertNoUndefined(value: unknown, path = 'root'): void {
  if (value === undefined) {
    throw new Error(`Invalid data: unsupported field value: undefined (found at ${path})`);
  }
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoUndefined(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) {
      throw new Error(`Invalid data: unsupported field value: undefined (found in field ${path}.${k})`);
    }
    assertNoUndefined(v, `${path}.${k}`);
  }
}

export function stripUndefined<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.filter((item) => item !== undefined).map((item) => stripUndefined(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = stripUndefined(v);
    }
  }
  return out as T;
}

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function buildDefaultClubPlan(nowMs: number = Date.now()): {
  planStatus: ClubPlanStatus;
  trialEndsAt: string;
  trialEndsAtMs: number;
  pricePerMonthInr: number;
  billingPreview: boolean;
} {
  const trialEndsAtMs = nowMs + CLUB_PLAN_TRIAL_DAYS * MS_PER_DAY;
  return {
    planStatus: 'trial',
    trialEndsAt: new Date(trialEndsAtMs).toISOString(),
    trialEndsAtMs,
    pricePerMonthInr: CLUB_PLAN_PRICE_MONTHLY_INR,
    billingPreview: true,
  };
}

export function isClubPlanEntitled(
  club:
    | Pick<FirestoreClubDoc, 'status' | 'planStatus' | 'trialEndsAt' | 'trialEndsAtMs'>
    | null
    | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!club || club.status === 'disabled') return false;
  if (club.planStatus === 'active') return true;
  if (club.planStatus === 'past_due' || club.planStatus === 'cancelled') return false;
  // Trial (or legacy club without explicit planStatus)
  if (typeof club.trialEndsAtMs === 'number' && Number.isFinite(club.trialEndsAtMs)) {
    return nowMs < club.trialEndsAtMs;
  }
  if (club.trialEndsAt) {
    const parsed = Date.parse(club.trialEndsAt);
    if (Number.isFinite(parsed)) {
      return nowMs < parsed;
    }
  }
  return true;
}

export function getClubTrialDaysLeft(
  club: Pick<FirestoreClubDoc, 'planStatus' | 'trialEndsAt' | 'trialEndsAtMs'> | null | undefined,
  nowMs: number = Date.now(),
): number {
  if (!club) return 0;
  if (club.planStatus && club.planStatus !== 'trial') return 0;
  const endMs =
    typeof club.trialEndsAtMs === 'number' && Number.isFinite(club.trialEndsAtMs)
      ? club.trialEndsAtMs
      : club.trialEndsAt
        ? Date.parse(club.trialEndsAt)
        : NaN;
  if (!Number.isFinite(endMs)) return CLUB_PLAN_TRIAL_DAYS;
  if (nowMs >= endMs) return 0;
  return Math.max(1, Math.ceil((endMs - nowMs) / MS_PER_DAY));
}

export function buildFallbackLocalUser(
  authUser: AuthUserSummary,
  nowMs: number = Date.now(),
): FirestoreUserDoc {
  const nowIso = new Date(nowMs).toISOString();
  return {
    uid: authUser.uid,
    name: authUser.displayName || '',
    email: normalizeEmail(authUser.email),
    role: 'boxer',
    clubIds: [],
    ownedClubIds: [],
    primaryClubId: null,
    coachShareConsent: null,
    ageGroup: null,
    guardianConsent: null,
    usageTrackingEnabled: false,
    country: detectCountry(),
    trialStartIso: nowIso,
    isSubscribed: false,
    homeClubChangedAt: null,
    homeClubChangedAtMs: null,
    lastClubJoinedAt: null,
    lastClubCreatedAtMs: null,
    clubSwitchExempt: false,
    joinedInviteCode: null,
    aiReviewUsage: null,
    coachCreditUsedMonth: null,
    pendingClubNotice: null,
    notifiedDisabledClubIds: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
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

export function countClubStudents(
  club: Pick<FirestoreClubDoc, 'ownerUid' | 'ownerEmails'>,
  members: readonly Pick<FirestoreClubMemberDoc, 'uid' | 'email'>[],
): number {
  return members.filter((m) => !isClubOwner(club, m)).length;
}

export async function getClubStudentCount(
  club: FirestoreClubDoc,
  backend: StoreBackend,
): Promise<number> {
  const storedCount =
    typeof club.studentCount === 'number' && Number.isFinite(club.studentCount)
      ? Math.max(0, Math.floor(club.studentCount))
      : 0;
  try {
    const members = await backend.listClubMembers(club.id);
    return Math.max(storedCount, countClubStudents(club, members));
  } catch {
    return storedCount;
  }
}

export function buildLimitlessClubSeedDoc(
  ownerEmails: readonly string[] = [],
  nowMs: number = Date.now(),
): FirestoreClubDoc {
  const cleanEmails = Array.from(
    new Set(ownerEmails.map(normalizeEmail).filter((e) => isValidEmail(e))),
  );
  const plan = buildDefaultClubPlan(nowMs);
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
    ownerUid: cleanEmails[0] ? `owner:${cleanEmails[0]}` : 'limitless-owner',
    ownerEmails: cleanEmails,
    coaches: LIMITLESS_BOXING_CLUB.coaches,
    schedule: LIMITLESS_BOXING_CLUB.schedule,
    isPartnerClub: true,
    status: 'active',
    pilotApproved: false,
    verified: false,
    disabledBy: null,
    disabledByUid: null,
    disabledAt: null,
    disabledReason: null,
    studentCount: 0,
    ...plan,
    createdAt: new Date(nowMs).toISOString(),
    createdAtMs: nowMs,
    updatedAt: new Date(nowMs).toISOString(),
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
    startSec: typeof v.startSec === 'number' ? v.startSec : null,
    endSec: typeof v.endSec === 'number' ? v.endSec : null,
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
    monthlyFeeInr: docData.monthlyFeeInr ?? 0,
    openHours: docData.openHours,
    specialties: base?.specialties ?? ['Beginner-Friendly'],
    accentColor: '#2557ff',
    coaches: docData.coaches.length > 0 ? docData.coaches : [{ name: 'Head Coach', role: 'Coach', experience: '' }],
    parts: base?.parts ?? [],
    schedule: docData.schedule ?? base?.schedule ?? [],
    membershipPlans: base?.membershipPlans ?? [
      {
        id: `${docData.id}-member`,
        name: `${docData.name} Member`,
        priceInr: 0,
        cadenceLabel: 'Included with club',
        recommended: true,
        perks: ['Club video library', 'All programs & live tracking', 'Coach feedback & progress sharing'],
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
    planStatus: docData.planStatus ?? 'trial',
    trialEndsAt: docData.trialEndsAt ?? null,
    trialEndsAtMs: docData.trialEndsAtMs ?? null,
    pricePerMonthInr: docData.pricePerMonthInr ?? CLUB_PLAN_PRICE_MONTHLY_INR,
    billingPreview: docData.billingPreview ?? true,
    studentCount: docData.studentCount ?? 0,
    pilotApproved: docData.pilotApproved === true,
    verified: docData.verified === true,
    coverUrl: docData.coverUrl ?? null,
    coachPhotoUrl: docData.coachPhotoUrl ?? null,
    bio: docData.bio ?? null,
    batches: docData.batches ?? [],
    mapsUrl: docData.mapsUrl ?? null,
    whatsappEnabled: docData.whatsappEnabled === true,
    whatsappNumber: docData.whatsappNumber ?? null,
  };
}

// ============================================================================
// IN-MEMORY STORE BACKEND (for tests and unconfigured/offline preview)
// ============================================================================

export function createMemoryStoreBackend(
  seedLimitless = true,
  seedAdmins: readonly FirestoreAdminDoc[] = [],
  seedLimitlessOwners: readonly string[] = [],
): StoreBackend {
  const admins = new Map<string, FirestoreAdminDoc>();
  const trials = new Map<string, FirestoreTrialDoc>();
  const users = new Map<string, FirestoreUserDoc>();
  const clubs = new Map<string, FirestoreClubDoc>();
  const claimCodes = new Map<string, FirestoreClaimCodeDoc>();
  const videos = new Map<string, Map<string, FirestoreClubVideoDoc>>();
  const planMedia = new Map<string, Map<number, ClubPlanMediaDoc>>();
  const invites = new Map<string, Map<string, FirestoreInviteDoc>>();
  const members = new Map<string, Map<string, FirestoreClubMemberDoc>>();
  const sessions = new Map<string, Map<string, FirestoreSessionSummaryDoc>>();
  const usageDays = new Map<string, Map<string, UsageDayDoc>>();
  const workouts = new Map<string, Map<string, FirestoreWorkoutDoc>>();
  let pilotApprovedCount = 0;
  const proBillings = new Map<string, ProBillingDoc>();
  const clubBillings = new Map<string, ClubBillingDoc>();
  const coachProfiles = new Map<string, CoachProfileDoc>();
  const publicClubs = new Map<string, PublicClubDoc>();
  const waitlists = new Map<string, Map<string, ClubWaitlistDoc>>();

  for (const a of seedAdmins) {
    admins.set(a.uid, { ...a });
  }

  if (seedLimitless) {
    const limitlessSeed = buildLimitlessClubSeedDoc(seedLimitlessOwners);
    clubs.set(LIMITLESS_BOXING_CLUB_ID, limitlessSeed);
    coachProfiles.set(LIMITLESS_DEFAULT_COACH_PROFILE.coachUid, { ...LIMITLESS_DEFAULT_COACH_PROFILE });
    publicClubs.set(
      LIMITLESS_BOXING_CLUB_ID,
      buildPublicClubProjection(limitlessSeed, LIMITLESS_DEFAULT_COACH_PROFILE),
    );
  }

  const cloneUser = (user: FirestoreUserDoc): FirestoreUserDoc => {
    const out: FirestoreUserDoc = {
      ...user,
      clubIds: [...user.clubIds],
    };
    if (user.ownedClubIds !== undefined) {
      out.ownedClubIds = [...user.ownedClubIds];
    }
    if (user.notifiedDisabledClubIds !== undefined) {
      out.notifiedDisabledClubIds = [...user.notifiedDisabledClubIds];
    }
    return out;
  };

  const cloneClub = (club: FirestoreClubDoc): FirestoreClubDoc => {
    const out: FirestoreClubDoc = {
      ...club,
      ownerEmails: [...club.ownerEmails],
    };
    if (club.schedule !== undefined) {
      out.schedule = [...club.schedule];
    }
    return out;
  };

  return {
    async isAdmin(uid) {
      return admins.get(uid)?.active === true;
    },
    async getTrial(uid) {
      const t = trials.get(uid);
      return t ? { ...t } : null;
    },
    async createTrial(trial) {
      assertNoUndefined(trial, `trials/${trial.uid}`);
      if (trials.has(trial.uid)) {
        throw new Error('Trial record already exists.');
      }
      trials.set(trial.uid, { ...trial });
    },
    async getUser(uid) {
      return users.get(uid) ?? null;
    },
    async setUser(user) {
      assertNoUndefined(user, `users/${user.uid}`);
      users.set(user.uid, cloneUser(user));
    },
    async deleteUserDoc(uid) {
      users.delete(uid);
    },
    async getClub(clubId) {
      return clubs.get(clubId) ?? null;
    },
    async setClub(club) {
      assertNoUndefined(club, `clubs/${club.id}`);
      clubs.set(club.id, cloneClub(club));
    },
    async createClubAtomic(club, ownerMember, updatedUser) {
      assertNoUndefined(club, `clubs/${club.id}`);
      assertNoUndefined(ownerMember, `clubs/${club.id}/members/${ownerMember.uid}`);
      assertNoUndefined(updatedUser, `users/${updatedUser.uid}`);
      clubs.set(club.id, cloneClub(club));
      if (!members.has(club.id)) members.set(club.id, new Map());
      members.get(club.id)!.set(ownerMember.uid, {
        ...ownerMember,
        skipReasons: [...ownerMember.skipReasons],
      });
      users.set(updatedUser.uid, cloneUser(updatedUser));
    },
    async listClubsForUser(user) {
      const result: FirestoreClubDoc[] = [];
      for (const c of clubs.values()) {
        const owner = isClubOwner(c, user);
        const active = !c.status || c.status === 'active';
        if (
          owner ||
          (active &&
            (c.pilotApproved === true ||
              c.id === LIMITLESS_BOXING_CLUB_ID ||
              user.clubIds.includes(c.id)))
        ) {
          result.push(c);
        }
      }
      return result;
    },
    async listAllClubs() {
      return Array.from(clubs.values());
    },
    async getPilotApprovedCount() {
      return Math.max(pilotApprovedCount, countApprovedPilotClubs(Array.from(clubs.values())));
    },
    async approvePilotClubAtomic(club, nextApprovedCount, _nowIso) {
      assertNoUndefined(club, `clubs/${club.id}`);
      if (nextApprovedCount > PILOT_MAX_CLUBS) {
        throw new StoreAuthorizationError(PILOT_CLUB_CAP_MESSAGE);
      }
      clubs.set(club.id, cloneClub(club));
      pilotApprovedCount = nextApprovedCount;
    },
    async getClaimCode(code) {
      return claimCodes.get(code) ?? null;
    },
    async setClaimCode(claim) {
      assertNoUndefined(claim, `clubClaimCodes/${claim.code}`);
      claimCodes.set(claim.code, { ...claim });
    },
    async listClaimCodes(clubId) {
      const all = Array.from(claimCodes.values());
      return clubId ? all.filter((c) => c.clubId === clubId) : all;
    },
    async redeemClaimCodeAtomic(params) {
      assertNoUndefined(params.claim, `clubClaimCodes/${params.claim.code}`);
      assertNoUndefined(params.updatedUser, `users/${params.updatedUser.uid}`);
      const existingClub = clubs.get(params.clubId);
      if (!existingClub) {
        throw new StoreAuthorizationError(INVALID_CLAIM_CODE_MESSAGE);
      }
      const nextEmails = Array.from(
        new Set([
          ...existingClub.ownerEmails.map(normalizeEmail),
          ...(params.claimerEmail ? [normalizeEmail(params.claimerEmail)] : []),
        ]),
      );
      claimCodes.set(params.claim.code, { ...params.claim });
      clubs.set(
        existingClub.id,
        cloneClub({
          ...existingClub,
          ownerEmails: nextEmails,
          claimedWithCode: params.claim.code,
          updatedAt: params.nowIso,
        }),
      );
      users.set(params.updatedUser.uid, cloneUser(params.updatedUser));
    },
    async joinClubAtomic(params) {
      assertNoUndefined(params.nextUser, `users/${params.nextUser.uid}`);
      if (params.memberDoc) {
        assertNoUndefined(params.memberDoc, `clubs/${params.clubId}/members/${params.memberDoc.uid}`);
      }
      const targetClub = clubs.get(params.clubId);
      if (!targetClub || targetClub.status === 'disabled') {
        throw new StoreAuthorizationError('This club is no longer active.');
      }
      if (targetClub.status === 'pending') {
        throw new StoreAuthorizationError(CLUB_PENDING_JOIN_MESSAGE);
      }
      if (targetClub.status === 'rejected') {
        throw new StoreAuthorizationError(CLUB_NOT_OPEN_MESSAGE);
      }
      if (params.memberDoc && params.incrementStudentCount) {
        const storedCount =
          typeof targetClub.studentCount === 'number' && Number.isFinite(targetClub.studentCount)
            ? Math.max(0, Math.floor(targetClub.studentCount))
            : 0;
        const clubMembers = Array.from(members.get(params.clubId)?.values() ?? []);
        const currentStudents = Math.max(storedCount, countClubStudents(targetClub, clubMembers));
        if (currentStudents >= CLUB_PLAN_MAX_STUDENTS) {
          throw new StoreAuthorizationError(CLUB_FULL_MESSAGE);
        }
      }

      // All validation passed; apply atomically
      if (params.previousClub) {
        if (params.previousClub.deleteMember) {
          members.get(params.previousClub.clubId)?.delete(params.nextUser.uid);
        }
        if (params.previousClub.decrementStudentCount) {
          const prev = clubs.get(params.previousClub.clubId);
          if (prev) {
            const base = typeof prev.studentCount === 'number' ? prev.studentCount : 0;
            clubs.set(
              prev.id,
              cloneClub({ ...prev, studentCount: Math.max(0, base - 1), updatedAt: params.nowIso }),
            );
          }
        }
      }
      if (params.acceptedInvite) {
        const clubInvites = invites.get(params.clubId);
        const existingInv = clubInvites?.get(params.acceptedInvite.inviteId);
        if (existingInv) {
          clubInvites!.set(existingInv.id, {
            ...existingInv,
            status: 'accepted',
            acceptedByUid: params.acceptedInvite.acceptedByUid,
            acceptedAt: params.acceptedInvite.acceptedAt,
          });
        }
      }
      if (params.memberDoc) {
        if (!members.has(params.clubId)) members.set(params.clubId, new Map());
        members.get(params.clubId)!.set(params.memberDoc.uid, {
          ...params.memberDoc,
          skipReasons: [...params.memberDoc.skipReasons],
        });
      }
      if (params.incrementStudentCount) {
        const current = clubs.get(params.clubId)!;
        const base = typeof current.studentCount === 'number' ? current.studentCount : 0;
        clubs.set(
          current.id,
          cloneClub({ ...current, studentCount: base + 1, updatedAt: params.nowIso }),
        );
      }
      users.set(params.nextUser.uid, cloneUser(params.nextUser));
    },
    async leaveClubAtomic(params) {
      assertNoUndefined(params.nextUser, `users/${params.nextUser.uid}`);
      if (params.deleteMember) {
        members.get(params.clubId)?.delete(params.uid);
      }
      if (params.decrementStudentCount) {
        const club = clubs.get(params.clubId);
        if (club) {
          const base = typeof club.studentCount === 'number' ? club.studentCount : 0;
          clubs.set(
            club.id,
            cloneClub({ ...club, studentCount: Math.max(0, base - 1), updatedAt: params.nowIso }),
          );
        }
      }
      users.set(params.nextUser.uid, cloneUser(params.nextUser));
    },
    async removeMemberAtomic(params) {
      members.get(params.clubId)?.delete(params.memberUid);
      if (params.decrementStudentCount) {
        const club = clubs.get(params.clubId);
        if (club) {
          const base = typeof club.studentCount === 'number' ? club.studentCount : 0;
          clubs.set(
            club.id,
            cloneClub({
              ...club,
              studentCount: Math.max(0, base - 1),
              lastRemovedMemberUid: params.memberUid,
              updatedAt: params.nowIso,
            }),
          );
        }
      }
    },
    async healBrokenMembershipAtomic(clubId, member, incrementStudentCount, nowIso) {
      assertNoUndefined(member, `clubs/${clubId}/members/${member.uid}`);
      const club = clubs.get(clubId);
      if (!club || club.status === 'disabled') {
        throw new StoreAuthorizationError('This club is no longer active.');
      }
      if (!members.has(clubId)) members.set(clubId, new Map());
      members.get(clubId)!.set(member.uid, { ...member, skipReasons: [...member.skipReasons] });
      if (incrementStudentCount) {
        const base = typeof club.studentCount === 'number' ? club.studentCount : 0;
        clubs.set(club.id, cloneClub({ ...club, studentCount: base + 1, updatedAt: nowIso }));
      }
    },
    async listClubVideos(clubId) {
      return Array.from(videos.get(clubId)?.values() ?? []);
    },
    async setClubVideo(clubId, video) {
      assertNoUndefined(video, `clubs/${clubId}/videos/${video.id}`);
      if (!videos.has(clubId)) videos.set(clubId, new Map());
      videos.get(clubId)!.set(video.id, { ...video });
    },
    async deleteClubVideo(clubId, videoId) {
      videos.get(clubId)?.delete(videoId);
    },
    async listClubPlanMedia(clubId) {
      return Array.from(planMedia.get(clubId)?.values() ?? []).sort((a, b) => a.day - b.day);
    },
    async setClubPlanMediaDay(clubId, media) {
      assertNoUndefined(media, `clubs/${clubId}/planMedia/${media.day}`);
      if (!planMedia.has(clubId)) planMedia.set(clubId, new Map());
      planMedia.get(clubId)!.set(media.day, { ...media });
    },
    async deleteClubPlanMediaDay(clubId, day) {
      planMedia.get(clubId)?.delete(day);
    },
    async listInvites(clubId) {
      return Array.from(invites.get(clubId)?.values() ?? []);
    },
    async getInvite(clubId, inviteId) {
      return invites.get(clubId)?.get(inviteId) ?? null;
    },
    async setInvite(clubId, invite) {
      assertNoUndefined(invite, `clubs/${clubId}/invites/${invite.id}`);
      if (!invites.has(clubId)) invites.set(clubId, new Map());
      invites.get(clubId)!.set(invite.id, { ...invite });
    },
    async deleteInvite(clubId, inviteId) {
      invites.get(clubId)?.delete(inviteId);
    },
    async findInvitesByEmail(email) {
      const clean = normalizeEmail(email);
      if (!clean) return [];
      const matches: FirestoreInviteDoc[] = [];
      for (const clubMap of invites.values()) {
        for (const inv of clubMap.values()) {
          if (
            inv.status === 'pending' &&
            (normalizeEmail(inv.email) === clean || normalizeEmail(inv.id) === clean)
          ) {
            matches.push(inv);
          }
        }
      }
      return matches;
    },
    async findAcceptedInvitesByUid(uid) {
      if (!uid) return [];
      const matches: FirestoreInviteDoc[] = [];
      for (const clubMap of invites.values()) {
        for (const inv of clubMap.values()) {
          if (inv.status === 'accepted' && inv.acceptedByUid === uid) {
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
      assertNoUndefined(member, `clubs/${clubId}/members/${member.uid}`);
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
      assertNoUndefined(session, `users/${uid}/sessions/${session.id}`);
      if (!sessions.has(uid)) sessions.set(uid, new Map());
      sessions.get(uid)!.set(session.id, { ...session, skipReasons: [...session.skipReasons] });
    },
    async deleteUserSessions(uid) {
      sessions.delete(uid);
    },
    async listAllUsers() {
      return Array.from(users.values()).map(cloneUser);
    },
    async getUsageDay(uid, date) {
      const existing = usageDays.get(uid)?.get(date);
      if (!existing) return null;
      return {
        ...existing,
        minutesByHour: [...existing.minutesByHour],
        visits: existing.visits.map((v) => ({ ...v })),
        minutesByScreen: { ...existing.minutesByScreen },
      };
    },
    async setUsageDay(uid, usageDay) {
      assertNoUndefined(usageDay, `users/${uid}/usageDays/${usageDay.date}`);
      if (!usageDays.has(uid)) usageDays.set(uid, new Map());
      usageDays.get(uid)!.set(usageDay.date, {
        ...usageDay,
        minutesByHour: [...usageDay.minutesByHour],
        visits: usageDay.visits.map((v) => ({ ...v })),
        minutesByScreen: { ...usageDay.minutesByScreen },
      });
    },
    async recordUsageVisit(payload) {
      const existing = usageDays.get(payload.uid)?.get(payload.date) ?? null;
      const { doc: merged, duplicate } = mergeVisitIntoUsageDay(existing, payload);
      if (duplicate) return existing;
      assertNoUndefined(merged, `users/${payload.uid}/usageDays/${payload.date}`);
      if (!usageDays.has(payload.uid)) usageDays.set(payload.uid, new Map());
      usageDays.get(payload.uid)!.set(payload.date, {
        ...merged,
        minutesByHour: [...merged.minutesByHour],
        visits: merged.visits.map((v) => ({ ...v })),
        minutesByScreen: { ...merged.minutesByScreen },
      });
      return merged;
    },
    async listUserUsageDays(uid) {
      const map = usageDays.get(uid);
      if (!map) return [];
      return Array.from(map.values()).map((d) => ({
        ...d,
        minutesByHour: [...d.minutesByHour],
        visits: d.visits.map((v) => ({ ...v })),
        minutesByScreen: { ...d.minutesByScreen },
      }));
    },
    async deleteUserUsageDays(uid) {
      usageDays.delete(uid);
    },
    async listAllUsageDays() {
      const out: UsageDayDoc[] = [];
      for (const map of usageDays.values()) {
        for (const d of map.values()) {
          out.push({
            ...d,
            minutesByHour: [...d.minutesByHour],
            visits: d.visits.map((v) => ({ ...v })),
            minutesByScreen: { ...d.minutesByScreen },
          });
        }
      }
      return out;
    },
    async listUserWorkouts(uid) {
      const map = workouts.get(uid);
      if (!map) return [];
      return Array.from(map.values()).map((w) => ({
        ...w,
        ...(w.skippedSegments ? { skippedSegments: w.skippedSegments.map((s) => ({ ...s })) } : {}),
      }));
    },
    async setUserWorkout(uid, workout) {
      assertNoUndefined(workout, `users/${uid}/workouts/${workout.id}`);
      if (!workouts.has(uid)) workouts.set(uid, new Map());
      workouts.get(uid)!.set(workout.id, {
        ...workout,
        ...(workout.skippedSegments
          ? { skippedSegments: workout.skippedSegments.map((s) => ({ ...s })) }
          : {}),
      });
    },
    async deleteUserWorkouts(uid) {
      workouts.delete(uid);
    },
    async deleteUserAiReviews() {
      // No server behind the memory backend, so there are none.
    },
    async listAllWorkouts() {
      const out: FirestoreWorkoutDoc[] = [];
      for (const map of workouts.values()) {
        for (const w of map.values()) {
          out.push({
            ...w,
            ...(w.skippedSegments ? { skippedSegments: w.skippedSegments.map((s) => ({ ...s })) } : {}),
          });
        }
      }
      return out;
    },
    async getProBilling(uid) {
      const d = proBillings.get(uid);
      return d ? { ...d } : null;
    },
    async setProBilling(docData) {
      assertNoUndefined(docData, `proBilling/${docData.uid}`);
      proBillings.set(docData.uid, { ...docData });
    },
    async listAllProBilling() {
      return Array.from(proBillings.values()).map((d) => ({ ...d }));
    },
    async getClubBilling(clubId) {
      const d = clubBillings.get(clubId);
      return d ? { ...d } : null;
    },
    async setClubBilling(docData) {
      assertNoUndefined(docData, `clubBilling/${docData.clubId}`);
      clubBillings.set(docData.clubId, { ...docData });
    },
    async getCoachProfile(uid) {
      const p = coachProfiles.get(uid);
      return p ? { ...p, badges: [...p.badges], checkedCertificates: p.checkedCertificates.map((c) => ({ ...c })) } : null;
    },
    async setCoachProfile(profile) {
      assertNoUndefined(profile, `coachProfiles/${profile.coachUid}`);
      coachProfiles.set(profile.coachUid, {
        ...profile,
        badges: [...profile.badges],
        checkedCertificates: profile.checkedCertificates.map((c) => ({ ...c })),
        achievements: profile.achievements.map((a) => ({ ...a })),
        notableStudents: [...profile.notableStudents],
        batches: profile.batches.map((b) => ({ ...b })),
        ...(profile.specialities ? { specialities: [...profile.specialities] } : {}),
        ...(profile.languages ? { languages: [...profile.languages] } : {}),
      });
    },
    async listCoachProfiles() {
      return Array.from(coachProfiles.values()).map((p) => ({
        ...p,
        badges: [...p.badges],
        checkedCertificates: p.checkedCertificates.map((c) => ({ ...c })),
      }));
    },
    async getPublicClub(clubId) {
      const c = publicClubs.get(clubId);
      return c ? { ...c, specialities: [...c.specialities] } : null;
    },
    async setPublicClub(club) {
      assertNoUndefined(club, `publicClubs/${club.clubId}`);
      publicClubs.set(club.clubId, { ...club, specialities: [...club.specialities] });
    },
    async listPublicClubs() {
      return Array.from(publicClubs.values()).map((c) => ({
        ...c,
        specialities: [...c.specialities],
      }));
    },
    async joinClubWaitlist(clubId, entry) {
      assertNoUndefined(entry, `clubs/${clubId}/waitlist/${entry.uid}`);
      if (!waitlists.has(clubId)) waitlists.set(clubId, new Map());
      waitlists.get(clubId)!.set(entry.uid, { ...entry });
    },
    async listClubWaitlist(clubId) {
      return Array.from(waitlists.get(clubId)?.values() ?? []).map((w) => ({ ...w }));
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
    async getTrial(uid) {
      const snap = await getDoc(doc(db, 'trials', uid));
      return snap.exists() ? (snap.data() as FirestoreTrialDoc) : null;
    },
    async createTrial(trial) {
      await setDoc(doc(db, 'trials', trial.uid), stripUndefined(trial));
    },
    async getUser(uid) {
      const snap = await getDoc(doc(db, 'users', uid));
      return snap.exists() ? (snap.data() as FirestoreUserDoc) : null;
    },
    async setUser(user) {
      await setDoc(doc(db, 'users', user.uid), stripUndefined(user), { merge: true });
    },
    async deleteUserDoc(uid) {
      await deleteDoc(doc(db, 'users', uid));
    },
    async getClub(clubId) {
      const snap = await getDoc(doc(db, 'clubs', clubId));
      return snap.exists() ? (snap.data() as FirestoreClubDoc) : null;
    },
    async setClub(club) {
      await setDoc(doc(db, 'clubs', club.id), stripUndefined(club), { merge: true });
    },
    async createClubAtomic(club, ownerMember, updatedUser) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'clubs', club.id), stripUndefined(club));
      batch.set(doc(db, 'clubs', club.id, 'members', ownerMember.uid), stripUndefined(ownerMember));
      batch.set(doc(db, 'users', updatedUser.uid), stripUndefined(updatedUser), { merge: true });
      await batch.commit();
    },
    async listClubsForUser(user) {
      const ids = Array.from(
        new Set([LIMITLESS_BOXING_CLUB_ID, ...user.clubIds, ...(user.ownedClubIds ?? [])]),
      );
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
      const byId = new Map<string, FirestoreClubDoc>();
      for (const c of loaded) {
        if (c && (isClubOwner(c, user) || !c.status || c.status === 'active')) {
          byId.set(c.id, c);
        }
      }
      try {
        const pilotSnap = await getDocs(
          query(collection(db, 'clubs'), where('pilotApproved', '==', true), where('status', '==', 'active')),
        );
        for (const d of pilotSnap.docs) {
          const c = d.data() as FirestoreClubDoc;
          byId.set(c.id, c);
        }
      } catch {
        // Ignore if rules/indexes do not allow query in a specific context.
      }
      return Array.from(byId.values());
    },
    async listAllClubs() {
      const snap = await getDocs(collection(db, 'clubs'));
      return snap.docs.map((d) => d.data() as FirestoreClubDoc);
    },
    async getPilotApprovedCount() {
      try {
        const snap = await getDoc(doc(db, 'pilotStats', 'clubs'));
        if (snap.exists()) {
          const n = snap.data()?.approvedCount;
          if (typeof n === 'number' && Number.isFinite(n)) return Math.max(0, Math.floor(n));
        }
      } catch {
        // fall through
      }
      return 0;
    },
    async approvePilotClubAtomic(club, nextApprovedCount, nowIso) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'clubs', club.id), stripUndefined(club), { merge: true });
      batch.set(
        doc(db, 'pilotStats', 'clubs'),
        { approvedCount: nextApprovedCount, lastClubId: club.id, updatedAt: nowIso },
        { merge: true },
      );
      await batch.commit();
    },
    async getClaimCode(code) {
      const snap = await getDoc(doc(db, 'clubClaimCodes', code));
      return snap.exists() ? (snap.data() as FirestoreClaimCodeDoc) : null;
    },
    async setClaimCode(claim) {
      await setDoc(doc(db, 'clubClaimCodes', claim.code), stripUndefined(claim), { merge: true });
    },
    async listClaimCodes(clubId) {
      const ref = collection(db, 'clubClaimCodes');
      const snap = clubId
        ? await getDocs(query(ref, where('clubId', '==', clubId)))
        : await getDocs(ref);
      return snap.docs.map((d) => d.data() as FirestoreClaimCodeDoc);
    },
    async redeemClaimCodeAtomic(params) {
      const batch = writeBatch(db);
      batch.update(doc(db, 'clubClaimCodes', params.claim.code), {
        status: 'used',
        usedByUid: params.claim.usedByUid ?? params.updatedUser.uid,
        usedByEmail: params.claim.usedByEmail ?? params.claimerEmail,
        usedAt: params.claim.usedAt ?? params.nowIso,
      });
      const clubPatch: Record<string, unknown> = {
        claimedWithCode: params.claim.code,
        updatedAt: params.nowIso,
      };
      if (params.claimerEmail) {
        clubPatch.ownerEmails = arrayUnion(params.claimerEmail);
      }
      batch.update(doc(db, 'clubs', params.clubId), clubPatch);
      batch.set(doc(db, 'users', params.updatedUser.uid), stripUndefined(params.updatedUser), {
        merge: true,
      });
      await batch.commit();
    },
    async joinClubAtomic(params) {
      const batch = writeBatch(db);
      if (params.previousClub) {
        if (params.previousClub.deleteMember) {
          batch.delete(doc(db, 'clubs', params.previousClub.clubId, 'members', params.nextUser.uid));
        }
        if (params.previousClub.decrementStudentCount) {
          batch.update(doc(db, 'clubs', params.previousClub.clubId), {
            studentCount: increment(-1),
            updatedAt: params.nowIso,
          });
        }
      }
      if (params.acceptedInvite) {
        batch.update(doc(db, 'clubs', params.clubId, 'invites', params.acceptedInvite.inviteId), {
          status: 'accepted',
          acceptedByUid: params.acceptedInvite.acceptedByUid,
          acceptedAt: params.acceptedInvite.acceptedAt,
        });
      }
      if (params.memberDoc) {
        batch.set(
          doc(db, 'clubs', params.clubId, 'members', params.memberDoc.uid),
          stripUndefined(params.memberDoc),
        );
      }
      if (params.incrementStudentCount) {
        batch.update(doc(db, 'clubs', params.clubId), {
          studentCount: increment(1),
          updatedAt: params.nowIso,
        });
      }
      batch.set(doc(db, 'users', params.nextUser.uid), stripUndefined(params.nextUser), {
        merge: true,
      });
      await batch.commit();
    },
    async leaveClubAtomic(params) {
      const batch = writeBatch(db);
      if (params.deleteMember) {
        batch.delete(doc(db, 'clubs', params.clubId, 'members', params.uid));
      }
      if (params.decrementStudentCount) {
        batch.update(doc(db, 'clubs', params.clubId), {
          studentCount: increment(-1),
          updatedAt: params.nowIso,
        });
      }
      batch.set(doc(db, 'users', params.nextUser.uid), stripUndefined(params.nextUser), {
        merge: true,
      });
      await batch.commit();
    },
    async removeMemberAtomic(params) {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'clubs', params.clubId, 'members', params.memberUid));
      if (params.decrementStudentCount) {
        batch.update(doc(db, 'clubs', params.clubId), {
          studentCount: increment(-1),
          lastRemovedMemberUid: params.memberUid,
          updatedAt: params.nowIso,
        });
      }
      await batch.commit();
    },
    async healBrokenMembershipAtomic(clubId, member, incrementStudentCount, nowIso) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'clubs', clubId, 'members', member.uid), stripUndefined(member));
      if (incrementStudentCount) {
        batch.update(doc(db, 'clubs', clubId), {
          studentCount: increment(1),
          updatedAt: nowIso,
        });
      }
      await batch.commit();
    },
    async listClubVideos(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'videos'));
      return snap.docs.map((d) => d.data() as FirestoreClubVideoDoc);
    },
    async setClubVideo(clubId, video) {
      await setDoc(doc(db, 'clubs', clubId, 'videos', video.id), stripUndefined(video), {
        merge: true,
      });
    },
    async deleteClubVideo(clubId, videoId) {
      await deleteDoc(doc(db, 'clubs', clubId, 'videos', videoId));
    },
    async listClubPlanMedia(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'planMedia'));
      return snap.docs
        .map((d) => d.data() as ClubPlanMediaDoc)
        .sort((a, b) => a.day - b.day);
    },
    async setClubPlanMediaDay(clubId, media) {
      await setDoc(doc(db, 'clubs', clubId, 'planMedia', String(media.day)), stripUndefined(media));
    },
    async deleteClubPlanMediaDay(clubId, day) {
      await deleteDoc(doc(db, 'clubs', clubId, 'planMedia', String(day)));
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
      await setDoc(doc(db, 'clubs', clubId, 'invites', invite.id), stripUndefined(invite), {
        merge: true,
      });
    },
    async deleteInvite(clubId, inviteId) {
      await deleteDoc(doc(db, 'clubs', clubId, 'invites', inviteId));
    },
    async findInvitesByEmail(email) {
      const clean = normalizeEmail(email);
      if (!clean) return [];
      const snap = await getDocs(
        query(
          collectionGroup(db, 'invites'),
          where('email', '==', clean),
          where('status', '==', 'pending'),
        ),
      );
      return snap.docs.map((d) => d.data() as FirestoreInviteDoc);
    },
    async findAcceptedInvitesByUid(uid) {
      if (!uid) return [];
      const snap = await getDocs(
        query(collectionGroup(db, 'invites'), where('acceptedByUid', '==', uid)),
      );
      return snap.docs
        .map((d) => d.data() as FirestoreInviteDoc)
        .filter((inv) => inv.status === 'accepted');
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
      await setDoc(doc(db, 'clubs', clubId, 'members', member.uid), stripUndefined(member), {
        merge: true,
      });
    },
    async deleteClubMember(clubId, uid) {
      await deleteDoc(doc(db, 'clubs', clubId, 'members', uid));
    },
    async listUserSessions(uid) {
      const snap = await getDocs(collection(db, 'users', uid, 'sessions'));
      return snap.docs.map((d) => d.data() as FirestoreSessionSummaryDoc);
    },
    async setUserSession(uid, session) {
      await setDoc(doc(db, 'users', uid, 'sessions', session.id), stripUndefined(session), {
        merge: true,
      });
    },
    async deleteUserSessions(uid) {
      const snap = await getDocs(collection(db, 'users', uid, 'sessions'));
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    },
    async listAllUsers() {
      const snap = await getDocs(collection(db, 'users'));
      return snap.docs.map((d) => d.data() as FirestoreUserDoc);
    },
    async getUsageDay(uid, date) {
      const snap = await getDoc(doc(db, 'users', uid, 'usageDays', date));
      return snap.exists() ? (snap.data() as UsageDayDoc) : null;
    },
    async setUsageDay(uid, usageDay) {
      await setDoc(doc(db, 'users', uid, 'usageDays', usageDay.date), stripUndefined(usageDay), {
        merge: true,
      });
    },
    async recordUsageVisit(payload) {
      const ref = doc(db, 'users', payload.uid, 'usageDays', payload.date);
      const snap = await getDoc(ref);
      const existing = snap.exists() ? (snap.data() as UsageDayDoc) : null;
      const { doc: merged, duplicate } = mergeVisitIntoUsageDay(existing, payload);
      if (duplicate) return existing;
      await setDoc(ref, stripUndefined(merged), { merge: true });
      return merged;
    },
    async listUserUsageDays(uid) {
      const snap = await getDocs(collection(db, 'users', uid, 'usageDays'));
      return snap.docs.map((d) => d.data() as UsageDayDoc);
    },
    async deleteUserUsageDays(uid) {
      const snap = await getDocs(collection(db, 'users', uid, 'usageDays'));
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    },
    async listAllUsageDays() {
      const snap = await getDocs(collectionGroup(db, 'usageDays'));
      return snap.docs.map((d) => d.data() as UsageDayDoc);
    },
    async listUserWorkouts(uid) {
      const snap = await getDocs(collection(db, 'users', uid, 'workouts'));
      return snap.docs.map((d) => d.data() as FirestoreWorkoutDoc);
    },
    async setUserWorkout(uid, workout) {
      await setDoc(doc(db, 'users', uid, 'workouts', workout.id), stripUndefined(workout), {
        merge: true,
      });
    },
    async deleteUserWorkouts(uid) {
      const snap = await getDocs(collection(db, 'users', uid, 'workouts'));
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    },
    async deleteUserAiReviews(uid) {
      const page = query(collection(db, 'users', uid, 'aiReviews'), limit(100));
      for (let i = 0; i < 20; i += 1) {
        const snap = await getDocs(page);
        await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
        if (snap.docs.length < 100) return;
      }
    },
    async listAllWorkouts() {
      const snap = await getDocs(collectionGroup(db, 'workouts'));
      return snap.docs.map((d) => d.data() as FirestoreWorkoutDoc);
    },
    async getProBilling(uid) {
      const snap = await getDoc(doc(db, 'proBilling', uid));
      return snap.exists() ? (snap.data() as ProBillingDoc) : null;
    },
    async setProBilling(docData) {
      await setDoc(doc(db, 'proBilling', docData.uid), stripUndefined(docData), { merge: true });
    },
    async listAllProBilling() {
      const snap = await getDocs(collection(db, 'proBilling'));
      return snap.docs.map((d) => d.data() as ProBillingDoc);
    },
    async getClubBilling(clubId) {
      const snap = await getDoc(doc(db, 'clubBilling', clubId));
      return snap.exists() ? (snap.data() as ClubBillingDoc) : null;
    },
    async setClubBilling(docData) {
      await setDoc(doc(db, 'clubBilling', docData.clubId), stripUndefined(docData), { merge: true });
    },
    async getCoachProfile(uid) {
      const snap = await getDoc(doc(db, 'coachProfiles', uid));
      return snap.exists() ? (snap.data() as CoachProfileDoc) : null;
    },
    async setCoachProfile(profile) {
      await setDoc(doc(db, 'coachProfiles', profile.coachUid), stripUndefined(profile), { merge: true });
    },
    async listCoachProfiles() {
      const snap = await getDocs(collection(db, 'coachProfiles'));
      return snap.docs.map((d) => d.data() as CoachProfileDoc);
    },
    async getPublicClub(clubId) {
      const snap = await getDoc(doc(db, 'publicClubs', clubId));
      return snap.exists() ? (snap.data() as PublicClubDoc) : null;
    },
    async setPublicClub(club) {
      await setDoc(doc(db, 'publicClubs', club.clubId), stripUndefined(club));
    },
    async listPublicClubs() {
      const snap = await getDocs(collection(db, 'publicClubs'));
      return snap.docs.map((d) => d.data() as PublicClubDoc);
    },
    async joinClubWaitlist(clubId, entry) {
      await setDoc(doc(db, 'clubs', clubId, 'waitlist', entry.uid), stripUndefined(entry));
    },
    async listClubWaitlist(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'waitlist'));
      return snap.docs.map((d) => d.data() as ClubWaitlistDoc);
    },
  };
}

let sharedMemoryBackend: StoreBackend | null = null;
let sharedFirestoreDb: Firestore | null = null;
let sharedFirestoreBackend: StoreBackend | null = null;

export function getDefaultStoreBackend(): StoreBackend {
  const db = getFirestoreDb();
  if (db) {
    if (sharedFirestoreDb !== db || !sharedFirestoreBackend) {
      sharedFirestoreDb = db;
      sharedFirestoreBackend = createFirestoreStoreBackend(db);
    }
    return sharedFirestoreBackend;
  }
  if (!sharedMemoryBackend) {
    sharedMemoryBackend = createMemoryStoreBackend(true);
  }
  return sharedMemoryBackend;
}

export function resetSharedMemoryBackend(): void {
  sharedMemoryBackend = null;
  sharedFirestoreDb = null;
  sharedFirestoreBackend = null;
}

// ============================================================================
// DOMAIN OPERATIONS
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
): Promise<FirestoreUserDoc> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanEmail = normalizeEmail(authUser.email);
  const existing = await backend.getUser(authUser.uid);

  // BUG 8: Keep trial start in an immutable create-once trials/{uid} doc so deleting
  // users/{uid} cannot restart the 30-day trial.
  const trialDoc = await backend.getTrial(authUser.uid).catch(() => null);
  const trialStartIso =
    trialDoc?.trialStartIso && !Number.isNaN(Date.parse(trialDoc.trialStartIso))
      ? trialDoc.trialStartIso
      : existing?.trialStartIso && !Number.isNaN(Date.parse(existing.trialStartIso))
        ? existing.trialStartIso
        : nowIso;
  if (!trialDoc) {
    await backend
      .createTrial({
        uid: authUser.uid,
        trialStartIso,
        createdAt: existing?.createdAt ?? nowIso,
      })
      .catch(() => undefined);
  }

  const clubIds = new Set<string>(existing?.clubIds ?? []);
  const ownedClubIds = new Set<string>(existing?.ownedClubIds ?? []);
  let role: AccountRole = existing?.role ?? 'boxer';
  let primaryClubId = existing?.primaryClubId ?? null;
  let coachShareConsent = existing?.coachShareConsent ?? null;
  let homeClubChangedAt = existing?.homeClubChangedAt ?? existing?.lastClubJoinedAt ?? null;
  let homeClubChangedAtMs =
    existing?.homeClubChangedAtMs ??
    (homeClubChangedAt && !Number.isNaN(Date.parse(homeClubChangedAt))
      ? Date.parse(homeClubChangedAt)
      : null);
  let lastClubJoinedAt = existing?.lastClubJoinedAt ?? homeClubChangedAt;
  const lastClubCreatedAtMs = existing?.lastClubCreatedAtMs ?? null;
  let clubSwitchExempt = existing?.clubSwitchExempt ?? false;
  let joinedInviteCode = existing?.joinedInviteCode ?? null;
  let pendingNotice: PendingClubNotice | null = existing?.pendingClubNotice ?? null;
  const notifiedDisabledClubIds = new Set<string>(existing?.notifiedDisabledClubIds ?? []);

  // Preserve country once set at first sign-in
  const country = existing?.country ? normalizeCountryCode(existing.country) : detectCountry();
  const isSubscribed = existing?.isSubscribed === true;

  // Read-only Limitless owner check from Firestore club document (never writes to the club on sign-in)
  const limitlessClub = await backend.getClub(LIMITLESS_BOXING_CLUB_ID).catch(() => null);
  if (
    limitlessClub &&
    isClubOwner(limitlessClub, { uid: authUser.uid, email: cleanEmail })
  ) {
    role = 'coach';
    clubIds.add(LIMITLESS_BOXING_CLUB_ID);
    ownedClubIds.add(LIMITLESS_BOXING_CLUB_ID);
    primaryClubId = primaryClubId ?? LIMITLESS_BOXING_CLUB_ID;
  }

  // Informational membership checks + Bug 2 healing (check member doc FIRST so private clubs work)
  const membershipCheckIds = new Set<string>(clubIds);
  if (primaryClubId) membershipCheckIds.add(primaryClubId);
  for (const cId of membershipCheckIds) {
    try {
      if (ownedClubIds.has(cId)) continue;
      const member = await backend.getClubMember(cId, authUser.uid).catch(() => undefined);
      const club = await backend.getClub(cId).catch(() => null);
      if (club && isClubOwner(club, { uid: authUser.uid, email: cleanEmail })) {
        ownedClubIds.add(cId);
        continue;
      }

      if (club && club.status === 'disabled') {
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

      // Only treat as missing/removed when the member lookup succeeded and returned null
      if (member === null) {
        // BUG 2 healing: if primaryClubId == cId and there is an accepted invite for this user
        // that was NOT marked removed by the coach, finish creating the member doc.
        let healed = false;
        if (primaryClubId === cId) {
          let acceptedInv: FirestoreInviteDoc | null = null;
          if (joinedInviteCode) {
            const byCode = await backend.getInvite(cId, joinedInviteCode).catch(() => null);
            if (
              byCode &&
              byCode.clubId === cId &&
              byCode.status === 'accepted' &&
              byCode.acceptedByUid === authUser.uid &&
              byCode.memberRemoved !== true
            ) {
              acceptedInv = byCode;
            }
          }
          if (!acceptedInv) {
            const acceptedList = await backend.findAcceptedInvitesByUid(authUser.uid).catch(() => []);
            acceptedInv =
              acceptedList.find(
                (i) =>
                  i.clubId === cId &&
                  i.status === 'accepted' &&
                  i.acceptedByUid === authUser.uid &&
                  i.memberRemoved !== true,
              ) ?? null;
          }
          if (acceptedInv) {
            try {
              const healCode = acceptedInv.code ?? acceptedInv.id;
              await backend.healBrokenMembershipAtomic(
                cId,
                {
                  uid: authUser.uid,
                  clubId: cId,
                  name: existing?.name || authUser.displayName || cleanEmail.split('@')[0] || 'Boxer',
                  email: cleanEmail,
                  coachShareConsent: coachShareConsent === true,
                  sessionsCompleted: 0,
                  lastSessionDate: null,
                  programProgressSummary: '0/6 sessions',
                  latestJabCrossScore: null,
                  skipReasons: [],
                  joinedAt: acceptedInv.acceptedAt ?? nowIso,
                  inviteCode: healCode,
                  joinedViaInvite: true,
                },
                true,
                nowIso,
              );
              joinedInviteCode = healCode;
              healed = true;
            } catch {
              // If club is now full or disabled, fall through to cleanup below
            }
          }
        }
        if (healed) continue;

        if (primaryClubId === cId) primaryClubId = null;
        clubIds.delete(cId);
        clubSwitchExempt = true;
        coachShareConsent = null;
        if (!pendingNotice) {
          const clubName = club?.name ?? 'your club';
          pendingNotice = {
            type: 'removed',
            clubId: cId,
            clubName,
            message: club?.name
              ? `You are no longer a member of ${club.name}.`
              : 'You are no longer a member of your club.',
          };
        }
      }
    } catch {
      // Informational check failure never blocks sign-in
    }
  }

  // Check pending email invites across ANY club via collection-group query.
  // BUG 1 & BUG 2: Do NOT read clubs/{clubId} before joining; perform invite accept + member
  // create + count update + user save in ONE atomic batch.
  let userSavedByJoinBatch = false;
  if (cleanEmail) {
    try {
      const matchingInvites = await backend.findInvitesByEmail(cleanEmail).catch(() => []);
      for (const inv of matchingInvites) {
        try {
          if (inv.status !== 'pending') continue;
          const expiresMs =
            typeof inv.expiresAtMs === 'number'
              ? inv.expiresAtMs
              : inv.expiresAt
                ? Date.parse(inv.expiresAt)
                : NaN;
          if (Number.isFinite(expiresMs) && nowMs >= expiresMs) {
            continue;
          }

          const switchCheck = canJoinAnotherClub(
            { primaryClubId, homeClubChangedAt, lastClubJoinedAt, clubSwitchExempt },
            inv.clubId,
            new Date(nowMs),
          );
          if (!switchCheck.allowed) continue;

          const existingMember = await backend.getClubMember(inv.clubId, authUser.uid).catch(() => null);
          const actorIsClubOwner = ownedClubIds.has(inv.clubId);

          const prevClubId = primaryClubId;
          let previousClub: AtomicJoinClubParams['previousClub'] = null;
          if (prevClubId && prevClubId !== inv.clubId && role !== 'coach') {
            const prevMember = await backend.getClubMember(prevClubId, authUser.uid).catch(() => null);
            const prevClub = await backend.getClub(prevClubId).catch(() => null);
            const prevCount =
              typeof prevClub?.studentCount === 'number' ? prevClub.studentCount : 0;
            if (prevMember) {
              previousClub = {
                clubId: prevClubId,
                deleteMember: true,
                decrementStudentCount: !ownedClubIds.has(prevClubId) && prevCount > 0,
              };
            }
          }

          const nextClubIdsSet = new Set<string>(role === 'coach' ? clubIds : []);
          nextClubIdsSet.add(inv.clubId);
          const nextJoinedCode = inv.code ?? inv.id;

          const candidateUser: FirestoreUserDoc = {
            uid: authUser.uid,
            name: existing?.name || authUser.displayName || '',
            email: cleanEmail,
            role,
            clubIds: role === 'coach' ? Array.from(nextClubIdsSet) : [inv.clubId],
            ownedClubIds: Array.from(ownedClubIds),
            primaryClubId: inv.clubId,
            coachShareConsent,
            country,
            trialStartIso,
            isSubscribed,
            homeClubChangedAt: nowIso,
            homeClubChangedAtMs: nowMs,
            lastClubJoinedAt: nowIso,
            lastClubCreatedAtMs,
            clubSwitchExempt: false,
            joinedInviteCode: nextJoinedCode,
            aiReviewUsage: existing?.aiReviewUsage ?? null,
            coachCreditUsedMonth: existing?.coachCreditUsedMonth ?? null,
            pendingClubNotice: null,
            notifiedDisabledClubIds: Array.from(notifiedDisabledClubIds),
            createdAt: existing?.createdAt ?? nowIso,
            updatedAt: nowIso,
          };

          const memberDoc: FirestoreClubMemberDoc | null = existingMember
            ? null
            : {
                uid: authUser.uid,
                clubId: inv.clubId,
                name: existing?.name || authUser.displayName || cleanEmail.split('@')[0] || 'Boxer',
                email: cleanEmail,
                coachShareConsent: coachShareConsent === true,
                sessionsCompleted: 0,
                lastSessionDate: null,
                programProgressSummary: '0/6 sessions',
                latestJabCrossScore: null,
                skipReasons: [],
                joinedAt: nowIso,
                inviteCode: nextJoinedCode,
                joinedViaInvite: true,
              };

          await backend.joinClubAtomic({
            clubId: inv.clubId,
            nextUser: candidateUser,
            memberDoc,
            incrementStudentCount: !existingMember && !actorIsClubOwner,
            acceptedInvite: {
              inviteId: inv.id,
              acceptedByUid: authUser.uid,
              acceptedAt: nowIso,
            },
            previousClub,
            nowIso,
          });

          if (role !== 'coach') {
            clubIds.clear();
          }
          clubIds.add(inv.clubId);
          primaryClubId = inv.clubId;
          homeClubChangedAt = nowIso;
          homeClubChangedAtMs = nowMs;
          lastClubJoinedAt = nowIso;
          clubSwitchExempt = false;
          joinedInviteCode = nextJoinedCode;
          userSavedByJoinBatch = true;

          // One home club at a time for boxers
          if (role !== 'coach') break;
        } catch (err) {
          if (err instanceof StoreAuthorizationError && err.message === CLUB_FULL_MESSAGE) {
            if (!pendingNotice) {
              pendingNotice = {
                type: 'removed',
                clubId: inv.clubId,
                clubName: inv.clubName ?? 'this club',
                message: CLUB_FULL_MESSAGE,
              };
            }
          }
          // One invite failure never blocks sign-in
        }
      }
    } catch {
      // Informational invite lookup failure never blocks sign-in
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
    ownedClubIds: Array.from(ownedClubIds),
    primaryClubId,
    coachShareConsent,
    ageGroup: existing?.ageGroup ?? null,
    guardianConsent: existing?.guardianConsent ?? null,
    usageTrackingEnabled:
      existing?.ageGroup === 'adult'
        ? existing.usageTrackingEnabled !== false
        : false,
    country,
    trialStartIso,
    isSubscribed,
    homeClubChangedAt,
    homeClubChangedAtMs,
    lastClubJoinedAt,
    lastClubCreatedAtMs,
    clubSwitchExempt,
    joinedInviteCode,
    aiReviewUsage: existing?.aiReviewUsage ?? null,
    coachCreditUsedMonth: existing?.coachCreditUsedMonth ?? null,
    pendingClubNotice: null,
    notifiedDisabledClubIds: Array.from(notifiedDisabledClubIds),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  if (!userSavedByJoinBatch) {
    await backend.setUser(savedUser);
  }
  return {
    ...savedUser,
    pendingClubNotice: pendingNotice,
  };
}

// ============================================================================
// ADMIN: LIMITLESS BOXING SEED & OWNER EMAIL MANAGEMENT
// ============================================================================

export async function seedLimitlessBoxingClubAsAdmin(
  actor: FirestoreUserDoc,
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<FirestoreClubDoc> {
  const admin = await backend.isAdmin(actor.uid);
  if (!admin) {
    throw new StoreAuthorizationError('Only a RoundOne admin can seed Limitless Boxing.');
  }
  const existing = await backend.getClub(LIMITLESS_BOXING_CLUB_ID).catch(() => null);
  const preservedEmails = existing?.ownerEmails ?? [];
  const seed = buildLimitlessClubSeedDoc(preservedEmails, nowMs);
  if (existing?.ownerUid && existing.ownerUid !== 'limitless-owner') {
    seed.ownerUid = existing.ownerUid;
  }
  await backend.setClub(seed);
  return seed;
}

export async function addLimitlessOwnerEmailAsAdmin(
  actor: FirestoreUserDoc,
  rawEmail: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubDoc> {
  const admin = await backend.isAdmin(actor.uid);
  if (!admin) {
    throw new StoreAuthorizationError('Only a RoundOne admin can update Limitless owners.');
  }
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    throw new Error('Please enter a valid owner email address.');
  }
  const existing =
    (await backend.getClub(LIMITLESS_BOXING_CLUB_ID)) ?? buildLimitlessClubSeedDoc([]);
  const nextEmails = Array.from(new Set([...existing.ownerEmails.map(normalizeEmail), email]));
  const updated: FirestoreClubDoc = {
    ...existing,
    ownerEmails: nextEmails,
    updatedAt: new Date().toISOString(),
  };
  await backend.setClub(updated);
  return updated;
}

export async function removeLimitlessOwnerEmailAsAdmin(
  actor: FirestoreUserDoc,
  rawEmail: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubDoc> {
  const admin = await backend.isAdmin(actor.uid);
  if (!admin) {
    throw new StoreAuthorizationError('Only a RoundOne admin can update Limitless owners.');
  }
  const email = normalizeEmail(rawEmail);
  const existing = await backend.getClub(LIMITLESS_BOXING_CLUB_ID);
  if (!existing) {
    throw new Error('Limitless Boxing club has not been seeded yet.');
  }
  const nextEmails = existing.ownerEmails.map(normalizeEmail).filter((e) => e !== email);
  const updated: FirestoreClubDoc = {
    ...existing,
    ownerEmails: nextEmails,
    updatedAt: new Date().toISOString(),
  };
  await backend.setClub(updated);
  return updated;
}

// ============================================================================
// COACH SELF-REGISTRATION (ATOMIC) & ONE-TIME CLAIM CODES
// ============================================================================

export async function createCoachClubForUser(
  user: FirestoreUserDoc,
  input: CreateCoachClubInput,
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<{ user: FirestoreUserDoc; club: FirestoreClubDoc }> {
  const name = input.name.trim().slice(0, 60);
  const area = input.area.trim().slice(0, 40);
  const openHours = input.openHours.trim().slice(0, 40) || '6:00 AM – 9:00 PM';
  const tagline = input.tagline.trim().slice(0, 120) || 'Coach-led boxing training';
  const fee = Math.max(0, Math.round(Number.isFinite(input.monthlyFeeInr) ? input.monthlyFeeInr : 0));

  if (!name || !area) {
    throw new Error('Club name and area are required.');
  }

  // Enforce max 3 owned clubs per user
  const existingOwnedIds = new Set<string>(user.ownedClubIds ?? []);
  if (existingOwnedIds.size === 0 && user.role === 'coach' && user.clubIds.length > 0) {
    const existingClubs = await backend.listClubsForUser(user).catch(() => []);
    for (const c of existingClubs) {
      if (isClubOwner(c, user)) existingOwnedIds.add(c.id);
    }
  }
  if (existingOwnedIds.size >= MAX_OWNED_CLUBS_PER_USER) {
    throw new StoreAuthorizationError(
      `You can own at most ${MAX_OWNED_CLUBS_PER_USER} clubs.`,
    );
  }

  // Enforce 1 club per hour rate limit
  if (
    typeof user.lastClubCreatedAtMs === 'number' &&
    Number.isFinite(user.lastClubCreatedAtMs) &&
    nowMs < user.lastClubCreatedAtMs + CLUB_CREATION_COOLDOWN_MS
  ) {
    throw new StoreAuthorizationError(
      'You can create at most 1 club per hour. Please try again later.',
    );
  }

  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || 'club';
  const suffix = Math.random().toString(36).slice(2, 6);
  const clubId = `club-${slug}-${nowMs.toString(36).slice(-4)}${suffix}`;
  const nowIso = new Date(nowMs).toISOString();
  const email = normalizeEmail(user.email);
  const plan = buildDefaultClubPlan(nowMs);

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
    status: PILOT_MODE ? 'pending' : 'active',
    pilotApproved: false,
    verified: false,
    approvedAt: null,
    approvedByUid: null,
    rejectedReason: null,
    disabledBy: null,
    disabledByUid: null,
    disabledAt: null,
    disabledReason: null,
    studentCount: 0,
    ...plan,
    createdAt: nowIso,
    createdAtMs: nowMs,
    updatedAt: nowIso,
  };

  const ownerMember: FirestoreClubMemberDoc = {
    uid: user.uid,
    clubId,
    name: user.name || email.split('@')[0] || 'Head Coach',
    email,
    coachShareConsent: false,
    sessionsCompleted: 0,
    lastSessionDate: null,
    programProgressSummary: 'Club Owner',
    latestJabCrossScore: null,
    skipReasons: [],
    joinedAt: nowIso,
  };

  // Preserve any existing student club memberships in clubIds; coach's own club does not trigger a home-club switch
  const nextClubIds = Array.from(new Set([...user.clubIds, clubId]));
  const nextOwnedClubIds = Array.from(new Set([...existingOwnedIds, clubId]));
  const nextUser: FirestoreUserDoc = {
    ...user,
    role: 'coach',
    clubIds: nextClubIds,
    ownedClubIds: nextOwnedClubIds,
    primaryClubId: clubId,
    lastClubCreatedAtMs: nowMs,
    updatedAt: nowIso,
  };

  await backend.createClubAtomic(club, ownerMember, nextUser);
  return { user: nextUser, club };
}

export async function createClubClaimCodeAsAdmin(
  actor: FirestoreUserDoc,
  clubId: string,
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<FirestoreClaimCodeDoc> {
  const admin = await backend.isAdmin(actor.uid);
  if (!admin) {
    throw new StoreAuthorizationError('Only a RoundOne admin can create club claim codes.');
  }
  const club = await backend.getClub(clubId);
  if (!club) {
    throw new Error('Club not found.');
  }
  const code = generateInviteCode(24);
  const createdAt = new Date(nowMs).toISOString();
  const expiresAtMs = nowMs + CLAIM_CODE_EXPIRY_DAYS * MS_PER_DAY;
  const claim: FirestoreClaimCodeDoc = {
    code,
    clubId: club.id,
    clubName: club.name,
    createdByUid: actor.uid,
    status: 'pending',
    usedByUid: null,
    usedByEmail: null,
    usedAt: null,
    createdAt,
    expiresAt: new Date(expiresAtMs).toISOString(),
    expiresAtMs,
  };
  await backend.setClaimCode(claim);
  return claim;
}

export async function redeemClubClaimCode(
  user: FirestoreUserDoc,
  rawCode: string,
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<{ user: FirestoreUserDoc; club: FirestoreClubDoc; claim: FirestoreClaimCodeDoc }> {
  const code = rawCode.trim();
  if (!code || code.length < 20) {
    throw new StoreAuthorizationError(INVALID_CLAIM_CODE_MESSAGE);
  }
  const cleanEmail = normalizeEmail(user.email);
  if (!cleanEmail) {
    throw new StoreAuthorizationError(
      'Your account needs a verified email address to claim a club board.',
    );
  }
  const claim = await backend.getClaimCode(code);
  if (!claim || claim.status !== 'pending' || nowMs >= claim.expiresAtMs) {
    throw new StoreAuthorizationError(INVALID_CLAIM_CODE_MESSAGE);
  }

  const nowIso = new Date(nowMs).toISOString();
  const updatedClaim: FirestoreClaimCodeDoc = {
    ...claim,
    status: 'used',
    usedByUid: user.uid,
    usedByEmail: cleanEmail,
    usedAt: nowIso,
  };

  const nextClubIds = Array.from(new Set([...user.clubIds, claim.clubId]));
  const nextOwnedClubIds = Array.from(new Set([...(user.ownedClubIds ?? []), claim.clubId]));
  const updatedUser: FirestoreUserDoc = {
    ...user,
    role: 'coach',
    clubIds: nextClubIds,
    ownedClubIds: nextOwnedClubIds,
    primaryClubId: claim.clubId,
    updatedAt: nowIso,
  };

  try {
    await backend.redeemClaimCodeAtomic({
      claim: updatedClaim,
      clubId: claim.clubId,
      claimerEmail: cleanEmail,
      updatedUser,
      nowIso,
    });
  } catch (err) {
    if (err instanceof StoreAuthorizationError) throw err;
    throw new StoreAuthorizationError(formatFirestoreActionError(err, 'claim'));
  }

  // Now that the user is an owner (in ownerEmails), reading the club succeeds
  const claimedClub =
    (await backend.getClub(claim.clubId).catch(() => null)) ?? {
      id: claim.clubId,
      name: claim.clubName,
      area: '',
      city: 'Chennai',
      openHours: '6:00 AM – 9:00 PM',
      monthlyFeeInr: 0,
      tagline: '',
      about: '',
      ownerUid: user.uid,
      ownerEmails: [cleanEmail],
      coaches: [],
      status: 'active',
      claimedWithCode: code,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

  return { user: updatedUser, club: claimedClub, claim: updatedClaim };
}

// ============================================================================
// CLUB DETAILS, CLUB PLAN PREVIEW, AND VIDEOS
// ============================================================================

export async function updateOwnedClub(
  actor: FirestoreUserDoc,
  clubId: string,
  updates: Partial<CreateCoachClubInput> & {
    schedule?: ClubScheduleSlot[];
    coverUrl?: string | null;
    coachPhotoUrl?: string | null;
    bio?: string | null;
    batches?: ClubBatch[];
    address?: string;
    mapsUrl?: string | null;
    whatsappEnabled?: boolean;
    whatsappNumber?: string | null;
  },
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

  const resolvedSchedule = updates.schedule !== undefined ? updates.schedule : club.schedule;
  const next: FirestoreClubDoc = stripUndefined({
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
    ...(updates.address !== undefined ? { address: updates.address.trim().slice(0, 200) } : {}),
    ...(updates.coverUrl !== undefined ? { coverUrl: normalizeImageLink(updates.coverUrl) } : {}),
    ...(updates.coachPhotoUrl !== undefined
      ? { coachPhotoUrl: normalizeImageLink(updates.coachPhotoUrl) }
      : {}),
    ...(updates.bio !== undefined ? { bio: sanitizeClubBio(updates.bio) } : {}),
    ...(updates.batches !== undefined ? { batches: normalizeClubBatches(updates.batches) } : {}),
    ...(updates.mapsUrl !== undefined ? { mapsUrl: updates.mapsUrl?.trim().slice(0, 300) || null } : {}),
    ...(updates.whatsappEnabled !== undefined
      ? { whatsappEnabled: Boolean(updates.whatsappEnabled) }
      : {}),
    ...(updates.whatsappNumber !== undefined
      ? { whatsappNumber: updates.whatsappNumber?.trim().slice(0, 24) || null }
      : {}),
    ...(resolvedSchedule !== undefined ? { schedule: resolvedSchedule } : {}),
    updatedAt: new Date().toISOString(),
  });

  await backend.setClub(next);
  return next;
}

export async function updateClubPlanPreviewAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  nextPlanStatus: ClubPlanStatus,
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<FirestoreClubDoc> {
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  const admin = await backend.isAdmin(actor.uid);
  if (!isClubOwner(club, actor) && !admin) {
    throw new StoreAuthorizationError('Only the club owner can update the club plan.');
  }
  const updated: FirestoreClubDoc = {
    ...club,
    planStatus: nextPlanStatus,
    pricePerMonthInr: CLUB_PLAN_PRICE_MONTHLY_INR,
    billingPreview: true,
    updatedAt: new Date(nowMs).toISOString(),
  };
  await backend.setClub(updated);
  return updated;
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

  const trim = resolveVideoTrim(input.startSec, input.endSec);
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
    startSec: trim.startSec,
    endSec: trim.endSec,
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

  const trim = resolveVideoTrim(input.startSec, input.endSec);
  const updated: FirestoreClubVideoDoc = {
    ...existing,
    title,
    url: urlCheck.url,
    sourceType: urlCheck.sourceType,
    level: input.level,
    category: input.category,
    durationMin: Math.max(1, Math.min(180, Math.round(input.durationMin || existing.durationMin))),
    startSec: trim.startSec,
    endSec: trim.endSec,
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

// ============================================================================
// UNIVERSAL CLUB INVITES (EMAIL & MOBILE/WHATSAPP FOR EVERY CLUB)
// ============================================================================

export async function createClubInviteAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  input: { method: InviteMethod; email?: string; phone?: string; defaultCountryCode?: string },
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
      clubId,
      clubName: club.name,
      method: 'phone',
      phone,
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

  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    throw new Error('Please enter a valid student email address.');
  }
  const invite: FirestoreInviteDoc = {
    id: code,
    clubId,
    clubName: club.name,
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

export async function inviteStudentByEmailAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  rawEmail: string,
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<FirestoreInviteDoc> {
  return createClubInviteAsCoach(actor, clubId, { method: 'email', email: rawEmail }, backend, nowMs);
}

export async function createLimitlessInviteAsCoach(
  actor: FirestoreUserDoc,
  input: { method: InviteMethod; email?: string; phone?: string; defaultCountryCode?: string },
  backend: StoreBackend = getDefaultStoreBackend(),
  nowMs: number = Date.now(),
): Promise<FirestoreInviteDoc> {
  return createClubInviteAsCoach(actor, LIMITLESS_BOXING_CLUB_ID, input, backend, nowMs);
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

  // BUG 1: Do NOT read clubs/{clubId} before joining (private clubs are unreadable to non-members).
  let invite = await backend.getInvite(clubId, cleanCode);
  if (!invite) {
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

  // Invited students join any active club without needing a personal subscription (the club pays).
  const now = new Date(nowMs);
  const switchCheck = canJoinAnotherClub(user, clubId, now);
  if (!switchCheck.allowed) {
    throw new StoreAuthorizationError(switchCheck.reason);
  }

  const existingTargetMember = await backend.getClubMember(clubId, user.uid).catch(() => null);
  const actorIsOwner = (user.ownedClubIds ?? []).includes(clubId);

  const nowIso = now.toISOString();
  const prevClubId = user.primaryClubId;
  let previousClub: AtomicJoinClubParams['previousClub'] = null;
  if (prevClubId && prevClubId !== clubId && user.role !== 'coach') {
    const prevMember = await backend.getClubMember(prevClubId, user.uid).catch(() => null);
    const prevClub = await backend.getClub(prevClubId).catch(() => null);
    const prevCount = typeof prevClub?.studentCount === 'number' ? prevClub.studentCount : 0;
    if (prevMember) {
      previousClub = {
        clubId: prevClubId,
        deleteMember: true,
        decrementStudentCount:
          !(prevClub && isClubOwner(prevClub, user)) &&
          !(user.ownedClubIds ?? []).includes(prevClubId) &&
          prevCount > 0,
      };
    }
  }

  const acceptedInvite: FirestoreInviteDoc = {
    ...invite,
    status: 'accepted',
    acceptedByUid: user.uid,
    acceptedAt: nowIso,
  };

  const nextClubIds =
    user.role === 'coach'
      ? Array.from(new Set([...user.clubIds, clubId]))
      : [clubId];

  const nextUser: FirestoreUserDoc = stripUndefined({
    ...user,
    clubIds: nextClubIds,
    primaryClubId: clubId,
    homeClubChangedAt: nowIso,
    homeClubChangedAtMs: nowMs,
    lastClubJoinedAt: nowIso,
    clubSwitchExempt: false,
    joinedInviteCode: cleanCode,
    updatedAt: nowIso,
  });

  const memberDoc: FirestoreClubMemberDoc | null = existingTargetMember
    ? null
    : {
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
      };

  try {
    await backend.joinClubAtomic({
      clubId,
      nextUser,
      memberDoc,
      incrementStudentCount: !existingTargetMember && !actorIsOwner,
      acceptedInvite: {
        inviteId: invite.id,
        acceptedByUid: user.uid,
        acceptedAt: nowIso,
      },
      previousClub,
      nowIso,
    });
  } catch (err) {
    if (err instanceof StoreAuthorizationError) throw err;
    throw new StoreAuthorizationError(formatFirestoreActionError(err, 'invite'));
  }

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

  const nowIso = new Date().toISOString();
  if (target.uid) {
    const existingMember = await backend.getClubMember(clubId, target.uid).catch(() => null);
    const shouldDecrement = Boolean(
      existingMember &&
        !isClubOwner(club, { uid: target.uid, email: target.email ?? existingMember.email }) &&
        (typeof club.studentCount === 'number' ? club.studentCount : 0) > 0,
    );
    await backend.removeMemberAtomic({
      clubId,
      memberUid: target.uid,
      decrementStudentCount: shouldDecrement,
      nowIso,
    });
    try {
      const targetUser = await backend.getUser(target.uid);
      if (targetUser) {
        const nextClubIds = targetUser.clubIds.filter((id) => id !== clubId);
        await backend.setUser(
          stripUndefined({
            ...targetUser,
            clubIds: nextClubIds,
            primaryClubId: targetUser.primaryClubId === clubId ? null : targetUser.primaryClubId,
            coachShareConsent: null,
            clubSwitchExempt: true,
            pendingClubNotice: {
              type: 'removed',
              clubId,
              clubName: club.name,
              message: `You are no longer a member of ${club.name}.`,
            },
            updatedAt: nowIso,
          }),
        );
      }
    } catch {
      // In Firestore rules where cross-user reads are restricted, syncUserOnSignIn clears primaryClubId and consent on next open.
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
  if (cleanEmail || target.uid) {
    const existingInvites = await backend.listInvites(clubId);
    const matching = existingInvites.filter(
      (i) =>
        (target.uid && i.acceptedByUid === target.uid) ||
        (cleanEmail && (normalizeEmail(i.id) === cleanEmail || normalizeEmail(i.email) === cleanEmail)),
    );
    if (!target.uid) {
      for (const inv of matching) {
        await backend.setInvite(clubId, { ...inv, status: 'revoked' });
      }
      if (matching.length === 0 && cleanEmail) {
        await backend.deleteInvite(clubId, cleanEmail);
      }
    } else {
      for (const oldInvite of matching) {
        if (oldInvite.status === 'pending' || (oldInvite.status === 'accepted' && !oldInvite.memberRemoved)) {
          await backend.setInvite(clubId, {
            ...oldInvite,
            status: 'accepted',
            memberRemoved: true,
          });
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
        await backend.setUser(
          stripUndefined({
            ...u,
            clubIds: u.clubIds.filter((id) => id !== clubId),
            primaryClubId: u.primaryClubId === clubId ? null : u.primaryClubId,
            clubSwitchExempt: true,
            notifiedDisabledClubIds: alreadyNotified
              ? (u.notifiedDisabledClubIds ?? [])
              : [...(u.notifiedDisabledClubIds ?? []), clubId],
            pendingClubNotice: alreadyNotified
              ? (u.pendingClubNotice ?? null)
              : {
                  type: 'disabled',
                  clubId,
                  clubName: club.name,
                  message: 'This club is no longer active',
                },
            updatedAt: nowIso,
          }),
        );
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

export async function approvePilotClubAsAdmin(
  actor: FirestoreUserDoc,
  clubId: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubDoc> {
  if (!(await backend.isAdmin(actor.uid))) {
    throw new StoreAuthorizationError('Only RoundOne admins can approve pilot clubs.');
  }
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  if (club.pilotApproved === true && club.status === 'active') {
    return club;
  }
  const currentApproved = await backend.getPilotApprovedCount();
  const nextCount = club.pilotApproved === true ? currentApproved : currentApproved + 1;
  if (nextCount > PILOT_MAX_CLUBS) {
    throw new StoreAuthorizationError(PILOT_CLUB_CAP_MESSAGE);
  }
  const nowIso = new Date().toISOString();
  const nextClub: FirestoreClubDoc = {
    ...club,
    status: 'active',
    pilotApproved: true,
    approvedAt: nowIso,
    approvedByUid: actor.uid,
    rejectedReason: null,
    disabledBy: null,
    disabledByUid: null,
    disabledAt: null,
    disabledReason: null,
    updatedAt: nowIso,
  };
  await backend.approvePilotClubAtomic(nextClub, nextCount, nowIso);
  return nextClub;
}

export async function rejectPilotClubAsAdmin(
  actor: FirestoreUserDoc,
  clubId: string,
  reason = '',
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubDoc> {
  if (!(await backend.isAdmin(actor.uid))) {
    throw new StoreAuthorizationError('Only RoundOne admins can reject pilot clubs.');
  }
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  const nowIso = new Date().toISOString();
  const nextClub: FirestoreClubDoc = {
    ...club,
    status: 'rejected',
    pilotApproved: false,
    verified: false,
    rejectedReason: reason.trim().slice(0, 200) || null,
    updatedAt: nowIso,
  };
  await backend.setClub(nextClub);
  return nextClub;
}

export async function setClubVerifiedAsAdmin(
  actor: FirestoreUserDoc,
  clubId: string,
  verified: boolean,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubDoc> {
  if (!(await backend.isAdmin(actor.uid))) {
    throw new StoreAuthorizationError('Only RoundOne admins can set Verified status.');
  }
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  const nextClub: FirestoreClubDoc = {
    ...club,
    verified: Boolean(verified),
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
  options: {
    requireSubscription?: boolean;
    inviteCode?: string | null;
    fastJoinAnswers?: FastJoinAnswers;
  } = {},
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

  // Private clubs/{clubId} docs are unreadable to non-members before joining;
  // Firestore rules enforce active status, plan entitlement, and 25-student cap atomically.
  const club = await backend.getClub(clubId).catch(() => null);
  const publicClub = !club && backend.getPublicClub
    ? await backend.getPublicClub(clubId).catch(() => null)
    : null;
  if (club && club.status === 'disabled') {
    throw new StoreAuthorizationError('This club is no longer active.');
  }
  if (club && club.status === 'pending') {
    throw new StoreAuthorizationError(CLUB_PENDING_JOIN_MESSAGE);
  }
  if (club && club.status === 'rejected') {
    throw new StoreAuthorizationError(CLUB_NOT_OPEN_MESSAGE);
  }

  const actorIsOwner = club ? isClubOwner(club, user) : (user.ownedClubIds ?? []).includes(clubId);
  if (club && !actorIsOwner && !isClubPlanEntitled(club, now.getTime())) {
    throw new StoreAuthorizationError("This club's plan has paused. Ask your coach.");
  }

  // Part D1: Joining a club does NOT require Pro by default.
  const enforceSub = options.requireSubscription === true;
  if (enforceSub && user.isSubscribed !== true && !actorIsOwner) {
    throw new StoreAuthorizationError('Subscribe to join this club');
  }

  const existingMember = await backend.getClubMember(clubId, user.uid).catch(() => null);
  if (!existingMember && !actorIsOwner) {
    if (club) {
      const currentStudents = await getClubStudentCount(club, backend);
      if (currentStudents >= CLUB_PLAN_MAX_STUDENTS) {
        throw new StoreAuthorizationError(
          `This club is full (${CLUB_PLAN_MAX_STUDENTS}/${CLUB_PLAN_MAX_STUDENTS}). Join the waitlist?`,
        );
      }
    } else if (publicClub && publicClub.studentCount >= CLUB_PLAN_MAX_STUDENTS) {
      throw new StoreAuthorizationError(
        `This club is full (${CLUB_PLAN_MAX_STUDENTS}/${CLUB_PLAN_MAX_STUDENTS}). Join the waitlist?`,
      );
    }
  }

  const switchCheck = canJoinAnotherClub(user, clubId, now);
  if (!switchCheck.allowed) {
    throw new StoreAuthorizationError(switchCheck.reason);
  }

  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const prevClubId = user.primaryClubId;
  let previousClub: AtomicJoinClubParams['previousClub'] = null;
  if (prevClubId && prevClubId !== clubId && user.role !== 'coach') {
    const prevMember = await backend.getClubMember(prevClubId, user.uid).catch(() => null);
    const prevClub = await backend.getClub(prevClubId).catch(() => null);
    const prevCount = typeof prevClub?.studentCount === 'number' ? prevClub.studentCount : 0;
    if (prevMember) {
      previousClub = {
        clubId: prevClubId,
        deleteMember: true,
        decrementStudentCount: !(prevClub && isClubOwner(prevClub, user)) && prevCount > 0,
      };
    }
  }

  const nextClubIds =
    user.role === 'coach'
      ? Array.from(new Set([...user.clubIds, clubId]))
      : [clubId];

  const answers = options.fastJoinAnswers;
  const mappedAgeGroup = answers?.ageGroup
    ? mapJoinAgeGroupToUsageAgeGroup(answers.ageGroup)
    : user.ageGroup;

  const nextUser: FirestoreUserDoc = stripUndefined({
    ...user,
    clubIds: nextClubIds,
    primaryClubId: clubId,
    coachShareConsent: answers ? answers.coachShareConsent : user.coachShareConsent,
    ageGroup: mappedAgeGroup,
    guardianConsent:
      answers && mappedAgeGroup === 'under18'
        ? Boolean(answers.guardianConsent)
        : user.guardianConsent,
    usageTrackingEnabled:
      answers && mappedAgeGroup !== undefined
        ? mappedAgeGroup === 'adult'
        : user.usageTrackingEnabled,
    homeClubChangedAt: nowIso,
    homeClubChangedAtMs: nowMs,
    lastClubJoinedAt: nowIso,
    clubSwitchExempt: false,
    joinedInviteCode: null,
    updatedAt: nowIso,
  });

  const memberDoc: FirestoreClubMemberDoc | null = existingMember
    ? null
    : stripUndefined({
        uid: user.uid,
        clubId,
        name: answers?.name || user.name || user.email.split('@')[0] || 'Boxer',
        email: user.email,
        coachShareConsent: answers ? answers.coachShareConsent : user.coachShareConsent === true,
        sessionsCompleted: 0,
        lastSessionDate: null,
        programProgressSummary: '0/6 sessions',
        latestJabCrossScore: null,
        skipReasons: [],
        joinedAt: nowIso,
        phone: answers?.phone ?? null,
        experienceLevel: answers?.experienceLevel ?? null,
        mainGoal: answers?.mainGoal ?? null,
        ageGroup: answers?.ageGroup ?? null,
        hasMedicalCondition: answers?.hasMedicalCondition ?? false,
        medicalNote: answers?.medicalNote ?? null,
        guardianConsent: answers?.guardianConsent ?? null,
        emergencyContactName: answers?.emergencyContactName ?? null,
        emergencyContactPhone: answers?.emergencyContactPhone ?? null,
        preferredBatchTime: answers?.preferredBatchTime ?? null,
      });

  try {
    await backend.joinClubAtomic({
      clubId,
      nextUser,
      memberDoc,
      incrementStudentCount: !existingMember && !actorIsOwner,
      acceptedInvite: null,
      previousClub,
      nowIso,
    });
  } catch (err) {
    if (err instanceof StoreAuthorizationError) throw err;
    throw new StoreAuthorizationError(formatFirestoreActionError(err, 'join'));
  }

  return nextUser;
}

export async function joinPilotClubOneTap(
  user: FirestoreUserDoc,
  clubId: string,
  options: {
    ageGroup?: UserAgeGroup;
    guardianConsent?: GuardianConsentRecord | null;
    joinedVia?: 'qr' | 'link' | 'directory';
  } = {},
  backend: StoreBackend = getDefaultStoreBackend(),
  now: Date = new Date(),
): Promise<FirestoreUserDoc> {
  const club = await backend.getClub(clubId);
  const blockReason = getJoinBlockReason(club);
  if (blockReason) {
    throw new StoreAuthorizationError(blockReason);
  }
  const currentStudents = await getClubStudentCount(club!, backend);
  const existingMember = await backend.getClubMember(clubId, user.uid).catch(() => null);
  if (!existingMember && !isClubOwner(club!, user) && currentStudents >= CLUB_PLAN_MAX_STUDENTS) {
    throw new StoreAuthorizationError(PILOT_CLUB_FULL_MESSAGE);
  }

  // Under-18 guardian consent gate (Part 10)
  const effectiveAge = options.ageGroup ?? user.ageGroup;
  if (effectiveAge === 'under18') {
    const gc = options.guardianConsent;
    if (!gc || !gc.agreed || !gc.name.trim() || gc.phone.replace(/\D/g, '').length < 10) {
      throw new StoreAuthorizationError(
        'Parent or guardian consent (name and phone) is required for under-18 students.',
      );
    }
  }

  const joined = await joinClubAsUser(user, clubId, backend, now, { requireSubscription: false });
  const member = await backend.getClubMember(clubId, user.uid);
  if (member) {
    await backend.setClubMember(
      clubId,
      stripUndefined({
        ...member,
        ...(effectiveAge ? { ageGroup: effectiveAge } : {}),
        ...(options.guardianConsent ? { guardianConsent: options.guardianConsent } : {}),
        ...(options.joinedVia ? { joinedVia: options.joinedVia } : {}),
      }),
    );
  }
  if (effectiveAge && effectiveAge !== joined.ageGroup) {
    const withAge: FirestoreUserDoc = { ...joined, ageGroup: effectiveAge, updatedAt: now.toISOString() };
    await backend.setUser(withAge);
    return withAge;
  }
  return joined;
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
  const existingClub = await backend.getClub(clubId).catch(() => null);
  const existingMem = await backend.getClubMember(clubId, user.uid).catch(() => null);
  const clubCount = typeof existingClub?.studentCount === 'number' ? existingClub.studentCount : 0;

  const nextUser: FirestoreUserDoc = stripUndefined({
    ...user,
    clubIds: user.clubIds.filter((id) => id !== clubId),
    primaryClubId: user.primaryClubId === clubId ? null : user.primaryClubId,
    homeClubChangedAt: nowIso,
    homeClubChangedAtMs: nowMs,
    lastClubJoinedAt: nowIso,
    clubSwitchExempt: false,
    joinedInviteCode: null,
    updatedAt: nowIso,
  });

  try {
    await backend.leaveClubAtomic({
      clubId,
      uid: user.uid,
      nextUser,
      deleteMember: Boolean(existingMem),
      decrementStudentCount: Boolean(
        existingMem && !(existingClub && isClubOwner(existingClub, user)) && clubCount > 0,
      ),
      nowIso,
    });
  } catch (err) {
    if (err instanceof StoreAuthorizationError) throw err;
    throw new StoreAuthorizationError(formatFirestoreActionError(err, 'leave'));
  }

  return nextUser;
}

export async function updateUserCountry(
  user: FirestoreUserDoc,
  countryCode: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreUserDoc> {
  const cleanCountry = normalizeCountryCode(countryCode);
  const nextUser: FirestoreUserDoc = stripUndefined({
    ...user,
    country: cleanCountry,
    updatedAt: new Date().toISOString(),
  });
  await backend.setUser(nextUser);
  return nextUser;
}

export async function updateUserSubscriptionPreview(
  user: FirestoreUserDoc,
  isSubscribed: boolean,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreUserDoc> {
  if (isSubscribed) {
    const admin = await backend.isAdmin(user.uid);
    if (!admin) {
      throw new StoreAuthorizationError(
        'Only a RoundOne admin can enable preview subscriptions.',
      );
    }
  }
  const nextUser: FirestoreUserDoc = stripUndefined({
    ...user,
    isSubscribed,
    updatedAt: new Date().toISOString(),
  });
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
  await backend.deleteUserUsageDays(user.uid).catch(() => undefined);
  await backend.deleteUserWorkouts(user.uid).catch(() => undefined);
  await backend.deleteUserAiReviews(user.uid).catch(() => undefined);
  clearUsageCheckpoint();
  const nowIso = new Date().toISOString();
  for (const clubId of user.clubIds) {
    const existingMem = await backend.getClubMember(clubId, user.uid).catch(() => null);
    if (!existingMem) continue;
    const club = await backend.getClub(clubId).catch(() => null);
    const clubCount = typeof club?.studentCount === 'number' ? club.studentCount : 0;
    const shouldDecrement = Boolean(club && !isClubOwner(club, user) && clubCount > 0);
    if (shouldDecrement) {
      await backend.leaveClubAtomic({
        clubId,
        uid: user.uid,
        nextUser: stripUndefined({
          ...user,
          clubIds: user.clubIds.filter((id) => id !== clubId),
          primaryClubId: user.primaryClubId === clubId ? null : user.primaryClubId,
          updatedAt: nowIso,
        }),
        deleteMember: true,
        decrementStudentCount: true,
        nowIso,
      }).catch(async () => {
        await backend.deleteClubMember(clubId, user.uid);
      });
    } else {
      await backend.deleteClubMember(clubId, user.uid);
    }
  }
  await backend.deleteUserDoc(user.uid);
}

export function canSyncWorkoutsToCloud(
  user: Pick<FirestoreUserDoc, 'ageGroup' | 'guardianConsent'> | null | undefined,
): boolean {
  if (!user) return false;
  if (user.ageGroup === 'under18') {
    return user.guardianConsent === true;
  }
  return true;
}

export async function chooseUserRole(
  user: FirestoreUserDoc,
  nextRole: AccountRole,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreUserDoc> {
  const ownsClubs = (user.ownedClubIds ?? []).length > 0;
  if (user.role === 'coach' && nextRole !== 'coach' && ownsClubs) {
    throw new StoreAuthorizationError(
      'You already own a club, so your account stays a coach account.',
    );
  }
  const nowIso = new Date().toISOString();
  const next: FirestoreUserDoc = {
    ...user,
    role: nextRole,
    roleChosenAt: user.roleChosenAt || nowIso,
    updatedAt: nowIso,
  };
  await backend.setUser(next);
  return next;
}

export async function setCoachAlsoTrains(
  user: FirestoreUserDoc,
  coachAlsoTrains: boolean,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreUserDoc> {
  const next: FirestoreUserDoc = {
    ...user,
    coachAlsoTrains: Boolean(coachAlsoTrains),
    updatedAt: new Date().toISOString(),
  };
  await backend.setUser(next);
  return next;
}

export async function updateUserAgeGroup(
  user: FirestoreUserDoc,
  ageGroup: UserAgeGroup,
  guardianConsent?: boolean | null,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreUserDoc> {
  const nowIso = new Date().toISOString();
  const updated: FirestoreUserDoc = stripUndefined({
    ...user,
    ageGroup,
    guardianConsent:
      ageGroup === 'under18'
        ? (guardianConsent ?? user.guardianConsent ?? false)
        : null,
    usageTrackingEnabled: ageGroup === 'adult',
    updatedAt: nowIso,
  });
  await backend.setUser(updated);
  return updated;
}

export async function updateUserUsageTrackingEnabled(
  user: FirestoreUserDoc,
  enabled: boolean,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreUserDoc> {
  const nowIso = new Date().toISOString();
  const isAdult = user.ageGroup === 'adult';
  const updated: FirestoreUserDoc = stripUndefined({
    ...user,
    usageTrackingEnabled: isAdult ? Boolean(enabled) : false,
    updatedAt: nowIso,
  });
  await backend.setUser(updated);
  return updated;
}

export async function deleteUserUsageHistory(
  user: FirestoreUserDoc,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<void> {
  await backend.deleteUserUsageDays(user.uid);
  clearUsageCheckpoint();
}

export async function saveWorkoutToCloudIfAllowed(
  user: FirestoreUserDoc | null | undefined,
  workout: WorkoutRecord,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<boolean> {
  if (!user || !canSyncWorkoutsToCloud(user)) return false;
  const docData: FirestoreWorkoutDoc = stripUndefined({
    ...workout,
    uid: user.uid,
    clubId: workout.clubId ?? user.primaryClubId ?? undefined,
  });
  await backend.setUserWorkout(user.uid, docData);
  return true;
}

export async function syncWorkoutsOnSignIn(
  user: FirestoreUserDoc,
  backend: StoreBackend = getDefaultStoreBackend(),
  storage?: StorageLike,
): Promise<{ workouts: WorkoutRecord[]; uploadedCount: number }> {
  const localWorkouts = loadWorkouts(storage);
  if (!canSyncWorkoutsToCloud(user)) {
    return { workouts: localWorkouts, uploadedCount: 0 };
  }
  const cloudWorkouts = await backend.listUserWorkouts(user.uid);
  const cloudIds = new Set(cloudWorkouts.map((w) => w.id));
  let uploadedCount = 0;

  for (const local of localWorkouts) {
    if (!cloudIds.has(local.id)) {
      const docData: FirestoreWorkoutDoc = stripUndefined({
        ...local,
        uid: user.uid,
        clubId: local.clubId ?? user.primaryClubId ?? undefined,
      });
      await backend.setUserWorkout(user.uid, docData);
      cloudIds.add(local.id);
      uploadedCount += 1;
    }
  }

  const merged = mergeWorkoutsById(localWorkouts, cloudWorkouts);
  saveWorkoutsList(merged, storage);
  return { workouts: merged, uploadedCount };
}

// ============================================================================
// PRO BILLING, COACH PROFILES, PUBLIC CLUB PROJECTION, WAITLIST & 70/30 PAYOUTS
// ============================================================================

export function getBillingAdapterForBackend(backend: StoreBackend = getDefaultStoreBackend()) {
  return createBillingAdapter({
    async getProBilling(uid) {
      return backend.getProBilling ? backend.getProBilling(uid) : null;
    },
    async setProBilling(docData) {
      if (backend.setProBilling) {
        await backend.setProBilling(docData);
      }
    },
    async getClubBilling(clubId) {
      return backend.getClubBilling ? backend.getClubBilling(clubId) : null;
    },
    async setClubBilling(docData) {
      if (backend.setClubBilling) {
        await backend.setClubBilling(docData);
      }
    },
  });
}

export async function saveCoachProfileAsCoach(
  actor: FirestoreUserDoc,
  profileInput: Omit<CoachProfileDoc, 'coachUid' | 'badges' | 'checkedCertificates' | 'updatedAt'>,
  clubForProjection?: FirestoreClubDoc | null,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<CoachProfileDoc> {
  const existing = backend.getCoachProfile ? await backend.getCoachProfile(actor.uid).catch(() => null) : null;
  const nowIso = new Date().toISOString();

  // Security: coaches can NEVER self-grant badges or checkedCertificates; preserve admin-set values only.
  const nextProfile: CoachProfileDoc = stripUndefined({
    ...profileInput,
    coachUid: actor.uid,
    bio: (profileInput.bio ?? '').slice(0, 500),
    badges: existing?.badges ? [...existing.badges] : [],
    checkedCertificates: existing?.checkedCertificates ? [...existing.checkedCertificates] : [],
    isFoundingCoach: existing?.isFoundingCoach ?? false,
    updatedAt: nowIso,
  });

  if (backend.setCoachProfile) {
    await backend.setCoachProfile(nextProfile);
  }

  if (clubForProjection && backend.setPublicClub) {
    const projection = buildPublicClubProjection(clubForProjection, nextProfile);
    await backend.setPublicClub(projection);
  }

  return nextProfile;
}

export async function markUserProActiveAsAdmin(
  adminUser: FirestoreUserDoc,
  targetUid: string,
  active: boolean,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<ProBillingDoc> {
  const isAdm = await backend.isAdmin(adminUser.uid);
  if (!isAdm) {
    throw new StoreAuthorizationError('Only RoundOne admins can update Pro status.');
  }
  const existing = backend.getProBilling ? await backend.getProBilling(targetUid) : null;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const nextDoc: ProBillingDoc = {
    uid: targetUid,
    proStatus: active ? 'active' : 'cancelled',
    trialStartIso: existing?.trialStartIso ?? null,
    trialEndsAt: existing?.trialEndsAt ?? null,
    trialEndsAtMs: existing?.trialEndsAtMs ?? null,
    activeUntil: active ? new Date(nowMs + 30 * MS_PER_DAY).toISOString() : null,
    trialPriceInr: existing?.trialPriceInr ?? 1,
    razorpaySubscriptionId: existing?.razorpaySubscriptionId ?? null,
    razorpayCustomerId: existing?.razorpayCustomerId ?? null,
    billingMode: existing?.billingMode ?? 'preview',
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  if (backend.setProBilling) {
    await backend.setProBilling(nextDoc);
  }
  const targetUser = await backend.getUser(targetUid).catch(() => null);
  if (targetUser) {
    await backend.setUser(
      stripUndefined({
        ...targetUser,
        isSubscribed: active,
        updatedAt: nowIso,
      }),
    );
  }
  return nextDoc;
}

export async function joinClubWaitlistAsUser(
  user: FirestoreUserDoc,
  clubId: string,
  phone?: string | null,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<ClubWaitlistDoc> {
  const entry: ClubWaitlistDoc = {
    uid: user.uid,
    clubId,
    name: user.name || user.email.split('@')[0] || 'Boxer',
    email: user.email,
    phone: phone ?? null,
    joinedAt: new Date().toISOString(),
  };
  if (backend.joinClubWaitlist) {
    await backend.joinClubWaitlist(clubId, entry);
  }
  return entry;
}

export async function updateMemberJoinAnswersAsStudent(
  user: FirestoreUserDoc,
  clubId: string,
  answers: Partial<FastJoinAnswers>,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubMemberDoc | null> {
  const existing = await backend.getClubMember(clubId, user.uid);
  if (!existing) return null;
  const updated: FirestoreClubMemberDoc = stripUndefined({
    ...existing,
    ...(answers.name !== undefined ? { name: answers.name } : {}),
    ...(answers.phone !== undefined ? { phone: answers.phone } : {}),
    ...(answers.experienceLevel !== undefined ? { experienceLevel: answers.experienceLevel } : {}),
    ...(answers.mainGoal !== undefined ? { mainGoal: answers.mainGoal } : {}),
    ...(answers.ageGroup !== undefined ? { ageGroup: answers.ageGroup } : {}),
    ...(answers.hasMedicalCondition !== undefined
      ? { hasMedicalCondition: answers.hasMedicalCondition }
      : {}),
    ...(answers.medicalNote !== undefined ? { medicalNote: answers.medicalNote } : {}),
    ...(answers.emergencyContactName !== undefined
      ? { emergencyContactName: answers.emergencyContactName }
      : {}),
    ...(answers.emergencyContactPhone !== undefined
      ? { emergencyContactPhone: answers.emergencyContactPhone }
      : {}),
    ...(answers.preferredBatchTime !== undefined
      ? { preferredBatchTime: answers.preferredBatchTime }
      : {}),
  });
  await backend.setClubMember(clubId, updated);
  return updated;
}

export async function clearMemberJoinAnswersAsStudent(
  user: FirestoreUserDoc,
  clubId: string,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<FirestoreClubMemberDoc | null> {
  const existing = await backend.getClubMember(clubId, user.uid);
  if (!existing) return null;
  const cleared: FirestoreClubMemberDoc = stripUndefined({
    ...existing,
    phone: null,
    experienceLevel: null,
    mainGoal: null,
    ageGroup: null,
    hasMedicalCondition: false,
    medicalNote: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    preferredBatchTime: null,
  });
  await backend.setClubMember(clubId, cleared);
  return cleared;
}

/**
 * Part 6 (d19): Coach replaces a 30-day plan day's GIF with a club clip, YouTube link, or uploaded video.
 * Saves strictly under clubs/{clubId}/planMedia/{day}; never alters another club or built-in GIFs.
 */
export async function saveClubPlanMediaAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  input: Omit<ClubPlanMediaDoc, 'clubId' | 'updatedAt' | 'updatedByUid'>,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<ClubPlanMediaDoc> {
  if (!Number.isInteger(input.day) || input.day < 1 || input.day > 30) {
    throw new Error('Plan day must be between 1 and 30.');
  }
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  const admin = await backend.isAdmin(actor.uid).catch(() => false);
  const ownsClub =
    club.ownerUid === actor.uid ||
    (Array.isArray(club.ownerEmails) &&
      actor.email &&
      club.ownerEmails.map((e) => e.toLowerCase()).includes(actor.email.toLowerCase()));
  if (!ownsClub && !admin) {
    throw new Error('Only the club owner or an admin can update this club’s 30-day plan videos.');
  }
  const docToSave: ClubPlanMediaDoc = stripUndefined({
    ...input,
    clubId,
    updatedAt: new Date().toISOString(),
    updatedByUid: actor.uid,
  });
  if (backend.setClubPlanMediaDay) {
    await backend.setClubPlanMediaDay(clubId, docToSave);
  }
  return docToSave;
}

/**
 * Part 6 (d19): Coach reverts a 30-day plan day back to the built-in GIF (removes clubs/{clubId}/planMedia/{day}).
 */
export async function revertClubPlanMediaToGifAsCoach(
  actor: FirestoreUserDoc,
  clubId: string,
  day: number,
  backend: StoreBackend = getDefaultStoreBackend(),
): Promise<void> {
  if (!Number.isInteger(day) || day < 1 || day > 30) {
    throw new Error('Plan day must be between 1 and 30.');
  }
  const club = await backend.getClub(clubId);
  if (!club) throw new Error('Club not found.');
  const admin = await backend.isAdmin(actor.uid).catch(() => false);
  const ownsClub =
    club.ownerUid === actor.uid ||
    (Array.isArray(club.ownerEmails) &&
      actor.email &&
      club.ownerEmails.map((e) => e.toLowerCase()).includes(actor.email.toLowerCase()));
  if (!ownsClub && !admin) {
    throw new Error('Only the club owner or an admin can update this club’s 30-day plan videos.');
  }
  if (backend.deleteClubPlanMediaDay) {
    await backend.deleteClubPlanMediaDay(clubId, day);
  }
}
