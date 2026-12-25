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

/** Overall score weights; missing components are NOT re-normalised to inflate scores (d20). */
export const WEIGHTS = { guard: 0.4, stance: 0.15, jab: 0.225, cross: 0.225 };

/**
 * d20 Pipeline Gate Thresholds — ESTIMATES TO TUNE with real landmark recordings.
 */
export const GATES_CONFIG = {
  light: {
    /** Estimate to tune: minimum average luminance (0..255) on the person box. */
    minSubjectLuma: 48,
    /** Estimate to tune: background minus person luma to flag backlight. */
    backlightDelta: 60,
    /** Estimate to tune: person luma below which bright background is treated as silhouette. */
    backlightSubjectMax: 95,
    /** Estimate to tune: max mean luma before glare pause. */
    maxMeanLuma: 240,
    /** Estimate to tune: max fraction of clipped-bright pixels (0..1). */
    maxClippedPct: 0.45,
    /** Estimate to tune: max fraction of near-black pixels (0..1). */
    maxDarkPct: 0.74,
    badFramesToPause: 2,
    goodFramesToResume: 2,
  },
  body: {
    /** Estimate to tune: minimum landmark visibility (0..1) for required joints. */
    minJointVis: 0.55,
    /** Estimate to tune: frame border margin (0..1). */
    edgeMargin: 0.02,
    /** Estimate to tune: minimum torso height fraction of frame (too far below). */
    minTorsoFrac: 0.12,
    /** Estimate to tune: maximum torso height fraction of frame (too close above). */
    maxTorsoFrac: 0.58,
  },
  posture: {
    /** Estimate to tune: min (kneeY - hipY) / torsoHeight to confirm standing. */
    standingKneeHipRatioMin: 0.52,
    /** Estimate to tune: max (kneeY - hipY) / torsoHeight clearly indicating sitting. */
    sittingKneeHipRatioMax: 0.38,
  },
  motion: {
    /** Estimate to tune: minimum 2D wrist movement (in shoulder widths) to count as active. */
    stillHandMoveSw: 0.14,
    /** Pause scoring and prompt once after 5 seconds without real hand movement. */
    stillScorePauseMs: 5000,
    /** Pause round timer with Resume button after 15 seconds without real hand movement. */
    stillTimerPauseMs: 15000,
  },
  controller: {
    /** Run Gates 1-3 at ~4 Hz during a round. */
    gateCheckIntervalMs: 250,
    /** Cap UI state pushes to <= 7 Hz. */
    uiUpdateIntervalMs: 143,
  },
} as const;

/**
 * d20 Part 2: PunchMachine Thresholds — ESTIMATES TO TUNE with real landmark recordings.
 * All motion and extension checks are 2D image-plane (normalized by 2D shoulder width).
 * Camera depth (z) can NEVER start, finish, or score a punch on its own.
 */
