/**
 * Decides whether a request may call Gemini: signed in, 18+, under every cap, not already reviewed.
 * Anything unexpected (bad token, Firestore down) means "no", and callers show the built-in answer.
 */

import type { Firestore } from 'firebase-admin/firestore';
import { AI_CONFIG } from '../config/ai.js';
import { getAiStore, verifyUid } from './firebaseAdmin.js';
import { errorName } from './geminiClient.js';

export type AiDenyReason =
  | 'signed_out'
  | 'not_adult'
  | 'in_progress'
  | 'user_minute_cap'
  | 'user_day_cap'
  | 'user_month_cap'
  | 'app_day_cap'
  | 'unavailable';

export type AiDecision =
  | { status: 'allowed' }
  | { status: 'saved'; review: unknown }
  | { status: 'denied'; reason: AiDenyReason };

export interface UserAiUsage {
  minute: string;
  minuteCount: number;
  day: string;
  dayCount: number;
  month: string;
  monthCount: number;
}

export interface SavedReviewDoc {
  status: 'pending' | 'done';
  atMs: number;
  review?: unknown;
}

export interface AiState {
  ageGroup: unknown;
  saved?: SavedReviewDoc;
  usage?: UserAiUsage;
  appCount: number;
}

export interface AiStore {
  /** Checks and reserves one call atomically. roundKey is null for calls that are not round reviews. */
  reserve(uid: string, roundKey: string | null, nowMs: number): Promise<AiDecision>;
  saveReview(uid: string, roundKey: string, review: unknown, nowMs: number): Promise<void>;
}

/** Longer than the Gemini timeout, so a second tap cannot pay for the same round twice. */
const PENDING_MS = 30_000;
const STORE_TIMEOUT_MS = 4000;
const DAY_MS = 86_400_000;
const REVIEW_KEEP_DAYS = 180;
const COUNTER_KEEP_DAYS = 62;

/** Pure rules, shared by the Firestore store and the tests. */
export function evaluateAiRequest(
  state: AiState,
  nowMs: number,
): { decision: AiDecision; nextUsage?: UserAiUsage } {
  const deny = (reason: AiDenyReason) => ({ decision: { status: 'denied' as const, reason } });

  // Only an explicit 'adult' passes: missing, null and 'under18' never reach Gemini.
  if (state.ageGroup !== 'adult') return deny('not_adult');
  if (state.saved?.status === 'done') {
    return { decision: { status: 'saved', review: state.saved.review } };
  }
  if (state.saved?.status === 'pending' && nowMs - state.saved.atMs < PENDING_MS) return deny('in_progress');

  const iso = new Date(nowMs).toISOString();
  const minute = iso.slice(0, 16);
  const day = iso.slice(0, 10);
  const month = iso.slice(0, 7);
  const u = state.usage;
  const minuteCount = u?.minute === minute ? u.minuteCount : 0;
  const dayCount = u?.day === day ? u.dayCount : 0;
  const monthCount = u?.month === month ? u.monthCount : 0;

  if (monthCount >= AI_CONFIG.perUserPerMonth) return deny('user_month_cap');
  if (dayCount >= AI_CONFIG.perUserPerDay) return deny('user_day_cap');
  if (minuteCount >= AI_CONFIG.perUserPerMinute) return deny('user_minute_cap');
  if (state.appCount >= AI_CONFIG.perAppPerDay) return deny('app_day_cap');

  return {
    decision: { status: 'allowed' },
    nextUsage: {
      minute,
      minuteCount: minuteCount + 1,
      day,
      dayCount: dayCount + 1,
      month,
      monthCount: monthCount + 1,
    },
  };
}

/**
 * users/{uid}/aiReviews/{roundKey}   saved reviews (owner may read and delete)
 * aiUsage/{uid}, aiUsageDaily/{day}  counters (server only, kept if the account is re-created)
 * expireAt is for a Firestore TTL policy.
 */
export function createFirestoreAiStore(db: Firestore): AiStore {
  const reviewRef = (uid: string, key: string) => db.doc(`users/${uid}/aiReviews/${key}`);
  const reviewExpiry = (nowMs: number) => new Date(nowMs + REVIEW_KEEP_DAYS * DAY_MS);
  return {
    reserve(uid, roundKey, nowMs) {
      const userRef = db.doc(`users/${uid}`);
      const usageRef = db.doc(`aiUsage/${uid}`);
      const appRef = db.doc(`aiUsageDaily/${new Date(nowMs).toISOString().slice(0, 10)}`);
      const savedRef = roundKey ? reviewRef(uid, roundKey) : null;
      return db.runTransaction(async (tx) => {
        const [user, usage, appDay, saved] = await tx.getAll(
          userRef,
          usageRef,
          appRef,
          ...(savedRef ? [savedRef] : []),
        );
        const appCount = Number(appDay.get('count') ?? 0);
        const { decision, nextUsage } = evaluateAiRequest(
          {
            ageGroup: user.get('ageGroup'),
            usage: usage.data() as UserAiUsage | undefined,
            appCount,
            saved: saved?.data() as SavedReviewDoc | undefined,
          },
          nowMs,
        );
        if (nextUsage) {
          const expireAt = new Date(nowMs + COUNTER_KEEP_DAYS * DAY_MS);
          tx.set(usageRef, { ...nextUsage, expireAt });
          tx.set(appRef, { count: appCount + 1, expireAt });
          if (savedRef) {
            tx.set(savedRef, { status: 'pending', atMs: nowMs, expireAt: reviewExpiry(nowMs) });
          }
        }
        return decision;
      });
    },
    async saveReview(uid, roundKey, review, nowMs) {
      await reviewRef(uid, roundKey).set({
        status: 'done',
        atMs: nowMs,
        review,
        expireAt: reviewExpiry(nowMs),
      });
    },
  };
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('AI store timeout')), STORE_TIMEOUT_MS);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Never throws. A reserved call is not refunded if Gemini then fails, because it may still be billed. */
export async function reserveAiCall(
  authHeader: string | undefined,
  roundKey: string | null,
): Promise<AiDecision & { uid?: string }> {
  try {
    const uid = await withTimeout(verifyUid(authHeader));
    if (!uid) return { status: 'denied', reason: 'signed_out' };
    const decision = await withTimeout(getAiStore().reserve(uid, roundKey, Date.now()));
    return { ...decision, uid };
  } catch (err) {
    console.warn(`[RoundOne AI] AI guard unavailable (${errorName(err)}). Using the built-in answer.`);
    return { status: 'denied', reason: 'unavailable' };
  }
}
