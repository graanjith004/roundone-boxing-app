import { Firestore, doc, runTransaction } from 'firebase/firestore';
import {
  AI_REVIEW_LIMITS,
  CLUB_MEMBERSHIP_LIMITS,
  COACH_OFFER_FREE_DAYS_MAX,
  COACH_OFFER_FREE_DAYS_MIN,
  OPEN_CLUB_BLOCK_DAYS,
  OPEN_CLUB_ID,
  OPEN_CLUB_NAME,
  PREVIEW_NO_PAYMENT_LABEL,
} from '../config/marketplace';
import { THIRTY_DAY_PLAN, ThirtyDayPlanDay } from '../data/thirtyDayPlan';
import { AI_FEATURE_NAMES } from './i18n';
import type { CoachFreeOffer } from './coachProfile';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// 1. RoundOne Open Club (14-day rotating GIF drill block from d15 30-day plan)
// ---------------------------------------------------------------------------
export interface OpenClubDrillBlock {
  clubId: string;
  clubName: string;
  blockNumber: number;
  days: ThirtyDayPlanDay[];
  daysUntilNextBlock: number;
}

export function getOpenClubDrillBlock(
  anchorIso: string,
  nowMs: number = Date.now(),
): OpenClubDrillBlock {
  const anchorMs = Date.parse(anchorIso);
  const elapsedDays = Number.isNaN(anchorMs)
    ? 0
    : Math.max(0, Math.floor((nowMs - anchorMs) / MS_PER_DAY));
  const blockSize = OPEN_CLUB_BLOCK_DAYS;
  const blockIndex = Math.floor(elapsedDays / blockSize);
  const daysIntoBlock = elapsedDays % blockSize;
  const startIdx = (blockIndex * blockSize) % THIRTY_DAY_PLAN.length;

  const days: ThirtyDayPlanDay[] = [];
  for (let i = 0; i < blockSize; i += 1) {
    days.push(THIRTY_DAY_PLAN[(startIdx + i) % THIRTY_DAY_PLAN.length]);
  }

  return {
    clubId: OPEN_CLUB_ID,
    clubName: OPEN_CLUB_NAME,
    blockNumber: blockIndex + 1,
    days,
    daysUntilNextBlock: blockSize - daysIntoBlock,
  };
}

// ---------------------------------------------------------------------------
// 2. Coach offers for free students
// ---------------------------------------------------------------------------
export function validateCoachFreeOffer(
  offer: CoachFreeOffer,
): { ok: true; normalized: CoachFreeOffer } | { ok: false; error: string } {
  if (offer.type === 'none' || offer.type === 'first_video_review_free') {
    return { ok: true, normalized: { type: offer.type, freeDays: null } };
  }
  const days = Math.round(Number(offer.freeDays));
  if (
    !Number.isFinite(days) ||
    days < COACH_OFFER_FREE_DAYS_MIN ||
    days > COACH_OFFER_FREE_DAYS_MAX
  ) {
    return {
      ok: false,
      error: `Free video days must be between ${COACH_OFFER_FREE_DAYS_MIN} and ${COACH_OFFER_FREE_DAYS_MAX}.`,
    };
  }
  return { ok: true, normalized: { type: 'videos_free_days', freeDays: days } };
}

// ---------------------------------------------------------------------------
// 3. AI review limits (trial / Pro / free + extra pack preview + Firestore counter)
// ---------------------------------------------------------------------------
export type AiReviewTier = 'trial' | 'pro' | 'free';

export interface AiReviewLimitInput {
  tier: AiReviewTier;
  usedToday: number;
  usedThisMonth: number;
  extraPackRemaining?: number;
}

export interface AiReviewLimitStatus {
  tier: AiReviewTier;
  canStart: boolean;
  remainingToday: number;
  remainingThisMonth: number | null;
  extraPackRemaining: number;
  extraPackSize: number;
  extraPackPreviewLabel: string;
  bannerText: string;
  limitReachedMessage: string | null;
}

