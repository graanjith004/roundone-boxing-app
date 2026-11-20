import { Landmark, LandmarkList, POSE_INDEX as P } from './types';
import { PlanStatus } from '../lib/plan';
import { assertAiCameraAccess, SubscriptionAccessError } from '../lib/featureAccess';

/** Minimum MediaPipe visibility score required to trust a landmark. */
export const MIN_VISIBILITY = 0.5;

export function isLandmarkVisible(lm: Landmark | undefined, minVis = MIN_VISIBILITY): boolean {
  return !!lm && (lm.visibility === undefined || lm.visibility >= minVis);
}

/**
 * Filters a landmark list, marking low-visibility joints with visibility = 0
 * so downstream drawing and smoothing ignore them.
 */
export function filterLowVisibility(landmarks: LandmarkList, minVis = MIN_VISIBILITY): LandmarkList {
  return landmarks.map((lm) => {
    if (!isLandmarkVisible(lm, minVis)) {
      return { x: lm.x, y: lm.y, z: lm.z, visibility: 0 };
    }
    return lm;
  });
}

/**
 * Moving-average landmark smoother (default 4-frame window).
 * Smooths only visible landmarks; low-visibility landmarks are NOT blended into
 * valid positions and are passed through with visibility 0.
 */
export class LandmarkSmoother {
  private history: LandmarkList[] = [];

  constructor(
    private readonly windowSize = 4,
    private readonly minVis = MIN_VISIBILITY,
  ) {}

  smooth(raw: LandmarkList): LandmarkList {
    const filtered = filterLowVisibility(raw, this.minVis);
    this.history.push(filtered);
    if (this.history.length > this.windowSize) {
      this.history.shift();
    }

    const len = filtered.length;
    const out: LandmarkList = new Array(len);

    for (let i = 0; i < len; i++) {
      const curr = filtered[i];
      if (!isLandmarkVisible(curr, this.minVis)) {
        out[i] = { x: curr.x, y: curr.y, z: curr.z, visibility: 0 };
        continue;
      }

      let sx = 0;
      let sy = 0;
      let sz = 0;
      let sv = 0;
      let count = 0;

      for (const frame of this.history) {
        const pt = frame[i];
        if (isLandmarkVisible(pt, this.minVis)) {
          sx += pt.x;
          sy += pt.y;
          sz += pt.z;
          sv += pt.visibility ?? 1;
          count++;
        }
      }

      out[i] = {
        x: sx / count,
        y: sy / count,
        z: sz / count,
        visibility: sv / count,
      };
    }

    return out;
  }

  reset(): void {
    this.history = [];
  }
}

/* ---------- Person-lost pause tracker ---------- */

export interface PresenceState {
  present: boolean;
  paused: boolean;
  missingMs: number;
}

/**
 * Tracks whether the boxer is visible in frame.
 * If lost for more than `pauseAfterMs` (default 1000 ms), returns `paused: true`
 * so scoring and the round timer pause until the person returns.
 */
export class PersonPresenceTracker {
  private lastSeenMs: number | null = null;

  constructor(private readonly pauseAfterMs = 1000) {}

  update(hasPerson: boolean, nowMs: number): PresenceState {
    if (hasPerson) {
      this.lastSeenMs = nowMs;
      return { present: true, paused: false, missingMs: 0 };
    }
    if (this.lastSeenMs === null) {
      this.lastSeenMs = nowMs;
      return { present: false, paused: false, missingMs: 0 };
    }
    const missingMs = Math.max(0, nowMs - this.lastSeenMs);
    return {
      present: false,
      paused: missingMs > this.pauseAfterMs,
      missingMs,
    };
  }

  reset(): void {
    this.lastSeenMs = null;
  }
}

/* ---------- Framing guide check ---------- */

export type FramingStatus = 'ok' | 'missing_joints' | 'too_close' | 'too_far';

export interface FramingResult {
  status: FramingStatus;
  /** True when the body outline should turn green. */
  green: boolean;
  /** Short on-screen instruction. */
  message: string;
  /** Optional spoken cue ("Step back" / "Come closer"). */
  speech: string | null;
  /** Measured shoulder width in pixels (when shoulders are visible). */
  shoulderPx: number | null;
}

const REQUIRED_FRAMING_JOINTS = [
  P.NOSE,
  P.LEFT_SHOULDER,
  P.RIGHT_SHOULDER,
  P.LEFT_ELBOW,
  P.RIGHT_ELBOW,
  P.LEFT_WRIST,
  P.RIGHT_WRIST,
] as const;

