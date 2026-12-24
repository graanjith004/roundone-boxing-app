import { PricingRegion, getPrices, getRegion } from '../config/pricing';

export const TRIAL_DAYS = getPrices('IN').trialDays;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const PLAN_STORAGE_KEY = 'roundone_plan_v1';
export const PLAN_CHANGED_EVENT = 'roundone:plan-changed';
export const AI_REVIEW_USAGE_STORAGE_KEY = 'roundone_ai_review_usage_v1';
export const MAX_MONTHLY_AI_REVIEWS = 30;

export type SubscriptionStatus = 'active' | 'trial' | 'expired';
export type ProStatus = 'free' | 'trial' | 'active' | 'past_due' | 'cancelled';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface StoredPlan {
  trialStartIso: string;
  trialEndsAt?: string | null;
  activeUntil?: string | null;
  proStatus?: ProStatus;
  isPro: boolean;
  simulateDay31: boolean;
  region?: PricingRegion;
}

export interface PlanStatus extends StoredPlan {
  region: PricingRegion;
  trialDays: number;
  daysLeft: number;
  proStatus: ProStatus;
  subscriptionStatus: SubscriptionStatus;
  aiTrackingUnlocked: boolean;
  isDay31Locked: boolean;
  trialEndsAt: string | null;
  activeUntil: string | null;
  /** True when the user is on a Pro trial with 1-3 days remaining. */
  trialEndingSoon: boolean;
  /** True when subscriber access is granted via an active/trial club plan. */
  grantedByClubPlan?: boolean;
}

export interface MonthlyAiReviewUsage {
  monthKey: string;
  count: number;
}

export interface MonthlyAiReviewStatus {
  monthKey: string;
  used: number;
  remaining: number;
  limit: number;
  canSubmit: boolean;
  label: string;
}

export type FreeFeature =
  | 'demos'
  | 'voice_instructions'
  | 'warm_up'
  | 'rounds'
  | 'cool_down'
  | 'activity'
  | 'achievements';

export const FREE_FOREVER_FEATURES: readonly { id: FreeFeature; label: string }[] = [
  { id: 'demos', label: 'All drill demos' },
  { id: 'voice_instructions', label: 'Voice instructions & round bells' },
  { id: 'warm_up', label: 'Warm-up' },
  { id: 'rounds', label: 'Rounds timer' },
  { id: 'cool_down', label: 'Cool-down' },
  { id: 'activity', label: 'Activity log' },
  { id: 'achievements', label: 'Achievements' },
];

export const BILLING_PREVIEW_MESSAGE = 'Billing preview – no payment taken';

export const COACH_SHARE_INCLUDED: readonly string[] = [
  'Round scores',
  'Top 3 fixes',
  'Workout minutes',
];

export const COACH_SHARE_EXCLUDED: readonly string[] = [
  'Never video — camera video stays on your phone and is never shared',
];

export interface CoachConsentState {
  agreed: boolean;
  agreedAtIso: string | null;
}

export interface CoachSharePayload {
  roundScore: number;
  topFixes: string[];
  workoutMinutes: number;
  includesVideo: false;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
}

export function getTrialDaysForRegion(region: PricingRegion = 'IN'): number {
  return getPrices(region).trialDays;
}

/** Computes the exact trial end timestamp (start + trialDays * 24h), handling month/year boundaries cleanly. */
export function computeTrialEndDate(
  startIsoOrMs: string | number,
  trialDays: number = TRIAL_DAYS,
): Date {
  const startMs = typeof startIsoOrMs === 'number' ? startIsoOrMs : Date.parse(startIsoOrMs);
  const safeStart = Number.isNaN(startMs) ? Date.now() : startMs;
  return new Date(safeStart + Math.max(0, trialDays) * MS_PER_DAY);
}

