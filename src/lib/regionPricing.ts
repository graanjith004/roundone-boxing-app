import {
  PREVIEW_NO_PAYMENT_LABEL,
  PRO_PLAN_DISPLAY_ORDER,
  ProBillingInterval,
  ProPlanTier,
  REGIONAL_PRO_PRICING,
  RegionalProPricing,
} from '../config/marketplace';
import { PricingRegion, formatPrice, getRegion, normalizeCountryCode } from '../config/pricing';

export interface FormattedProTier extends ProPlanTier {
  labelEn: string;
  labelTa: string;
  totalFormatted: string;
  perMonthFormatted: string;
}

export interface MarketplacePlansView {
  region: PricingRegion;
  currency: 'INR' | 'USD';
  symbol: '₹' | '$';
  trialDays: number;
  outsideIndiaFreeTrialLabel: string | null;
  previewLabel: string;
  tiers: FormattedProTier[];
}

const INTERVAL_LABELS: Record<ProBillingInterval, { en: string; ta: string }> = {
  yearly: { en: 'Yearly', ta: 'வருடாந்திரம்' },
  six_months: { en: '6 Months', ta: '6 மாதங்கள்' },
  three_months: { en: '3 Months', ta: '3 மாதங்கள்' },
  monthly: { en: 'Monthly', ta: 'மாதாந்திரம்' },
};

export function getRegionalProPricing(regionOrCountry: PricingRegion | string): RegionalProPricing {
  if (regionOrCountry === 'IN' || regionOrCountry === 'HIGH' || regionOrCountry === 'LOW') {
    return REGIONAL_PRO_PRICING[regionOrCountry];
  }
  return REGIONAL_PRO_PRICING[getRegion(regionOrCountry)];
}

export function buildMarketplacePlansView(regionOrCountry: PricingRegion | string): MarketplacePlansView {
  const cfg = getRegionalProPricing(regionOrCountry);
  const ordered = PRO_PLAN_DISPLAY_ORDER.map((interval) => {
    const tier = cfg.tiers.find((t) => t.interval === interval)!;
    const labels = INTERVAL_LABELS[interval];
    return {
      ...tier,
      labelEn: labels.en,
      labelTa: labels.ta,
      totalFormatted: formatPrice(tier.totalPrice, cfg.region),
      perMonthFormatted: `${formatPrice(tier.perMonthPrice, cfg.region)}/mo`,
    };
  });

  return {
    region: cfg.region,
    currency: cfg.currency,
    symbol: cfg.symbol,
    trialDays: cfg.trialDays,
    outsideIndiaFreeTrialLabel:
      cfg.region !== 'IN' ? `Free ${cfg.trialDays}-day trial` : null,
    previewLabel: PREVIEW_NO_PAYMENT_LABEL,
    tiers: ordered,
  };
}

export interface IndiaInPersonCheckInput {
  countryCode: string;
  canAttendInPerson: boolean | null;
  clubName: string;
  clubCity: string;
  dateLabel: string;
}

export interface IndiaInPersonCheckResult {
  allowed: boolean;
  countryCode: string;
  countryQuestion: string;
  attendanceQuestion: string;
  blockedMessage: string | null;
}

export function evaluateIndiaInPersonCheck(
  input: IndiaInPersonCheckInput,
): IndiaInPersonCheckResult {
  const countryCode = normalizeCountryCode(input.countryCode);
  const countryQuestion = 'Which country are you in?';
  const attendanceQuestion = `Can you be at ${input.clubName}, ${input.clubCity}, India on ${input.dateLabel}?`;

  if (input.canAttendInPerson === false) {
    return {
      allowed: false,
      countryCode,
      countryQuestion,
      attendanceQuestion,
      blockedMessage: `In-person sessions at ${input.clubName} require attending in India. Online services (Live 1:1, Video review, Coach tips) are still available.`,
    };
  }

  if (input.canAttendInPerson === null) {
    return {
      allowed: false,
      countryCode,
      countryQuestion,
      attendanceQuestion,
      blockedMessage: 'Please confirm whether you can attend in person in India.',
    };
  }

  return {
    allowed: true,
    countryCode,
    countryQuestion,
    attendanceQuestion,
    blockedMessage: null,
  };
}
