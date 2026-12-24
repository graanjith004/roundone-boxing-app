import {
  CLUB_PLAN_MAX_STUDENTS,
  CLUB_PLAN_PRICE_MONTHLY_INR,
  CLUB_PLAN_TRIAL_DAYS,
  ClubPlanStatus,
  PRO_TRIAL_PRICE_INR,
  getPrices,
} from '../config/pricing';
import { MS_PER_DAY, ProStatus, computeTrialEndDate } from './plan';

export type BillingMode = 'preview' | 'razorpay';

export interface ProBillingDoc {
  uid: string;
  proStatus: ProStatus;
  trialStartIso: string | null;
  trialEndsAt: string | null;
  trialEndsAtMs: number | null;
  activeUntil: string | null;
  trialPriceInr: number;
  razorpaySubscriptionId?: string | null;
  razorpayCustomerId?: string | null;
  billingMode: BillingMode;
  createdAt: string;
  updatedAt: string;
}

export interface ClubBillingDoc {
  clubId: string;
  ownerUid: string;
  planStatus: ClubPlanStatus;
  pricePerMonthInr: number;
  maxStudents: number;
  trialStartIso: string;
  trialEndsAt: string;
  trialEndsAtMs: number;
  activeUntil?: string | null;
  pausedAtMs?: number | null;
  razorpaySubscriptionId?: string | null;
  billingMode: BillingMode;
  createdAt: string;
  updatedAt: string;
}

export interface BillingStorePort {
  getProBilling(uid: string): Promise<ProBillingDoc | null>;
  setProBilling(doc: ProBillingDoc): Promise<void>;
  getClubBilling(clubId: string): Promise<ClubBillingDoc | null>;
  setClubBilling(doc: ClubBillingDoc): Promise<void>;
}

export interface BillingAdapter {
  readonly mode: BillingMode;
  startProTrial(uid: string): Promise<ProBillingDoc>;
  cancelPro(uid: string): Promise<ProBillingDoc>;
  getProPlan(uid: string): Promise<ProBillingDoc | null>;
  startClubPlan(clubId: string, ownerUid?: string): Promise<ClubBillingDoc>;
  cancelClubPlan(clubId: string): Promise<ClubBillingDoc>;
  getClubPlan(clubId: string): Promise<ClubBillingDoc | null>;
}

/**
 * Billing stays strictly in preview mode (no real money, no live Razorpay keys,
 * no payment API calls). On Android WebView/TWA, Razorpay Checkout is never used.
 */
export function getBillingMode(): BillingMode {
  return 'preview';
}

/**
 * Detects an Android WebView / TWA app wrapper.
 * Digital subscriptions (Pro) inside the Android app must use Google Play Billing
 * (or User Choice Billing in India) — never Razorpay Checkout.
 */
export function isAndroidAppWebView(userAgent?: string): boolean {
  const ua =
    userAgent !== undefined
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent ?? ''
        : '';
  return /;\s*wv\)/i.test(ua) || /RoundOneAndroidApp/i.test(ua);
}

/**
 * Checks whether a club whose plan is paused/cancelled is still within the 7-day
 * student read-only video grace window.
 */
export const CLUB_PAUSED_VIDEO_GRACE_DAYS = 7;

export function isClubVideoGracePeriodActive(
  clubPlanStatus: ClubPlanStatus | undefined,
  pausedAtMs: number | null | undefined,
  trialEndsAtMs?: number | null,
  nowMs: number = Date.now(),
): boolean {
  if (!clubPlanStatus || clubPlanStatus === 'active') return true;
  if (clubPlanStatus === 'trial') {
    if (!trialEndsAtMs || nowMs < trialEndsAtMs) return true;
    return nowMs - trialEndsAtMs < CLUB_PAUSED_VIDEO_GRACE_DAYS * MS_PER_DAY;
  }
  const refMs = pausedAtMs ?? trialEndsAtMs ?? null;
  if (!refMs) return false;
  return nowMs - refMs < CLUB_PAUSED_VIDEO_GRACE_DAYS * MS_PER_DAY;
}

export function createMemoryBillingStore(): BillingStorePort {
  const proMap = new Map<string, ProBillingDoc>();
  const clubMap = new Map<string, ClubBillingDoc>();
  return {
    async getProBilling(uid) {
      return proMap.get(uid) ?? null;
    },
    async setProBilling(doc) {
      proMap.set(doc.uid, { ...doc });
    },
    async getClubBilling(clubId) {
      return clubMap.get(clubId) ?? null;
    },
    async setClubBilling(doc) {
      clubMap.set(doc.clubId, { ...doc });
    },
  };
}