/** Formats a UTC date for user-facing billing copy, e.g. "21 Jan 2027". */
export function formatBillingDate(isoOrMs: string | number | Date): string {
  const d = isoOrMs instanceof Date ? isoOrMs : new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Checks whether ?debug=1 is present in the query string. */
export function isDebugUrl(search?: string): boolean {
  const qs =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  return new URLSearchParams(qs).get('debug') === '1';
}

/** Computes remaining days in the regional trial (30 days IN, 14 days LOW/HIGH). */
export function calculateDaysLeft(
  trialStartIso: string,
  nowMs: number = Date.now(),
  simulateDay31: boolean = false,
  region: PricingRegion = 'IN',
  trialEndsAtIso?: string | null,
): number {
  if (simulateDay31) return 0;
  if (!trialStartIso && !trialEndsAtIso) return 0;
  if (trialEndsAtIso) {
    const endMs = Date.parse(trialEndsAtIso);
    if (!Number.isNaN(endMs)) {
      const remainingMs = endMs - nowMs;
      if (remainingMs <= 0) return 0;
      return Math.ceil(remainingMs / MS_PER_DAY);
    }
  }
  const trialDays = getTrialDaysForRegion(region);
  const startMs = Date.parse(trialStartIso);
  if (Number.isNaN(startMs)) return 0;
  const elapsedMs = Math.max(0, nowMs - startMs);
  const elapsedDays = Math.floor(elapsedMs / MS_PER_DAY);
  return Math.max(0, trialDays - elapsedDays);
}

/** Derives full plan status from persisted plan fields, region, and current time. */
export function getPlanStatus(
  plan: StoredPlan,
  nowMs: number = Date.now(),
  regionOverride?: PricingRegion,
): PlanStatus {
  const region: PricingRegion = regionOverride ?? plan.region ?? 'IN';
  const trialDays = getTrialDaysForRegion(region);
  const hasStart = Boolean(plan.trialStartIso && !Number.isNaN(Date.parse(plan.trialStartIso)));
  const resolvedTrialEndsAt =
    plan.trialEndsAt && !Number.isNaN(Date.parse(plan.trialEndsAt))
      ? plan.trialEndsAt
      : hasStart
        ? computeTrialEndDate(plan.trialStartIso, trialDays).toISOString()
        : null;

  const isActivePro = plan.isPro || plan.proStatus === 'active';
  const explicitlyEnded =
    plan.simulateDay31 ||
    plan.proStatus === 'cancelled' ||
    plan.proStatus === 'past_due';

  const daysLeft =
    explicitlyEnded || (!hasStart && !plan.trialEndsAt)
      ? 0
      : calculateDaysLeft(
          plan.trialStartIso,
          nowMs,
          plan.simulateDay31,
          region,
          resolvedTrialEndsAt,
        );

  let proStatus: ProStatus;
  if (isActivePro) {
    proStatus = 'active';
  } else if (plan.proStatus === 'past_due') {
    proStatus = 'past_due';
  } else if (plan.proStatus === 'cancelled') {
    proStatus = 'cancelled';
  } else if (daysLeft > 0) {
    proStatus = 'trial';
  } else {
    proStatus = 'free';
  }

  const aiTrackingUnlocked = isActivePro || daysLeft > 0;
  const subscriptionStatus: SubscriptionStatus = isActivePro
    ? 'active'
    : daysLeft > 0
      ? 'trial'
      : 'expired';

  const trialEndingSoon = proStatus === 'trial' && daysLeft >= 1 && daysLeft <= 3;

  return {
    ...plan,
    isPro: isActivePro,
    region,
    trialDays,
    daysLeft,
    proStatus,
    subscriptionStatus,
    aiTrackingUnlocked,
    isDay31Locked: !aiTrackingUnlocked,
    trialEndsAt: resolvedTrialEndsAt,
    activeUntil: plan.activeUntil ?? null,
    trialEndingSoon,
  };
}

/**
 * Applies club-plan entitlement on top of personal PlanStatus.
 * Members of a club whose plan is 'trial' (unexpired) or 'active' get full subscriber access
 * (all programs/sessions, live tracking, 30 AI reviews/month). When the club plan is
 * 'cancelled' or 'past_due', members revert to their personal/free access level while keeping history.
 */
export function applyClubPlanAccess(
  personalPlan: PlanStatus,
  hasEntitledClubPlan: boolean,
): PlanStatus {
  if (!hasEntitledClubPlan) {
    return personalPlan;
  }
  return {
    ...personalPlan,
    isPro: true,
    proStatus: personalPlan.proStatus === 'active' ? 'active' : personalPlan.proStatus,
    subscriptionStatus: 'active',
    aiTrackingUnlocked: true,
    isDay31Locked: false,
    grantedByClubPlan: !personalPlan.isPro,
  };
}

/** Every feature in Free Forever stays unlocked regardless of trial day or Pro status. */
export function isFreeForeverFeature(_feature: FreeFeature): true {
  return true;
}

function parseStoredPlan(raw: string | null): StoredPlan | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredPlan>;
    if (typeof parsed.trialStartIso === 'string') {
      const validIso = parsed.trialStartIso === '' || !Number.isNaN(Date.parse(parsed.trialStartIso));
      if (!validIso) return null;
      const region: PricingRegion | undefined =
        parsed.region === 'IN' || parsed.region === 'LOW' || parsed.region === 'HIGH'
          ? parsed.region
          : undefined;
      const proStatus: ProStatus | undefined =
        parsed.proStatus === 'free' ||
        parsed.proStatus === 'trial' ||
        parsed.proStatus === 'active' ||
        parsed.proStatus === 'past_due' ||
        parsed.proStatus === 'cancelled'
          ? parsed.proStatus
          : undefined;
      return {
        trialStartIso: parsed.trialStartIso,
        trialEndsAt: typeof parsed.trialEndsAt === 'string' ? parsed.trialEndsAt : null,
        activeUntil: typeof parsed.activeUntil === 'string' ? parsed.activeUntil : null,
        proStatus,
        isPro: Boolean(parsed.isPro),
        simulateDay31: Boolean(parsed.simulateDay31),
        region,
      };
    }
  } catch {
    // Ignore malformed JSON
  }
  return null;
}

