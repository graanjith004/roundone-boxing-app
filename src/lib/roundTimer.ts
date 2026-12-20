/** Round timer for the free drills (Part 2). Pure functions so the maths is easy to test. */

export interface RoundTimerConfig {
  rounds: number;
  roundSec: number;
  restSec: number;
}

export const ROUND_TIMER_LIMITS = {
  rounds: { min: 1, max: 12 },
  roundSec: { min: 60, max: 180 },
  restSec: { min: 15, max: 60 },
} as const;

export const DEFAULT_ROUND_TIMER: RoundTimerConfig = { rounds: 3, roundSec: 180, restSec: 60 };

function clampInt(v: number, min: number, max: number): number {
  const n = Number.isFinite(v) ? Math.round(v) : min;
  return Math.min(max, Math.max(min, n));
}

export function clampTimerConfig(c: Partial<RoundTimerConfig>): RoundTimerConfig {
  return {
    rounds: clampInt(c.rounds ?? DEFAULT_ROUND_TIMER.rounds, ROUND_TIMER_LIMITS.rounds.min, ROUND_TIMER_LIMITS.rounds.max),
    roundSec: clampInt(c.roundSec ?? DEFAULT_ROUND_TIMER.roundSec, ROUND_TIMER_LIMITS.roundSec.min, ROUND_TIMER_LIMITS.roundSec.max),
    restSec: clampInt(c.restSec ?? DEFAULT_ROUND_TIMER.restSec, ROUND_TIMER_LIMITS.restSec.min, ROUND_TIMER_LIMITS.restSec.max),
  };
}

export function getTotalTimerSec(c: RoundTimerConfig): number {
  return c.rounds * c.roundSec + Math.max(0, c.rounds - 1) * c.restSec;
}

export type TimerPhase = 'round' | 'rest' | 'done';

export interface TimerState {
  phase: TimerPhase;
  /** 1-based round number (the next round while resting). */
  round: number;
  remainingSec: number;
}

/** Where the timer is after `elapsedSec` whole seconds. */
export function getTimerState(c: RoundTimerConfig, elapsedSec: number): TimerState {
  let t = Math.max(0, Math.floor(elapsedSec));
  for (let r = 1; r <= c.rounds; r += 1) {
    if (t < c.roundSec) return { phase: 'round', round: r, remainingSec: c.roundSec - t };
    t -= c.roundSec;
    if (r === c.rounds) break;
    if (t < c.restSec) return { phase: 'rest', round: r + 1, remainingSec: c.restSec - t };
    t -= c.restSec;
  }
  return { phase: 'done', round: c.rounds, remainingSec: 0 };
}

export type TimerCue = 'round_start' | 'ten_seconds' | 'round_end' | 'rest_end' | 'workout_done';

/** The cues to play when the timer moves to `elapsedSec` (one tick). */
export function getTimerCues(c: RoundTimerConfig, elapsedSec: number): TimerCue[] {
  const now = getTimerState(c, elapsedSec);
  if (elapsedSec === 0) return ['round_start'];
  const prev = getTimerState(c, elapsedSec - 1);
  const cues: TimerCue[] = [];
  if (prev.phase === 'round' && now.phase !== 'round') {
    cues.push(now.phase === 'done' ? 'workout_done' : 'round_end');
  }
  if (prev.phase === 'rest' && now.phase === 'round') cues.push('rest_end', 'round_start');
  if (now.phase === 'round' && now.remainingSec === 10 && c.roundSec > 10) cues.push('ten_seconds');
  return cues;
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const TIMER_CUE_TEXT: Record<TimerCue, string> = {
  round_start: 'Round start. Hands up.',
  ten_seconds: 'Ten seconds.',
  round_end: 'Time. Rest.',
  rest_end: 'Rest is over.',
  workout_done: 'Workout done. Great work.',
};