export interface FramingLimits {
  /** Minimum shoulder width as a fraction of frame width (too far below this). */
  minSwFrac: number;
  /** Maximum shoulder width as a fraction of frame width (too close above this). */
  maxSwFrac: number;
  /** Minimum shoulder width in pixels. */
  minSwPx: number;
  /** Maximum shoulder width in pixels (as cap for low-res streams). */
  maxSwPx: number;
}

export const DEFAULT_FRAMING_LIMITS: FramingLimits = {
  minSwFrac: 0.12,
  maxSwFrac: 0.45,
  minSwPx: 65,
  maxSwPx: 540,
};

/**
 * Checks whether the boxer is properly framed before calibration:
 * - nose, shoulders, elbows, and wrists must all be visible and inside the frame
 * - shoulder width must fall within usable pixel & relative bounds
 */
export function checkFraming(
  landmarks: LandmarkList | null,
  videoWidth = 640,
  videoHeight = 480,
  limits: FramingLimits = DEFAULT_FRAMING_LIMITS,
): FramingResult {
  if (!landmarks || landmarks.length < 33) {
    return {
      status: 'missing_joints',
      green: false,
      message: 'Step into the outline so your head, shoulders, elbows, and hands are visible.',
      speech: null,
      shoulderPx: null,
    };
  }

  for (const idx of REQUIRED_FRAMING_JOINTS) {
    const pt = landmarks[idx];
    if (!isLandmarkVisible(pt)) {
      return {
        status: 'missing_joints',
        green: false,
        message: 'Show your head, shoulders, elbows, and hands inside the outline.',
        speech: null,
        shoulderPx: null,
      };
    }
    if (pt.x < 0.02 || pt.x > 0.98 || pt.y < 0.02 || pt.y > 0.98) {
      return {
        status: 'missing_joints',
        green: false,
        message: 'Center yourself inside the outline.',
        speech: null,
        shoulderPx: null,
      };
    }
  }

  const ls = landmarks[P.LEFT_SHOULDER];
  const rs = landmarks[P.RIGHT_SHOULDER];
  const dx = (ls.x - rs.x) * videoWidth;
  const dy = (ls.y - rs.y) * videoHeight;
  const shoulderPx = Math.hypot(dx, dy);
  const swFrac = Math.hypot(ls.x - rs.x, ls.y - rs.y);

  const minPx = Math.min(limits.minSwPx, videoWidth * limits.minSwFrac);
  const maxPx = Math.min(limits.maxSwPx, videoWidth * limits.maxSwFrac);

  if (swFrac > limits.maxSwFrac || shoulderPx > maxPx) {
    return {
      status: 'too_close',
      green: false,
      message: 'Too close. Step back 1–2 metres.',
      speech: 'Step back',
      shoulderPx,
    };
  }

  if (swFrac < limits.minSwFrac || shoulderPx < minPx) {
    return {
      status: 'too_far',
      green: false,
      message: 'Too far away. Come closer to the phone.',
      speech: 'Come closer',
      shoulderPx,
    };
  }

  return {
    status: 'ok',
    green: true,
    message: 'Great framing! Hold steady...',
    speech: null,
    shoulderPx,
  };
}

/* ---------- FPS monitor & automatic resolution drop ---------- */

export interface ResolutionTier {
  width: number;
  height: number;
  label: string;
}

export const RESOLUTION_TIERS: ResolutionTier[] = [
  { width: 1280, height: 720, label: '720p' },
  { width: 640, height: 480, label: '480p' },
  { width: 320, height: 240, label: '240p' },
];

export interface FpsSample {
  fps: number;
  shouldDowngrade: boolean;
  nextTier: ResolutionTier | null;
}

/**
 * Measures rolling FPS and signals when camera input resolution should step down
 * (when FPS stays below `minFps` for `lowDurationMs`).
 */
export class FpsMonitor {
  private timestamps: number[] = [];
  private lowSinceMs: number | null = null;
  private tierIndex: number;

  constructor(
    initialTierIndex = 0,
    private readonly minFps = 15,
    private readonly lowDurationMs = 2000,
    private readonly windowMs = 1000,
  ) {
    this.tierIndex = Math.max(0, Math.min(RESOLUTION_TIERS.length - 1, initialTierIndex));
  }

  get currentTier(): ResolutionTier {
    return RESOLUTION_TIERS[this.tierIndex];
  }

