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

export interface PoseTrackerOptions {
  /** Override how the detector is created (tests). */
  createDetector?: () => Promise<PoseDetector>;
}

function assetUrl(path: string): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return `${base.replace(/\/?$/, '/')}${path}`;
}

export async function createMediaPipeDetector(): Promise<PoseDetector> {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const vision = await FilesetResolver.forVisionTasks(assetUrl('mediapipe/wasm'));
  const modelAssetPath = assetUrl('mediapipe/pose_landmarker_lite.task');
  const common = { runningMode: 'VIDEO' as const, numPoses: 1 };
  try {
    return await PoseLandmarker.createFromOptions(vision, {
      ...common,
      baseOptions: { modelAssetPath, delegate: 'GPU' },
    });
  } catch {
    // GPU delegate not available (some phones/browsers): fall back to CPU.
    return await PoseLandmarker.createFromOptions(vision, {
      ...common,
      baseOptions: { modelAssetPath, delegate: 'CPU' },
    });
  }
}

export class PoseTracker {
  private detector: PoseDetector | null = null;
  private lastVideoTime = -1;
  private lastTimestampMs = -1;
  private readonly createDetector: () => Promise<PoseDetector>;

  constructor(options: PoseTrackerOptions = {}) {
    this.createDetector = options.createDetector ?? createMediaPipeDetector;
  }

  get ready(): boolean {
    return this.detector !== null;
  }

  async init(): Promise<void> {
    if (this.detector) return;
    this.detector = await this.createDetector();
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

    const result = this.detector.detectForVideo(video, timestampMs);
    const first = result.landmarks[0];
    if (!first || first.length < 33) return null;
    return first.map((l) => ({ x: l.x, y: l.y, z: l.z, visibility: l.visibility }));
  }

  close(): void {
    this.detector?.close?.();
    this.detector = null;
    this.lastVideoTime = -1;
    this.lastTimestampMs = -1;
  }
}
