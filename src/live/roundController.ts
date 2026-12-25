import type { LightingSample } from './cameraReadiness';
import { BodyGateResult, evaluateBodyGate } from './bodyGate';
import { LightGate, LightGateResult } from './lightGate';
import { MotionGate, MotionGateResult } from './motionGate';
import { PostureGateResult, evaluatePostureGate } from './postureGate';
import { GATES_CONFIG } from './reference';
import type { LandmarkList } from './types';

export type RoundPhase = 'setup' | 'ready' | 'active' | 'still' | 'paused' | 'done';

export type PauseReason = 'light' | 'body' | 'posture' | 'still' | null;

export interface RoundControllerSnapshot {
  phase: RoundPhase;
  pauseReason: PauseReason;
  seatedMode: boolean;
  /** True only when all gates 1..4 pass and scoring/punches should advance. */
  allowScoring: boolean;
  /** True when the round timer should pause (light/body/posture failure or 15s stillness). */
  pauseTimer: boolean;
  /** Single highest-priority message from gates (Light > Body > Posture > Still). */
  gateMessage: string | null;
  /** Fraction (0..1) of round frames where gates 1..3 passed clearly. */
  clearVisibilityRatio: number;
  light: LightGateResult | null;
  body: BodyGateResult | null;
  posture: PostureGateResult | null;
  motion: MotionGateResult | null;
}

/**
 * Unified round state controller shared by LiveCoachScreen and WorkoutScreen.
 * Runs Gates 1–3 at ~4 Hz and Gate 4 on every frame; gates short-circuit in strict order.
 */
export class RoundController {
  private phase: RoundPhase = 'setup';
  private seatedMode: boolean;
  private lightGate = new LightGate();
  private motionGate = new MotionGate();

  private lastGateCheckMs = -Infinity;
  private lastUiEmitMs = -Infinity;
  private cachedLight: { pass: boolean; result: LightGateResult | null } = { pass: true, result: null };
  private cachedBody: BodyGateResult | null = null;
  private cachedPosture: PostureGateResult | null = null;

  private totalRoundFrames = 0;
  private clearRoundFrames = 0;

  constructor(options: { seatedMode?: boolean } = {}) {
    this.seatedMode = options.seatedMode === true;
  }

  setSeatedMode(enabled: boolean): void {
    this.seatedMode = enabled;
    this.lastGateCheckMs = -Infinity;
  }

  getSeatedMode(): boolean {
    return this.seatedMode;
  }

  startRound(nowMs: number): void {
    this.phase = 'active';
    this.totalRoundFrames = 0;
    this.clearRoundFrames = 0;
    this.motionGate.reset();
    this.motionGate.resume(nowMs);
    this.lastGateCheckMs = -Infinity;
  }

  finishRound(): void {
    this.phase = 'done';
  }

  resumeFromStill(nowMs: number): void {
    this.motionGate.resume(nowMs);
    if (this.phase === 'paused') {
      this.phase = 'active';
    }
  }

  shouldEmitUiUpdate(nowMs: number): boolean {
    if (nowMs - this.lastUiEmitMs >= GATES_CONFIG.controller.uiUpdateIntervalMs) {
      this.lastUiEmitMs = nowMs;
      return true;
    }
    return false;
  }

