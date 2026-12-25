import { PASS_CRITERIA_CONFIG } from './reference';

export type RoundPassStatus = 'passed' | 'not_passed' | 'camera_issue';

export interface RoundPassInput {
  validPunches: number;
  minPunches?: number;
  /** True if standing was confirmed or Seated mode was explicitly chosen. */
  standingOrSeatedConfirmed: boolean;
  /** Fraction of round frames (0..1) where light, body, and posture gates passed. */
  clearVisibilityRatio: number;
  /** Honest score (0..100), or null if fewer than 5 valid punches were counted. */
  score: number | null;
  /** Optional single technique focus tip (e.g. "Your cross needs more hip turn."). */
  weakestTip?: string | null;
}

export interface RoundPassEvaluation {
  status: RoundPassStatus;
  headline: string;
  message: string;
  canWatchAgain: boolean;
  canTryAgain: boolean;
  reasons: string[];
}

/**
 * Evaluates whether a student passed a round (d20 Part 4).
 *
 * - If camera visibility (< 70%) or posture/setup was the problem, reports `'camera_issue'`
 *   instead of `'not_passed'`.
 * - Never uses shaming words; always leaves the day open with unlimited tries.
 */
export function evaluateRoundPass(input: RoundPassInput): RoundPassEvaluation {
  const minPunches = input.minPunches ?? PASS_CRITERIA_CONFIG.minPunchesDefault;
  const reasons: string[] = [];

  if (!input.standingOrSeatedConfirmed || input.clearVisibilityRatio < PASS_CRITERIA_CONFIG.minClearVisibilityRatio) {
    if (!input.standingOrSeatedConfirmed) {
      reasons.push('posture_not_confirmed');
    }
    if (input.clearVisibilityRatio < PASS_CRITERIA_CONFIG.minClearVisibilityRatio) {
      reasons.push('low_visibility');
    }
    return {
      status: 'camera_issue',
      headline: 'Camera view was unclear',
      message:
        "The camera couldn't see you clearly for most of this round. Step back into good light at a 45° angle, then try again.",
      canWatchAgain: true,
      canTryAgain: true,
      reasons,
    };
  }

  if (input.validPunches < minPunches) {
    reasons.push('too_few_punches');
  }
  if (input.score === null || input.score < PASS_CRITERIA_CONFIG.minScore) {
    reasons.push('score_below_target');
  }

  if (reasons.length > 0) {
    const tip = input.weakestTip?.trim()
      ? input.weakestTip.trim()
      : input.validPunches < minPunches
        ? `Throw at least ${minPunches} clean punches.`
        : 'Keep your guard high and snap each punch back.';
    return {
      status: 'not_passed',
      headline: 'Not there yet',
      message: `Not there yet. ${tip} Watch it once more, then try again.`,
      canWatchAgain: true,
      canTryAgain: true,
      reasons,
    };
  }

  return {
    status: 'passed',
    headline: 'Round passed',
    message: 'Nice work. You met the target for this round.',
    canWatchAgain: true,
    canTryAgain: true,
    reasons: [],
  };
}
