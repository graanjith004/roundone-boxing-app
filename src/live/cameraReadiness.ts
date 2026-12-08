import { LandmarkList, POSE_INDEX as P } from './types';
import { CameraAngle, TechniqueId, computeBodyScale, getReferenceProfile } from './referenceLibrary';
import type { Stance } from './reference';

/**
 * Phase 7 — Camera Readiness Preflight System.
 *
 * Evaluates lighting, camera stability, body visibility, distance from camera,
 * technique-specific required landmarks, landmark confidence, and camera angle
 * BEFORE technique scoring is permitted to begin.
 *
 * Key design guarantees:
 * - Does NOT require full-body visibility when the technique only needs upper body (e.g., Jab).
 * - Works reliably across Front, 45-degree, and Side camera angles (uses torso height when
 *   shoulders overlap in side view).
 * - Produces joint-specific actionable instructions ("Your right wrist is not visible...").
 * - Runs 100% locally on-device.
 */

export type ReadinessCheckId =
  | 'lighting'
  | 'stability'
  | 'framing_distance'
  | 'shoulders'
  | 'elbows'
  | 'wrists'
  | 'camera_angle'
  | 'lower_body';

export type ReadinessStatus = 'pass' | 'warn' | 'fail';

export interface ReadinessCheckItem {
  id: ReadinessCheckId;
  label: string;
  status: ReadinessStatus;
  detail: string;
  required: boolean;
}

export interface CameraReadinessReport {
  ready: boolean;
  readinessScore: number; // 0..100
  techniqueId: TechniqueId;
  stance: Stance;
  selectedAngle: CameraAngle;
  estimatedAngle: CameraAngle | null;
  recommendedAngles: CameraAngle[];
  lightingLuma: number | null; // 0..255
  stabilityJitter: number; // normalized torso jitter
  meanConfidence: number; // 0..1 across required joints
  items: ReadinessCheckItem[];
  /** Highest-priority actionable instructions to show the user. */
  instructions: string[];
  /** Single primary prompt headline for the camera HUD. */
  primaryMessage: string;
}

export interface ReadinessInput {
  landmarks: LandmarkList | null;
  nowMs: number;
  techniqueId?: TechniqueId;
  stance?: Stance;
  selectedAngle?: CameraAngle;
  /** Average frame luminance (0..255). If null/undefined, lighting check is marked pass with advisory. */
  lightingLuma?: number | null;
  videoWidth?: number;
  videoHeight?: number;
}

const MIN_REQUIRED_CONF = 0.55;
const MIN_LIGHTING_LUMA = 48; // 0..255 scale: below 48 is dim/dark room
const MAX_LIGHTING_LUMA = 242; // severe backlight/overexposure
const MAX_STABILITY_JITTER = 0.032; // normalized coordinate std/span for stable camera

const JOINT_LABELS: Record<number, string> = {
  [P.NOSE]: 'head',
  [P.LEFT_SHOULDER]: 'left shoulder',
  [P.RIGHT_SHOULDER]: 'right shoulder',
  [P.LEFT_ELBOW]: 'left elbow',
  [P.RIGHT_ELBOW]: 'right elbow',
  [P.LEFT_WRIST]: 'left wrist',
  [P.RIGHT_WRIST]: 'right wrist',
  [P.LEFT_HIP]: 'left hip',
  [P.RIGHT_HIP]: 'right hip',
  [P.LEFT_ANKLE]: 'left ankle',
  [P.RIGHT_ANKLE]: 'right ankle',
};

/**
 * Estimates camera viewing angle from shoulder-width-to-torso-height ratio.
 * Front view: sw / torso ≈ 0.55–0.85
 * 45-degree view: sw / torso ≈ 0.28–0.54
 * Side view: sw / torso < 0.28
 */