  step(input: {
    landmarks: LandmarkList | null;
    lightSample?: LightingSample | null;
    nowMs: number;
  }): RoundControllerSnapshot {
    const { landmarks, lightSample = null, nowMs } = input;
    const inRound = this.phase === 'active' || this.phase === 'still' || this.phase === 'paused';

    const shouldRunGates =
      nowMs - this.lastGateCheckMs >= GATES_CONFIG.controller.gateCheckIntervalMs ||
      this.cachedBody === null;

    if (shouldRunGates) {
      this.lastGateCheckMs = nowMs;
      this.cachedLight = this.lightGate.update(lightSample);
      if (this.cachedLight.pass) {
        this.cachedBody = evaluateBodyGate(landmarks, { seatedMode: this.seatedMode });
        if (this.cachedBody.pass) {
          this.cachedPosture = evaluatePostureGate(landmarks, { seatedMode: this.seatedMode });
        } else {
          this.cachedPosture = null;
        }
      } else {
        this.cachedBody = null;
        this.cachedPosture = null;
      }
    }

    if (inRound) {
      this.totalRoundFrames++;
    }

    const clearRatio =
      this.totalRoundFrames > 0 ? this.clearRoundFrames / this.totalRoundFrames : 1;

    // Gate 1: Light
    if (!this.cachedLight.pass) {
      if (inRound) this.phase = 'paused';
      return {
        phase: inRound ? 'paused' : 'setup',
        pauseReason: 'light',
        seatedMode: this.seatedMode,
        allowScoring: false,
        pauseTimer: true,
        gateMessage: this.cachedLight.result?.message ?? 'Lighting is not clear.',
        clearVisibilityRatio: clearRatio,
        light: this.cachedLight.result,
        body: null,
        posture: null,
        motion: null,
      };
    }

    // Gate 2: Body
    if (!this.cachedBody?.pass) {
      if (inRound) this.phase = 'paused';
      return {
        phase: inRound ? 'paused' : 'setup',
        pauseReason: 'body',
        seatedMode: this.seatedMode,
        allowScoring: false,
        pauseTimer: true,
        gateMessage: this.cachedBody?.message ?? 'Step into view so I can see you.',
        clearVisibilityRatio: clearRatio,
        light: this.cachedLight.result,
        body: this.cachedBody,
        posture: null,
        motion: null,
      };
    }

    // Gate 3: Posture
    if (!this.cachedPosture?.pass) {
      if (inRound) this.phase = 'paused';
      return {
        phase: inRound ? 'paused' : 'setup',
        pauseReason: 'posture',
        seatedMode: this.seatedMode,
        allowScoring: false,
        pauseTimer: true,
        gateMessage: this.cachedPosture?.message ?? 'Please stand in your boxing stance to start.',
        clearVisibilityRatio: clearRatio,
        light: this.cachedLight.result,
        body: this.cachedBody,
        posture: this.cachedPosture,
        motion: null,
      };
    }

    // Setup phase passed gates 1..3 -> ready!
    if (this.phase === 'setup' || this.phase === 'ready') {
      this.phase = 'ready';
      return {
        phase: 'ready',
        pauseReason: null,
        seatedMode: this.seatedMode,
        allowScoring: false,
        pauseTimer: false,
        gateMessage: null,
        clearVisibilityRatio: 1,
        light: this.cachedLight.result,
        body: this.cachedBody,
        posture: this.cachedPosture,
        motion: null,
      };
    }

    if (this.phase === 'done') {
      return {
        phase: 'done',
        pauseReason: null,
        seatedMode: this.seatedMode,
        allowScoring: false,
        pauseTimer: true,
        gateMessage: null,
        clearVisibilityRatio: clearRatio,
        light: this.cachedLight.result,
        body: this.cachedBody,
        posture: this.cachedPosture,
        motion: null,
      };
    }

    // Active round & gates 1..3 passed!
    this.clearRoundFrames++;
    const updatedClearRatio =
      this.totalRoundFrames > 0 ? this.clearRoundFrames / this.totalRoundFrames : 1;

    // Gate 4: Motion
    const motion = landmarks ? this.motionGate.update(landmarks, nowMs) : null;
    if (motion?.status === 'paused_still') {
      this.phase = 'paused';
      return {
        phase: 'paused',
        pauseReason: 'still',
        seatedMode: this.seatedMode,
        allowScoring: false,
        pauseTimer: true,
        gateMessage: 'Paused while still. Tap Resume when ready.',
        clearVisibilityRatio: updatedClearRatio,
        light: this.cachedLight.result,
        body: this.cachedBody,
        posture: this.cachedPosture,
        motion,
      };
    }

    if (motion?.status === 'still') {
      this.phase = 'still';
      return {
        phase: 'still',
        pauseReason: null,
        seatedMode: this.seatedMode,
        allowScoring: false,
        pauseTimer: false,
        gateMessage: motion.promptOnce,
        clearVisibilityRatio: updatedClearRatio,
        light: this.cachedLight.result,
        body: this.cachedBody,
        posture: this.cachedPosture,
        motion,
      };
    }

    this.phase = 'active';
    return {
      phase: 'active',
      pauseReason: null,
      seatedMode: this.seatedMode,
      allowScoring: true,
      pauseTimer: false,
      gateMessage: null,
      clearVisibilityRatio: updatedClearRatio,
      light: this.cachedLight.result,
      body: this.cachedBody,
      posture: this.cachedPosture,
      motion,
    };
  }

  getClearVisibilityRatio(): number {
    return this.totalRoundFrames > 0 ? this.clearRoundFrames / this.totalRoundFrames : 1;
  }

  reset(): void {
    this.phase = 'setup';
    this.lightGate.reset();
    this.motionGate.reset();
    this.lastGateCheckMs = -Infinity;
    this.lastUiEmitMs = -Infinity;
    this.cachedLight = { pass: true, result: null };
    this.cachedBody = null;
    this.cachedPosture = null;
    this.totalRoundFrames = 0;
    this.clearRoundFrames = 0;
  }
}
