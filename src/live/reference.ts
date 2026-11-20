/**
 * Reference ranges for the live form score.
 *
 * IMPORTANT: these are COACH ESTIMATES, not validated standards.
 * They are placeholders until docs/REFERENCE-STANDARDS.md exists. The app labels
 * every score built from them as a "training estimate". When the standards doc
 * lands, change the numbers here (and flip REFERENCE_SOURCE); nothing else needs to change.
 *
 * Distances are measured in SHOULDER WIDTHS, so the numbers do not depend on how far the
 * phone is from the boxer. Image Y grows downward (0 = top of frame).
 */

export const REFERENCE_SOURCE: 'coach-estimate' | 'reference-standards' = 'coach-estimate';

export const REFERENCE_LABEL =
  'Training estimate. Based on coach-estimate ranges, not yet on validated reference standards.';

export interface Range {
  /** Lower edge of the ideal band. */
  lo: number;
  /** Upper edge of the ideal band. */
  hi: number;
  /** Distance outside the band at which the sub-score reaches 0. */
  falloff: number;
}

export const REFERENCE = {
  /** (wrist Y - chin Y) / shoulder width. Negative = hand above chin. Lower is better. */
  handDrop: { lo: -3, hi: 0.15, falloff: 0.6 } as Range,
  /** (shoulder-mid Y - nose Y) / shoulder width. Large = chin lifted. */
  chinSpan: { lo: 0, hi: 0.85, falloff: 0.5 } as Range,
  /** Angle in degrees between torso and upper arm. */
  elbowFlareDeg: { lo: 0, hi: 36, falloff: 30 } as Range,
  /** Ankle distance / shoulder width. */
  stanceRatio: { lo: 1.05, hi: 2.2, falloff: 0.5 } as Range,

  /** Shoulder-to-wrist distance / shoulder width. A punch starts above `on` and ends below `off`. */
  punchExtend: { on: 1.25, off: 0.9 },
  /** Wrist height relative to the shoulder, in shoulder widths (down is positive). Outside this band it is not a punch. */
  punchHeight: { minDy: -0.9, maxDy: 0.6 },
  /** Peak extension that counts as a fully extended punch. */
  punchReach: { lo: 1.45, hi: 4, falloff: 0.5 } as Range,
  /** Extra hip rotation (|z left hip - z right hip| / shoulder width) above the calibrated stance. */
  hipTurnGain: { lo: 0.2, hi: 10, falloff: 0.2 } as Range,

  /** Assumed resting hip rotation (shoulder widths) when there is no calibration. */
  defaultHipTurn: 0.1,

  /** Orthodox stance: left hand leads (jab), right hand is the rear hand (cross). */
  stance: 'orthodox' as 'orthodox',
};

/** Sub-score threshold under which a fix may be spoken. */
export const CUE_BELOW = 55;

export const CALIBRATION = {
  durationMs: 3000,
  minValidFrames: 12,
  /** Max relative spread of shoulder width during calibration (boxer must hold still). */
  maxShoulderSpread: 0.25,
  /** Calibration guard must not be lower than this hand drop (shoulder widths). */
  maxGuardDrop: 0.45,
};

/** Overall score weights; missing components are dropped and the rest re-normalised. */
export const WEIGHTS = { guard: 0.4, stance: 0.15, jab: 0.225, cross: 0.225 };