export function savePlan(plan: StoredPlan, storage?: StorageLike | null): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan));
    if (storage === undefined && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(PLAN_CHANGED_EVENT));
    }
  } catch {
    // Ignore storage quota/access errors
  }
}

/**
 * Loads the saved plan, or initializes a new user's plan:
 * - India (IN): starts on Free plan (no auto-started trial; trial starts only after "Start Pro for ₹1").
 * - LOW / HIGH: keeps the free 14-day trial starting on first open.
 */
export function loadOrInitPlan(
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
  regionOverride?: PricingRegion,
): PlanStatus {
  const target = storage === undefined ? getDefaultStorage() : storage;
  let stored: StoredPlan | null = null;
  if (target) {
    try {
      stored = parseStoredPlan(target.getItem(PLAN_STORAGE_KEY));
    } catch {
      stored = null;
    }
  }

  if (!stored) {
    const region: PricingRegion = regionOverride ?? 'IN';
    if (region === 'IN') {
      stored = {
        trialStartIso: '',
        trialEndsAt: null,
        activeUntil: null,
        proStatus: 'free',
        isPro: false,
        simulateDay31: false,
        region: 'IN',
      };
    } else {
      const startIso = new Date(nowMs).toISOString();
      const trialDays = getTrialDaysForRegion(region);
      stored = {
        trialStartIso: startIso,
        trialEndsAt: computeTrialEndDate(nowMs, trialDays).toISOString(),
        activeUntil: null,
        proStatus: 'trial',
        isPro: false,
        simulateDay31: false,
        region,
      };
    }
    savePlan(stored, target);
  }

  return getPlanStatus(stored, nowMs, regionOverride);
}

/**
 * Syncs local plan state with the user's Firestore profile and optional proBilling record.
 * Preserves existing running trials (including legacy India free trials) so no user is cut off.
 */