export const PUNCH_MACHINE_CONFIG = {
  /** Guard zone: wrist must start near guard before a punch can begin. */
  guard: {
    /** Estimate to tune: max (wristY - chinY) / sw to be considered near guard. */
    maxHandDropSw: 0.55,
    /** Estimate to tune: min (wristY - chinY) / sw (not way overhead). */
    minHandDropSw: -1.1,
    /** Estimate to tune: max 2D inner elbow angle (deg) in guard. */
    maxElbowDeg: 130,
    /** Estimate to tune: max 2D shoulder-to-wrist extension (sw) in guard. */
    maxExt2dSw: 1.15,
  },
  /** Straight punch (jab / cross) requirements — all 5 must occur in order. */
  straight: {
    /** Estimate to tune: min 2D relative wrist travel from guard to leave guard (sw). */
    startTravelSw: 0.25,
    /** Estimate to tune: min 2D shoulder-wrist extension to enter extension (sw). */
    startExt2dSw: 1.1,
    /** Estimate to tune: min 2D travel from guard anchor at peak (sw). */
    minPeakTravelSw: 0.45,
    /** Estimate to tune: min 2D shoulder-wrist extension at peak (sw). */
    minPeakExt2dSw: 1.18,
    /** Estimate to tune: min 2D inner elbow angle (deg) at peak (arm straightens). */
    minPeakElbowDeg: 138,
    /** Estimate to tune: min 2D relative wrist speed (sw/sec). */
    minSpeedSwPerSec: 1.5,
    /** Estimate to tune: 2D extension below which hand is considered returning/retracted. */
    retractExt2dSw: 1.08,
    /** Estimate to tune: distance from guard anchor (sw) considered returned toward guard. */
    returnToGuardSw: 0.45,
  },
  /** Curved hook requirements (2D movement + speed). */
  hook: {
    /** Estimate to tune: min lateral sweep across torso centerline (sw). */
    minAcrossSw: 0.5,
    /** Estimate to tune: min 2D relative wrist travel from guard (sw). */
    minTravelSw: 0.45,
    /** Estimate to tune: min 2D relative wrist speed (sw/sec). */
    minSpeedSwPerSec: 1.5,
    /** Estimate to tune: acrossSw below which hook has retracted. */
    retractAcrossSw: 0.25,
  },
  /** Uppercut requirements (2D upward rise + speed). */
  uppercut: {
    /** Estimate to tune: min upward 2D wrist rise (sw). */
    minRiseSw: 0.45,
    /** Estimate to tune: min upward 2D velocity (sw/sec). */
    minUpVelSwPerSec: 1.5,
  },
  /** Timing & body-motion guards. */
  timing: {
    /** Estimate to tune: minimum punch duration (ms) to reject 1-frame glitches. */
    minDurationMs: 60,
    /** Estimate to tune: maximum punch duration (ms) so slow arm raises/scratches never count. */
    maxDurationMs: 1200,
    /** Estimate to tune: per-arm cooldown (ms) after a counted punch. */
    cooldownMs: 250,
    /** Estimate to tune: max torso translation speed (sw/s) before treating as walking. */
    maxTorsoMoveSwPerSec: 1.4,
    /** Estimate to tune: max relative shoulder-width change rate (1/s) before treating as walking in/out. */
    maxSwScaleRatePerSec: 0.85,
  },
  /** Unclear front-view detection: Z-only thrust without 2D evidence. */
  unclearView: {
    /** Estimate to tune: Z thrust threshold that triggers an unclear-view notice (never a punch). */
    minZThrustSw: 1.35,
    /** Minimum ms between unclear-view messages. */
    noticeCooldownMs: 4000,
  },
} as const;

/**
 * d20 Part 3: Honest Scorer Thresholds — ESTIMATES TO TUNE.
 */
export const SCORER_CONFIG = {
  /** Minimum valid counted punches required before any numeric score is shown. */
  minPunchesForScore: 5,
  /** Current honest scoring version tag saved on workouts so old scores stay separate. */
  scoringVersion: 'v2' as const,
} as const;

/**
 * d20 Part 4: Round Pass & Copy-the-Coach Config — ESTIMATES TO TUNE.
 */
export const PASS_CRITERIA_CONFIG = {
  /** Estimate to tune: minimum valid punches required to pass a day's round. */
  minPunchesDefault: 10,
  /** Minimum fraction of round frames where the user was clearly visible (70%). */
  minClearVisibilityRatio: 0.7,
  /** Minimum honest score (0-100) to pass a day's round. */
  minScore: 60,
  /** Number of slow warm-up repetitions in "Copy the coach" before the round. */
  copyCoachTargetReps: 5,
} as const;

/**
 * d20 Part 5: CueDirector Config — design choices to test with users.
 */
export const CUE_DIRECTOR_CONFIG = {
  /** Minimum gap (ms) between any two spoken cues. */
  minSpokenGapMs: 6000,
  /** Minimum gap (ms) before the same cue may be spoken again. */
  sameCueGapMs: 20000,
  /** Maximum times the same cue may be spoken in one round (silent on-screen after). */
  maxSpokenPerRound: 2,
  /** Minimum duration (ms) a posture/guard fault must be held before speaking. */
  sustainedFaultMs: 2000,
  /** Punch fault must appear in at least 3 of the last 5 punches before speaking. */
  punchWindowSize: 5,
  punchFaultThreshold: 3,
  /** Duration (ms) a focused fault stays fixed before acknowledging once. */
  fixedAcknowledgeMs: 3000,
} as const;
