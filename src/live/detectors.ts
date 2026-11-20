import { LandmarkList, DetectedFault, POSE_INDEX } from './types';
import { REFERENCE, Stance } from './reference';

// Utility: Euclidean distance between two 2D/3D points
export function distance(
  a: { x: number; y: number; z?: number },
  b: { x: number; y: number; z?: number }
): number {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

// Utility: Angle at point B formed by AB and BC in degrees
export function calculateAngle(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number }
): number {
  const ab = { x: a.x - b.x, y: a.y - b.y };
  const cb = { x: c.x - b.x, y: c.y - b.y };
  const dot = ab.x * cb.x + ab.y * cb.y;
  const magAB = Math.hypot(ab.x, ab.y);
  const magCB = Math.hypot(cb.x, cb.y);
  if (magAB === 0 || magCB === 0) return 0;
  const cosine = Math.max(-1, Math.min(1, dot / (magAB * magCB)));
  return (Math.acos(cosine) * 180) / Math.PI;
}

function shoulderWidth(landmarks: LandmarkList): number {
  const ls = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rs = landmarks[POSE_INDEX.RIGHT_SHOULDER];
  if (!ls || !rs) return 0;
  return distance(ls, rs);
}

/**
 * Pure Detector: Guard Drop
 * Reads REFERENCE.handDrop.hi from src/live/reference.ts (in shoulder widths).
 * Optionally ignores an arm currently throwing a punch so legitimate punches
 * do not trigger a guard drop fault.
 */
export function detectGuardDrop(
  landmarks: LandmarkList,
  ts: number,
  activePunchArms: { L?: boolean; R?: boolean } = {},
): DetectedFault | null {
  const nose = landmarks[POSE_INDEX.NOSE];
  const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];
  const lWrist = landmarks[POSE_INDEX.LEFT_WRIST];
  const rWrist = landmarks[POSE_INDEX.RIGHT_WRIST];

  if (!nose || !lShoulder || !rShoulder || !lWrist || !rWrist) return null;

  const sw = distance(lShoulder, rShoulder);
  if (sw < 0.04) return null;

  const shoulderMidY = (lShoulder.y + rShoulder.y) / 2;
  const chinY = nose.y + (shoulderMidY - nose.y) * 0.6;

  const leftDropSw = (lWrist.y - chinY) / sw;
  const rightDropSw = (rWrist.y - chinY) / sw;

  const leftDrop = !activePunchArms.L && leftDropSw > REFERENCE.handDrop.hi;
  const rightDrop = !activePunchArms.R && rightDropSw > REFERENCE.handDrop.hi;

  if (leftDrop || rightDrop) {
    const worstDrop = Math.max(leftDrop ? leftDropSw : -1, rightDrop ? rightDropSw : -1);
    const severity = worstDrop > REFERENCE.handDrop.hi + REFERENCE.handDrop.falloff * 0.5 ? 'high' : 'medium';
    return {
      type: 'guard_drop',
      ts,
      severity,
      message: 'Hands up! Keep fists protecting chin line.',
    };
  }
  return null;
}

/**
 * Pure Detector: Elbow Flare
 * Reads REFERENCE.elbowFlareDeg.hi from src/live/reference.ts.
 * Detects elbows flaring out in guard or on the jab.
 */
export function detectElbowFlare(landmarks: LandmarkList, ts: number): DetectedFault | null {
  const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];
  const lElbow = landmarks[POSE_INDEX.LEFT_ELBOW];
  const rElbow = landmarks[POSE_INDEX.RIGHT_ELBOW];
  const lHip = landmarks[POSE_INDEX.LEFT_HIP];
  const rHip = landmarks[POSE_INDEX.RIGHT_HIP];

  if (!lShoulder || !rShoulder || !lElbow || !rElbow || !lHip || !rHip) return null;

  const leftAngle = calculateAngle(lElbow, lShoulder, lHip);
  const rightAngle = calculateAngle(rElbow, rShoulder, rHip);

  if (leftAngle > REFERENCE.elbowFlareDeg.hi || rightAngle > REFERENCE.elbowFlareDeg.hi) {
    const maxAngle = Math.max(leftAngle, rightAngle);
    return {
      type: 'elbow_flare',
      ts,
      severity: maxAngle > REFERENCE.elbowFlareDeg.hi + 14 ? 'high' : 'medium',
      message: 'Elbows in! Keep arms tight to the ribs.',
    };
  }
  return null;
}

/**
 * Pure Detector: Stance Width (too narrow OR too wide)
 * Reads REFERENCE.stanceRatio.lo and .hi from src/live/reference.ts.
 */
