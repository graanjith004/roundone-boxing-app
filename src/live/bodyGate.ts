import { GATES_CONFIG } from './reference';
import { LandmarkList, POSE_INDEX as P } from './types';

export interface BodyGateResult {
  pass: boolean;
  /** Missing body parts named in plain English. */
  missingParts: string[];
  /** Actionable setup message when pass is false; null when pass is true. */
  message: string | null;
  /** Distance status: 'ok', 'too_close', or 'too_far'. */
  distance: 'ok' | 'too_close' | 'too_far';
}

function isJointVisible(lm: LandmarkList, idx: number): boolean {
  const pt = lm[idx];
  if (!pt) return false;
  const vis = pt.visibility === undefined ? 1 : pt.visibility;
  if (vis < GATES_CONFIG.body.minJointVis) return false;
  const m = GATES_CONFIG.body.edgeMargin;
  return pt.x >= m && pt.x <= 1 - m && pt.y >= m && pt.y <= 1 - m;
}

/**
 * Stage 2 (BodyGate): ensures required joints are truly visible in frame — NEVER invents joints.
 * - Standing mode: head, shoulders, elbows, wrists, hips, and knees must all be visible.
 * - Seated mode: head, shoulders, elbows, and wrists must be visible (legs not required).
 */
export function evaluateBodyGate(
  lm: LandmarkList | null | undefined,
  options: { seatedMode?: boolean } = {},
): BodyGateResult {
  if (!lm || lm.length < 33) {
    return {
      pass: false,
      missingParts: ['body'],
      message: 'Step into the camera view so I can see you.',
      distance: 'ok',
    };
  }

  const seatedMode = options.seatedMode === true;
  const missing: string[] = [];

  if (!isJointVisible(lm, P.NOSE)) missing.push('head');
  if (!isJointVisible(lm, P.LEFT_SHOULDER) || !isJointVisible(lm, P.RIGHT_SHOULDER)) {
    missing.push('shoulders');
  }
  if (!isJointVisible(lm, P.LEFT_ELBOW) || !isJointVisible(lm, P.RIGHT_ELBOW)) {
    missing.push('elbows');
  }
  if (!isJointVisible(lm, P.LEFT_WRIST) || !isJointVisible(lm, P.RIGHT_WRIST)) {
    missing.push('hands');
  }

  if (!seatedMode) {
    if (!isJointVisible(lm, P.LEFT_HIP) || !isJointVisible(lm, P.RIGHT_HIP)) {
      missing.push('hips');
    }
    if (!isJointVisible(lm, P.LEFT_KNEE) || !isJointVisible(lm, P.RIGHT_KNEE)) {
      missing.push('knees');
    }
  }

  if (missing.length > 0) {
    const first = missing[0];
    let message: string;
    if (first === 'knees') {
      message = "I can't see your knees. Step back a little.";
    } else if (first === 'hips') {
      message = "I can't see your hips. Step back a little.";
    } else if (first === 'head') {
      message = "I can't see your head. Step back or tilt the camera up.";
    } else if (first === 'hands') {
      message = "I can't see your hands clearly. Bring them into view.";
    } else {
      message = `I can't see your ${first}. Step back a little.`;
    }
    return {
      pass: false,
      missingParts: missing,
      message,
      distance: first === 'knees' || first === 'hips' ? 'too_close' : 'ok',
    };
  }

  // Distance check using torso height (when hips visible) or shoulder width (in seated mode)
  const ls = lm[P.LEFT_SHOULDER];
  const rs = lm[P.RIGHT_SHOULDER];
  const lh = lm[P.LEFT_HIP];
  const rh = lm[P.RIGHT_HIP];
  const hipsOk = isJointVisible(lm, P.LEFT_HIP) && isJointVisible(lm, P.RIGHT_HIP);

  if (hipsOk) {
    const shMidY = (ls.y + rs.y) / 2;
    const hipMidY = (lh.y + rh.y) / 2;
    const torsoFrac = Math.abs(hipMidY - shMidY);
    if (torsoFrac > GATES_CONFIG.body.maxTorsoFrac) {
      return {
        pass: false,
        missingParts: [],
        message: 'You are a little too close. Step back a step.',
        distance: 'too_close',
      };
    }
    if (torsoFrac < GATES_CONFIG.body.minTorsoFrac) {
      return {
        pass: false,
        missingParts: [],
        message: 'You are a little too far. Step a bit closer.',
        distance: 'too_far',
      };
    }
  }

  return {
    pass: true,
    missingParts: [],
    message: null,
    distance: 'ok',
  };
}
