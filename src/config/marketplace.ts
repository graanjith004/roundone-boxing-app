/**
 * RoundOne Marketplace v3 central configuration.
 * Proposal, waiting for mentor approval.
 *
 * Every price, percentage, limit, and day count for the marketplace lives in this
 * single file so mentor adjustments are a one-line edit. Nothing else may hard-code them.
 *
 * No real money is taken while PILOT_MODE is true: all prices, splits, refunds,
 * and fees are calculated and shown in "Preview: no payment is taken" mode only.
 */

import {
  CLUB_PLAN_PRICE_MONTHLY_INR,
  COACH_REVENUE_SHARE,
  PLATFORM_REVENUE_SHARE,
  PRO_TRIAL_PRICE_INR,
  type PricingRegion,
  getPrices,
} from './pricing';

export const MARKETPLACE_CONFIG_STATUS = 'Proposal, waiting for mentor approval' as const;

export const PREVIEW_NO_PAYMENT_LABEL = 'Preview: no payment is taken';
export const BOOKING_PROTECTION_LINE = 'Includes booking protection and refunds';

// ---------------------------------------------------------------------------
// Revenue split & 70/30 booking math (Part 4)
// ---------------------------------------------------------------------------
export const COACH_SHARE_RATIO = COACH_REVENUE_SHARE;
export const PLATFORM_SHARE_RATIO = PLATFORM_REVENUE_SHARE;
export const STUDENT_PRICE_ROUNDING_STEP_INR = 10;
export const PRO_FIRST_SESSION_DISCOUNT_PERCENT = 10;

export type MarketplaceServiceType =
  | 'sparring'
  | 'live_online_1to1'
  | 'video_review'
  | 'coach_tips';

export interface MarketplaceServiceMeta {
  id: MarketplaceServiceType;
  labelEn: string;
  labelTa: string;
  defaultDurationMin: number;
  isInPerson: boolean;
  requiresWaiver: boolean;
  requiresIndiaCheck: boolean;
}

export const MARKETPLACE_SERVICES: readonly MarketplaceServiceMeta[] = [
  {
    id: 'sparring',
    labelEn: 'Sparring at the club',
    labelTa: 'கிளப்பில் ஸ்பாரிங்',
    defaultDurationMin: 60,
    isInPerson: true,
    requiresWaiver: true,
    requiresIndiaCheck: true,
  },
  {
    id: 'live_online_1to1',
    labelEn: 'Live 1:1 online session',
    labelTa: 'நேரடி 1:1 ஆன்லைன் பயிற்சி',
    defaultDurationMin: 45,
    isInPerson: false,
    requiresWaiver: false,
    requiresIndiaCheck: false,
  },
  {
    id: 'video_review',
    labelEn: 'Video review',
    labelTa: 'வீடியோ மதிப்பாய்வு',
    defaultDurationMin: 20,
    isInPerson: false,
    requiresWaiver: false,
    requiresIndiaCheck: false,
  },
  {
    id: 'coach_tips',
    labelEn: 'Coach tips',
    labelTa: 'பயிற்சியாளர் குறிப்புகள்',
    defaultDurationMin: 15,
    isInPerson: false,
    requiresWaiver: false,
    requiresIndiaCheck: false,
  },
];

// ---------------------------------------------------------------------------
// Coach verification, certificates & badges (Part 3)
// ---------------------------------------------------------------------------
export const CERTIFICATE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const CERTIFICATE_ALLOWED_MIME_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'application/pdf',
];

export type CertificateTypeId =
  | 'bfi_coaching_course'
  | 'sai_nis_diploma'
  | 'international_federation'
  | 'first_aid_cpr'
  | 'police_verification'
  | 'other';

export interface CertificateTypeOption {
  id: CertificateTypeId;
  labelEn: string;
  labelTa: string;
  isIdDocument?: boolean;
}

export const CERTIFICATE_TYPES: readonly CertificateTypeOption[] = [
  {
    id: 'bfi_coaching_course',
    labelEn: 'Boxing Federation of India coaching course',
    labelTa: 'இந்திய குத்துச்சண்டை கூட்டமைப்பு பயிற்சி சான்றிதழ்',
  },
  {
    id: 'sai_nis_diploma',
    labelEn: 'SAI NIS boxing diploma or certificate',
    labelTa: 'SAI NIS குத்துச்சண்டை டிப்ளோமா அல்லது சான்றிதழ்',
  },
  {
    id: 'international_federation',
    labelEn: 'International federation coaching course',
    labelTa: 'சர்வதேச கூட்டமைப்பு பயிற்சி சான்றிதழ்',
  },
  {
    id: 'first_aid_cpr',
    labelEn: 'First aid / CPR',
    labelTa: 'முதலுதவி / CPR',
  },
  {
    id: 'police_verification',
    labelEn: 'Police verification',
    labelTa: 'காவல்துறை சரிபார்ப்பு',
    isIdDocument: true,
  },
  {
    id: 'other',
    labelEn: 'Other',
    labelTa: 'மற்றவை',
  },
];

