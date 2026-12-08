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

export type LightingCondition = 'good' | 'dim' | 'too_dark' | 'backlight' | 'overexposed';

export interface LightingSample {
  /** Average luminance across the whole frame (0..255). */
  meanLuma: number;
  /** Average luminance across the center subject area where the boxer stands (0..255). */
  subjectLuma: number;
  /** Average luminance across the outer border / background (0..255). */
  backgroundLuma: number;
  /** Fraction of pixels <= 35 luma (0..1). */
  darkPct: number;
  /** Fraction of pixels >= 248 luma (0..1). */
  clippedBrightPct: number;
}

export interface LightingAssessment {
  condition: LightingCondition;
  /** False when lighting is too dark, severely backlit, or glaring — scoring MUST pause! */
  allowScoring: boolean;
  /** Points deducted from analysis confidence (0 for good, 15 for dim, 60 for unusable). */
  confidencePenalty: number;
  headline: string;
  guidance: string;
  tips: string[];
  speechCue: string | null;
  sample: LightingSample;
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
  lightingAssessment: LightingAssessment | null;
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
  /** Detailed subject/background lighting assessment (preferred over scalar lightingLuma when available). */
  lighting?: LightingAssessment | null;
  videoWidth?: number;
  videoHeight?: number;
}

const MIN_REQUIRED_CONF = 0.55;
const MIN_LIGHTING_LUMA = 48; // 0..255 scale: below 48 is dark/unreliable for pose tracking
const DIM_LIGHTING_LUMA = 62; // 48..61 is dim: usable with warning + confidence penalty
const MAX_LIGHTING_LUMA = 240; // severe glare/overexposure
const BACKLIGHT_CONTRAST_DELTA = 75; // background significantly brighter than boxer
const MAX_STABILITY_JITTER = 0.032; // normalized coordinate std/span for stable camera

/**
 * Classifies frame lighting into actionable boxing guidance so poor light
 * NEVER produces erratic, unpredictable scores.
 */
export function assessLighting(sample: LightingSample): LightingAssessment {
  const { meanLuma, subjectLuma, backgroundLuma, darkPct, clippedBrightPct } = sample;

  // 1. Pitch dark or severely underlit boxer
  if (subjectLuma < MIN_LIGHTING_LUMA || meanLuma < MIN_LIGHTING_LUMA || darkPct > 0.74) {
    return {
      condition: 'too_dark',
      allowScoring: false,
      confidencePenalty: 60,
      headline: 'Not enough light to track your boxing form',
      guidance:
        'Lighting is insufficient. Move to a brighter location or turn on a room light facing you so your shoulders, elbows, and fists stay clearly visible.',
      tips: [
        'Turn on an overhead or front room light.',
        'Face a bright window or lamp rather than standing in shadow.',
        'Scoring is paused and resumes automatically once lighting is clear.',
      ],
      speechCue: 'Not enough light. Turn on a light or move to a brighter spot.',
      sample,
    };
  }

  // 2. Strong backlight (bright window/lamp behind boxer putting body in silhouette)
  if (backgroundLuma - subjectLuma >= BACKLIGHT_CONTRAST_DELTA && subjectLuma < 78) {
    return {
      condition: 'backlight',
      allowScoring: false,
      confidencePenalty: 55,
      headline: 'Strong light behind you is hiding your posture',
      guidance:
        'Strong backlight detected. Turn around so the window or lamp lights your face and gloves from the front instead of behind you.',
      tips: [
        'Move away from standing directly in front of a bright window or lamp.',
        'Position the light source in front of you or slightly to the side.',
        'Scoring resumes automatically once your silhouette clears.',
      ],
      speechCue: 'Bright light behind you. Turn to face the light.',
      sample,
    };
  }

  // 3. Direct glare / overexposure washing out joints
  if (meanLuma > MAX_LIGHTING_LUMA || clippedBrightPct > 0.45) {
    return {
      condition: 'overexposed',
      allowScoring: false,
      confidencePenalty: 50,
      headline: 'Too much camera glare',
      guidance:
        'Reduce direct glare on the lens. Angle your phone away from bright lamps or direct sunlight so your punches track cleanly.',
      tips: [
        'Tilt or move the phone so direct light does not hit the camera lens.',
        'Step slightly out of direct harsh sunlight.',
        'Scoring resumes automatically once glare clears.',
      ],
      speechCue: 'Too much glare. Angle your phone away from direct light.',
      sample,
    };
  }

  // 4. Dim room (still trackable, but warn user and lower confidence honestly)
  if (subjectLuma < DIM_LIGHTING_LUMA || meanLuma < DIM_LIGHTING_LUMA) {
    return {
      condition: 'dim',
      allowScoring: true,
      confidencePenalty: 15,
      headline: 'Lighting is slightly dim',
      guidance:
        'Room lighting is a bit dim. Turn on a front light for steadier tracking and higher scoring confidence.',
      tips: [
        'Add a front light for best accuracy.',
        'Avoid fast transitions into dark corners.',
      ],
      speechCue: null,
      sample,
    };
  }

  // 5. Clean, even lighting
  return {
    condition: 'good',
    allowScoring: true,
    confidencePenalty: 0,
    headline: 'Lighting looks great',
    guidance: `Clear, even lighting (${Math.round(subjectLuma)}/255).`,
    tips: [],
    speechCue: null,
    sample,
  };
}