export function createBillingAdapter(
  store: BillingStorePort,
  options?: {
    mode?: BillingMode;
    now?: () => number;
    apiBaseUrl?: string;
    getAuthToken?: () => Promise<string | null>;
    userAgent?: string;
  },
): BillingAdapter {
  const mode = options?.mode ?? getBillingMode();
  const nowFn = options?.now ?? (() => Date.now());
  const proTrialDays = getPrices('IN').trialDays;

  if (mode === 'razorpay') {
    const rejectLivePayment = async (): Promise<never> => {
      if (isAndroidAppWebView(options?.userAgent)) {
        throw new Error(
          'In-app subscriptions on Android use Google Play Billing. Please subscribe on the web or via Play.',
        );
      }
      throw new Error('Payments are in preview mode. No live payment API calls are enabled.');
    };

    return {
      mode: 'razorpay',
      async startProTrial(): Promise<ProBillingDoc> {
        return rejectLivePayment();
      },
      async cancelPro(): Promise<ProBillingDoc> {
        return rejectLivePayment();
      },
      async getProPlan(uid: string): Promise<ProBillingDoc | null> {
        return store.getProBilling(uid);
      },
      async startClubPlan(): Promise<ClubBillingDoc> {
        return rejectLivePayment();
      },
      async cancelClubPlan(): Promise<ClubBillingDoc> {
        return rejectLivePayment();
      },
      async getClubPlan(clubId: string): Promise<ClubBillingDoc | null> {
        return store.getClubBilling(clubId);
      },
    };
  }

  // Default: 'preview' mode (works today, no money taken)
  return {
    mode: 'preview',
    async startProTrial(uid: string): Promise<ProBillingDoc> {
      const existing = await store.getProBilling(uid);
      if (existing && existing.trialStartIso) {
        throw new Error('You have already used your ₹1 Pro trial.');
      }
      const nowMs = nowFn();
      const nowIso = new Date(nowMs).toISOString();
      const endDate = computeTrialEndDate(nowMs, proTrialDays);
      const doc: ProBillingDoc = {
        uid,
        proStatus: 'trial',
        trialStartIso: nowIso,
        trialEndsAt: endDate.toISOString(),
        trialEndsAtMs: endDate.getTime(),
        activeUntil: null,
        trialPriceInr: PRO_TRIAL_PRICE_INR,
        razorpaySubscriptionId: null,
        razorpayCustomerId: null,
        billingMode: 'preview',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await store.setProBilling(doc);
      return doc;
    },
    async cancelPro(uid: string): Promise<ProBillingDoc> {
      const existing = await store.getProBilling(uid);
      const nowIso = new Date(nowFn()).toISOString();
      const doc: ProBillingDoc = {
        uid,
        proStatus: 'cancelled',
        trialStartIso: existing?.trialStartIso ?? null,
        trialEndsAt: existing?.trialEndsAt ?? null,
        trialEndsAtMs: existing?.trialEndsAtMs ?? null,
        activeUntil: null,
        trialPriceInr: existing?.trialPriceInr ?? PRO_TRIAL_PRICE_INR,
        razorpaySubscriptionId: existing?.razorpaySubscriptionId ?? null,
        razorpayCustomerId: existing?.razorpayCustomerId ?? null,
        billingMode: 'preview',
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      await store.setProBilling(doc);
      return doc;
    },
    async getProPlan(uid: string): Promise<ProBillingDoc | null> {
      return store.getProBilling(uid);
    },
    async startClubPlan(clubId: string, ownerUid = ''): Promise<ClubBillingDoc> {
      const nowMs = nowFn();
      const nowIso = new Date(nowMs).toISOString();
      const endDate = computeTrialEndDate(nowMs, CLUB_PLAN_TRIAL_DAYS);
      const doc: ClubBillingDoc = {
        clubId,
        ownerUid,
        planStatus: 'trial',
        pricePerMonthInr: CLUB_PLAN_PRICE_MONTHLY_INR,
        maxStudents: CLUB_PLAN_MAX_STUDENTS,
        trialStartIso: nowIso,
        trialEndsAt: endDate.toISOString(),
        trialEndsAtMs: endDate.getTime(),
        activeUntil: null,
        pausedAtMs: null,
        razorpaySubscriptionId: null,
        billingMode: 'preview',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await store.setClubBilling(doc);
      return doc;
    },
    async cancelClubPlan(clubId: string): Promise<ClubBillingDoc> {
      const existing = await store.getClubBilling(clubId);
      const nowMs = nowFn();
      const nowIso = new Date(nowMs).toISOString();
      const doc: ClubBillingDoc = {
        clubId,
        ownerUid: existing?.ownerUid ?? '',
        planStatus: 'cancelled',
        pricePerMonthInr: CLUB_PLAN_PRICE_MONTHLY_INR,
        maxStudents: CLUB_PLAN_MAX_STUDENTS,
        trialStartIso: existing?.trialStartIso ?? nowIso,
        trialEndsAt: existing?.trialEndsAt ?? nowIso,
        trialEndsAtMs: existing?.trialEndsAtMs ?? nowMs,
        activeUntil: null,
        pausedAtMs: nowMs,
        razorpaySubscriptionId: existing?.razorpaySubscriptionId ?? null,
        billingMode: 'preview',
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      await store.setClubBilling(doc);
      return doc;
    },
    async getClubPlan(clubId: string): Promise<ClubBillingDoc | null> {
      return store.getClubBilling(clubId);
    },
  };
}
