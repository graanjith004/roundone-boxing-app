export type PricingRegion = 'IN' | 'LOW' | 'HIGH';
export type PricingCurrency = 'INR' | 'USD';
export type CoachItemId = 'coach_tip' | 'video_review' | 'first_class' | 'sparring';
export type ClubPlanStatus = 'trial' | 'active' | 'past_due' | 'cancelled';

export interface ClubPlanPricing {
  pricePerMonthInr: number;
  trialDays: number;
  maxStudents: number;
  currency: 'INR';
  symbol: '₹';
}

export const CLUB_PLAN_PRICE_MONTHLY_INR = 500;
export const CLUB_PLAN_TRIAL_DAYS = 30;
export const CLUB_PLAN_MAX_STUDENTS = 25;

export const PRO_TRIAL_PRICE_INR = 1;

export const COACH_REVENUE_SHARE = 0.70;
export const PLATFORM_REVENUE_SHARE = 0.30;

export interface StudentFeeSplit {
  amountPaise: number;
  coachSharePaise: number;
  platformSharePaise: number;
}

export interface StudentFeeRefundSplit {
  amountPaise: number;
  coachReversalPaise: number;
  platformReversalPaise: number;
}

/**
 * Splits a student's club-fee payment in integer paise: 70% coach, 30% RoundOne.
 * Any leftover paise from integer rounding go to the coach so coachSharePaise + platformSharePaise === amountPaise.
 * Razorpay's gateway fee is absorbed out of RoundOne's 30% share.
 */
export function splitStudentFee(amountPaise: number): StudentFeeSplit {
  const safePaise = Number.isFinite(amountPaise) ? Math.max(0, Math.round(amountPaise)) : 0;
  const platformPct = Math.round(PLATFORM_REVENUE_SHARE * 100);
  const platformSharePaise = Math.floor((safePaise * platformPct) / 100);
  const coachSharePaise = safePaise - platformSharePaise;
  return {
    amountPaise: safePaise,
    coachSharePaise,
    platformSharePaise,
  };
}

/**
 * Reverses a student club-fee refund in the exact same 70/30 ratio (integer paise).
 */
export function splitStudentFeeRefund(amountPaise: number): StudentFeeRefundSplit {
  const split = splitStudentFee(amountPaise);
  return {
    amountPaise: split.amountPaise,
    coachReversalPaise: split.coachSharePaise,
    platformReversalPaise: split.platformSharePaise,
  };
}

export function getClubPlanPricing(): ClubPlanPricing {
  return {
    pricePerMonthInr: CLUB_PLAN_PRICE_MONTHLY_INR,
    trialDays: CLUB_PLAN_TRIAL_DAYS,
    maxStudents: CLUB_PLAN_MAX_STUDENTS,
    currency: 'INR',
    symbol: '₹',
  };
}

export interface FixedCoachItemPricing {
  id: Exclude<CoachItemId, 'sparring'>;
  label: string;
  userPrice: number | null;
  coachGets: number | null;
  available: boolean;
  comingSoon: boolean;
}

export interface SparringCoachItemPricing {
  id: 'sparring';
  label: string;
  maxCoachPrice: number | null;
  bookingFee: number | null;
  coachShareRatio: number;
  available: boolean;
  comingSoon: boolean;
}

export interface RegionalPrices {
  region: PricingRegion;
  currency: PricingCurrency;
  symbol: '₹' | '$';
  trialDays: number;
  trialPrice: number;
  subscriptionMonthly: number;
  subscriptionYearly: number;
  monthlyCoachCredit: number;
  coachItems: {
    coach_tip: FixedCoachItemPricing;
    video_review: FixedCoachItemPricing;
    first_class: FixedCoachItemPricing;
    sparring: SparringCoachItemPricing;
  };
}

export interface PriceForUserInput {
  item: CoachItemId;
  region: PricingRegion;
  isSubscriber: boolean;
  creditUsedThisMonth: boolean;
  coachPrice?: number;
}

export interface UserItemPrice {
  userPays: number;
  coachGets: number;
  roundOneKeeps: number;
  creditApplied: number;
  listPrice: number;
  available: boolean;
  comingSoon: boolean;
  currency: PricingCurrency;
  symbol: '₹' | '$';
  effectiveCoachPrice?: number;
  bookingFee?: number;
}

export interface CountryOption {
  code: string;
  label: string;
  region: PricingRegion;
}