export type CoachTrustBadgeId = 'id_verified' | 'certificate_checked' | 'club_visited';

export interface CoachTrustBadgeMeta {
  id: CoachTrustBadgeId;
  labelEn: string;
  labelTa: string;
}

export const COACH_TRUST_BADGES: readonly CoachTrustBadgeMeta[] = [
  { id: 'id_verified', labelEn: 'ID verified', labelTa: 'அடையாளம் சரிபார்க்கப்பட்டது' },
  { id: 'certificate_checked', labelEn: 'Certificate checked', labelTa: 'சான்றிதழ் சரிபார்க்கப்பட்டது' },
  { id: 'club_visited', labelEn: 'Club visited', labelTa: 'கிளப் நேரில் பார்வையிடப்பட்டது' },
];

// ---------------------------------------------------------------------------
// Fair rules: cancellations, strikes, disputes, reviews & reports (Part 5)
// ---------------------------------------------------------------------------
export const CANCEL_FULL_REFUND_HOURS = 24;
export const CANCEL_PARTIAL_REFUND_MIN_HOURS = 1;
export const CANCEL_PARTIAL_REFUND_PERCENT = 50;
export const CANCEL_PARTIAL_COACH_PERCENT = 50;

export const COACH_NO_SHOW_CREDIT_INR = 100;
export const COACH_STRIKE_LIMIT = 3;
export const COACH_STRIKE_WINDOW_DAYS = 90;

export const PAYOUT_HOLD_HOURS = 48;
export const DISPUTE_WINDOW_HOURS = 48;
export const ADMIN_DISPUTE_SLA_HOURS = 72;

export const REVIEW_CLUB_MIN_DAYS = 30;
export const REVIEW_COOLDOWN_DAYS = 90;
export const REVIEW_MIN_STARS = 1;
export const REVIEW_MAX_STARS = 5;

export const COACH_REPORT_PAUSE_THRESHOLD = 3;

// ---------------------------------------------------------------------------
// Region pricing for Pro plans (Part 6)
// ---------------------------------------------------------------------------
export type ProBillingInterval = 'yearly' | 'six_months' | 'three_months' | 'monthly';

export interface ProPlanTier {
  interval: ProBillingInterval;
  months: number;
  totalPrice: number;
  perMonthPrice: number;
  badgeEn?: string;
  badgeTa?: string;
}

