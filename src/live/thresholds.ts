/**
 * Every number the live tracker uses, in one place so it can be tuned on a real phone.
 *
 * Distances are in "body units": 1 unit = the boxer's torso length (middle of the shoulders
 * to middle of the hips) in the picture. That keeps the numbers the same whether the boxer
 * stands close to the camera or far away. A shoulder width is roughly 0.7 units.
 * Times are in seconds.
 */
export const LIVE = {
  /** Ignore a joint the pose model is less sure about than this (0 to 1). */
  minJointScore: 0.3,

  /** A punch: the wrist is at least this far from its own shoulder, with the arm this straight. */
  punchReach: 0.8,
  punchElbowAngle: 140,
  /** A straight arm hanging down is not a punch: the wrist must be less than this far below the shoulder. */
  punchMaxBelow: 0.5,
  /** The arm counts as back in guard once the wrist is closer than this to the shoulder. */
  punchReturnReach: 0.6,

  /** Guard drop: a resting hand sits this far below the shoulder line for this long. */
  guardDropBelow: 0.1,
  guardDropSeconds: 0.4,

  /** Elbow flare: a resting arm's elbow is this far out from the body's side line for this long. */
  flareDistance: 0.5,
  flareSeconds: 0.4,

  /** Stance: the feet are closer or wider than this for this long. */
  stanceMin: 0.45,
  stanceMax: 1.35,
  stanceSeconds: 1,

  /** Rotation on a cross: the hips must turn at least this much in the moment before the punch lands. */
  rotationMin: 0.08,
  rotationWindowSeconds: 0.5,

  /** Chin up: the nose is this far above the shoulder line for this long. */
  chinUpAbove: 0.55,
  chinUpSeconds: 0.6,

  /** Coaching voice: speak a cue once a mistake has happened this many times in the round... */
  repeatsBeforeCue: 2,
  /** ...and never more often than this. */
  cueGapSeconds: 4,

  /** Length of one live round, and the shortest round that still gets scored and saved. */
  roundSeconds: 60,
  minSaveSeconds: 20,

  /** Scoring a round out of 20 per part. */
  score: {
    /** Points lost for each mistake per minute of the round. */
    penaltyPerMistakePerMinute: 3,
    /** Punches a minute that earn full marks for work rate. */
    fullWorkRatePunchesPerMinute: 60,
    /** Body units of foot travel a minute that earn full marks for movement. */
    fullFootworkTravelPerMinute: 6,
    /** Nobody who finishes a round scores below this in a part. */
    floor: 4,
  },
};

export type LiveThresholds = typeof LIVE;
