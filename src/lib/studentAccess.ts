import { LIMITLESS_BOXING_CLUB_ID } from '../data/clubs';
import { PILOT_MODE } from '../config/pilot';
import type { PricingRegion } from '../config/pricing';
import { getAiTrialDaysLeft, getAiTrialWindow } from './aiTrial';

export type StudentAccessTier = 'trial' | 'subscribed' | 'club_member' | 'expired';

export interface StudentAccessInput {
  /** First sign-in ISO timestamp (server-checked in trials/{uid}). */
  trialStartIso: string | null | undefined;
  /** Region for preserving longer pre-cutover legacy trials. */
  region?: PricingRegion;
  /** Optional cutover override (defaults to PILOT_AI_TRIAL_CUTOVER_ISO). */
  cutoverIso?: string;
  /** True when the student has an active personal Pro subscription. */
  isSubscribed: boolean;
  /** Club ID if the student is an active member of an approved / entitled club; otherwise null. */
  activeApprovedClubId: string | null | undefined;
  /** Debug/test override to simulate an expired trial. */
  simulateExpired?: boolean;
  /** Defaults to PILOT_MODE. While true, no prices or buy buttons are shown. */
  pilotMode?: boolean;
}

export interface StudentAccessDecision {
  tier: StudentAccessTier;
  /** Coach training videos unlocked (Day 1–14 Limitless, Pro, or active club member). */
  canWatchCoachVideos: boolean;
  /** 30-day GIF plan and timer (always true; fallback when coach video is unavailable). */
  canWatchGifPlan: boolean;
  /** Train with AI camera tracking & scoring (hidden after Day 14 unless subscribed or club member). */
  canUseTrainWithAi: boolean;
  /** Club ID whose coach videos apply: member's own club, or Limitless Boxing for trial/Pro, or null if expired. */
  coachVideoClubId: string | null;
  /** Days left in the 14-day Limitless Boxing coach + AI access window (0 if expired or not on trial). */
  trialDaysLeft: number;
  /** True only when access comes from the 14-day Limitless Boxing trial (no club membership created). */
  isLimitlessTrialAccess: boolean;
  /** Banner copy in Train during the 14-day Limitless trial: "Limitless Boxing coach access: X days left". */
  limitlessAccessBanner: string | null;
  /** Short recovery card message when Train with AI is hidden (no price or buy CTA while PILOT_MODE is true). */
  hiddenAiRecoveryMessage: string | null;
}

/**
 * Single source of truth for student access across Train, Home, Clubs, and 30-day plan media.
 *
 * Access table:
 * - Day 1 to 14: Coach video = Yes (Limitless Boxing, no membership), GIF = Fallback, Train with AI = Yes
 * - Subscribed (Pro) or active member of an approved club: Coach video = Yes (own club or Limitless), GIF = Fallback, Train with AI = Yes
 * - After Day 14, not subscribed & not in an approved club: Coach video = No, GIF = Yes (all 30 days), Train with AI = Hidden
 */
export function resolveStudentAccess(
  input: StudentAccessInput,
  nowMs: number = Date.now(),
): StudentAccessDecision {
  const pilotMode = input.pilotMode ?? PILOT_MODE;
  const clubId = input.activeApprovedClubId?.trim() || null;

  if (clubId) {
    return {
      tier: 'club_member',
      canWatchCoachVideos: true,
      canWatchGifPlan: true,
      canUseTrainWithAi: true,
      coachVideoClubId: clubId,
      trialDaysLeft: 0,
      isLimitlessTrialAccess: false,
      limitlessAccessBanner: null,
      hiddenAiRecoveryMessage: null,
    };
  }

  if (input.isSubscribed) {
    return {
      tier: 'subscribed',
      canWatchCoachVideos: true,
      canWatchGifPlan: true,
      canUseTrainWithAi: true,
      coachVideoClubId: LIMITLESS_BOXING_CLUB_ID,
      trialDaysLeft: 0,
      isLimitlessTrialAccess: false,
      limitlessAccessBanner: null,
      hiddenAiRecoveryMessage: null,
    };
  }

  const window = getAiTrialWindow(
    {
      trialStartIso: input.trialStartIso,
      region: input.region,
      cutoverIso: input.cutoverIso,
    },
    nowMs,
  );
  const daysLeft = input.simulateExpired ? 0 : getAiTrialDaysLeft(window, nowMs);

  if (daysLeft > 0) {
    return {
      tier: 'trial',
      canWatchCoachVideos: true,
      canWatchGifPlan: true,
      canUseTrainWithAi: true,
      coachVideoClubId: LIMITLESS_BOXING_CLUB_ID,
      trialDaysLeft: daysLeft,
      isLimitlessTrialAccess: true,
      limitlessAccessBanner: `Limitless Boxing coach access: ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`,
      hiddenAiRecoveryMessage: null,
    };
  }

  return {
    tier: 'expired',
    canWatchCoachVideos: false,
    canWatchGifPlan: true,
    canUseTrainWithAi: false,
    coachVideoClubId: null,
    trialDaysLeft: 0,
    isLimitlessTrialAccess: false,
    limitlessAccessBanner: null,
    hiddenAiRecoveryMessage: pilotMode
      ? 'Your 14-day Limitless Boxing coach and Train with AI access has ended. Your 30-day GIF plan and timer stay free. Join an approved club to bring them back.'
      : 'Your 14-day access has ended. Your 30-day GIF plan and timer stay free. Subscribe to Pro or join an approved club to bring back coach videos and Train with AI.',
  };
}
