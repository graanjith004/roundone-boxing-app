export const TRIAL_DAYS = 30;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const PLAN_STORAGE_KEY = 'roundone_plan_v1';
export const PLAN_CHANGED_EVENT = 'roundone:plan-changed';

export type SubscriptionStatus = 'active' | 'trial' | 'expired';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface StoredPlan {
  trialStartIso: string;
  isPro: boolean;
  simulateDay31: boolean;
}

export interface PlanStatus extends StoredPlan {
  daysLeft: number;
  subscriptionStatus: SubscriptionStatus;
  aiTrackingUnlocked: boolean;
  isDay31Locked: boolean;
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

export const PLAN_PRICING = {
  free: {
    name: 'Free',
    priceLabel: '₹0',
    cadence: 'Free forever',
  },
  pro: {
    name: 'AI Coach Pro',
    monthlyInr: 199,
    yearlyInr: 1499,
    monthlyLabel: '₹199 / month',
    yearlyLabel: '₹1,499 / year',
    trialDays: TRIAL_DAYS,
  },
  coachReview: {
    name: 'Coach Review',
    reviewInr: 499,
    liveCallInr: 999,
    reviewLabel: '₹499 / review',
    liveCallLabel: '₹999 / live call',
  },
} as const;

export const BILLING_PREVIEW_MESSAGE = 'Billing preview: no payment is charged yet';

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

/** Computes remaining days in the 30-day AI Coach trial. */
export function calculateDaysLeft(
  trialStartIso: string,
  nowMs: number = Date.now(),
  simulateDay31: boolean = false,
): number {
  if (simulateDay31) return 0;
  const startMs = Date.parse(trialStartIso);
  if (Number.isNaN(startMs)) return TRIAL_DAYS;
  const elapsedMs = Math.max(0, nowMs - startMs);
  const elapsedDays = Math.floor(elapsedMs / MS_PER_DAY);
  return Math.max(0, TRIAL_DAYS - elapsedDays);
}

/** Derives full plan status from persisted plan fields and current time. */
export function getPlanStatus(plan: StoredPlan, nowMs: number = Date.now()): PlanStatus {
  const daysLeft = calculateDaysLeft(plan.trialStartIso, nowMs, plan.simulateDay31);
  const aiTrackingUnlocked = plan.isPro || daysLeft > 0;
  const subscriptionStatus: SubscriptionStatus = plan.isPro
    ? 'active'
    : daysLeft > 0
      ? 'trial'
      : 'expired';
  return {
    ...plan,
    daysLeft,
    subscriptionStatus,
    aiTrackingUnlocked,
    isDay31Locked: !aiTrackingUnlocked,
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
    if (
      typeof parsed.trialStartIso === 'string' &&
      !Number.isNaN(Date.parse(parsed.trialStartIso))
    ) {
      return {
        trialStartIso: parsed.trialStartIso,
        isPro: Boolean(parsed.isPro),
        simulateDay31: Boolean(parsed.simulateDay31),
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

/** Loads the saved plan, or initializes the 30-day trial start date on first app open. */
export function loadOrInitPlan(
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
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
    stored = {
      trialStartIso: new Date(nowMs).toISOString(),
      isPro: false,
      simulateDay31: false,
    };
    savePlan(stored, target);
  }

  return getPlanStatus(stored, nowMs);
}

/** Unlocks AI Coach Pro locally on this device (prototype only, no real payment). */
export function unlockProPlan(
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
): PlanStatus {
  return setProPlan(true, storage, nowMs);
}

/** Sets isPro on this device and persists it. */
export function setProPlan(
  isPro: boolean,
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
): PlanStatus {
  const current = loadOrInitPlan(storage, nowMs);
  const next: StoredPlan = {
    trialStartIso: current.trialStartIso,
    isPro,
    simulateDay31: current.simulateDay31,
  };
  savePlan(next, storage);
  return getPlanStatus(next, nowMs);
}

/** Hidden debug toggle (?debug=1) to simulate day 31 for testing subscription expiry. */
export function setSimulateDay31(
  enabled: boolean,
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
): PlanStatus {
  const current = loadOrInitPlan(storage, nowMs);
  const next: StoredPlan = {
    trialStartIso: current.trialStartIso,
    isPro: current.isPro,
    simulateDay31: enabled,
  };
  savePlan(next, storage);
  return getPlanStatus(next, nowMs);
}

/** Explicitly transitions subscription status to active Pro or expired without reinstalling. */
export function setSubscriptionStatus(
  status: 'active' | 'expired',
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
): PlanStatus {
  const current = loadOrInitPlan(storage, nowMs);
  const next: StoredPlan =
    status === 'active'
      ? {
          trialStartIso: current.trialStartIso,
          isPro: true,
          simulateDay31: false,
        }
      : {
          trialStartIso: current.trialStartIso,
          isPro: false,
          simulateDay31: true,
        };
  savePlan(next, storage);
  return getPlanStatus(next, nowMs);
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