export function evaluateAiReviewLimit(input: AiReviewLimitInput): AiReviewLimitStatus {
  const usedToday = Math.max(0, Math.floor(input.usedToday));
  const usedThisMonth = Math.max(0, Math.floor(input.usedThisMonth));
  const extraPackRemaining = Math.max(0, Math.floor(input.extraPackRemaining ?? 0));
  const cfg = AI_REVIEW_LIMITS[input.tier];

  const remainingToday = Math.max(0, cfg.perDay - usedToday);
  const remainingThisMonth =
    cfg.perMonth === null ? null : Math.max(0, cfg.perMonth - usedThisMonth);

  const tierAllows =
    remainingToday > 0 && (remainingThisMonth === null || remainingThisMonth > 0);
  const canStart = tierAllows || extraPackRemaining > 0;

  let bannerText: string;
  let limitReachedMessage: string | null = null;

  const limitNoun = AI_FEATURE_NAMES.en.limitNoun;
  if (input.tier === 'free') {
    bannerText =
      extraPackRemaining > 0
        ? `Extra ${limitNoun} left: ${extraPackRemaining}`
        : `${limitNoun} left today: 0 (Upgrade to Pro)`;
    if (!canStart) {
      limitReachedMessage =
        `Your free tier includes 0 ${limitNoun}. Upgrade to Pro for 3 a day (60 a month), or add a 20-review extra pack.`;
    }
  } else if (input.tier === 'trial') {
    bannerText = `Trial ${limitNoun} left today: ${remainingToday} of ${cfg.perDay}`;
    if (!canStart) {
      limitReachedMessage = `You have used all ${cfg.perDay} ${limitNoun} for today. Come back tomorrow!`;
    }
  } else {
    bannerText = `Pro ${limitNoun} left: ${remainingToday}/${cfg.perDay} today · ${remainingThisMonth}/${cfg.perMonth} this month`;
    if (!canStart) {
      limitReachedMessage =
        remainingThisMonth === 0
          ? `You have used all ${cfg.perMonth} ${limitNoun} this month. You can add a 20-review extra pack.`
          : `You have used all ${cfg.perDay} ${limitNoun} for today. Come back tomorrow!`;
    }
  }

  return {
    tier: input.tier,
    canStart,
    remainingToday,
    remainingThisMonth,
    extraPackRemaining,
    extraPackSize: AI_REVIEW_LIMITS.extraPackReviews,
    extraPackPreviewLabel: `Extra pack: ${AI_REVIEW_LIMITS.extraPackReviews} reviews (${PREVIEW_NO_PAYMENT_LABEL})`,
    bannerText,
    limitReachedMessage,
  };
}

export function getUtcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getUtcMonthKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 7);
}

/**
 * Server-side Firestore atomic increment of daily and monthly AI review counters.
 * Rules enforce count == prev + 1 so clients can never reset or forge lower counts.
 */
export async function incrementServerAiReviewCounter(
  db: Firestore,
  uid: string,
  nowMs: number = Date.now(),
): Promise<{ usedToday: number; usedThisMonth: number }> {
  const dayId = `day-${getUtcDayKey(nowMs)}`;
  const monthId = `month-${getUtcMonthKey(nowMs)}`;
  const dayRef = doc(db, 'users', uid, 'aiReviewCounters', dayId);
  const monthRef = doc(db, 'users', uid, 'aiReviewCounters', monthId);
  const nowIso = new Date(nowMs).toISOString();

  return runTransaction(db, async (tx) => {
    const [daySnap, monthSnap] = await Promise.all([tx.get(dayRef), tx.get(monthRef)]);
    const nextDay = (daySnap.exists() ? Number(daySnap.data().count ?? 0) : 0) + 1;
    const nextMonth = (monthSnap.exists() ? Number(monthSnap.data().count ?? 0) : 0) + 1;
    tx.set(dayRef, { count: nextDay, period: dayId, updatedAt: nowIso });
    tx.set(monthRef, { count: nextMonth, period: monthId, updatedAt: nowIso });
    return { usedToday: nextDay, usedThisMonth: nextMonth };
  });
}