export function syncPlanWithProfile(
  profile: {
    trialStartIso?: string | null;
    trialEndsAt?: string | null;
    activeUntil?: string | null;
    proStatus?: ProStatus | null;
    isSubscribed?: boolean;
    country?: string | null;
  },
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
): PlanStatus {
  const region = profile.country ? getRegion(profile.country) : 'IN';
  const current = loadOrInitPlan(storage, nowMs, region);

  const hasProfileTrial =
    typeof profile.trialStartIso === 'string' &&
    profile.trialStartIso.length > 0 &&
    !Number.isNaN(Date.parse(profile.trialStartIso));

  const trialStartIso = hasProfileTrial
    ? profile.trialStartIso!
    : profile.trialStartIso === '' || profile.trialStartIso === null
      ? ''
      : current.trialStartIso;

  const trialEndsAt =
    typeof profile.trialEndsAt === 'string' && !Number.isNaN(Date.parse(profile.trialEndsAt))
      ? profile.trialEndsAt
      : hasProfileTrial
        ? computeTrialEndDate(profile.trialStartIso!, getTrialDaysForRegion(region)).toISOString()
        : trialStartIso
          ? current.trialEndsAt
          : null;

  const isPro =
    profile.proStatus === 'active'
      ? true
      : profile.proStatus === 'cancelled' || profile.proStatus === 'past_due' || profile.proStatus === 'free'
        ? false
        : typeof profile.isSubscribed === 'boolean'
          ? profile.isSubscribed
          : current.isPro;

  const proStatus: ProStatus | undefined = profile.proStatus ?? (isPro ? 'active' : undefined);

  const next: StoredPlan = {
    trialStartIso,
    trialEndsAt,
    activeUntil: profile.activeUntil ?? current.activeUntil ?? null,
    proStatus,
    isPro,
    simulateDay31: current.simulateDay31,
    region,
  };
  savePlan(next, storage);
  return getPlanStatus(next, nowMs, region);
}

/** Activates a 30-day Pro trial locally (after startProTrial succeeds). */
export function activateProTrialInPlan(
  trialStartIso: string,
  trialEndsAt: string,
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
  regionOverride: PricingRegion = 'IN',
): PlanStatus {
  const next: StoredPlan = {
    trialStartIso,
    trialEndsAt,
    activeUntil: null,
    proStatus: 'trial',
    isPro: false,
    simulateDay31: false,
    region: regionOverride,
  };
  savePlan(next, storage);
  return getPlanStatus(next, nowMs, regionOverride);
}

/** Cancels Pro / Pro trial locally and returns the user to Free (keeping history). */
export function cancelProInPlan(
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
  regionOverride?: PricingRegion,
): PlanStatus {
  const current = loadOrInitPlan(storage, nowMs, regionOverride);
  const next: StoredPlan = {
    trialStartIso: current.trialStartIso,
    trialEndsAt: current.trialEndsAt,
    activeUntil: null,
    proStatus: 'cancelled',
    isPro: false,
    simulateDay31: false,
    region: regionOverride ?? current.region,
  };
  savePlan(next, storage);
  return getPlanStatus(next, nowMs, next.region);
}

/** Unlocks subscriber status locally on this device (billing preview only, no real payment). */
export function unlockProPlan(
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
  regionOverride?: PricingRegion,
): PlanStatus {
  return setProPlan(true, storage, nowMs, regionOverride);
}

/** Sets isPro on this device and persists it. */
export function setProPlan(
  isPro: boolean,
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
  regionOverride?: PricingRegion,
): PlanStatus {
  const current = loadOrInitPlan(storage, nowMs, regionOverride);
  const next: StoredPlan = {
    trialStartIso: current.trialStartIso,
    trialEndsAt: current.trialEndsAt,
    activeUntil: current.activeUntil,
    proStatus: isPro ? 'active' : 'free',
    isPro,
    simulateDay31: current.simulateDay31,
    region: regionOverride ?? current.region,
  };
  savePlan(next, storage);
  return getPlanStatus(next, nowMs, next.region);
}

/** Hidden debug toggle (?debug=1) to simulate an expired trial for testing. */
export function setSimulateDay31(
  enabled: boolean,
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
  regionOverride?: PricingRegion,
): PlanStatus {
  const current = loadOrInitPlan(storage, nowMs, regionOverride);
  const next: StoredPlan = {
    trialStartIso: current.trialStartIso,
    trialEndsAt: current.trialEndsAt,
    activeUntil: current.activeUntil,
    proStatus: enabled ? 'free' : current.proStatus,
    isPro: current.isPro,
    simulateDay31: enabled,
    region: regionOverride ?? current.region,
  };
  savePlan(next, storage);
  return getPlanStatus(next, nowMs, next.region);
}

/** Explicitly transitions subscription status to active or expired without reinstalling. */
export function setSubscriptionStatus(
  status: 'active' | 'expired',
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
  regionOverride?: PricingRegion,
): PlanStatus {
  const current = loadOrInitPlan(storage, nowMs, regionOverride);
  const next: StoredPlan =
    status === 'active'
      ? {
          trialStartIso: current.trialStartIso,
          trialEndsAt: current.trialEndsAt,
          activeUntil: current.activeUntil,
          proStatus: 'active',
          isPro: true,
          simulateDay31: false,
          region: regionOverride ?? current.region,
        }
      : {
          trialStartIso: current.trialStartIso,
          trialEndsAt: current.trialEndsAt,
          activeUntil: null,
          proStatus: 'free',
          isPro: false,
          simulateDay31: true,
          region: regionOverride ?? current.region,
        };
  savePlan(next, storage);
  return getPlanStatus(next, nowMs, next.region);
}

