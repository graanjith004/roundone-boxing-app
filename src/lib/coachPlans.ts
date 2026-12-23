import {
  COACH_PLAN_CONFIG,
  PREVIEW_NO_PAYMENT_LABEL,
} from '../config/marketplace';

export type CoachPlanTier = 'pay_as_you_go' | 'founding_club_pro' | 'club_pro';

export const PAYG_INCLUDED_FEATURES: readonly string[] = [
  'Club page',
  'Students list',
  'Videos',
  'Calendar & bookings',
  'WhatsApp invites',
];

export const CLUB_PRO_EXTRA_FEATURES: readonly string[] = [
  'Unlimited video storage & auto-clips',
  'Automatic reminders',
  'Custom lesson order',
  'Clip assignments',
  'Student reports',
];

export interface CoachPlanSummary {
  tier: CoachPlanTier;
  planLabel: string;
  isFoundingCoach: boolean;
  foundingBadgeLabel: string | null;
  hasClubProFeatures: boolean;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  platformFeePercent: number;
  freePeriodEndsAtIso: string | null;
  previewEarningsThisMonthInr: number;
  previewLabel: string;
}

function addMonthsIso(iso: string, months: number): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString();
}

export function isEligibleForFoundingCoach(approvalOrderIndex: number | null | undefined): boolean {
  return (
    typeof approvalOrderIndex === 'number' &&
    Number.isInteger(approvalOrderIndex) &&
    approvalOrderIndex >= 1 &&
    approvalOrderIndex <= COACH_PLAN_CONFIG.foundingCoach.maxApprovedCoaches
  );
}

export function resolveCoachPlanSummary(params: {
  approvalOrderIndex?: number | null;
  approvedAtIso?: string | null;
  isClubProSubscriber?: boolean;
  completedBookingsThisMonth?: ReadonlyArray<{ coachPrice: number }>;
  nowMs?: number;
}): CoachPlanSummary {
  const nowMs = params.nowMs ?? Date.now();
  const isFounding = isEligibleForFoundingCoach(params.approvalOrderIndex);
  const freePeriodEndsAtIso =
    isFounding && params.approvedAtIso
      ? addMonthsIso(params.approvedAtIso, COACH_PLAN_CONFIG.foundingCoach.freeClubProMonths)
      : null;
  const withinFoundingFreeWindow =
    isFounding &&
    freePeriodEndsAtIso !== null &&
    nowMs < Date.parse(freePeriodEndsAtIso);

  const previewEarningsThisMonthInr = (params.completedBookingsThisMonth ?? []).reduce(
    (sum, b) => sum + Math.max(0, Math.round(b.coachPrice)),
    0,
  );

  let tier: CoachPlanTier = 'pay_as_you_go';
  let planLabel = 'Pay as you go';
  let hasClubProFeatures = false;

  if (withinFoundingFreeWindow) {
    tier = 'founding_club_pro';
    planLabel = 'Founding Coach — Club Pro (Free for 12 months)';
    hasClubProFeatures = true;
  } else if (params.isClubProSubscriber) {
    tier = 'club_pro';
    planLabel = 'Club Pro';
    hasClubProFeatures = true;
  }

  return {
    tier,
    planLabel,
    isFoundingCoach: isFounding,
    foundingBadgeLabel: isFounding ? COACH_PLAN_CONFIG.foundingCoach.badgeLabelEn : null,
    hasClubProFeatures,
    monthlyPriceInr:
      tier === 'club_pro'
        ? COACH_PLAN_CONFIG.clubPro.monthlyInr
        : COACH_PLAN_CONFIG.payAsYouGo.monthlyInr,
    yearlyPriceInr: COACH_PLAN_CONFIG.clubPro.yearlyInr,
    platformFeePercent: COACH_PLAN_CONFIG.payAsYouGo.platformFeePercent,
    freePeriodEndsAtIso,
    previewEarningsThisMonthInr,
    previewLabel: PREVIEW_NO_PAYMENT_LABEL,
  };
}

export interface SearchableCoach {
  coachUid: string;
  displayName: string;
  isFoundingCoach?: boolean;
  averageRating?: number;
  hiddenFromSearch?: boolean;
  pausedForReview?: boolean;
}

/** Places Founding Coaches higher in search and filters hidden/paused coaches. */
export function sortCoachesForSearch<T extends SearchableCoach>(coaches: readonly T[]): T[] {
  return coaches
    .filter((c) => !c.hiddenFromSearch && !c.pausedForReview)
    .sort((a, b) => {
      const fa = a.isFoundingCoach ? 1 : 0;
      const fb = b.isFoundingCoach ? 1 : 0;
      if (fb !== fa) return fb - fa;
      return (b.averageRating ?? 0) - (a.averageRating ?? 0);
    });
}
