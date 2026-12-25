import { GATES_CONFIG } from './reference';
import { LandmarkList, POSE_INDEX as P } from './types';

export type PostureKind = 'standing' | 'sitting' | 'seated_mode' | 'unsure';

export interface PostureGateResult {
  pass: boolean;
  posture: PostureKind;
  message: string | null;
}

function isVis(lm: LandmarkList, idx: number): boolean {
  const pt = lm[idx];
  return Boolean(pt && (pt.visibility === undefined || pt.visibility >= GATES_CONFIG.body.minJointVis));
}

/**
 * Stage 3 (PostureGate): distinguishes standing from sitting using hips, knees, and torso.
 * - If seatedMode is chosen, always passes and NEVER tells the user to stand up.
 * - If standing mode and sitting or unsure, treats as not ready.
 */
export function evaluatePostureGate(
  lm: LandmarkList | null | undefined,
  options: { seatedMode?: boolean } = {},
): PostureGateResult {
  if (options.seatedMode === true) {
    return {
      pass: true,
      posture: 'seated_mode',
      message: null,
    };
  }

  if (!lm || lm.length < 33) {
    return {
      pass: false,
      posture: 'unsure',
      message: 'Please stand in your boxing stance to start.',
    };
  }

  const required = [
    P.LEFT_SHOULDER,
    P.RIGHT_SHOULDER,
    P.LEFT_HIP,
    P.RIGHT_HIP,
    P.LEFT_KNEE,
    P.RIGHT_KNEE,
  ];
  if (!required.every((idx) => isVis(lm, idx))) {
    return {
      pass: false,
      posture: 'unsure',
      message: 'Please stand in your boxing stance to start.',
    };
  }

  const shMidY = (lm[P.LEFT_SHOULDER].y + lm[P.RIGHT_SHOULDER].y) / 2;
  const hipMidY = (lm[P.LEFT_HIP].y + lm[P.RIGHT_HIP].y) / 2;
  const kneeMidY = (lm[P.LEFT_KNEE].y + lm[P.RIGHT_KNEE].y) / 2;

  const torsoHeight = hipMidY - shMidY;
  if (torsoHeight <= 0.04) {
    return {
      pass: false,
      posture: 'unsure',
      message: 'Please stand in your boxing stance to start.',
    };
  }

  // Vertical drop from hips down to knees relative to torso height.
  // Standing: legs extend down below hips (ratio typically 0.65..1.05).
  // Sitting: thighs are roughly horizontal, so knees are near hip level (ratio < 0.38).
  const kneeHipDropRatio = (kneeMidY - hipMidY) / torsoHeight;

  if (kneeHipDropRatio >= GATES_CONFIG.posture.standingKneeHipRatioMin) {
    return {
      pass: true,
      posture: 'standing',
      message: null,
    };
  }

  if (kneeHipDropRatio <= GATES_CONFIG.posture.sittingKneeHipRatioMax) {
    return {
      pass: false,
      posture: 'sitting',
      message: 'Please stand in your boxing stance to start.',
    };
  }

  return {
    pass: false,
    posture: 'unsure',
    message: 'Please stand in your boxing stance to start.',
  };
}
