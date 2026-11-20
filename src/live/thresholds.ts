export const THRESHOLDS = {
  // Guard Drop: In video coordinate space, Y increases downwards (0 = top, 1 = bottom).
  // When wrist Y is greater than chin line + delta, wrist is dropping below chin.
  GUARD_DROP_Y_DELTA: 0.08,

  // Elbow Flare: Angle in degrees between torso line (shoulder-hip) and upper arm (shoulder-elbow)
  // Clean boxing tuck is < 25 deg. Flared elbow is > 35 deg.
  ELBOW_FLARE_MAX_ANGLE_DEG: 36,

  // Stance Width: Ratio of ankle distance to shoulder width.
  // Ideal boxing stance is 1.2 to 1.8x shoulder width. Narrow is < 1.05.
  STANCE_WIDTH_MIN_RATIO: 1.05,
  STANCE_WIDTH_MAX_RATIO: 2.2,

  // Hip Turn on Punch: Difference in normalized depth (Z) between left and right hip during punch.
  // Clean cross/hook rotates hips producing |z_left - z_right| > 0.08. Lack of turn is < 0.04.
  HIP_TURN_MIN_ROTATION: 0.045,

  // Chin Up: Nose Y relative to shoulder line.
  // When chin lifts, nose Y rises significantly relative to clavicle line.
  CHIN_UP_MIN_DELTA: 0.16,

  // Persistence: Number of consecutive frames fault must be present before emitting
  PERSISTENCE_FRAMES: 3,

  // Voice Cue Cooldown: milliseconds between audio cues (user rule: at most one every 4s)
  VOICE_COOLDOWN_MS: 4000,
};