// ---------------------------------------------------------------------------
// 4. Club membership limits (Pro: 3, Free: Open Club + 1, max 2 new joins / 30d)
// ---------------------------------------------------------------------------
export interface ClubJoinLimitInput {
  isPro: boolean;
  currentClubIds: readonly string[];
  joinHistoryTimestampsIso: readonly string[];
  targetClubId: string;
  nowMs?: number;
}

export interface ClubJoinLimitResult {
  allowed: boolean;
  reason: string | null;
  currentCount: number;
  maxClubs: number;
  recentJoinsCount: number;
  maxJoinsInWindow: number;
  preLimitNotice: string;
}

export function evaluateClubJoinLimit(input: ClubJoinLimitInput): ClubJoinLimitResult {
  const nowMs = input.nowMs ?? Date.now();
  const nonOpenClubs = Array.from(new Set(input.currentClubIds.filter((id) => id !== OPEN_CLUB_ID)));
  const maxClubs = input.isPro
    ? CLUB_MEMBERSHIP_LIMITS.proMaxClubs
    : CLUB_MEMBERSHIP_LIMITS.freeMaxExtraClubs;

  const cutoffMs = nowMs - CLUB_MEMBERSHIP_LIMITS.joinWindowDays * MS_PER_DAY;
  const recentJoinsCount = input.joinHistoryTimestampsIso.filter((iso) => {
    const ms = Date.parse(iso);
    return !Number.isNaN(ms) && ms >= cutoffMs && ms <= nowMs;
  }).length;

  const preLimitNotice = input.isPro
    ? `Clubs: ${nonOpenClubs.length}/${maxClubs} (Pro) · New joins in last ${CLUB_MEMBERSHIP_LIMITS.joinWindowDays} days: ${recentJoinsCount}/${CLUB_MEMBERSHIP_LIMITS.maxNewJoinsInWindow}. Leaving is always allowed.`
    : `Clubs: Open Club + ${nonOpenClubs.length}/${maxClubs} (Free) · New joins in last ${CLUB_MEMBERSHIP_LIMITS.joinWindowDays} days: ${recentJoinsCount}/${CLUB_MEMBERSHIP_LIMITS.maxNewJoinsInWindow}. Leaving is always allowed.`;

  if (input.targetClubId === OPEN_CLUB_ID || nonOpenClubs.includes(input.targetClubId)) {
    return {
      allowed: true,
      reason: null,
      currentCount: nonOpenClubs.length,
      maxClubs,
      recentJoinsCount,
      maxJoinsInWindow: CLUB_MEMBERSHIP_LIMITS.maxNewJoinsInWindow,
      preLimitNotice,
    };
  }

  if (nonOpenClubs.length >= maxClubs) {
    return {
      allowed: false,
      reason: input.isPro
        ? `Pro students can belong to up to ${maxClubs} clubs. Leave a club first to join another.`
        : `Free students can join the ${OPEN_CLUB_NAME} plus ${maxClubs} club. Upgrade to Pro for up to ${CLUB_MEMBERSHIP_LIMITS.proMaxClubs} clubs, or leave your current club.`,
      currentCount: nonOpenClubs.length,
      maxClubs,
      recentJoinsCount,
      maxJoinsInWindow: CLUB_MEMBERSHIP_LIMITS.maxNewJoinsInWindow,
      preLimitNotice,
    };
  }

  if (recentJoinsCount >= CLUB_MEMBERSHIP_LIMITS.maxNewJoinsInWindow) {
    return {
      allowed: false,
      reason: `You can join at most ${CLUB_MEMBERSHIP_LIMITS.maxNewJoinsInWindow} new clubs in any ${CLUB_MEMBERSHIP_LIMITS.joinWindowDays} days. Leaving a club is always allowed.`,
      currentCount: nonOpenClubs.length,
      maxClubs,
      recentJoinsCount,
      maxJoinsInWindow: CLUB_MEMBERSHIP_LIMITS.maxNewJoinsInWindow,
      preLimitNotice,
    };
  }

  return {
    allowed: true,
    reason: null,
    currentCount: nonOpenClubs.length,
    maxClubs,
    recentJoinsCount,
    maxJoinsInWindow: CLUB_MEMBERSHIP_LIMITS.maxNewJoinsInWindow,
    preLimitNotice,
  };
}
