import { REFERENCE } from './reference';

/**
 * Legacy threshold view derived directly from src/live/reference.ts.
 * Kept so older imports continue working while every detector and scorer
 * reads from a single unified source of truth.
 */
export const THRESHOLDS = {
  /** Guard drop threshold in shoulder widths below chin line. */
  GUARD_DROP_SW: REFERENCE.handDrop.hi,
  /** Legacy alias kept for compatibility. */
  GUARD_DROP_Y_DELTA: REFERENCE.handDrop.hi,

  /** Elbow flare max angle in degrees between torso and upper arm. */
  ELBOW_FLARE_MAX_ANGLE_DEG: REFERENCE.elbowFlareDeg.hi,

  /** Stance width bounds as ankle distance / shoulder width. */
  STANCE_WIDTH_MIN_RATIO: REFERENCE.stanceRatio.lo,
  STANCE_WIDTH_MAX_RATIO: REFERENCE.stanceRatio.hi,

  /** Minimum hip or shoulder Z rotation (in shoulder widths) during a cross. */
  HIP_TURN_MIN_ROTATION: REFERENCE.hipTurnMin,

  /** Chin-up threshold: (shoulderMidY - noseY) / shoulder width. */
  CHIN_UP_MIN_DELTA: REFERENCE.chinSpan.hi,

  /** Persistence: consecutive frames fault must be present before emitting. */
  PERSISTENCE_FRAMES: REFERENCE.persistenceFrames,

  /** Voice cue cooldown in milliseconds (at most one cue every 4 s). */
  VOICE_COOLDOWN_MS: REFERENCE.voiceCooldownMs,
};