export const COMING_SOON_IN_COUNTRY_MESSAGE = 'Coming soon in your country';
export const COACH_PAYMENT_TRUST_LINE =
  'You pay RoundOne. Your coach is paid after the session is done.';

export const COACH_LADDER_ORDER: readonly CoachItemId[] = [
  'coach_tip',
  'video_review',
  'first_class',
  'sparring',
];

export const HIGH_REGION_COUNTRIES: ReadonlySet<string> = new Set([
  // North America & Oceania
  'US',
  'CA',
  'AU',
  'NZ',
  // UK
  'GB',
  'UK',
  // EU 27 member states
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
  // Europe (non-EU) & High-income Asia
  'CH',
  'NO',
  'SG',
  'JP',
  'KR',
  // GCC
  'AE',
  'SA',
  'QA',
  'KW',
  'BH',
  'OM',
]);

const REGIONAL_PRICING_TABLE: Record<PricingRegion, RegionalPrices> = {
  IN: {
    region: 'IN',
    currency: 'INR',
    symbol: '₹',
    trialDays: 30,
    trialPrice: PRO_TRIAL_PRICE_INR,
    subscriptionMonthly: 249,
    subscriptionYearly: 1999,
    monthlyCoachCredit: 100,
    coachItems: {
      coach_tip: {
        id: 'coach_tip',
        label: 'Coach tip',
        userPrice: 99,
        coachGets: 67,
        available: true,
        comingSoon: false,
      },
      video_review: {
        id: 'video_review',
        label: 'Full video review',
        userPrice: 199,
        coachGets: 135,
        available: true,
        comingSoon: false,
      },
      first_class: {
        id: 'first_class',
        label: 'First real class',
        userPrice: 199,
        coachGets: 160,
        available: true,
        comingSoon: false,
      },
      sparring: {
        id: 'sparring',
        label: 'Sparring slot',
        maxCoachPrice: 499,
        bookingFee: 19,
        coachShareRatio: 0.9,
        available: true,
        comingSoon: false,
      },
    },
  },
  LOW: {
    region: 'LOW',
    currency: 'USD',
    symbol: '$',
    trialDays: 14,
    trialPrice: 0,
    subscriptionMonthly: 3.99,
    subscriptionYearly: 29.99,
    monthlyCoachCredit: 1.5,
    coachItems: {
      coach_tip: {
        id: 'coach_tip',
        label: 'Coach tip',
        userPrice: 1.99,
        coachGets: 1.35,
        available: true,
        comingSoon: false,
      },
      video_review: {
        id: 'video_review',
        label: 'Full video review',
        userPrice: 3.99,
        coachGets: 2.71,
        available: true,
        comingSoon: false,
      },
      first_class: {
        id: 'first_class',
        label: 'First real class',
        userPrice: null,
        coachGets: null,
        available: false,
        comingSoon: false,
      },
      sparring: {
        id: 'sparring',
        label: 'Sparring slot',
        maxCoachPrice: null,
        bookingFee: null,
        coachShareRatio: 0.9,
        available: false,
        comingSoon: false,
      },
    },
  },
  HIGH: {
    region: 'HIGH',
    currency: 'USD',
    symbol: '$',
    trialDays: 14,
    trialPrice: 0,
    subscriptionMonthly: 9.99,
    subscriptionYearly: 59.99,
    monthlyCoachCredit: 5,
    coachItems: {
      coach_tip: {
        id: 'coach_tip',
        label: 'Coach tip',
        userPrice: 4.99,
        coachGets: 3.39,
        available: true,
        comingSoon: false,
      },
      video_review: {
        id: 'video_review',
        label: 'Full video review',
        userPrice: 9.99,
        coachGets: 6.79,
        available: true,
        comingSoon: false,
      },
      first_class: {
        id: 'first_class',
        label: 'First real class',
        userPrice: 15,
        coachGets: 12,
        available: false,
        comingSoon: true,
      },
      sparring: {
        id: 'sparring',
        label: 'Sparring slot',
        maxCoachPrice: 30,
        bookingFee: 1.99,
        coachShareRatio: 0.9,
        available: false,
        comingSoon: true,
      },
    },
  },
};

