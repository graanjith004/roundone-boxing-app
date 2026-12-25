import { SCORER_CONFIG, WEIGHTS } from './reference';

export const SCORE_PROMPT_NEED_PUNCHES = 'Throw 5 clean punches to get a score';
export const SCORE_NOT_MEASURED = 'Not measured';
export const SCORE_PLACEHOLDER_DASH = '—';

export interface HonestScoreInput {
  validPunches: number;
  guard: number | null;
  stance: number | null;
  jab: number | null;
  cross: number | null;
  /** True when the user explicitly chose Seated mode (arms & guard only). */
  seatedMode?: boolean;
}

export interface HonestScoreBreakdown {
  guard: number | null;
  stance: number | null;
  jab: number | null;
  cross: number | null;
}

export interface HonestScoreResult {
  /** Numeric 0-100 score once >= 5 valid punches are counted; null otherwise. */
  score: number | null;
  /** Formatted string for UI: numeric string or '—'. */
  displayScore: string;
  /** Helper prompt shown before 5 valid punches. */
  prompt: string | null;
  breakdown: HonestScoreBreakdown;
}

/**
 * Stage 6: Honest Scorer.
 *
 * Rules:
 * - Before `SCORER_CONFIG.minPunchesForScore` (5) valid punches: returns `score: null`,
 *   `displayScore: '—'`, and prompt `'Throw 5 clean punches to get a score'`.
 * - Missing body parts (`stance === null` in standing mode, or `guard === null`) NEVER
 *   raise the score by re-sharing their weight onto other parts.
 * - Seated mode explicitly excludes stance (arms and guard only).
 */
export function computeHonestScore(input: HonestScoreInput): HonestScoreResult {
  const breakdown: HonestScoreBreakdown = {
    guard: input.guard === null ? null : Math.round(input.guard),
    stance: input.seatedMode ? null : input.stance === null ? null : Math.round(input.stance),
    jab: input.jab === null ? null : Math.round(input.jab),
    cross: input.cross === null ? null : Math.round(input.cross),
  };

  if (input.validPunches < SCORER_CONFIG.minPunchesForScore) {
    return {
      score: null,
      displayScore: SCORE_PLACEHOLDER_DASH,
      prompt: SCORE_PROMPT_NEED_PUNCHES,
      breakdown,
    };
  }

  // Compute numerator & denominator without re-sharing missing joint weights.
  // In standing mode, guard + stance are ALWAYS in the denominator (0.40 + 0.15 = 0.55)
  // so hiding hips/legs/ankles can NEVER raise the score.
  // Punch weights (jab, cross) enter the denominator when thrown (or if only hooks/uppercuts
  // were thrown, guard + stance carry the active score).
  let numerator = 0;
  let denominator = 0;

  // Guard always included in denominator
  denominator += WEIGHTS.guard;
  if (input.guard !== null) {
    numerator += input.guard * WEIGHTS.guard;
  }

  // Stance always included in denominator in standing mode (excluded in seated mode)
  if (!input.seatedMode) {
    denominator += WEIGHTS.stance;
    if (input.stance !== null) {
      numerator += input.stance * WEIGHTS.stance;
    }
  }

  if (input.jab !== null) {
    denominator += WEIGHTS.jab;
    numerator += input.jab * WEIGHTS.jab;
  }
  if (input.cross !== null) {
    denominator += WEIGHTS.cross;
    numerator += input.cross * WEIGHTS.cross;
  }

  const raw = denominator > 0 ? numerator / denominator : 0;
  const clamped = Math.max(0, Math.min(100, Math.round(raw)));

  return {
    score: clamped,
    displayScore: String(clamped),
    prompt: null,
    breakdown,
  };
}

export function formatBreakdownValue(value: number | null): string {
  return value === null ? SCORE_NOT_MEASURED : String(Math.round(value));
}
