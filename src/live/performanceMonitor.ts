import { LandmarkList } from './types';
import { MIN_VISIBILITY, isLandmarkVisible } from './tracking';

/**
 * Local Mobile Pose Performance Telemetry, Adaptive Frame Scheduler,
 * and Velocity-Adaptive Landmark Smoother (Phases 6 & 17).
 *
 * Keeps the UI responsive on mid/low-tier phones without uploading frames to cloud AI.
 */

export interface PerformanceMetricsSnapshot {
  cameraInitMs: number | null;
  modelLoadMs: number | null;
  avgInferenceMs: number;
  p95InferenceMs: number;
  processedFps: number;
  droppedFrames: number;
  processedFrames: number;
  targetIntervalMs: number;
  jsHeapMB: number | null;
}

/**
 * Tracks real-time on-device pose detection latency, FPS, dropped/skipped frames,
 * and camera/model init durations. Also schedules inference adaptively so slow
 * devices never block the main UI thread.
 */
export class PosePerformanceMonitor {
  private cameraInitMs: number | null = null;
  private modelLoadMs: number | null = null;
  private inferenceSamples: number[] = [];
  private processedTimestamps: number[] = [];
  private droppedFrames = 0;
  private processedFrames = 0;
  private lastInferMs = -Infinity;
  private targetIntervalMs: number;

  constructor(
    private readonly minIntervalMs = 30, // ~33 FPS ceiling for pose inference (plenty for boxing, saves battery)
    private readonly maxIntervalMs = 100, // ~10 FPS floor on heavily loaded phones
    private readonly sampleWindow = 45,
  ) {
    this.targetIntervalMs = minIntervalMs;
  }

  recordCameraInit(durationMs: number): void {
    this.cameraInitMs = Math.max(0, Math.round(durationMs));
  }

  recordModelLoad(durationMs: number): void {
    this.modelLoadMs = Math.max(0, Math.round(durationMs));
  }

  /**
   * Returns true if enough time has elapsed since the previous inference call
   * given the device's recent latency budget. Returns false to skip frames cleanly.
   */
  shouldProcessFrame(nowMs: number): boolean {
    if (nowMs - this.lastInferMs < this.targetIntervalMs) {
      this.droppedFrames++;
      return false;
    }
    return true;
  }

  recordInference(nowMs: number, latencyMs: number): void {
    this.lastInferMs = nowMs;
    this.processedFrames++;
    this.inferenceSamples.push(Math.max(0, latencyMs));
    if (this.inferenceSamples.length > this.sampleWindow) {
      this.inferenceSamples.shift();
    }

    this.processedTimestamps.push(nowMs);
    const cutoff = nowMs - 1000;
    while (this.processedTimestamps.length > 0 && this.processedTimestamps[0] < cutoff) {
      this.processedTimestamps.shift();
    }

    // Adapt interval so inference never consumes > 55% of main-thread frame time
    const avg = this.avgLatency();
    const desired = Math.max(this.minIntervalMs, Math.min(this.maxIntervalMs, Math.round(avg * 1.85)));
    this.targetIntervalMs = Math.round(this.targetIntervalMs * 0.7 + desired * 0.3);
  }

  recordSkippedFrame(): void {
    this.droppedFrames++;
  }

  private avgLatency(): number {
    if (this.inferenceSamples.length === 0) return 0;
    return this.inferenceSamples.reduce((a, b) => a + b, 0) / this.inferenceSamples.length;
  }

  private p95Latency(): number {
    if (this.inferenceSamples.length === 0) return 0;
    const sorted = [...this.inferenceSamples].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    return sorted[idx];
  }