export function assessLightingFromLuma(luma: number): LightingAssessment {
  return assessLighting({
    meanLuma: luma,
    subjectLuma: luma,
    backgroundLuma: luma,
    darkPct: luma < MIN_LIGHTING_LUMA ? 0.8 : 0.1,
    clippedBrightPct: luma > MAX_LIGHTING_LUMA ? 0.5 : 0.02,
  });
}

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
 * Fast on-device lighting sampler from an HTMLVideoElement using a tiny 24x18 canvas.
 * Computes overall luminance, center boxer-region luminance, background luminance (for
 * backlight detection), and dark/clipped pixel ratios. Takes < 0.3 ms on mobile devices
 * and never leaves the device.
 */
export class LightingSampler {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private lastSampleMs = -Infinity;
  private cachedSample: LightingSample | null = null;

  sampleDetailed(video: HTMLVideoElement | null, nowMs: number, intervalMs = 450): LightingSample | null {
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return this.cachedSample;
    }
    if (nowMs - this.lastSampleMs < intervalMs && this.cachedSample !== null) {
      return this.cachedSample;
    }
    if (typeof document === 'undefined') return null;

    const W = 24;
    const H = 18;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = W;
      this.canvas.height = H;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    }
    if (!this.ctx) return null;

    try {
      this.ctx.drawImage(video, 0, 0, W, H);
      const data = this.ctx.getImageData(0, 0, W, H).data;
      let totalSum = 0;
      let subjectSum = 0;
      let subjectCount = 0;
      let bgSum = 0;
      let bgCount = 0;
      let darkCount = 0;
      let brightCount = 0;
      const pixels = W * H;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = (y * W + x) * 4;
          const luma = 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
          totalSum += luma;
          if (luma <= 35) darkCount++;
          if (luma >= 248) brightCount++;

          // Center subject region (middle 50% width, upper/mid 78% height where boxer stands)
          const isSubject = x >= 6 && x < 18 && y >= 2 && y < 16;
          if (isSubject) {
            subjectSum += luma;
            subjectCount++;
          } else {
            bgSum += luma;
            bgCount++;
          }
        }
      }

      this.cachedSample = {
        meanLuma: Math.round(totalSum / Math.max(1, pixels)),
        subjectLuma: Math.round(subjectSum / Math.max(1, subjectCount)),
        backgroundLuma: Math.round(bgSum / Math.max(1, bgCount)),
        darkPct: Number((darkCount / Math.max(1, pixels)).toFixed(3)),
        clippedBrightPct: Number((brightCount / Math.max(1, pixels)).toFixed(3)),
      };
      this.lastSampleMs = nowMs;
      return this.cachedSample;
    } catch {
      return this.cachedSample;
    }
  }

  sample(video: HTMLVideoElement | null, nowMs: number, intervalMs = 450): number | null {
    const detailed = this.sampleDetailed(video, nowMs, intervalMs);
    return detailed ? detailed.meanLuma : null;
  }

  reset(): void {
    this.lastSampleMs = -Infinity;
    this.cachedSample = null;
  }
}

