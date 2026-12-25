import { GATES_CONFIG } from './reference';
import { LandmarkList, POSE_INDEX as P } from './types';
import type { LightingSample } from './cameraReadiness';

export interface NormalizedBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type LightGateCondition = 'good' | 'too_dark' | 'backlight' | 'overexposed';

export interface LightGateResult {
  pass: boolean;
  condition: LightGateCondition;
  message: string | null;
  sample: LightingSample;
}

const DEFAULT_PERSON_BOX: NormalizedBox = { x0: 0.28, y0: 0.15, x1: 0.72, y1: 0.85 };

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Computes a tight normalized bounding box around the detected face and torso.
 * Keeping the box on the actual person ensures a bright window behind the head
 * falls OUTSIDE the person box and is detected as backlight.
 */
export function computePersonBox(lm: LandmarkList | null | undefined): NormalizedBox {
  if (!lm || lm.length < 33) return DEFAULT_PERSON_BOX;
  const indices = [
    P.NOSE,
    P.LEFT_SHOULDER,
    P.RIGHT_SHOULDER,
    P.LEFT_HIP,
    P.RIGHT_HIP,
  ];
  const pts = indices
    .map((i) => lm[i])
    .filter((pt) => pt && (pt.visibility === undefined || pt.visibility >= 0.45));

  if (pts.length < 3) return DEFAULT_PERSON_BOX;

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const pt of pts) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  // Slight padding on torso sides, small padding above nose so bright windows behind head stay outside.
  const padX = Math.max(0.03, (maxX - minX) * 0.12);
  const padTop = 0.04;
  const padBottom = 0.05;
  const x0 = clamp01(minX - padX);
  const x1 = clamp01(maxX + padX);
  const y0 = clamp01(minY - padTop);
  const y1 = clamp01(maxY + padBottom);

  if (x1 - x0 < 0.08 || y1 - y0 < 0.08) return DEFAULT_PERSON_BOX;
  return { x0, y0, x1, y1 };
}

/**
 * Pure RGBA luminance sampler comparing brightness inside the person box vs the surrounding background.
 * Runs 100% on-device and is unit-testable without a camera or DOM.
 */
export function samplePersonLightingFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  personBox: NormalizedBox,
): LightingSample {
  let totalSum = 0;
  let subjectSum = 0;
  let subjectCount = 0;
  let bgSum = 0;
  let bgCount = 0;
  let darkCount = 0;
  let brightCount = 0;
  const pixels = Math.max(1, width * height);

  const px0 = Math.floor(personBox.x0 * width);
  const px1 = Math.ceil(personBox.x1 * width);
  const py0 = Math.floor(personBox.y0 * height);
  const py1 = Math.ceil(personBox.y1 * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const luma = 0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2];
      totalSum += luma;
      if (luma <= 35) darkCount++;
      if (luma >= 248) brightCount++;

      const inPerson = x >= px0 && x < px1 && y >= py0 && y < py1;
      if (inPerson) {
        subjectSum += luma;
        subjectCount++;
      } else {
        bgSum += luma;
        bgCount++;
      }
    }
  }

  return {
    meanLuma: Math.round(totalSum / pixels),
    subjectLuma: Math.round(subjectSum / Math.max(1, subjectCount)),
    backgroundLuma: Math.round(bgSum / Math.max(1, bgCount)),
    darkPct: Number((darkCount / pixels).toFixed(3)),
    clippedBrightPct: Number((brightCount / pixels).toFixed(3)),
  };
}

/**
 * Stage 1 (LightGate): evaluates lighting on the actual person vs surrounding area.
 */
export function evaluateLightGate(sample: LightingSample): LightGateResult {
  const cfg = GATES_CONFIG.light;

  // Check backlight first so a dark person in front of a bright window gets the specific turnaround fix.
  if (
    sample.backgroundLuma - sample.subjectLuma >= cfg.backlightDelta &&
    sample.subjectLuma < cfg.backlightSubjectMax
  ) {
    return {
      pass: false,
      condition: 'backlight',
      message: 'The light is behind you. Turn to face it.',
      sample,
    };
  }

  if (
    sample.subjectLuma < cfg.minSubjectLuma ||
    sample.meanLuma < cfg.minSubjectLuma ||
    sample.darkPct > cfg.maxDarkPct
  ) {
    return {
      pass: false,
      condition: 'too_dark',
      message: "It's too dark to see you clearly. Turn on a front light.",
      sample,
    };
  }

  if (sample.meanLuma > cfg.maxMeanLuma || sample.clippedBrightPct > cfg.maxClippedPct) {
    return {
      pass: false,
      condition: 'overexposed',
      message: 'Too much glare on the camera. Angle your phone away from direct light.',
      sample,
    };
  }

  return {
    pass: true,
    condition: 'good',
    message: null,
    sample,
  };
}

/**
 * Stateful Stage 1 gate with hysteresis: pauses after consecutive bad readings
 * and auto-resumes once lighting clears.
 */
export class LightGate {
  private badStreak = 0;
  private goodStreak = 0;
  private paused = false;
  private latest: LightGateResult | null = null;

  update(sample: LightingSample | null): { pass: boolean; result: LightGateResult | null } {
    if (!sample) {
      return { pass: !this.paused, result: this.latest };
    }
    const res = evaluateLightGate(sample);
    this.latest = res;

    if (!res.pass) {
      this.badStreak++;
      this.goodStreak = 0;
      if (this.badStreak >= GATES_CONFIG.light.badFramesToPause) {
        this.paused = true;
      }
    } else {
      this.goodStreak++;
      this.badStreak = 0;
      if (this.paused && this.goodStreak >= GATES_CONFIG.light.goodFramesToResume) {
        this.paused = false;
      }
    }

    return { pass: !this.paused, result: this.latest };
  }

  reset(): void {
    this.badStreak = 0;
    this.goodStreak = 0;
    this.paused = false;
    this.latest = null;
  }
}