export function detectStanceWidth(landmarks: LandmarkList, ts: number): DetectedFault | null {
  const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];
  const lAnkle = landmarks[POSE_INDEX.LEFT_ANKLE];
  const rAnkle = landmarks[POSE_INDEX.RIGHT_ANKLE];

  if (!lShoulder || !rShoulder || !lAnkle || !rAnkle) return null;

  const sw = distance(lShoulder, rShoulder);
  const ankleDist = distance(lAnkle, rAnkle);

  if (sw < 0.04) return null;
  const ratio = ankleDist / sw;

  if (ratio < REFERENCE.stanceRatio.lo) {
    return {
      type: 'stance_width',
      ts,
      severity: ratio < REFERENCE.stanceRatio.lo - 0.25 ? 'high' : 'low',
      message: 'Wider stance! Maintain a solid boxing base.',
    };
  }
  if (ratio > REFERENCE.stanceRatio.hi) {
    return {
      type: 'stance_width',
      ts,
      severity: ratio > REFERENCE.stanceRatio.hi + 0.4 ? 'high' : 'medium',
      message: 'Narrow your stance! Feet are too wide.',
    };
  }
  return null;
}

/**
 * Pure Detector: No Hip or Shoulder Turn on the Cross
 * Reads REFERENCE.punchExtend.on, REFERENCE.punchZThrust.on, and REFERENCE.hipTurnMin.
 * Respects Orthodox (rear = right) and Southpaw (rear = left) stances.
 */
export function detectNoHipTurn(
  landmarks: LandmarkList,
  ts: number,
  stance: Stance = 'orthodox',
): DetectedFault | null {
  const lWrist = landmarks[POSE_INDEX.LEFT_WRIST];
  const rWrist = landmarks[POSE_INDEX.RIGHT_WRIST];
  const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];
  const lHip = landmarks[POSE_INDEX.LEFT_HIP];
  const rHip = landmarks[POSE_INDEX.RIGHT_HIP];

  if (!lWrist || !rWrist || !lShoulder || !rShoulder || !lHip || !rHip) return null;

  const sw = shoulderWidth(landmarks);
  if (sw < 0.04) return null;

  const rearShoulder = stance === 'orthodox' ? rShoulder : lShoulder;
  const rearWrist = stance === 'orthodox' ? rWrist : lWrist;

  const dy = (rearWrist.y - rearShoulder.y) / sw;
  const atPunchHeight = dy >= REFERENCE.punchHeight.minDy && dy <= REFERENCE.punchHeight.maxDy;
  const extSw = distance(rearWrist, rearShoulder) / sw;
  const zThrustSw = -((rearWrist.z || 0) - (rearShoulder.z || 0)) / sw;

  const rearExtended = atPunchHeight && (extSw > REFERENCE.punchExtend.on || zThrustSw > REFERENCE.punchZThrust.on);
  if (rearExtended) {
    const hipTurnSw = Math.abs((lHip.z || 0) - (rHip.z || 0)) / sw;
    const shoulderTurnSw = Math.abs((lShoulder.z || 0) - (rShoulder.z || 0)) / sw;
    const turnSw = Math.max(hipTurnSw, shoulderTurnSw);
    if (turnSw < REFERENCE.hipTurnMin) {
      return {
        type: 'no_hip_turn',
        ts,
        severity: 'medium',
        message: 'Turn your hip and shoulder on the cross!',
      };
    }
  }
  return null;
}

/**
 * Pure Detector: Chin Up
 * Reads REFERENCE.chinSpan.hi from src/live/reference.ts (in shoulder widths).
 */
export function detectChinUp(landmarks: LandmarkList, ts: number): DetectedFault | null {
  const nose = landmarks[POSE_INDEX.NOSE];
  const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];

  if (!nose || !lShoulder || !rShoulder) return null;

  const sw = distance(lShoulder, rShoulder);
  if (sw < 0.04) return null;

  const shoulderMidY = (lShoulder.y + rShoulder.y) / 2;
  const chinSpanSw = (shoulderMidY - nose.y) / sw;

  if (chinSpanSw > REFERENCE.chinSpan.hi) {
    return {
      type: 'chin_up',
      ts,
      severity: chinSpanSw > REFERENCE.chinSpan.hi + 0.35 ? 'high' : 'medium',
      message: 'Chin down! Tuck into your collarbone.',
    };
  }
  return null;
}

/**
 * Tracks whether a punching hand returns to guard within REFERENCE.guardReturnWindowMs.
 * Emits a guard_drop fault if the boxer leaves their hand hanging low after a punch.
 */