/**
 * Hysteresis guard for live boxing rounds: pauses scoring after `badFramesToPause`
 * consecutive unusable lighting readings (~900 ms) and auto-resumes after `goodFramesToResume`
 * consecutive clean readings so brief shadows never cause jarring UI flicker.
 */
export class LightingGuard {
  private badStreak = 0;
  private goodStreak = 0;
  private paused = false;
  private latest: LightingAssessment | null = null;

  constructor(
    private readonly badFramesToPause = 2,
    private readonly goodFramesToResume = 2,
  ) {}

  update(assessment: LightingAssessment | null): {
    paused: boolean;
    assessment: LightingAssessment | null;
  } {
    if (!assessment) {
      return { paused: this.paused, assessment: this.latest };
    }
    this.latest = assessment;

    if (!assessment.allowScoring) {
      this.badStreak++;
      this.goodStreak = 0;
      if (this.badStreak >= this.badFramesToPause) {
        this.paused = true;
      }
    } else {
      this.goodStreak++;
      this.badStreak = 0;
      if (this.paused && this.goodStreak >= this.goodFramesToResume) {
        this.paused = false;
      }
    }

    return { paused: this.paused, assessment: this.latest };
  }

  reset(): void {
    this.badStreak = 0;
    this.goodStreak = 0;
    this.paused = false;
    this.latest = null;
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
    const lightingAssessment: LightingAssessment | null =
      input.lighting ??
      (input.lightingLuma !== null && input.lightingLuma !== undefined
        ? assessLightingFromLuma(input.lightingLuma)
        : null);
    const lightingLuma = lightingAssessment ? lightingAssessment.sample.subjectLuma : (input.lightingLuma ?? null);

    const items: ReadinessCheckItem[] = [];
    const instructions: string[] = [];

    // 1. Lighting check (detects too dark, strong backlight, glare, and dim rooms!)
    if (!lightingAssessment) {
      items.push({
        id: 'lighting',
        label: 'Lighting sufficient',
        status: 'pass',
        detail: 'Lighting check active once camera stream starts.',
        required: true,
      });
    } else if (!lightingAssessment.allowScoring) {
      items.push({
        id: 'lighting',
        label: 'Lighting sufficient',
        status: 'fail',
        detail: lightingAssessment.headline,
        required: true,
      });
      instructions.push(lightingAssessment.guidance);
    } else if (lightingAssessment.condition === 'dim') {
      items.push({
        id: 'lighting',
        label: 'Lighting sufficient',
        status: 'warn',
        detail: lightingAssessment.headline,
        required: false,
      });
      instructions.push(lightingAssessment.guidance);
    } else {
      items.push({
        id: 'lighting',
        label: 'Lighting sufficient',
        status: 'pass',
        detail: lightingAssessment.guidance,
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
      if (!lightingAssessment || lightingAssessment.allowScoring) {
        instructions.unshift('Step into the camera view so your upper body and fists are clearly visible.');
      }
      return {
        ready: false,
        readinessScore: lightingAssessment && lightingAssessment.allowScoring ? 15 : 0,
        techniqueId,
        stance,
        selectedAngle,
        estimatedAngle: null,
        recommendedAngles,
        lightingLuma,
        lightingAssessment,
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
      lightingAssessment,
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