export const COUNTRY_OPTIONS: readonly CountryOption[] = [
  { code: 'IN', label: 'India', region: 'IN' },
  { code: 'US', label: 'United States', region: 'HIGH' },
  { code: 'GB', label: 'United Kingdom', region: 'HIGH' },
  { code: 'CA', label: 'Canada', region: 'HIGH' },
  { code: 'AU', label: 'Australia', region: 'HIGH' },
  { code: 'NZ', label: 'New Zealand', region: 'HIGH' },
  { code: 'SG', label: 'Singapore', region: 'HIGH' },
  { code: 'AE', label: 'United Arab Emirates', region: 'HIGH' },
  { code: 'SA', label: 'Saudi Arabia', region: 'HIGH' },
  { code: 'QA', label: 'Qatar', region: 'HIGH' },
  { code: 'KW', label: 'Kuwait', region: 'HIGH' },
  { code: 'BH', label: 'Bahrain', region: 'HIGH' },
  { code: 'OM', label: 'Oman', region: 'HIGH' },
  { code: 'DE', label: 'Germany', region: 'HIGH' },
  { code: 'FR', label: 'France', region: 'HIGH' },
  { code: 'ES', label: 'Spain', region: 'HIGH' },
  { code: 'IT', label: 'Italy', region: 'HIGH' },
  { code: 'NL', label: 'Netherlands', region: 'HIGH' },
  { code: 'IE', label: 'Ireland', region: 'HIGH' },
  { code: 'SE', label: 'Sweden', region: 'HIGH' },
  { code: 'CH', label: 'Switzerland', region: 'HIGH' },
  { code: 'NO', label: 'Norway', region: 'HIGH' },
  { code: 'JP', label: 'Japan', region: 'HIGH' },
  { code: 'KR', label: 'South Korea', region: 'HIGH' },
  { code: 'BR', label: 'Brazil', region: 'LOW' },
  { code: 'MX', label: 'Mexico', region: 'LOW' },
  { code: 'ID', label: 'Indonesia', region: 'LOW' },
  { code: 'PH', label: 'Philippines', region: 'LOW' },
  { code: 'NG', label: 'Nigeria', region: 'LOW' },
  { code: 'ZA', label: 'South Africa', region: 'LOW' },
  { code: 'LOW', label: 'Other country', region: 'LOW' },
];

const TIMEZONE_TO_COUNTRY: Readonly<Record<string, string>> = {
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Edmonton': 'CA',
  'America/Montreal': 'CA',
  'Europe/London': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Vienna': 'AT',
  'Europe/Stockholm': 'SE',
  'Europe/Copenhagen': 'DK',
  'Europe/Helsinki': 'FI',
  'Europe/Warsaw': 'PL',
  'Europe/Prague': 'CZ',
  'Europe/Lisbon': 'PT',
  'Europe/Athens': 'GR',
  'Europe/Zurich': 'CH',
  'Europe/Oslo': 'NO',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Pacific/Auckland': 'NZ',
  'Asia/Singapore': 'SG',
  'Asia/Tokyo': 'JP',
  'Asia/Seoul': 'KR',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Asia/Qatar': 'QA',
  'Asia/Kuwait': 'KW',
  'Asia/Bahrain': 'BH',
  'Asia/Muscat': 'OM',
  'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX',
  'Asia/Jakarta': 'ID',
  'Asia/Manila': 'PH',
  'Africa/Lagos': 'NG',
  'Africa/Johannesburg': 'ZA',
};

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function normalizeCountryCode(countryCode: string | null | undefined): string {
  const clean = (countryCode ?? '').trim().toUpperCase();
  if (!clean) return 'LOW';
  if (clean === 'LOW') return 'LOW';
  if (clean === 'UK') return 'GB';
  if (/^[A-Z]{2}$/.test(clean)) return clean;
  return 'LOW';
}

export function getRegion(countryCode: string | null | undefined): PricingRegion {
  const code = normalizeCountryCode(countryCode);
  if (code === 'IN') return 'IN';
  if (HIGH_REGION_COUNTRIES.has(code)) return 'HIGH';
  return 'LOW';
}

export function getPrices(region: PricingRegion): RegionalPrices {
  return REGIONAL_PRICING_TABLE[region];
}

export function formatPrice(amount: number, region: PricingRegion): string {
  const rounded = roundMoney(Math.max(0, amount));
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.001;
  if (region === 'IN') {
    const formatted = isWhole
      ? Math.round(rounded).toLocaleString('en-IN')
      : rounded.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `₹${formatted}`;
  }
  const formatted = isWhole ? String(Math.round(rounded)) : rounded.toFixed(2);
  return `$${formatted}`;
}