export function estimateCameraAngle(landmarks: LandmarkList | null): CameraAngle | null {
  if (!landmarks || landmarks.length < 33) return null;
  const scale = computeBodyScale(landmarks);
  if (!scale || !scale.hipsVisible) return null;
  const ls = landmarks[P.LEFT_SHOULDER];
  const rs = landmarks[P.RIGHT_SHOULDER];
  const sw2d = Math.hypot(ls.x - rs.x, ls.y - rs.y);
  const ratio = sw2d / scale.torsoHeight;
  if (ratio >= 0.54) return 'front';
  if (ratio >= 0.27) return '45-degree';
  return 'side';
}

/**
 * Fast on-device average brightness sampler from an HTMLVideoElement using a tiny 24x18 canvas.
 * Takes < 0.3 ms on mobile devices and never leaves the device.
 */
export class LightingSampler {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private lastSampleMs = -Infinity;
  private cachedLuma: number | null = null;

  sample(video: HTMLVideoElement | null, nowMs: number, intervalMs = 450): number | null {
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return this.cachedLuma;
    }
    if (nowMs - this.lastSampleMs < intervalMs && this.cachedLuma !== null) {
      return this.cachedLuma;
    }
    if (typeof document === 'undefined') return null;

    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = 24;
      this.canvas.height = 18;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    }
    if (!this.ctx) return null;

    try {
      this.ctx.drawImage(video, 0, 0, 24, 18);
      const data = this.ctx.getImageData(0, 0, 24, 18).data;
      let sum = 0;
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        // Rec. 709 relative luminance
        sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      }
      this.cachedLuma = Math.round(sum / Math.max(1, pixels));
      this.lastSampleMs = nowMs;
      return this.cachedLuma;
    } catch {
      return this.cachedLuma;
    }
  }

  reset(): void {
    this.lastSampleMs = -Infinity;
    this.cachedLuma = null;
  }
}

interface StabilityPoint {
  x: number;
  y: number;
  tsMs: number;
}

/**
 * Stateful Camera Readiness Checker that automatically rechecks stability, lighting,
 * joint visibility, distance, and camera angle on every frame.
 */
export class CameraReadinessChecker {
  private stabilityHistory: StabilityPoint[] = [];

  reset(): void {
    this.stabilityHistory = [];
  }