export class GuardReturnTracker {
  private pending: Partial<Record<'L' | 'R', number>> = {};

  onPunchFinished(side: 'L' | 'R', nowMs: number): void {
    this.pending[side] = nowMs;
  }

  check(landmarks: LandmarkList, nowMs: number, ts: number): DetectedFault | null {
    const nose = landmarks[POSE_INDEX.NOSE];
    const ls = landmarks[POSE_INDEX.LEFT_SHOULDER];
    const rs = landmarks[POSE_INDEX.RIGHT_SHOULDER];
    const lw = landmarks[POSE_INDEX.LEFT_WRIST];
    const rw = landmarks[POSE_INDEX.RIGHT_WRIST];
    if (!nose || !ls || !rs || !lw || !rw) return null;

    const sw = distance(ls, rs);
    if (sw < 0.04) return null;
    const chinY = nose.y + ((ls.y + rs.y) / 2 - nose.y) * 0.6;

    for (const side of ['L', 'R'] as const) {
      const startMs = this.pending[side];
      if (startMs === undefined) continue;
      const wrist = side === 'L' ? lw : rw;
      const dropSw = (wrist.y - chinY) / sw;
      if (dropSw <= REFERENCE.handDrop.hi) {
        // Returned cleanly to guard!
        delete this.pending[side];
      } else if (nowMs - startMs >= REFERENCE.guardReturnWindowMs) {
        delete this.pending[side];
        return {
          type: 'guard_drop',
          ts,
          severity: 'high',
          message: 'Snap your hand back to guard after punching!',
        };
      }
    }
    return null;
  }

  reset(): void {
    this.pending = {};
  }
}

/**
 * Maps active fault types to the MediaPipe joint indices that should turn red on the skeleton.
 */
export function getFaultJointIndices(
  faults: {
    guard_drop?: boolean;
    elbow_flare?: boolean;
    stance_width?: boolean;
    no_hip_turn?: boolean;
    chin_up?: boolean;
  },
  stance: Stance = 'orthodox',
): Set<number> {
  const red = new Set<number>();
  if (faults.guard_drop) {
    red.add(POSE_INDEX.LEFT_WRIST);
    red.add(POSE_INDEX.RIGHT_WRIST);
  }
  if (faults.elbow_flare) {
    red.add(POSE_INDEX.LEFT_ELBOW);
    red.add(POSE_INDEX.RIGHT_ELBOW);
  }
  if (faults.stance_width) {
    red.add(POSE_INDEX.LEFT_ANKLE);
    red.add(POSE_INDEX.RIGHT_ANKLE);
    red.add(POSE_INDEX.LEFT_KNEE);
    red.add(POSE_INDEX.RIGHT_KNEE);
  }
  if (faults.no_hip_turn) {
    red.add(POSE_INDEX.LEFT_HIP);
    red.add(POSE_INDEX.RIGHT_HIP);
    red.add(stance === 'orthodox' ? POSE_INDEX.RIGHT_SHOULDER : POSE_INDEX.LEFT_SHOULDER);
  }
  if (faults.chin_up) {
    red.add(POSE_INDEX.NOSE);
  }
  return red;
}

// Legacy punch counter tracker (kept for demo replay & backward-compatible unit tests)
export class PunchTracker {
  private punchCount = 0;
  private isExtended = false;

  public update(landmarks: LandmarkList): number {
    const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
    const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];
    const lWrist = landmarks[POSE_INDEX.LEFT_WRIST];
    const rWrist = landmarks[POSE_INDEX.RIGHT_WRIST];

    if (!lShoulder || !rShoulder || !lWrist || !rWrist) return this.punchCount;

    const sw = distance(lShoulder, rShoulder);
    if (sw < 0.04) return this.punchCount;

    const leftExt = distance(lShoulder, lWrist) / sw;
    const rightExt = distance(rShoulder, rWrist) / sw;
    const leftZ = -((lWrist.z || 0) - (lShoulder.z || 0)) / sw;
    const rightZ = -((rWrist.z || 0) - (rShoulder.z || 0)) / sw;

    const maxSpan = Math.max(leftExt, rightExt, leftZ, rightZ);
    if (maxSpan > REFERENCE.punchExtend.on && !this.isExtended) {
      this.isExtended = true;
      this.punchCount++;
    } else if (maxSpan < REFERENCE.punchExtend.off && this.isExtended) {
      this.isExtended = false;
    }

    return this.punchCount;
  }

  public getCount(): number {
    return this.punchCount;
  }
}