export function priceForUser(input: PriceForUserInput): UserItemPrice {
  const prices = getPrices(input.region);
  const canApplyCredit = input.isSubscriber && !input.creditUsedThisMonth;

  if (input.item === 'sparring') {
    const itemCfg = prices.coachItems.sparring;
    if (itemCfg.maxCoachPrice === null || itemCfg.bookingFee === null) {
      return {
        userPays: 0,
        coachGets: 0,
        roundOneKeeps: 0,
        creditApplied: 0,
        listPrice: 0,
        available: false,
        comingSoon: itemCfg.comingSoon,
        currency: prices.currency,
        symbol: prices.symbol,
      };
    }

    const requestedCoachPrice =
      input.coachPrice !== undefined && Number.isFinite(input.coachPrice)
        ? Math.max(0, input.coachPrice)
        : itemCfg.maxCoachPrice;
    const effectiveCoachPrice = roundMoney(Math.min(requestedCoachPrice, itemCfg.maxCoachPrice));
    const listPrice = roundMoney(effectiveCoachPrice + itemCfg.bookingFee);
    const coachGets = roundMoney(effectiveCoachPrice * itemCfg.coachShareRatio);
    const creditApplied = canApplyCredit
      ? roundMoney(Math.min(listPrice, prices.monthlyCoachCredit))
      : 0;
    const userPays = roundMoney(Math.max(0, listPrice - creditApplied));
    const roundOneKeeps = roundMoney(userPays - coachGets);

    return {
      userPays,
      coachGets,
      roundOneKeeps,
      creditApplied,
      listPrice,
      available: itemCfg.available,
      comingSoon: itemCfg.comingSoon,
      currency: prices.currency,
      symbol: prices.symbol,
      effectiveCoachPrice,
      bookingFee: itemCfg.bookingFee,
    };
  }

  const itemCfg = prices.coachItems[input.item];
  if (itemCfg.userPrice === null || itemCfg.coachGets === null) {
    return {
      userPays: 0,
      coachGets: 0,
      roundOneKeeps: 0,
      creditApplied: 0,
      listPrice: 0,
      available: false,
      comingSoon: itemCfg.comingSoon,
      currency: prices.currency,
      symbol: prices.symbol,
    };
  }

  const listPrice = itemCfg.userPrice;
  const coachGets = itemCfg.coachGets;
  const creditApplied = canApplyCredit
    ? roundMoney(Math.min(listPrice, prices.monthlyCoachCredit))
    : 0;
  const userPays = roundMoney(Math.max(0, listPrice - creditApplied));
  const roundOneKeeps = roundMoney(userPays - coachGets);

  return {
    userPays,
    coachGets,
    roundOneKeeps,
    creditApplied,
    listPrice,
    available: itemCfg.available,
    comingSoon: itemCfg.comingSoon,
    currency: prices.currency,
    symbol: prices.symbol,
  };
}

function extractRegionFromLanguage(language: string | null | undefined): string | null {
  if (!language) return null;
  const parts = language.trim().replace(/_/g, '-').split('-');
  for (let i = 1; i < parts.length; i += 1) {
    const part = parts[i];
    if (/^[A-Za-z]{2}$/.test(part)) {
      return normalizeCountryCode(part);
    }
  }
  return null;
}

/**
 * Guesses the user's country code from the device:
 * 1) Intl timezone first (Asia/Kolkata -> IN, etc.)
 * 2) navigator.language region subtag (e.g. en-US -> US, en-IN -> IN)
 * 3) Falls back to 'LOW' when neither yields a country.
 */
export function detectCountry(env?: {
  timeZone?: string | null;
  language?: string | null;
}): string {
  let timeZone = env?.timeZone;
  if (timeZone === undefined) {
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
    } catch {
      timeZone = null;
    }
  }

  if (timeZone) {
    const cleanTz = timeZone.trim();
    if (TIMEZONE_TO_COUNTRY[cleanTz]) {
      return TIMEZONE_TO_COUNTRY[cleanTz];
    }
  }

  let language = env?.language;
  if (language === undefined) {
    try {
      language = typeof navigator !== 'undefined' ? navigator.language : null;
    } catch {
      language = null;
    }
  }

  const fromLang = extractRegionFromLanguage(language);
  if (fromLang) return fromLang;

  return 'LOW';
}