  snapshot(): PerformanceMetricsSnapshot {
    const span =
      this.processedTimestamps.length >= 2
        ? this.processedTimestamps[this.processedTimestamps.length - 1] - this.processedTimestamps[0]
        : 0;
    const processedFps =
      span > 150 ? Math.round(((this.processedTimestamps.length - 1) * 1000) / span) : this.processedTimestamps.length;

    let jsHeapMB: number | null = null;
    const perf = typeof performance !== 'undefined' ? (performance as Performance & { memory?: { usedJSHeapSize?: number } }) : null;
    if (perf?.memory?.usedJSHeapSize) {
      jsHeapMB = Math.round((perf.memory.usedJSHeapSize / (1024 * 1024)) * 10) / 10;
    }

    return {
      cameraInitMs: this.cameraInitMs,
      modelLoadMs: this.modelLoadMs,
      avgInferenceMs: Number(this.avgLatency().toFixed(1)),
      p95InferenceMs: Number(this.p95Latency().toFixed(1)),
      processedFps,
      droppedFrames: this.droppedFrames,
      processedFrames: this.processedFrames,
      targetIntervalMs: this.targetIntervalMs,
      jsHeapMB,
    };
  }

  reset(): void {
    this.inferenceSamples = [];
    this.processedTimestamps = [];
    this.droppedFrames = 0;
    this.processedFrames = 0;
    this.lastInferMs = -Infinity;
    this.targetIntervalMs = this.minIntervalMs;
  }
}

/**
 * Velocity-adaptive (One-Euro inspired) landmark smoother for boxing.
 *
 * Unlike a fixed 4-frame moving average — which smears fast 200 ms jab peaks and
 * artificially lowers extension scores — this smoother uses strong damping when
 * a joint is nearly still (removing MediaPipe jitter in guard) and opens up to
 * near-raw responsiveness when a wrist accelerates rapidly during a punch.
 */
export class AdaptiveLandmarkSmoother {
  private prev: LandmarkList | null = null;
  private prevMs: number | null = null;

  constructor(
    private readonly minAlpha = 0.28, // strong jitter rejection while still
    private readonly maxAlpha = 0.88, // crisp peak capture on fast punches
    private readonly speedScale = 2.4, // normalized units/sec where alpha approaches maxAlpha
    private readonly minVis = MIN_VISIBILITY,
  ) {}

  smooth(raw: LandmarkList, nowMs: number): LandmarkList {
    if (!this.prev || this.prevMs === null || raw.length !== this.prev.length) {
      const init = raw.map((lm) =>
        isLandmarkVisible(lm, this.minVis) ? { ...lm } : { x: lm.x, y: lm.y, z: lm.z, visibility: 0 },
      );
      this.prev = init;
      this.prevMs = nowMs;
      return init;
    }

    const dtSec = Math.max(0.008, Math.min(0.25, (nowMs - this.prevMs) / 1000));
    const out: LandmarkList = new Array(raw.length);

    for (let i = 0; i < raw.length; i++) {
      const curr = raw[i];
      if (!isLandmarkVisible(curr, this.minVis)) {
        out[i] = { x: curr.x, y: curr.y, z: curr.z, visibility: 0 };
        continue;
      }

      const prevPt = this.prev[i];
      if (!isLandmarkVisible(prevPt, this.minVis)) {
        out[i] = { ...curr };
        continue;
      }

      const dist = Math.hypot(curr.x - prevPt.x, curr.y - prevPt.y);
      const speed = dist / dtSec;
      const t = Math.min(1, speed / this.speedScale);
      const alpha = this.minAlpha + (this.maxAlpha - this.minAlpha) * t;

      out[i] = {
        x: prevPt.x + alpha * (curr.x - prevPt.x),
        y: prevPt.y + alpha * (curr.y - prevPt.y),
        z: prevPt.z + alpha * (curr.z - prevPt.z),
        visibility: (prevPt.visibility ?? 1) * 0.4 + (curr.visibility ?? 1) * 0.6,
      };
    }

    this.prev = out;
    this.prevMs = nowMs;
    return out;
  }

  reset(): void {
    this.prev = null;
    this.prevMs = null;
  }
}
