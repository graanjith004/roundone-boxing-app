/**
 * Single source of truth for all live boxing thresholds and reference ranges.
 * Used by detectors.ts, thresholds.ts, and formScore.ts so the red skeleton
 * fault indicators and the 0-100 form score never disagree.
 *
 * IMPORTANT: these are COACH ESTIMATES, not validated clinical/sport-science standards.
 * See docs/REFERENCE-STANDARDS.md for every value, unit, and source note.
 *
 * Distances are measured in SHOULDER WIDTHS (sw), so values do not depend on
 * camera distance. Image Y grows downward (0 = top of frame).
 * In MediaPipe Pose, Z is more negative closer to the camera.
 */

export const REFERENCE_SOURCE: 'coach-estimate' | 'reference-standards' = 'coach-estimate';

export const REFERENCE_LABEL =
  'Training estimate. Based on coach-estimate ranges, not yet on validated reference standards.';

export type Stance = 'orthodox' | 'southpaw';

export type PunchType = 'jab' | 'cross' | 'hook' | 'uppercut';

const STANCE_STORAGE_KEY = 'roundone_stance';

export function loadStance(): Stance {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(STANCE_STORAGE_KEY);
      if (saved === 'southpaw' || saved === 'orthodox') return saved;
    }
  } catch {
    // Ignore storage access errors in restricted webviews
  }
  return 'orthodox';
}

export function saveStance(stance: Stance): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STANCE_STORAGE_KEY, stance);
    }
  } catch {
    // Ignore storage access errors
  }
}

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
  /** Angle in degrees between torso (shoulder-hip) and upper arm (shoulder-elbow). */
  elbowFlareDeg: { lo: 0, hi: 36, falloff: 30 } as Range,
  /** Ankle distance / shoulder width. Below lo = too narrow; above hi = too wide. */
  stanceRatio: { lo: 1.05, hi: 2.2, falloff: 0.5 } as Range,

  /** 3D shoulder-to-wrist distance / sw. A straight punch starts above `on` and ends below `off`. */
  punchExtend: { on: 1.25, off: 0.9 },
  /**
   * Forward wrist Z thrust toward camera: -(wrist.z - shoulder.z) / sw.
   * Catches punches thrown straight toward the lens where 2D x/y extension is foreshortened.
   */
  punchZThrust: { on: 1.35, off: 0.75 },
  /** Wrist height relative to the shoulder, in shoulder widths (down is positive). Outside this band it is not a punch. */
  punchHeight: { minDy: -0.9, maxDy: 0.6 },
  /** Peak extension (sw) that counts as a fully extended straight punch. */
  punchReach: { lo: 1.45, hi: 4, falloff: 0.5 } as Range,
  /** Minimum per-arm cooldown (ms) between counted punches so one punch is never double-counted. */
  punchCooldownMs: 250,

  /** Apparent 2D elbow angle (shoulder-elbow-wrist, degrees) band for curved hooks (foreshortened front view can appear tight). */
  hookElbowDeg: { min: 15, max: 135 },
  /** Minimum lateral travel across torso toward midline (in sw) to classify a curved swing as a hook. */
  hookLateralSweepSw: 0.55,

  /** Minimum upward wrist rise (in sw) from start to peak for an uppercut. */
  uppercutRiseSw: 0.55,
  /** Minimum upward wrist speed (sw/sec) for an uppercut. */
  uppercutVelocitySwPerSec: 1.4,

  /** Extra hip/shoulder Z rotation (|zL - zR| / sw) above calibrated stance on a cross. */
  hipTurnGain: { lo: 0.2, hi: 10, falloff: 0.2 } as Range,
  /** Minimum absolute hip or shoulder Z rotation (in sw) expected during a cross. */
  hipTurnMin: 0.2,
  /** Assumed resting hip rotation (shoulder widths) when there is no calibration. */
  defaultHipTurn: 0.1,

  /** Time (ms) allowed for a punching hand to return to guard after retracting. */
  guardReturnWindowMs: 650,

  /** Consecutive frames a live fault must persist before recording an event. */
  persistenceFrames: 3,
  /** Minimum ms between spoken coaching cues. */
  voiceCooldownMs: 4000,

  /** Default stance (overridden per user via loadStance). */
  stance: 'orthodox' as Stance,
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
