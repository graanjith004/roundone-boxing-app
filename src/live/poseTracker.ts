import type { Landmark, LandmarkList } from './types';

/**
 * On-device pose tracking via MediaPipe PoseLandmarker.
 * The WASM runtime and the lite model are served from /public/mediapipe,
 * so no video frame is ever sent anywhere.
 */

/** Minimal surface of PoseLandmarker that we depend on (easy to mock in tests). */
export interface PoseDetector {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): { landmarks: Landmark[][] };
  close?(): void;
}

export type LoadProgressCallback = (stage: string, percent: number) => void;

export interface PoseTrackerOptions {
  /** Override how the detector is created (tests). */
  createDetector?: (onProgress?: LoadProgressCallback) => Promise<PoseDetector>;
}

function assetUrl(path: string): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return `${base.replace(/\/?$/, '/')}${path}`;
}

export async function createMediaPipeDetector(onProgress?: LoadProgressCallback): Promise<PoseDetector> {
  onProgress?.('Loading pose library...', 20);
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');

  onProgress?.('Loading on-device WASM runtime...', 45);
  const vision = await FilesetResolver.forVisionTasks(assetUrl('mediapipe/wasm'));

  onProgress?.('Loading pose model...', 75);
  const modelAssetPath = assetUrl('mediapipe/pose_landmarker_lite.task');
  const common = { runningMode: 'VIDEO' as const, numPoses: 1 };
  try {
    const detector = await PoseLandmarker.createFromOptions(vision, {
      ...common,
      baseOptions: { modelAssetPath, delegate: 'GPU' },
    });
    onProgress?.('Pose model ready', 100);
    return detector;
  } catch {
    // GPU delegate not available (some phones/browsers): fall back quietly to CPU.
    onProgress?.('Preparing on-device tracker...', 88);
    const detector = await PoseLandmarker.createFromOptions(vision, {
      ...common,
      baseOptions: { modelAssetPath, delegate: 'CPU' },
    });
    onProgress?.('Pose model ready', 100);
    return detector;
  }
}

export class PoseTracker {
  private detector: PoseDetector | null = null;
  private lastVideoTime = -1;
  private lastTimestampMs = -1;
  private lastInferenceMs = 0;
  private modelLoadMs: number | null = null;
  private readonly createDetector: (onProgress?: LoadProgressCallback) => Promise<PoseDetector>;

  constructor(options: PoseTrackerOptions = {}) {
    this.createDetector = options.createDetector ?? createMediaPipeDetector;
  }

  get ready(): boolean {
    return this.detector !== null;
  }

  get lastLatencyMs(): number {
    return this.lastInferenceMs;
  }

  get loadDurationMs(): number | null {
    return this.modelLoadMs;
  }

  async init(onProgress?: LoadProgressCallback): Promise<void> {
    if (this.detector) {
      onProgress?.('Pose model ready', 100);
      return;
    }
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.detector = await this.createDetector(onProgress);
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.modelLoadMs = Math.max(0, Math.round(t1 - t0));
  }

  /**
   * Returns the 33 landmarks of the first detected person, or null when
   * there is no new frame, no person, or the tracker is not initialised.
   */
  detect(video: HTMLVideoElement, timestampMs: number): LandmarkList | null {
    if (!this.detector) return null;
    if (video.readyState < 2) return null;
    // Skip repeated frames; MediaPipe also needs strictly increasing timestamps.
    if (video.currentTime === this.lastVideoTime) return null;
    if (timestampMs <= this.lastTimestampMs) return null;
    this.lastVideoTime = video.currentTime;
    this.lastTimestampMs = timestampMs;

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const result = this.detector.detectForVideo(video, timestampMs);
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.lastInferenceMs = Math.max(0, t1 - t0);
    const first = result.landmarks[0];
    if (!first || first.length < 33) return null;
    return first.map((l) => ({ x: l.x, y: l.y, z: l.z, visibility: l.visibility }));
  }

  close(): void {
    this.detector?.close?.();
    this.detector = null;
    this.lastVideoTime = -1;
    this.lastTimestampMs = -1;
    this.lastInferenceMs = 0;
  }
}