  evaluate(input: ReadinessInput): CameraReadinessReport {
    const techniqueId: TechniqueId = input.techniqueId ?? 'jab';
    const stance: Stance = input.stance ?? 'orthodox';
    const selectedAngle: CameraAngle = input.selectedAngle ?? '45-degree';
    const profile = getReferenceProfile(techniqueId);
    const recommendedAngles = profile.recommendedCameraAngles;
    const lm = input.landmarks;
    const lightingLuma = input.lightingLuma ?? null;

    const items: ReadinessCheckItem[] = [];
    const instructions: string[] = [];

    // 1. Lighting check
    if (lightingLuma === null) {
      items.push({
        id: 'lighting',
        label: 'Lighting sufficient',
        status: 'pass',
        detail: 'Lighting check active once camera stream starts.',
        required: true,
      });
    } else if (lightingLuma < MIN_LIGHTING_LUMA) {
      items.push({
        id: 'lighting',
        label: 'Lighting sufficient',
        status: 'fail',
        detail: `Too dark (brightness ${lightingLuma}/255).`,
        required: true,
      });
      instructions.push('Lighting is insufficient. Move to a brighter location.');
    } else if (lightingLuma > MAX_LIGHTING_LUMA) {
      items.push({
        id: 'lighting',
        label: 'Lighting sufficient',
        status: 'warn',
        detail: 'Strong backlight detected — avoid facing away from bright windows.',
        required: false,
      });
      instructions.push('Reduce bright backlight behind you for clearer tracking.');
    } else {
      items.push({
        id: 'lighting',
        label: 'Lighting sufficient',
        status: 'pass',
        detail: `Good room brightness (${lightingLuma}/255).`,
        required: true,
      });
    }

    // Check if person is present at all
    if (!lm || lm.length < 33) {
      this.stabilityHistory = [];
      items.push(
        { id: 'framing_distance', label: 'Upper body visible', status: 'fail', detail: 'No boxer detected in frame.', required: true },
        { id: 'shoulders', label: 'Shoulders detected', status: 'fail', detail: 'Step into view.', required: true },
        { id: 'elbows', label: 'Elbows detected', status: 'fail', detail: 'Step into view.', required: true },
        { id: 'wrists', label: 'Wrists detected', status: 'fail', detail: 'Step into view.', required: true },
        { id: 'stability', label: 'Camera stable', status: 'warn', detail: 'Waiting for subject.', required: true },
        this.buildAngleCheck(selectedAngle, recommendedAngles, null),
      );
      instructions.unshift('Step into the camera view so your upper body and fists are clearly visible.');
      return {
        ready: false,
        readinessScore: lightingLuma !== null && lightingLuma >= MIN_LIGHTING_LUMA ? 15 : 0,
        techniqueId,
        stance,
        selectedAngle,
        estimatedAngle: null,
        recommendedAngles,
        lightingLuma,
        stabilityJitter: 1,
        meanConfidence: 0,
        items,
        instructions,
        primaryMessage: instructions[0],
      };
    }

    // Helper for joint visibility + in-bounds
    const isJointOk = (idx: number, minConf = MIN_REQUIRED_CONF): boolean => {
      const pt = lm[idx];
      if (!pt) return false;
      const vis = pt.visibility === undefined ? 1 : pt.visibility;
      if (vis < minConf) return false;
      return pt.x >= 0.02 && pt.x <= 0.98 && pt.y >= 0.02 && pt.y <= 0.98;
    };

    const jointConf = (idx: number): number => {
      const pt = lm[idx];
      if (!pt) return 0;
      return pt.visibility === undefined ? 1 : pt.visibility;
    };

    // In strict side view, the far-side wrist or elbow can naturally be partially occluded;
    // still require the lead arm completely, and warn (rather than permanently deadlock) only if far wrist is occluded in side view.
    const leadWristIdx = stance === 'orthodox' ? P.LEFT_WRIST : P.RIGHT_WRIST;
    const rearWristIdx = stance === 'orthodox' ? P.RIGHT_WRIST : P.LEFT_WRIST;
    const leadElbowIdx = stance === 'orthodox' ? P.LEFT_ELBOW : P.RIGHT_ELBOW;
    const rearElbowIdx = stance === 'orthodox' ? P.RIGHT_ELBOW : P.LEFT_ELBOW;

    // 2. Shoulders check
    const leftShOk = isJointOk(P.LEFT_SHOULDER);
    const rightShOk = isJointOk(P.RIGHT_SHOULDER);
    const shouldersOk = leftShOk && rightShOk;
    items.push({
      id: 'shoulders',
      label: 'Shoulders detected',
      status: shouldersOk ? 'pass' : 'fail',
      detail: shouldersOk
        ? 'Both shoulders tracked clearly.'
        : !leftShOk
          ? 'Your left shoulder is not clearly visible.'
          : 'Your right shoulder is not clearly visible.',
      required: true,
    });
    if (!shouldersOk) {
      const missing = !leftShOk ? 'left shoulder' : 'right shoulder';
      instructions.push(`Your ${missing} is not visible. Adjust your position.`);
    }

    // 3. Elbows check
    const leadElbowOk = isJointOk(leadElbowIdx);
    const rearElbowOk = isJointOk(rearElbowIdx);
    const elbowsRequiredPass = selectedAngle === 'side' ? leadElbowOk : leadElbowOk && rearElbowOk;
    items.push({
      id: 'elbows',
      label: 'Elbows detected',
      status: leadElbowOk && rearElbowOk ? 'pass' : elbowsRequiredPass ? 'warn' : 'fail',
      detail:
        leadElbowOk && rearElbowOk
          ? 'Both elbows tracked clearly.'
          : !leadElbowOk
            ? `Your ${JOINT_LABELS[leadElbowIdx]} is not visible.`
            : selectedAngle === 'side'
              ? `Lead elbow tracked (${JOINT_LABELS[rearElbowIdx]} partially behind body).`
              : `Your ${JOINT_LABELS[rearElbowIdx]} is not visible.`,
      required: true,
    });
    if (!elbowsRequiredPass) {
      const missingIdx = !leadElbowOk ? leadElbowIdx : rearElbowIdx;
      instructions.push(`Your ${JOINT_LABELS[missingIdx]} is not visible. Adjust your position.`);
    }

    // 4. Wrists check (explicit joint-specific feedback!)
    const leadWristOk = isJointOk(leadWristIdx);
    const rearWristOk = isJointOk(rearWristIdx);
    const wristsRequiredPass = selectedAngle === 'side' ? leadWristOk : leadWristOk && rearWristOk;
    items.push({
      id: 'wrists',
      label: 'Wrists detected',
      status: leadWristOk && rearWristOk ? 'pass' : wristsRequiredPass ? 'warn' : 'fail',
      detail:
        leadWristOk && rearWristOk
          ? 'Both hands/wrists tracked clearly.'
          : !leadWristOk
            ? `Your ${JOINT_LABELS[leadWristIdx]} is not visible.`
            : selectedAngle === 'side'
              ? `Lead wrist visible (rear hand guard marked unassessable if hidden).`
              : `Your ${JOINT_LABELS[rearWristIdx]} is not visible.`,
      required: true,
    });
    if (!wristsRequiredPass) {
      const missingIdx = !leadWristOk ? leadWristIdx : rearWristIdx;
      instructions.push(`Your ${JOINT_LABELS[missingIdx]} is not visible. Adjust your position.`);
    }

    // 5. Technique-specific lower body check (only required for Stance, NOT Jab!)
    const needsFullBody = techniqueId === 'stance_orthodox' || techniqueId === 'stance_southpaw';
    if (needsFullBody) {
      const anklesOk = isJointOk(P.LEFT_ANKLE) && isJointOk(P.RIGHT_ANKLE);
      items.push({
        id: 'lower_body',
        label: 'Full body visible',
        status: anklesOk ? 'pass' : 'fail',
        detail: anklesOk ? 'Feet and stance base visible.' : 'Step back so both feet are visible.',
        required: true,
      });
      if (!anklesOk) {
        instructions.push('Move farther from the camera so both feet are visible for stance analysis.');
      }
    }

    // 6. Angle-aware framing distance check (uses torso height when hips visible, shoulder width otherwise)
    const scale = computeBodyScale(lm);
    const noseOk = isJointOk(P.NOSE);
    let distanceStatus: ReadinessStatus = 'pass';
    let distanceDetail = 'Upper body framed at ideal distance.';

    if (!scale || !noseOk) {
      distanceStatus = 'fail';
      distanceDetail = 'Head and upper torso must be inside the frame.';
      instructions.push('Center your head and upper body inside the frame.');
    } else {
      // Torso height as fraction of frame height is invariant to side/45°/front rotation!
      const torsoFrac = scale.torsoHeight;
      const tooClose = scale.hipsVisible ? torsoFrac > 0.56 : scale.shoulderWidth > 0.46;
      const tooFar = scale.hipsVisible ? torsoFrac < 0.14 : selectedAngle === 'front' && scale.shoulderWidth < 0.12;

      if (tooClose) {
        distanceStatus = 'fail';
        distanceDetail = 'Too close — punching arm will clip outside the frame.';
        instructions.push('Move farther from the camera.');
      } else if (tooFar) {
        distanceStatus = 'fail';
        distanceDetail = 'Too far — landmarks will lose precision.';
        instructions.push('Move closer to the camera.');
      }
    }
    items.push({
      id: 'framing_distance',
      label: needsFullBody ? 'Full body distance' : 'Upper body visible',
      status: distanceStatus,
      detail: distanceDetail,
      required: true,
    });

    // 7. Camera stability check (tracks shoulder midpoint micro-jitter over last 700 ms)
    let jitter = 0;
    if (scale) {
      this.stabilityHistory.push({ x: scale.shoulderMid.x, y: scale.shoulderMid.y, tsMs: input.nowMs });
      const cutoff = input.nowMs - 700;
      while (this.stabilityHistory.length > 0 && this.stabilityHistory[0].tsMs < cutoff) {
        this.stabilityHistory.shift();
      }
      if (this.stabilityHistory.length >= 4) {
        // Compute frame-to-frame absolute deltas (high-frequency camera shake vs smooth swaying)
        let sumStep = 0;
        for (let i = 1; i < this.stabilityHistory.length; i++) {
          const prev = this.stabilityHistory[i - 1];
          const curr = this.stabilityHistory[i];
          sumStep += Math.hypot(curr.x - prev.x, curr.y - prev.y);
        }
        jitter = sumStep / (this.stabilityHistory.length - 1);
      }
    }
    const stableOk = jitter <= MAX_STABILITY_JITTER;
    items.push({
      id: 'stability',
      label: 'Camera stable',
      status: stableOk ? 'pass' : 'fail',
      detail: stableOk ? 'Camera view is steady.' : 'High motion/camera shake detected.',
      required: true,
    });
    if (!stableOk) {
      instructions.push('Place your phone on a steady surface or hold your guard still.');
    }

    // 8. Camera angle check & recommendation
    const estimatedAngle = estimateCameraAngle(lm);
    const angleItem = this.buildAngleCheck(selectedAngle, recommendedAngles, estimatedAngle);
    items.push(angleItem);
    if (angleItem.status === 'warn' && techniqueId === 'jab') {
      instructions.push('Recommended camera angle for Jab analysis: Side or 45-degree.');
    }

    // Compute mean landmark confidence across technique's required landmarks
    const reqIndices = profile.requiredLandmarks;
    const meanConfidence =
      reqIndices.reduce((acc, idx) => acc + jointConf(idx), 0) / Math.max(1, reqIndices.length);

    const requiredItems = items.filter((item) => item.required);
    const ready = requiredItems.every((item) => item.status !== 'fail');

    const passedWeight = items.reduce(
      (acc, item) => acc + (item.status === 'pass' ? 1 : item.status === 'warn' ? 0.65 : 0),
      0,
    );
    const readinessScore = Math.round((passedWeight / Math.max(1, items.length)) * 100);

    const primaryMessage = ready
      ? selectedAngle === 'front' && techniqueId === 'jab'
        ? 'Camera ready (Front view: extension depth not assessable — 45° or Side recommended).'
        : 'Camera ready! Hold your guard and throw a crisp Jab.'
      : instructions[0] ?? 'Adjust your camera position to satisfy readiness checks.';

    return {
      ready,
      readinessScore,
      techniqueId,
      stance,
      selectedAngle,
      estimatedAngle,
      recommendedAngles,
      lightingLuma,
      stabilityJitter: Number(jitter.toFixed(4)),
      meanConfidence: Number(meanConfidence.toFixed(2)),
      items,
      instructions,
      primaryMessage,
    };
  }

  private buildAngleCheck(
    selectedAngle: CameraAngle,
    recommendedAngles: CameraAngle[],
    estimatedAngle: CameraAngle | null,
  ): ReadinessCheckItem {
    const isRecommended = recommendedAngles.includes(selectedAngle);
    if (isRecommended) {
      const mismatchNote =
        estimatedAngle && estimatedAngle !== selectedAngle
          ? ` (body looks closer to ${estimatedAngle})`
          : '';
      return {
        id: 'camera_angle',
        label: 'Recommended angle selected',
        status: 'pass',
        detail: `${selectedAngle} view selected${mismatchNote}.`,
        required: false,
      };
    }
    return {
      id: 'camera_angle',
      label: 'Recommended angle selected',
      status: 'warn',
      detail: `${selectedAngle} view limits depth criteria. Side or 45-degree recommended.`,
      required: false,
    };
  }
}