export interface RegionalProPricing {
  region: PricingRegion;
  currency: 'INR' | 'USD';
  symbol: '₹' | '$';
  trialDays: number;
  /**
   * TODO(d13): Once d13 (first 30 days ₹1 in India) is merged into this branch,
   * enable introFirst30DaysInr = 1 for India monthly plans.
   */
  introFirst30DaysPrice: number | null;
  tiers: readonly ProPlanTier[];
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const IN_PRICES = getPrices('IN');
const HIGH_PRICES = getPrices('HIGH');
const LOW_PRICES = getPrices('LOW');

export const REGIONAL_PRO_PRICING: Record<PricingRegion, RegionalProPricing> = {
  IN: {
    region: 'IN',
    currency: IN_PRICES.currency as 'INR',
    symbol: IN_PRICES.symbol,
    trialDays: IN_PRICES.trialDays,
    introFirst30DaysPrice: PRO_TRIAL_PRICE_INR,
    tiers: [
      {
        interval: 'yearly',
        months: 12,
        totalPrice: IN_PRICES.subscriptionYearly,
        perMonthPrice: round2(IN_PRICES.subscriptionYearly / 12),
        badgeEn: 'Best value: 4 months free',
        badgeTa: 'சிறந்த மதிப்பு: 4 மாதங்கள் இலவசம்',
      },
      {
        interval: 'six_months',
        months: 6,
        totalPrice: 1199,
        perMonthPrice: round2(1199 / 6),
      },
      {
        interval: 'three_months',
        months: 3,
        totalPrice: 649,
        perMonthPrice: round2(649 / 3),
      },
      {
        interval: 'monthly',
        months: 1,
        totalPrice: IN_PRICES.subscriptionMonthly,
        perMonthPrice: IN_PRICES.subscriptionMonthly,
      },
    ],
  },
  HIGH: {
    region: 'HIGH',
    currency: HIGH_PRICES.currency as 'USD',
    symbol: HIGH_PRICES.symbol,
    trialDays: HIGH_PRICES.trialDays,
    introFirst30DaysPrice: null,
    tiers: [
      {
        interval: 'yearly',
        months: 12,
        totalPrice: HIGH_PRICES.subscriptionYearly,
        perMonthPrice: round2(HIGH_PRICES.subscriptionYearly / 12),
        badgeEn: 'Best value: 4 months free',
        badgeTa: 'சிறந்த மதிப்பு: 4 மாதங்கள் இலவசம்',
      },
      {
        interval: 'six_months',
        months: 6,
        totalPrice: 34.99,
        perMonthPrice: round2(34.99 / 6),
      },
      {
        interval: 'three_months',
        months: 3,
        totalPrice: 19.99,
        perMonthPrice: round2(19.99 / 3),
      },
      {
        interval: 'monthly',
        months: 1,
        totalPrice: HIGH_PRICES.subscriptionMonthly,
        perMonthPrice: HIGH_PRICES.subscriptionMonthly,
      },
    ],
  },
  LOW: {
    region: 'LOW',
    currency: LOW_PRICES.currency as 'USD',
    symbol: LOW_PRICES.symbol,
    trialDays: LOW_PRICES.trialDays,
    introFirst30DaysPrice: null,
    tiers: [
      {
        interval: 'yearly',
        months: 12,
        totalPrice: LOW_PRICES.subscriptionYearly,
        perMonthPrice: round2(LOW_PRICES.subscriptionYearly / 12),
        badgeEn: 'Best value: 4 months free',
        badgeTa: 'சிறந்த மதிப்பு: 4 மாதங்கள் இலவசம்',
      },
      {
        interval: 'six_months',
        months: 6,
        totalPrice: 13.99,
        perMonthPrice: round2(13.99 / 6),
      },
      {
        interval: 'three_months',
        months: 3,
        totalPrice: 7.99,
        perMonthPrice: round2(7.99 / 3),
      },
      {
        interval: 'monthly',
        months: 1,
        totalPrice: LOW_PRICES.subscriptionMonthly,
        perMonthPrice: LOW_PRICES.subscriptionMonthly,
      },
    ],
  },
};

export const PRO_PLAN_DISPLAY_ORDER: readonly ProBillingInterval[] = [
  'yearly',
  'six_months',
  'three_months',
  'monthly',
];

// ---------------------------------------------------------------------------
// Free tier, Open Club, Coach offers, AI review limits & Club limits (Part 7)
// ---------------------------------------------------------------------------
export const OPEN_CLUB_ID = 'roundone-open-club';
export const OPEN_CLUB_NAME = 'RoundOne Open Club';
export const OPEN_CLUB_BLOCK_DAYS = 14;

export const COACH_OFFER_FREE_DAYS_MIN = 1;
export const COACH_OFFER_FREE_DAYS_MAX = 60;

export const AI_REVIEW_LIMITS = {
  trial: { perDay: 3, perMonth: null as number | null },
  pro: { perDay: 3, perMonth: 60 },
  free: { perDay: 0, perMonth: 0 },
  extraPackReviews: 20,
} as const;

export const CLUB_MEMBERSHIP_LIMITS = {
  proMaxClubs: 3,
  freeMaxExtraClubs: 1, // Open Club + 1
  maxNewJoinsInWindow: 2,
  joinWindowDays: 30,
} as const;

// ---------------------------------------------------------------------------
// Coach tools (Part 8)
// ---------------------------------------------------------------------------
export const SHORT_VIDEO_MAX_SECONDS = 180; // Under 3 minutes skips cutting and publishes directly

export const STANDARD_LESSON_ORDER: readonly string[] = [
  'Stance',
  'Guard',
  'Footwork',
  'Jab',
  'Cross',
  'Hooks',
  'Uppercuts',
  'Defence',
  'Combinations',
  'Sparring prep',
];

// ---------------------------------------------------------------------------
// Gym join code & chat (Part 9)
// ---------------------------------------------------------------------------
export const GYM_JOIN_DISCOUNT_MIN_PERCENT = 10;
export const GYM_JOIN_DISCOUNT_MAX_PERCENT = 20;
export const CHAT_REDACTED_CONTACT_PLACEHOLDER = '[hidden until booking]';

// ---------------------------------------------------------------------------
// Coach plans (Part 10)
// ---------------------------------------------------------------------------
export const COACH_PLAN_CONFIG = {
  payAsYouGo: {
    monthlyInr: 0,
    platformFeePercent: 30,
  },
  foundingCoach: {
    maxApprovedCoaches: 50,
    freeClubProMonths: 12,
    badgeLabelEn: 'Founding Coach',
    badgeLabelTa: 'நிறுவனப் பயிற்சியாளர்',
  },
  clubPro: {
    monthlyInr: CLUB_PLAN_PRICE_MONTHLY_INR,
    yearlyInr: 4999,
  },
} as const;