  setTierForWidth(width: number): void {
    if (width >= 1000) this.tierIndex = 0;
    else if (width >= 500) this.tierIndex = 1;
    else this.tierIndex = 2;
  }

  tick(nowMs: number): FpsSample {
    this.timestamps.push(nowMs);
    const cutoff = nowMs - this.windowMs;
    while (this.timestamps.length > 0 && this.timestamps[0] < cutoff) {
      this.timestamps.shift();
    }

    const span = this.timestamps.length >= 2
      ? this.timestamps[this.timestamps.length - 1] - this.timestamps[0]
      : 0;
    const fps = span > 0 ? Math.round(((this.timestamps.length - 1) * 1000) / span) : 0;

    // Need at least 500 ms of samples before judging FPS.
    if (span < 500) {
      return { fps, shouldDowngrade: false, nextTier: null };
    }

    if (fps < this.minFps) {
      this.lowSinceMs ??= nowMs;
      const canDrop = this.tierIndex < RESOLUTION_TIERS.length - 1;
      if (canDrop && nowMs - this.lowSinceMs >= this.lowDurationMs) {
        this.tierIndex += 1;
        this.lowSinceMs = null;
        this.timestamps = [];
        return { fps, shouldDowngrade: true, nextTier: RESOLUTION_TIERS[this.tierIndex] };
      }
    } else {
      this.lowSinceMs = null;
    }

    return { fps, shouldDowngrade: false, nextTier: null };
  }

  reset(): void {
    this.timestamps = [];
    this.lowSinceMs = null;
  }
}

/* ---------- Landmark-only debug recorder ---------- */

export interface RecordedFrame {
  ts: number;
  landmarks: LandmarkList;
}

/**
 * Records landmark streams ONLY (never video frames) for offline test fixtures.
 * Only exposed in the UI when `?debug=1` is present.
 */
export class LandmarkRecorder {
  private frames: RecordedFrame[] = [];
  private active = false;
  private startMs = 0;

  get isRecording(): boolean {
    return this.active;
  }

  get frameCount(): number {
    return this.frames.length;
  }

  start(nowMs: number): void {
    this.frames = [];
    this.startMs = nowMs;
    this.active = true;
  }

  record(landmarks: LandmarkList, nowMs: number): void {
    if (!this.active) return;
    const ts = Number(((nowMs - this.startMs) / 1000).toFixed(3));
    // Store compact rounded landmarks only — zero pixel/video data.
    this.frames.push({
      ts,
      landmarks: landmarks.map((l) => ({
        x: Number(l.x.toFixed(4)),
        y: Number(l.y.toFixed(4)),
        z: Number(l.z.toFixed(4)),
        visibility: l.visibility === undefined ? 1 : Number(l.visibility.toFixed(2)),
      })),
    });
  }

  stop(): RecordedFrame[] {
    this.active = false;
    return [...this.frames];
  }

  toJSON(): string {
    return JSON.stringify(this.frames, null, 2);
  }
}

/* ---------- Camera stream helpers ---------- */

export function classifyCameraError(err: unknown): string {
  if (err instanceof SubscriptionAccessError || (err as { name?: string })?.name === 'SubscriptionAccessError') {
    return (err as Error).message;
  }
  const name = (err as { name?: string })?.name ?? '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Camera permission was denied. Allow camera access in your browser or device settings, then tap Try Again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'No usable camera was found on this device. Connect or enable a camera and try again.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera is already in use by another app. Close the other app and tap Try Again.';
  }
  return 'Could not start the camera. Check your camera permissions and try again.';
}

/**
 * Subscription-enforced camera stream opener.
 * Refuses to invoke getUserMedia when the user's subscription / AI camera feature flag is inactive.
 */
export async function openSubscriptionGuardedCameraStream(
  planStatus: PlanStatus | null | undefined,
  facingMode: 'user' | 'environment',
): Promise<MediaStream> {
  assertAiCameraAccess(planStatus);
  return openBestCameraStream(facingMode);
}

export async function openBestCameraStream(
  facingMode: 'user' | 'environment',
): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    const err = new Error('Camera API unavailable');
    err.name = 'NotFoundError';
    throw err;
  }

  const attempts: MediaStreamConstraints[] = [
    { video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
    { video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
    { video: { facingMode }, audio: false },
    { video: true, audio: false },
  ];

  let lastErr: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastErr = err;
      const name = (err as { name?: string })?.name ?? '';
      // Do not retry if the user explicitly denied permission.
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw err;
      }
    }
  }
  throw lastErr;
}