/** Returns calendar month key in YYYY-MM format (UTC). */
export function getCalendarMonthKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 7);
}

/** Computes remaining monthly AI round reviews (30 per calendar month). */
export function getMonthlyAiReviewStatus(
  usage: MonthlyAiReviewUsage | null | undefined,
  nowMs: number = Date.now(),
): MonthlyAiReviewStatus {
  const monthKey = getCalendarMonthKey(nowMs);
  const used =
    usage && usage.monthKey === monthKey && Number.isFinite(usage.count)
      ? Math.max(0, Math.floor(usage.count))
      : 0;
  const remaining = Math.max(0, MAX_MONTHLY_AI_REVIEWS - used);
  return {
    monthKey,
    used,
    remaining,
    limit: MAX_MONTHLY_AI_REVIEWS,
    canSubmit: remaining > 0,
    label: `AI reviews left this month: ${remaining}`,
  };
}

export function loadMonthlyAiReviewUsage(
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
): MonthlyAiReviewUsage {
  const monthKey = getCalendarMonthKey(nowMs);
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return { monthKey, count: 0 };
  try {
    const raw = target.getItem(AI_REVIEW_USAGE_STORAGE_KEY);
    if (!raw) return { monthKey, count: 0 };
    const parsed = JSON.parse(raw) as Partial<MonthlyAiReviewUsage>;
    if (parsed.monthKey === monthKey && typeof parsed.count === 'number' && Number.isFinite(parsed.count)) {
      return { monthKey, count: Math.max(0, Math.floor(parsed.count)) };
    }
  } catch {
    // ignore malformed storage
  }
  return { monthKey, count: 0 };
}

export function saveMonthlyAiReviewUsage(
  usage: MonthlyAiReviewUsage,
  storage?: StorageLike | null,
): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.setItem(AI_REVIEW_USAGE_STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // ignore storage errors
  }
}

export function recordMonthlyAiReview(
  currentUsage?: MonthlyAiReviewUsage | null,
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
): { usage: MonthlyAiReviewUsage; status: MonthlyAiReviewStatus; recorded: boolean } {
  const base = currentUsage ?? loadMonthlyAiReviewUsage(storage, nowMs);
  const before = getMonthlyAiReviewStatus(base, nowMs);
  if (!before.canSubmit) {
    return {
      usage: { monthKey: before.monthKey, count: before.used },
      status: before,
      recorded: false,
    };
  }
  const nextUsage: MonthlyAiReviewUsage = {
    monthKey: before.monthKey,
    count: before.used + 1,
  };
  saveMonthlyAiReviewUsage(nextUsage, storage);
  return {
    usage: nextUsage,
    status: getMonthlyAiReviewStatus(nextUsage, nowMs),
    recorded: true,
  };
}

/** Coach Review consent helpers: booking & Meet links remain hidden until explicit Agree. */
export function createCoachConsentState(): CoachConsentState {
  return { agreed: false, agreedAtIso: null };
}

export function agreeCoachConsent(nowMs: number = Date.now()): CoachConsentState {
  return { agreed: true, agreedAtIso: new Date(nowMs).toISOString() };
}

export function revokeCoachConsent(): CoachConsentState {
  return { agreed: false, agreedAtIso: null };
}

export function canShowCoachLinks(consent: CoachConsentState): boolean {
  return consent.agreed === true;
}

/** Builds the strict non-video summary shared with a human coach after consent. */
export function buildCoachSharePayload(review: {
  total_score: number;
  duration_sec: number;
  top_fixes: { title: string }[];
}): CoachSharePayload {
  return {
    roundScore: review.total_score,
    topFixes: review.top_fixes.slice(0, 3).map((f) => f.title),
    workoutMinutes: Math.max(1, Math.round(review.duration_sec / 60)),
    includesVideo: false,
  };
}
