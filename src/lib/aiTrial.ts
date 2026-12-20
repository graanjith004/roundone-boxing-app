import { PricingRegion } from '../config/pricing';
import {
  PILOT_AI_TRIAL_CUTOVER_ISO,
  PILOT_AI_TRIAL_DAYS,
} from '../config/pilot';
import { MS_PER_DAY, PlanStatus, applyClubPlanAccess, getTrialDaysForRegion } from './plan';

export interface AiTrialInput {
  /** First sign-in (users/{uid}.trialStartIso, kept create-once in trials/{uid}). */
  trialStartIso: string | null | undefined;
  /** Region used by the pre-pilot trial (30 days in India). */
  region?: PricingRegion;
  /** Trials that started before this moment keep the later of the two end dates. */
  cutoverIso?: string;
}

export interface AiTrialWindow {
  startMs: number;
  endMs: number;
  totalDays: number;
  /** True when the user's older, longer trial end date is the one that applies. */
  keptLegacyEnd: boolean;
}

/**
 * The 14-day AI tracking trial window.
 * - Everyone gets 14 days from the first sign-in.
 * - A user whose trial was already running before the pilot cutover keeps whichever end date
 *   is later (the old regional trial or the new 14 days), so no one is cut short.
 */
export function getAiTrialWindow(input: AiTrialInput, nowMs: number = Date.now()): AiTrialWindow {
  const parsed = input.trialStartIso ? Date.parse(input.trialStartIso) : NaN;
  const startMs = Number.isNaN(parsed) ? nowMs : parsed;
  const pilotEndMs = startMs + PILOT_AI_TRIAL_DAYS * MS_PER_DAY;
  const cutoverMs = Date.parse(input.cutoverIso ?? PILOT_AI_TRIAL_CUTOVER_ISO);
  if (!Number.isNaN(cutoverMs) && startMs < cutoverMs) {
    const legacyDays = getTrialDaysForRegion(input.region ?? 'IN');
    const legacyEndMs = startMs + legacyDays * MS_PER_DAY;
    if (legacyEndMs > pilotEndMs) {
      return { startMs, endMs: legacyEndMs, totalDays: legacyDays, keptLegacyEnd: true };
    }
  }
  return { startMs, endMs: pilotEndMs, totalDays: PILOT_AI_TRIAL_DAYS, keptLegacyEnd: false };
}

/** Whole days left, rounded up (day of sign-in shows 14, the last day shows 1, after it 0). */
export function getAiTrialDaysLeft(window: AiTrialWindow, nowMs: number = Date.now()): number {
  if (nowMs >= window.endMs) return 0;
  return Math.max(0, Math.ceil((window.endMs - nowMs) / MS_PER_DAY));
}

export interface PilotAccessInput extends AiTrialInput {
  /** True while the user is a member of an approved pilot club. */
  pilotClubMember: boolean;
}

/**
 * Applies the pilot AI trial on top of the stored plan:
 * camera AI scoring and AI progress are unlocked during the 14-day trial, for members of an
 * approved pilot club, or for an admin preview Pro; otherwise they are locked. GIF drills, the
 * timer, guided sessions without the camera, clubs and videos never depend on this.
 */
export function applyPilotAiTrial(
  plan: PlanStatus,
  input: PilotAccessInput,
  nowMs: number = Date.now(),
): PlanStatus {
  const personalPro = plan.isPro === true && plan.grantedByClubPlan !== true;
  const window = getAiTrialWindow(
    { trialStartIso: input.trialStartIso ?? plan.trialStartIso, region: input.region ?? plan.region, cutoverIso: input.cutoverIso },
    nowMs,
  );
  const daysLeft = plan.simulateDay31 ? 0 : getAiTrialDaysLeft(window, nowMs);
  const unlocked = personalPro || daysLeft > 0;
  const base: PlanStatus = {
    ...plan,
    isPro: personalPro,
    trialDays: window.totalDays,
    daysLeft,
    subscriptionStatus: personalPro ? 'active' : daysLeft > 0 ? 'trial' : 'expired',
    aiTrackingUnlocked: unlocked,
    isDay31Locked: !unlocked,
    grantedByClubPlan: false,
  };
  return applyClubPlanAccess(base, input.pilotClubMember);
}

/** True when the camera AI trial has ended and nothing else keeps AI tracking on. */
export function isAiTrackingLocked(plan: PlanStatus): boolean {
  return !plan.aiTrackingUnlocked;
}
