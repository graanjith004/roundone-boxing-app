import { GATES_CONFIG } from './reference';
import { LandmarkList, POSE_INDEX as P } from './types';

export type MotionStatus = 'active' | 'still' | 'paused_still';

export interface MotionGateResult {
  status: MotionStatus;
  /** True only while the person is actively moving (scoring allowed). */
  allowScoring: boolean;
  /** True after 15 seconds of stillness (timer pauses and shows Resume button). */
  pauseTimer: boolean;
  /** Emitted ONCE at 5 seconds of stillness: "Ready when you are. Throw your first jab." */
  promptOnce: string | null;
  stillDurationMs: number;
}

/**
 * Stage 4 (MotionGate): detects real 2D hand movement relative to the torso.
 * - No real hand movement for 5s -> pauses scoring and emits prompt once.
 * - No real hand movement for 15s -> pauses the timer with a Resume button.
 */
export class MotionGate {
  private anchor: { lx: number; ly: number; rx: number; ry: number } | null = null;
  private lastMotionMs: number | null = null;
  private promptedThisStill = false;
  private pausedByStill = false;

  update(lm: LandmarkList, nowMs: number): MotionGateResult {
    const ls = lm[P.LEFT_SHOULDER];
    const rs = lm[P.RIGHT_SHOULDER];
    const lw = lm[P.LEFT_WRIST];
    const rw = lm[P.RIGHT_WRIST];
    if (!ls || !rs || !lw || !rw) {
      return {
        status: 'still',
        allowScoring: false,
        pauseTimer: this.pausedByStill,
        promptOnce: null,
        stillDurationMs: 0,
      };
    }

    const sw = Math.max(0.05, Math.hypot(ls.x - rs.x, ls.y - rs.y));
    const shMidX = (ls.x + rs.x) / 2;
    const shMidY = (ls.y + rs.y) / 2;

    // Wrist coordinates normalized relative to shoulder midpoint (ignores whole-body sway/noise)
    const lx = (lw.x - shMidX) / sw;
    const ly = (lw.y - shMidY) / sw;
    const rx = (rw.x - shMidX) / sw;
    const ry = (rw.y - shMidY) / sw;

    if (this.anchor === null || this.lastMotionMs === null) {
      this.anchor = { lx, ly, rx, ry };
      this.lastMotionMs = nowMs;
      return {
        status: 'active',
        allowScoring: true,
        pauseTimer: false,
        promptOnce: null,
        stillDurationMs: 0,
      };
    }

    if (this.pausedByStill) {
      return {
        status: 'paused_still',
        allowScoring: false,
        pauseTimer: true,
        promptOnce: null,
        stillDurationMs: Math.max(0, nowMs - this.lastMotionMs),
      };
    }

    const moveL = Math.hypot(lx - this.anchor.lx, ly - this.anchor.ly);
    const moveR = Math.hypot(rx - this.anchor.rx, ry - this.anchor.ry);
    const maxMove = Math.max(moveL, moveR);

    if (maxMove >= GATES_CONFIG.motion.stillHandMoveSw) {
      this.anchor = { lx, ly, rx, ry };
      this.lastMotionMs = nowMs;
      this.promptedThisStill = false;
      return {
        status: 'active',
        allowScoring: true,
        pauseTimer: false,
        promptOnce: null,
        stillDurationMs: 0,
      };
    }

    const stillMs = Math.max(0, nowMs - this.lastMotionMs);

    if (stillMs >= GATES_CONFIG.motion.stillTimerPauseMs) {
      this.pausedByStill = true;
      return {
        status: 'paused_still',
        allowScoring: false,
        pauseTimer: true,
        promptOnce: null,
        stillDurationMs: stillMs,
      };
    }

    if (stillMs >= GATES_CONFIG.motion.stillScorePauseMs) {
      const promptOnce = this.promptedThisStill
        ? null
        : 'Ready when you are. Throw your first jab.';
      this.promptedThisStill = true;
      return {
        status: 'still',
        allowScoring: false,
        pauseTimer: false,
        promptOnce,
        stillDurationMs: stillMs,
      };
    }

    return {
      status: 'active',
      allowScoring: true,
      pauseTimer: false,
      promptOnce: null,
      stillDurationMs: stillMs,
    };
  }

  /** Called when the user taps Resume after a 15-second stillness pause. */
  resume(nowMs: number): void {
    this.pausedByStill = false;
    this.promptedThisStill = false;
    this.lastMotionMs = nowMs;
    this.anchor = null;
  }

  reset(): void {
    this.anchor = null;
    this.lastMotionMs = null;
    this.promptedThisStill = false;
    this.pausedByStill = false;
  }
}
