import { LandmarkList, DetectedFault, POSE_INDEX } from './types';
import { THRESHOLDS } from './thresholds';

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

// Pure Detector: Guard Drop
// Returns true when either left or right wrist drops below chin line
export function detectGuardDrop(landmarks: LandmarkList, ts: number): DetectedFault | null {
  const nose = landmarks[POSE_INDEX.NOSE];
  const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];
  const lWrist = landmarks[POSE_INDEX.LEFT_WRIST];
  const rWrist = landmarks[POSE_INDEX.RIGHT_WRIST];

  if (!nose || !lShoulder || !rShoulder || !lWrist || !rWrist) return null;

  // Approximate chin level as midway between nose and shoulder midpoint
  const shoulderMidY = (lShoulder.y + rShoulder.y) / 2;
  const chinY = nose.y + (shoulderMidY - nose.y) * 0.6;

  // In screen coords, Y increases downwards. Wrist Y > chinY + delta means wrist is lower than chin
  const leftDrop = lWrist.y > (chinY + THRESHOLDS.GUARD_DROP_Y_DELTA);
  const rightDrop = rWrist.y > (chinY + THRESHOLDS.GUARD_DROP_Y_DELTA);

  if (leftDrop || rightDrop) {
    const severity = (lWrist.y > shoulderMidY || rWrist.y > shoulderMidY) ? 'high' : 'medium';
    return {
      type: 'guard_drop',
      ts,
      severity,
      message: 'Hands up! Keep fists protecting chin line.',
    };
  }
  return null;
}

// Pure Detector: Elbow Flare
// Detects when elbow swings wide away from the torso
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

  if (leftAngle > THRESHOLDS.ELBOW_FLARE_MAX_ANGLE_DEG || rightAngle > THRESHOLDS.ELBOW_FLARE_MAX_ANGLE_DEG) {
    const maxAngle = Math.max(leftAngle, rightAngle);
    return {
      type: 'elbow_flare',
      ts,
      severity: maxAngle > 50 ? 'high' : 'medium',
      message: 'Elbows in! Keep arms tight to the ribs.',
    };
  }
  return null;
}

// Pure Detector: Stance Width
// Compares ankle distance against shoulder width
export function detectStanceWidth(landmarks: LandmarkList, ts: number): DetectedFault | null {
  const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];
  const lAnkle = landmarks[POSE_INDEX.LEFT_ANKLE];
  const rAnkle = landmarks[POSE_INDEX.RIGHT_ANKLE];

  if (!lShoulder || !rShoulder || !lAnkle || !rAnkle) return null;

  const shoulderDist = distance(lShoulder, rShoulder);
  const ankleDist = distance(lAnkle, rAnkle);

  if (shoulderDist === 0) return null;
  const ratio = ankleDist / shoulderDist;

  if (ratio < THRESHOLDS.STANCE_WIDTH_MIN_RATIO) {
    return {
      type: 'stance_width',
      ts,
      severity: ratio < 0.8 ? 'high' : 'low',
      message: 'Wider stance! Maintain a solid boxing base.',
    };
  }
  return null;
}

// Pure Detector: No Hip Turn on Punch
// Cross or hook with wrist extended forward but minimal hip rotation
export function detectNoHipTurn(landmarks: LandmarkList, ts: number): DetectedFault | null {
  const lWrist = landmarks[POSE_INDEX.LEFT_WRIST];
  const rWrist = landmarks[POSE_INDEX.RIGHT_WRIST];
  const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];
  const lHip = landmarks[POSE_INDEX.LEFT_HIP];
  const rHip = landmarks[POSE_INDEX.RIGHT_HIP];

  if (!lWrist || !rWrist || !lShoulder || !rShoulder || !lHip || !rHip) return null;

  // Punch extension: wrist significantly extended forward in Z or distant from shoulder in X
  const rWristExtended = (rShoulder.y - rWrist.y < 0.1) && (distance(rWrist, rShoulder) > 0.35);
  if (rWristExtended) {
    const hipRotation = Math.abs((lHip.z || 0) - (rHip.z || 0));
    if (hipRotation < THRESHOLDS.HIP_TURN_MIN_ROTATION) {
      return {
        type: 'no_hip_turn',
        ts,
        severity: 'medium',
        message: 'Turn the hip! Drive power from rear foot and pelvis.',
      };
    }
  }
  return null;
}

// Pure Detector: Chin Up
// Detects nose height elevating high relative to chest/shoulders
export function detectChinUp(landmarks: LandmarkList, ts: number): DetectedFault | null {
  const nose = landmarks[POSE_INDEX.NOSE];
  const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];

  if (!nose || !lShoulder || !rShoulder) return null;

  const shoulderMidY = (lShoulder.y + rShoulder.y) / 2;
  const verticalSpan = shoulderMidY - nose.y;

  if (verticalSpan > THRESHOLDS.CHIN_UP_MIN_DELTA) {
    return {
      type: 'chin_up',
      ts,
      severity: verticalSpan > 0.22 ? 'high' : 'medium',
      message: 'Chin down! Tuck into your collarbone.',
    };
  }
  return null;
}

// Punch counter tracker
export class PunchTracker {
  private lastLeftDist = 0;
  private lastRightDist = 0;
  private punchCount = 0;
  private isExtended = false;

  public update(landmarks: LandmarkList): number {
    const lShoulder = landmarks[POSE_INDEX.LEFT_SHOULDER];
    const rShoulder = landmarks[POSE_INDEX.RIGHT_SHOULDER];
    const lWrist = landmarks[POSE_INDEX.LEFT_WRIST];
    const rWrist = landmarks[POSE_INDEX.RIGHT_WRIST];

    if (!lShoulder || !rShoulder || !lWrist || !rWrist) return this.punchCount;

    const leftArmSpan = distance(lShoulder, lWrist);
    const rightArmSpan = distance(rShoulder, rWrist);

    const maxSpan = Math.max(leftArmSpan, rightArmSpan);
    if (maxSpan > 0.36 && !this.isExtended) {
      this.isExtended = true;
      this.punchCount++;
    } else if (maxSpan < 0.24 && this.isExtended) {
      this.isExtended = false;
    }

    this.lastLeftDist = leftArmSpan;
    this.lastRightDist = rightArmSpan;
    return this.punchCount;
  }

  public getCount(): number {
    return this.punchCount;
  }
}
